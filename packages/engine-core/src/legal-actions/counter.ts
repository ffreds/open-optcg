import { getCounterEventProgram } from "../card-mechanics.js";
import { fieldDonCount } from "../don.js";
import {
  activationSummary,
  battleForecast,
  battleStake,
  counterEventForecastPower,
  counterShortfall,
} from "../board.js";
import { type GameState } from "../model.js";
import { battleAttackPower, currentPower, effectiveCost } from "../queries.js";
import { handCounterPower } from "../static-abilities.js";
import { eventActivationCost } from "../hand-price.js";
import {
  counterClauseParts,
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import { type LegalAction, type PlayerId } from "@one-piece-sim/protocol";

export function counterActions(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): LegalAction[] {
  const player = state.players[playerId];
  const targetInstanceId = state.activeAttack?.targetInstanceId;
  const attackPower = battleAttackPower(state, db);
  const currentDefense = targetInstanceId
    ? currentPower(state, playerId, targetInstanceId, false, db) +
      (state.activeAttack?.counterPower ?? 0)
    : 0;
  const alreadySafe = counterShortfall(attackPower, currentDefense) === 0;
  const counterCards = alreadySafe
    ? []
    : player.hand.filter(
        (card) =>
          (db.require(card.cardNumber).counter ?? 0) > 0 ||
          handCounterPower(state, playerId, card.cardNumber, db) > 0,
      );
  const legacyCounterEvents = targetInstanceId
    ? player.hand.filter(
        (eventCard) =>
          // OP12-057 trashes from hand as an effect after +4000, not a cost, so no extra card in hand is required (Bandai OP12-057 ruling 1).
          (eventCard.cardNumber === "OP12-057" &&
            player.activeDon.length >= 1) ||
          ((eventCard.cardNumber === "OP04-016" ||
            eventCard.cardNumber === "OP02-068" ||
            (eventCard.cardNumber === "OP11-079" &&
              player.activeDon.length >= 1) ||
            (eventCard.cardNumber === "OP12-098" &&
              player.activeDon.length >= 1) ||
            (eventCard.cardNumber === "OP07-056" &&
              player.activeDon.length >= 1 &&
              player.board.some(
                (card) => effectiveCost(state, playerId, card, db) >= 2,
              )) ||
            ["OP15-074", "OP15-075", "OP15-076", "OP15-078"].includes(
              eventCard.cardNumber,
            ) ||
            (eventCard.cardNumber === "OP13-076" &&
              player.hand.some(
                (discard) => discard.instanceId !== eventCard.instanceId,
              ))) &&
            (eventCard.cardNumber === "OP11-079" ||
              [
                "OP12-098",
                "OP07-056",
                "OP15-074",
                "OP15-075",
                "OP15-076",
                "OP15-078",
              ].includes(eventCard.cardNumber) ||
              player.hand.some(
                (discard) => discard.instanceId !== eventCard.instanceId,
              ))),
      )
    : [];
  const programCounterEvents = targetInstanceId
    ? player.hand.filter((eventCard) => {
        const program = getCounterEventProgram(eventCard.cardNumber);
        return (
          program !== undefined &&
          player.activeDon.length >=
            eventActivationCost(
              state,
              playerId,
              eventCard.cardNumber,
              program.cost,
              db,
            ) &&
          // Gate on program.donMinus and trashFromHand (excluding eventCard) upfront so unpayable events cannot grant Counter power for free.
          fieldDonCount(state, playerId) >= (program.donMinus ?? 0) &&
          player.hand.length - 1 >= (program.trashFromHand ?? 0)
        );
      })
    : [];
  const counterEvents = [
    ...legacyCounterEvents,
    ...programCounterEvents,
  ].filter((eventCard) => {
    if (counterClauseParts(eventCard.cardNumber)?.hasOtherEffect === true) {
      return true;
    }
    const power = counterEventForecastPower(
      state,
      playerId,
      eventCard.cardNumber,
      db,
    );
    return power === undefined ? !alreadySafe : power > 0 && !alreadySafe;
  });
  const availableCounter =
    counterCards.reduce(
      (total, card) =>
        total +
        (db.require(card.cardNumber).counter ?? 0) +
        handCounterPower(state, playerId, card.cardNumber, db),
      0,
    ) +
    counterEvents.reduce(
      (total, card) =>
        total +
        (counterEventForecastPower(state, playerId, card.cardNumber, db) ?? 0),
      0,
    );
  const counterOutcome = (added: number): string => {
    const projectedDefense = currentDefense + added;
    const remaining = counterShortfall(attackPower, projectedDefense);
    const result =
      remaining === 0
        ? "attack is stopped"
        : availableCounter - added >= remaining
          ? `still hit; ${remaining} more Counter power from other cards in hand stops it`
          : `still hit; ${remaining} more Counter power needed and the hand cannot reach it`;
    return `defense becomes ${projectedDefense} vs ${attackPower} attack: ${result}`;
  };
  const counterValue = (card: { cardNumber: string }): number =>
    (db.require(card.cardNumber).counter ?? 0) +
    handCounterPower(state, playerId, card.cardNumber, db);
  // Bandai Keywords Q&A 4 allows Counter on non-attacked cards (even when alreadySafe); listed after pass-counter to keep offer indices stable.
  const asideTargets = targetInstanceId
    ? [
        {
          instanceId: `${playerId}-leader`,
          label: `your Leader ${db.require(player.leaderCardNumber).name}`,
        },
        ...player.board.map((card) => ({
          instanceId: card.instanceId,
          label: `${db.require(card.cardNumber).name} [${card.cardNumber}]`,
        })),
      ].filter((target) => target.instanceId !== targetInstanceId)
    : [];
  const asideCounters = player.hand
    .filter((card) => counterValue(card) > 0)
    .flatMap((card) => {
      const definition = db.require(card.cardNumber);
      const counter = counterValue(card);
      return asideTargets.map((target) => ({
        actionId: `r${state.revision}:counter:${card.instanceId}:${target.instanceId}`,
        type: "counter" as const,
        cardInstanceId: card.instanceId,
        counterPower: counter,
        targetInstanceId: target.instanceId,
        summary: `Counter with ${definition.name} [${definition.cardNumber}] onto ${target.label}, not the card being attacked (+${counter} to it for this battle; ${counterOutcome(0)})`,
      }));
    });
  return [
    ...counterCards.map((card) => {
      const definition = db.require(card.cardNumber);
      const counter =
        (definition.counter ?? 0) +
        handCounterPower(state, playerId, card.cardNumber, db);
      return {
        actionId: `r${state.revision}:counter:${card.instanceId}`,
        type: "counter" as const,
        cardInstanceId: card.instanceId,
        counterPower: counter,
        summary: `Counter with ${definition.name} [${definition.cardNumber}] (+${counter}; ${counterOutcome(counter)})`,
      };
    }),
    ...counterEvents.map((eventCard) => {
      const power = counterEventForecastPower(
        state,
        playerId,
        eventCard.cardNumber,
        db,
      );
      const arithmetic =
        power === undefined
          ? "its Counter power is decided as it resolves"
          : power === 0
            ? `adds nothing to this battle, whose target it cannot reach; ${counterOutcome(0)}`
            : `+${power}; ${counterOutcome(power)}`;
      return {
        actionId: `r${state.revision}:counter-event:${eventCard.instanceId}`,
        type: "activate-counter-event" as const,
        eventInstanceId: eventCard.instanceId,
        sourceCardNumber: eventCard.cardNumber,
        ...(power === undefined ? {} : { counterPower: power }),
        summary: `${activationSummary(eventCard.cardNumber, "[Counter]")} (${arithmetic})`,
      };
    }),
    {
      actionId: `r${state.revision}:pass-counter`,
      type: "pass",
      summary: `Resolve battle without more counters (${battleForecast(
        attackPower,
        currentDefense,
        targetInstanceId
          ? battleStake(
              state,
              playerId,
              targetInstanceId,
              state.activeAttack
                ? {
                    playerId: state.activeAttack.attackerPlayerId,
                    instanceId: state.activeAttack.attackerInstanceId,
                  }
                : undefined,
              db,
            )
          : undefined,
      )})`,
    },
    ...asideCounters,
  ];
}
