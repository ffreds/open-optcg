import { readFileSync } from "node:fs";
import { GameService } from "@one-piece-sim/engine-core";
import { resolveDeck } from "@one-piece-sim/decks";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import { playOut } from "../packages/cli/src/deck-benchmark.js";
import type { GameObservation, PlayerId } from "@one-piece-sim/protocol";
import { flagString, optionalFlagString, parseFlags } from "./cli-helpers.js";

const flags = parseFlags(process.argv.slice(2));

const maxActions = Number(flagString(flags, "max-actions", "1000"));
const maxAlternatives = Number(flagString(flags, "max-alternatives", "40"));
const lastTurns = Number(flagString(flags, "last-turns", "2"));
const requestedTurn = optionalFlagString(flags, "turn")
  ? Number(optionalFlagString(flags, "turn"))
  : undefined;

interface Target {
  p1Deck: string;
  p2Deck: string;
  seed: string;
  seat?: PlayerId;
}

function targets(): Target[] {
  const reportPath = optionalFlagString(flags, "report");
  if (!reportPath) {
    const p1Deck = optionalFlagString(flags, "p1");
    const p2Deck = optionalFlagString(flags, "p2");
    const seed = optionalFlagString(flags, "seed");
    if (!p1Deck || !p2Deck || !seed) {
      throw new Error(
        'USAGE: pnpm trace:regret --p1 "<deck>" --p2 "<deck>" --seed "<seed>" [--turn N]  |  --report <report.json> --deck "<deck>" [--result lost] [--games 3] [--last-turns 2]',
      );
    }
    return [{ p1Deck, p2Deck, seed }];
  }
  const deck = optionalFlagString(flags, "deck");
  if (!deck) throw new Error("MISSING_DECK: --report needs --deck");
  const result = flagString(flags, "result", "lost");
  const wanted = Number(flagString(flags, "games", "3"));
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    games?: readonly {
      seed: string;
      p1Deck: string;
      p2Deck: string;
      winnerDeck: string | null;
      completed: boolean;
    }[];
  };
  const opponent = optionalFlagString(flags, "opponent");
  return (report.games ?? [])
    .filter((game) => game.completed)
    .filter((game) => game.p1Deck === deck || game.p2Deck === deck)
    .filter(
      (game) =>
        opponent === undefined ||
        game.p1Deck === opponent ||
        game.p2Deck === opponent,
    )
    .filter((game) =>
      result === "lost" ? game.winnerDeck !== deck : game.winnerDeck === deck,
    )
    .slice(0, wanted)
    .map((game) => ({
      seed: game.seed,
      p1Deck: game.p1Deck,
      p2Deck: game.p2Deck,
      seat: game.p1Deck === deck ? "p1" : "p2",
    }));
}

function createGame(target: Target): {
  service: GameService;
  observation: GameObservation;
} {
  const service = new GameService();
  const observation = service.create({
    p1: resolveDeck(target.p1Deck),
    p2: resolveDeck(target.p2Deck),
    seed: target.seed,
    startingPlayer: "random",
  });
  return { service, observation };
}

function agentsFor(
  target: Target,
): Readonly<Record<PlayerId, ReturnType<typeof createRulesAgent>>> {
  return {
    p1: createRulesAgent(target.p1Deck),
    p2: createRulesAgent(target.p2Deck),
  };
}

function replay(
  target: Target,
  prefix: readonly string[],
): { service: GameService; observation: GameObservation } {
  const game = createGame(target);
  let observation = game.observation;
  for (const actionId of prefix) {
    observation = game.service.act(
      observation.gameId,
      observation.revision,
      actionId,
    );
  }
  return { service: game.service, observation };
}

async function record(target: Target): Promise<{
  actions: string[];
  seats: PlayerId[];
  turns: number[];
  winner: string | null;
}> {
  const game = createGame(target);
  const actions: string[] = [];
  const seats: PlayerId[] = [];
  const turns: number[] = [];
  const finished = await playOut({
    service: game.service,
    observation: game.observation,
    agents: agentsFor(target),
    maxActions,
    traceSink: {
      onCreate() {},
      onCheckpoint(checkpoint) {
        actions.push(checkpoint.actionId);
        seats.push(checkpoint.player);
        turns.push(checkpoint.turn);
      },
    },
  });
  const winner =
    finished.observation.winner === null
      ? null
      : finished.observation.winner === "p1"
        ? target.p1Deck
        : target.p2Deck;
  return { actions, seats, turns, winner };
}

async function rollout(
  target: Target,
  service: GameService,
  observation: GameObservation,
): Promise<PlayerId | null> {
  const finished = await playOut({
    service,
    observation,
    // Create fresh agents per rollout because rules agents retain per-decision state across calls.
    agents: agentsFor(target),
    maxActions,
  });
  return finished.observation.winner;
}

for (const target of targets()) {
  const recorded = await record(target);
  const seat = target.seat ?? (recorded.winner === target.p1Deck ? "p2" : "p1");
  const seatDeck = seat === "p1" ? target.p1Deck : target.p2Deck;
  const lastOwnTurn = Math.max(
    ...recorded.turns.filter((_, index) => recorded.seats[index] === seat),
  );
  const floor = requestedTurn ?? lastOwnTurn - (lastTurns - 1);
  console.log(
    `\n=== ${target.seed.slice(-24)}  ${seatDeck} as ${seat}: ${recorded.winner === seatDeck ? "won" : "lost"} on turn ${Math.max(...recorded.turns)}`,
  );
  console.log(
    `    examining its decisions from turn ${floor}${requestedTurn === undefined ? ` (its last ${lastTurns} own turn(s))` : ""}`,
  );

  for (let index = 0; index < recorded.actions.length; index += 1) {
    if (recorded.seats[index] !== seat) continue;
    const turn = recorded.turns[index]!;
    if (turn < floor) continue;
    if (requestedTurn !== undefined && turn !== requestedTurn) continue;
    const prefix = recorded.actions.slice(0, index);
    const at = replay(target, prefix);
    const chosen = recorded.actions[index]!;
    const alternatives = at.observation.legalActions
      .filter((action) => action.actionId !== chosen)
      .slice(0, maxAlternatives);
    if (alternatives.length === 0) continue;
    const wins: string[] = [];
    for (const alternative of alternatives) {
      const branch = replay(target, prefix);
      const after = branch.service.act(
        branch.observation.gameId,
        branch.observation.revision,
        alternative.actionId,
      );
      const winner = await rollout(target, branch.service, after);
      if (winner === seat) wins.push(alternative.summary);
    }
    const chosenLabel =
      at.observation.legalActions.find((action) => action.actionId === chosen)
        ?.summary ?? chosen;
    const lostIt = recorded.winner !== seatDeck;
    const verdict =
      wins.length === 0
        ? `no winning alternative (0/${alternatives.length})`
        : lostIt
          ? `REGRET ${wins.length}/${alternatives.length} would have won`
          : `${wins.length}/${alternatives.length} alternatives also win`;
    console.log(`  t${turn} ${verdict}  chose: ${chosenLabel.slice(0, 90)}`);
    if (lostIt) {
      for (const win of wins.slice(0, 4)) {
        console.log(`        would have won: ${win.slice(0, 110)}`);
      }
    }
  }
}
