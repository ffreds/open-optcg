import { actionCardLabel, leaderInstanceId } from "../../board.js";
import type { GameState } from "../../model.js";
import type { CardDatabase } from "@one-piece-sim/cards";
import type { LegalAction, PlayerId } from "@one-piece-sim/protocol";

export function donOffers(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase,
): LegalAction[] {
  const player = state.players[playerId];
  const actions: LegalAction[] = [];
  if (player.activeDon.length > 0) {
    for (const targetInstanceId of [
      leaderInstanceId(playerId),
      ...player.board.map((card) => card.instanceId),
    ]) {
      const target = actionCardLabel(
        state,
        playerId,
        targetInstanceId,
        true,
        db,
      );
      actions.push({
        actionId: `r${state.revision}:attach:${targetInstanceId}`,
        type: "attach-don",
        targetInstanceId,
        summary: `Attach 1 DON!! to ${target} (+1000 power during this turn only; the DON!! stays under it until your next Refresh, so it cannot pay for a [Counter] Event)`,
      });
    }
  }
  return actions;
}
