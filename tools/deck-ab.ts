import { GameService } from "@one-piece-sim/engine-core";
import {
  FORMAT_DECK_IDS,
  isDeckVariantPair,
  resolveDeck,
  SELECTABLE_DECK_IDS,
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
  mcNemarZ,
  optionalFlagString,
  parseFlags,
  requireDeck,
  significance,
} from "./cli-helpers.js";

interface Options {
  deck: string;
  opponents: string[];
  disable: string[];
  seeds: number;
  maxActions: number;
  seedPrefix: string;
  jobs: number;
  shard: Shard | undefined;
}

function parse(argv: string[]): Options {
  const flags = parseFlags(argv);
  const deck = requireDeck(
    optionalFlagString(flags, "deck") ??
      "(Green) Roronoa Zoro - Starter Deck 32",
  );
  const opponentList = optionalFlagString(flags, "opponents");
  const opponent = optionalFlagString(flags, "opponent");
  const disable = (optionalFlagString(flags, "disable") ?? "")
    .split(",")
    .filter(Boolean);
  const formatOnly = flags.has("format");
  const field = (formatOnly ? FORMAT_DECK_IDS : SELECTABLE_DECK_IDS).filter(
    (candidate) => candidate !== deck && !isDeckVariantPair(candidate, deck),
  );
  if (disable.length === 0) {
    throw new Error(
      "Pass --disable <id[,id]>: the control seat is the focus deck with those modules switched off.",
    );
  }
  const opponents = opponent
    ? [requireDeck(opponent)]
    : opponentList
      ? opponentList.split(",").filter(Boolean).map(requireDeck)
      : field;
  const shard = parseShard(optionalFlagString(flags, "shard"));
  return {
    deck,
    opponents,
    disable,
    seeds: Number(optionalFlagString(flags, "seeds") ?? "150"),
    maxActions: Number(optionalFlagString(flags, "max-actions") ?? "800"),
    seedPrefix: optionalFlagString(flags, "seed-prefix") ?? "deck-ab",
    jobs: resolveJobs(
      optionalFlagString(flags, "jobs"),
      shardGroups(opponents, shard).length,
    ),
    shard,
  };
}

// Rebuild opponent agent per game; some policies close over mutable per-game state that would leak across paired runs.
async function playGame(
  options: Options,
  opponentDeck: string,
  seed: string,
  focusSeat: PlayerId,
  focusOptions: RegistryAgentOptions,
): Promise<PlayerId | null> {
  const service = new GameService();
  let observation = service.create({
    p1: resolveDeck(focusSeat === "p1" ? options.deck : opponentDeck),
    p2: resolveDeck(focusSeat === "p1" ? opponentDeck : options.deck),
    seed,
    startingPlayer: "random",
  });
  const focusAgent = new RegistryRulesAgent(
    leaderOf(options.deck),
    focusOptions,
  );
  const opponentAgent = new RegistryRulesAgent(leaderOf(opponentDeck));
  const agents: Record<PlayerId, Agent> = {
    p1: focusSeat === "p1" ? focusAgent : opponentAgent,
    p2: focusSeat === "p2" ? focusAgent : opponentAgent,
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

interface Tally {
  games: number;
  treatmentWins: number;
  controlWins: number;
  treatmentOnly: number;
  controlOnly: number;
}

function emptyTally(): Tally {
  return {
    games: 0,
    treatmentWins: 0,
    controlWins: 0,
    treatmentOnly: 0,
    controlOnly: 0,
  };
}

function row(label: string, tally: Tally): Record<string, string | number> {
  const z = mcNemarZ(tally.treatmentOnly, tally.controlOnly);
  const rate = (wins: number) =>
    `${((wins / Math.max(1, tally.games)) * 100).toFixed(1)}%`;
  return {
    matchup: label,
    games: tally.games,
    treatment: rate(tally.treatmentWins),
    control: rate(tally.controlWins),
    delta: `${(((tally.treatmentWins - tally.controlWins) / Math.max(1, tally.games)) * 100).toFixed(1)}pt`,
    flipped: `+${tally.treatmentOnly}/-${tally.controlOnly}`,
    z: z.toFixed(2),
    sig: significance(z),
  };
}

async function main(): Promise<void> {
  const options = parse(process.argv.slice(2));
  const control: RegistryAgentOptions = { disableModules: options.disable };
  const treatment: RegistryAgentOptions = {};
  const rows: Array<Record<string, string | number>> = [];
  const overall = emptyTally();

  if (options.jobs > 1) {
    const results = await runShards<Array<[string, Tally]>>({
      arguments: stripFlags(process.argv.slice(2), ["jobs", "shard"]),
      jobs: options.jobs,
      totalGames:
        shardGroups(options.opponents, options.shard).length *
        options.seeds *
        4,
      unit: "games",
      ...(options.shard ? { shard: options.shard } : {}),
    });
    const byOpponent = new Map(results.flat());
    for (const opponent of options.opponents) {
      const tally = byOpponent.get(opponent) ?? emptyTally();
      addTally(overall, tally);
      rows.push(row(`${options.deck} vs ${opponent}`, tally));
    }
    report(options, rows, overall);
    return;
  }

  const tallies: Array<[string, Tally]> = [];
  let played = 0;
  for (const opponent of shardGroups(options.opponents, options.shard)) {
    const tally = emptyTally();
    for (let index = 0; index < options.seeds; index += 1) {
      for (const seat of ["p1", "p2"] as const) {
        const seed = `${options.seedPrefix}-${options.deck}-${opponent}-${index}`;
        const treatmentWinner = await playGame(
          options,
          opponent,
          seed,
          seat,
          treatment,
        );
        const controlWinner = await playGame(
          options,
          opponent,
          seed,
          seat,
          control,
        );
        if (treatmentWinner === null || controlWinner === null) continue;
        const treatmentWon = treatmentWinner === seat;
        const controlWon = controlWinner === seat;
        tally.games += 1;
        if (treatmentWon) tally.treatmentWins += 1;
        if (controlWon) tally.controlWins += 1;
        if (treatmentWon && !controlWon) tally.treatmentOnly += 1;
        if (controlWon && !treatmentWon) tally.controlOnly += 1;
        played += 2;
        reportShardProgress(played);
      }
    }
    tallies.push([opponent, tally]);
    addTally(overall, tally);
    rows.push(row(`${options.deck} vs ${opponent}`, tally));
    if (!isShardWorker())
      process.stderr.write(`${opponent} done (${tally.games} pairs)\n`);
  }

  if (isShardWorker()) {
    reportShardResult(tallies);
    return;
  }
  report(options, rows, overall);
}

function addTally(target: Tally, source: Tally): void {
  target.games += source.games;
  target.treatmentWins += source.treatmentWins;
  target.controlWins += source.controlWins;
  target.treatmentOnly += source.treatmentOnly;
  target.controlOnly += source.controlOnly;
}

function report(
  options: Options,
  rows: Array<Record<string, string | number>>,
  overall: Tally,
): void {
  rows.push(row("ALL", overall));
  console.log(
    `\nA/B: ${options.deck} with [${options.disable.join(", ")}] on, paired seeds and seats`,
  );
  console.table(rows);
  console.log(
    "treatment = as-shipped; control = same agent minus those modules. z is McNemar on flipped games; * p<0.05, ** p<0.01.",
  );
}

await main();
