import { addPowerModifier } from "../pending.js";
import { handCounterPower } from "../static-abilities.js";
import { type ActionContext } from "./context.js";

export function applyCounter({
  state,
  events,
  activePlayer,
  offered,
  db,
}: ActionContext<"counter">): void {
  const player = state.players[activePlayer];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === offered.cardInstanceId,
  );
  const [card] = player.hand.splice(handIndex, 1);
  if (!card || !state.activeAttack) throw new Error("INVALID_COUNTER");
  const power =
    (db.require(card.cardNumber).counter ?? 0) +
    handCounterPower(state, activePlayer, card.cardNumber, db);
  const aside = offered.targetInstanceId;
  if (aside === undefined) {
    state.activeAttack.counterPower += power;
  } else {
    addPowerModifier(state, activePlayer, aside, power, state.turn, card, true);
  }
  player.trash.push(card);
  events.push({
    type: "counter-used",
    playerId: activePlayer,
    cardNumber: card.cardNumber,
    power,
    ...(aside === undefined ? {} : { targetInstanceId: aside }),
  });
}
