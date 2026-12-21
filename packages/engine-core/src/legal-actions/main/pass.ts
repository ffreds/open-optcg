import type { GameState } from "../../model.js";
import type { LegalAction, PlayerId } from "@one-piece-sim/protocol";

function endTurnSummary(
  activeDon: number,
  plays: number,
  activations: number,
  attacks: number,
  connectingAttacks: number,
): string {
  const unused = [
    activeDon > 0 ? `${activeDon} active DON!! (which expire unspent)` : "",
    plays > 0 ? `${plays} card${plays === 1 ? "" : "s"} playable` : "",
    activations > 0
      ? `${activations} ability${activations === 1 ? "" : "s"} activatable`
      : "",
    attacks > 0
      ? `${attacks} attack${attacks === 1 ? "" : "s"} declarable${connectingAttacks > 0 ? `, ${connectingAttacks} of which beat${connectingAttacks === 1 ? "s" : ""} its target as the board stands` : ""}`
      : "",
  ].filter(Boolean);
  return unused.length === 0
    ? "End turn (nothing left to do)"
    : `End turn, giving up ${unused.join(", ")}`;
}

export function passOffer(
  state: GameState,
  playerId: PlayerId,
  actions: readonly LegalAction[],
): LegalAction {
  const player = state.players[playerId];
  return {
    actionId: `r${state.revision}:pass`,
    type: "pass",
    unspentActiveDon: player.activeDon.length,
    availablePlayCount: actions.filter((action) => action.type === "play-card")
      .length,
    availableActivationCount: actions.filter(
      (action) => action.type === "activate-main",
    ).length,
    eligibleAttackCount: actions.filter((action) => action.type === "attack")
      .length,
    summary: endTurnSummary(
      player.activeDon.length,
      actions.filter((action) => action.type === "play-card").length,
      actions.filter((action) => action.type === "activate-main").length,
      actions.filter((action) => action.type === "attack").length,
      actions.filter(
        (action) =>
          action.type === "attack" && (action.counterShortfall ?? 0) > 0,
      ).length,
    ),
  };
}
