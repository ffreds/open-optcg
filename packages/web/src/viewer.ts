import type { PlayerId } from "@one-piece-sim/protocol";
import type { MatchConfig } from "./controller.js";

export function boardViewer(
  config: Pick<MatchConfig, "p1Controller" | "p2Controller">,
  spectatorViewer: PlayerId | null,
  activePlayer: PlayerId,
): PlayerId {
  if (spectatorViewer) return spectatorViewer;
  const humans = (["p1", "p2"] as const).filter(
    (player) => config[`${player}Controller`] === "human",
  );
  if (humans.length === 1) return humans[0]!;
  return activePlayer;
}
