import { opponentOf } from "../board.js";
import { shuffleCards } from "../recorded-shuffle.js";
import { type ActionContext } from "./context.js";

export function applyMulliganDecision({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"mulligan-decision">): void {
  const player = state.players[activePlayer];
  player.mulliganDecision = offered.decision;
  if (offered.decision === "mulligan") {
    const reshuffled = shuffleCards(state, activePlayer, [
      ...player.hand,
      ...player.deck,
    ]);
    player.hand = reshuffled.slice(0, 5);
    player.deck = reshuffled.slice(5);
  }
  events.push({
    type: "mulligan-decided",
    playerId: activePlayer,
    decision: offered.decision,
  });
  const nextPlayerId = opponentOf(activePlayer);
  if (state.players[nextPlayerId].mulliganDecision === "pending") {
    state.activePlayer = nextPlayerId;
  } else {
    for (const setupPlayer of Object.values(state.players)) {
      const lifeCount = db.facts(setupPlayer.leaderCardNumber).cost;
      // Life is dealt one-by-one onto the top of the stack, reversing the spliced cards so life[0] is the top (Bandai Basic Rules Q&A 2).
      setupPlayer.life.push(...setupPlayer.deck.splice(0, lifeCount).reverse());
    }
    state.phase = "main";
    state.activePlayer = nextPlayerId;
    events.push({ type: "setup-complete", activePlayer: nextPlayerId });
  }
}
