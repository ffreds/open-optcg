import type {
  PlayerId,
  PublicEvent,
  ResolvedDeck,
  TimeLimit,
} from "@one-piece-sim/protocol";
import { GameService } from "./service.js";
import { findOfferedAction } from "./offered-action.js";
import { describeStampMismatch, type RulesStamp } from "./provenance.js";

export interface ReplayFixture {
  version: number;
  seed: string;
  decks: { p1: string; p2: string };
  actions: readonly string[];
  timeLimit?: TimeLimit;
  rules?: RulesStamp;
}

export interface ReplayCheckpoint {
  revision: number;
  events: readonly PublicEvent[];
  stateHash: string;
  winner: PlayerId | null;
  resultReason: string | null;
}

export function replayActions(
  fixture: ReplayFixture,
  resolveDeck: (deckId: string) => ResolvedDeck,
): ReplayCheckpoint[] {
  if (fixture.version !== 1) throw new Error("UNSUPPORTED_REPLAY_VERSION");
  const mismatch = describeStampMismatch(fixture.rules);
  if (mismatch) {
    throw new Error(
      `REPLAY_RULES_MISMATCH: ${mismatch} Re-record it with \`pnpm fixtures:record\`.`,
    );
  }
  const service = new GameService();
  let observation = service.create({
    p1: resolveDeck(fixture.decks.p1),
    p2: resolveDeck(fixture.decks.p2),
    seed: fixture.seed,
    ...(fixture.timeLimit ? { timeLimit: fixture.timeLimit } : {}),
  });
  const checkpoints: ReplayCheckpoint[] = [];
  for (const actionId of fixture.actions) {
    if (!findOfferedAction(observation.legalActions, actionId)) {
      throw new Error(
        fixture.rules
          ? `REPLAY_ILLEGAL_ACTION: ${actionId}`
          : `REPLAY_ILLEGAL_ACTION: ${actionId} (this recording carries no rules stamp, so it may predate a rules change; re-record it with \`pnpm fixtures:record\`)`,
      );
    }
    observation = service.act(
      observation.gameId,
      observation.revision,
      actionId,
    );
    checkpoints.push({
      revision: observation.revision,
      events: structuredClone(observation.publicEvents),
      stateHash: observation.stateHash,
      winner: observation.winner,
      resultReason: observation.resultReason,
    });
  }
  return checkpoints;
}
