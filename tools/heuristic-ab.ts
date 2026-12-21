import { GameService } from "@one-piece-sim/engine-core";
import {
  FORMAT_DECK_IDS,
  SELECTABLE_DECK_IDS,
  resolveDeck,
} from "@one-piece-sim/decks";
import {
  acceptsSimulator,
  RegistryRulesAgent,
  type Agent,
  type RegistryAgentOptions,
} from "@one-piece-sim/agents/local";
import type { PlayerId } from "@one-piece-sim/protocol";
import {
  isShardWorker,
  parseShard,
  reportShardProgress,
  reportShardResult,
  resolveJobs,
  runShards,
  shardGroups,
  stripFlags,
  type Shard,
} from "./shard.js";
import {
  leaderOf,
  optionalFlagString,
  parseFlags,
  significance,
  zAgainstEven,
} from "./cli-helpers.js";

interface Options {
  modules: string[];
  decks: string[];
  seeds: number;
  maxActions: number;
  enable: RegistryAgentOptions;
  jobs: number;
  shard: Shard | undefined;
}

function parse(argv: string[]): Options {
  const flags = parseFlags(argv);
  const deck = optionalFlagString(flags, "deck");
  const formatOnly = flags.has("format");
  const modules = (optionalFlagString(flags, "module") ?? "")
    .split(",")
    .filter(Boolean);
  const enable: RegistryAgentOptions = {};
  if (modules.length === 0) {
    throw new Error("Pass --module <id[,id]> to A/B a registered module.");
  }
  const decks = deck
    ? deck.split(",").map(requireDeck)
    : formatOnly
      ? [...FORMAT_DECK_IDS]
      : [...SELECTABLE_DECK_IDS];
  const shard = parseShard(optionalFlagString(flags, "shard"));
  return {
    modules,
    decks,
    seeds: Number(optionalFlagString(flags, "seeds") ?? "200"),
    maxActions: Number(optionalFlagString(flags, "max-actions") ?? "800"),
    enable,
    jobs: resolveJobs(
      optionalFlagString(flags, "jobs"),
      shardGroups(decks, shard).length,
    ),
    shard,
  };
}

function requireDeck(value: string): string {
  const deck = SELECTABLE_DECK_IDS.find((candidate) => candidate === value);
  if (!deck) {
    throw new Error(
      `Unknown deck: ${value}. Known: ${SELECTABLE_DECK_IDS.join(", ")}`,
    );
  }
  return deck;
}

function agentPair(options: Options): {
  treatment: RegistryAgentOptions;
  control: RegistryAgentOptions;
} {
  return {
    treatment: options.enable,
    control:
      options.modules.length > 0
        ? { ...options.enable, disableModules: options.modules }
        : {},
  };
}

async function playGame(
  deck: string,
  seed: string,
  treatmentSeat: PlayerId,
  options: Options,
): Promise<PlayerId | null> {
  const { treatment, control } = agentPair(options);
  const leader = leaderOf(deck);
  const service = new GameService();
  let observation = service.create({
    p1: resolveDeck(deck),
    p2: resolveDeck(deck),
    seed,
    startingPlayer: "random",
  });
  const agents: Record<PlayerId, Agent> = {
    p1: new RegistryRulesAgent(
      leader,
      treatmentSeat === "p1" ? treatment : control,
    ),
    p2: new RegistryRulesAgent(
      leader,
      treatmentSeat === "p2" ? treatment : control,
    ),
  };
  let actions = 0;
  while (observation.phase !== "finished" && actions < options.maxActions) {
    const seat = observation.activePlayer;
    const agent = agents[seat];
    if (acceptsSimulator(agent)) {
      agent.useSimulator(service.simulatorFor(observation.gameId, seat));
      agent.usePlanner?.(service.plannerFor(observation.gameId, seat));
    }
    const action = await agent.chooseAction(observation);
    observation = service.act(
      observation.gameId,
      observation.revision,
      action.actionId,
    );
    actions += 1;
  }
  return observation.phase === "finished" ? observation.winner : null;
}

interface DeckTally {
  wins: number;
  games: number;
}

function deckRow(
  deck: string,
  { wins, games }: DeckTally,
): Record<string, string | number> {
  const z = zAgainstEven(wins, games);
  return {
    deck,
    games,
    "with rule": wins,
    "without rule": games - wins,
    winRate: `${((wins / Math.max(1, games)) * 100).toFixed(1)}%`,
    z: z.toFixed(2),
    sig: significance(z),
  };
}

async function main(): Promise<void> {
  const options = parse(process.argv.slice(2));
  const label =
    options.modules.length > 0
      ? options.modules.join("+")
      : Object.keys(options.enable).join("+");
  const rows: Array<Record<string, string | number>> = [];
  let totalWins = 0;
  let totalGames = 0;

  if (options.jobs > 1) {
    const results = await runShards<Array<[string, DeckTally]>>({
      arguments: stripFlags(process.argv.slice(2), ["jobs", "shard"]),
      jobs: options.jobs,
      totalGames:
        shardGroups(options.decks, options.shard).length * options.seeds * 2,
      ...(options.shard ? { shard: options.shard } : {}),
    });
    const byDeck = new Map(results.flat());
    for (const deck of options.decks) {
      const tally = byDeck.get(deck) ?? { wins: 0, games: 0 };
      totalWins += tally.wins;
      totalGames += tally.games;
      rows.push(deckRow(deck, tally));
    }
  } else {
    const tallies: Array<[string, DeckTally]> = [];
    let played = 0;
    for (const deck of shardGroups(options.decks, options.shard)) {
      let wins = 0;
      let games = 0;
      for (let index = 0; index < options.seeds; index += 1) {
        for (const seat of ["p1", "p2"] as const) {
          const seed = `heuristic-ab-${deck}-${index}`;
          const winner = await playGame(deck, seed, seat, options);
          played += 1;
          reportShardProgress(played);
          if (winner === null) continue;
          games += 1;
          if (winner === seat) wins += 1;
        }
      }
      tallies.push([deck, { wins, games }]);
      totalWins += wins;
      totalGames += games;
      rows.push(deckRow(deck, { wins, games }));
      if (!isShardWorker())
        process.stderr.write(`${deck} done (${games} games)\n`);
    }
    if (isShardWorker()) {
      reportShardResult(tallies);
      return;
    }
  }

  const z = zAgainstEven(totalWins, totalGames);
  rows.push({
    deck: "ALL",
    games: totalGames,
    "with rule": totalWins,
    "without rule": totalGames - totalWins,
    winRate: `${((totalWins / Math.max(1, totalGames)) * 100).toFixed(1)}%`,
    z: z.toFixed(2),
    sig: significance(z),
  });

  console.log(`\nA/B: ${label} on, mirror matches, paired seats`);
  console.table(rows);
  console.log(
    "Win rate is the rule-enabled seat's. 50.0% is the null; * p<0.05, ** p<0.01.",
  );
}

await main();
