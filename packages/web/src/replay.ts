import type { PlayerId } from "@one-piece-sim/protocol";
import type { MatchConfig, TraceCheckpoint } from "./controller.js";
import type { ReviewFlag, ScorerReview } from "./scorer-review.js";

export interface ReplayTurnStart {
  turn: number;
  player: PlayerId;
  actionCount: number;
}

export interface ReplayState {
  actions: readonly string[];
  turns: readonly ReplayTurnStart[];
  playing: boolean;
  viewer: PlayerId;
  review: ScorerReview | null;
  flags: ReviewFlag[];
  hideOtherHand: boolean;
  flagging: number | null;
}

export const REPLAY_PACE_MS = 700;

export function replayTurnStarts(
  checkpoints: readonly Pick<TraceCheckpoint, "turn" | "player">[],
): ReplayTurnStart[] {
  const starts: ReplayTurnStart[] = [];
  checkpoints.forEach((checkpoint, index) => {
    if (starts.at(-1)?.turn === checkpoint.turn) return;
    starts.push({
      turn: checkpoint.turn,
      player: checkpoint.player,
      actionCount: index,
    });
  });
  return starts;
}

export function replayViewer(config: MatchConfig): PlayerId {
  for (const kind of ["human", "scorer"] as const) {
    const seats = (["p1", "p2"] as const).filter(
      (player) => config[`${player}Controller`] === kind,
    );
    if (seats.length === 1) return seats[0]!;
  }
  return "p1";
}

export function takeoverConfig(
  config: MatchConfig,
  seat: PlayerId,
): MatchConfig {
  const other: PlayerId = seat === "p1" ? "p2" : "p1";
  const otherController = config[`${other}Controller`];
  return {
    ...config,
    [`${seat}Controller`]: "human",
    [`${other}Controller`]:
      otherController === "human" ? "rules" : otherController,
  };
}
