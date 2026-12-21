import { drawCards } from "../effects.js";
import { searchRevealIsPublic } from "../queries.js";
import { leaderEffectsNegated } from "../static-abilities.js";
import { type EffectContext } from "./context.js";
import { markHandTrashedByEffect } from "./discards.js";
import { type PublicEvent } from "@one-piece-sim/protocol";

export function resolveNavySearch({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"navy-search">): PublicEvent[] {
  const player = state.players[effect.playerId];
  const drawAfter = (): PublicEvent[] =>
    drawCards(
      state,
      effect.playerId,
      effect.drawAfter ?? 0,
      effect.sourceCardNumber,
    );
  if (optionId === "skip") {
    player.deck.push(...effect.revealed);
    return drawAfter();
  }
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const selected = effect.revealed.find((card) => card.instanceId === optionId);
  if (!selected) throw new Error(`MISSING_SEARCH_CARD: ${optionId}`);
  player.hand.push(selected);
  const revealed = effect.revealed.filter(
    (card) => card.instanceId !== optionId,
  );
  const eligibleInstanceIds = effect.eligibleInstanceIds.filter(
    (candidate) => candidate !== optionId,
  );
  let drawn: PublicEvent[] = [];
  if (effect.remaining > 1 && eligibleInstanceIds.length > 0) {
    state.pendingEffect = {
      ...effect,
      revealed,
      eligibleInstanceIds,
      remaining: effect.remaining - 1,
    };
  } else {
    player.deck.push(...revealed);
    drawn = drawAfter();
  }
  return [
    {
      type: "card-revealed",
      playerId: effect.playerId,
      cardNumber: selected.cardNumber,
      sourceCardNumber: effect.sourceCardNumber,
      ...(searchRevealIsPublic(effect.sourceCardNumber, db)
        ? {}
        : { visibleTo: effect.playerId }),
    },
    ...drawn,
  ];
}

export function resolveSearchTopFive({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"search-top-five">): PublicEvent[] {
  const player = state.players[effect.playerId];
  const [kind, selection] = optionId.split(":");
  if (
    kind !== "search-select" ||
    !selection ||
    (selection !== "skip" && !effect.eligibleInstanceIds.includes(selection))
  ) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const selected = effect.revealed.find(
    (card) => card.instanceId === selection,
  );
  if (selected) player.hand.push(selected);
  player.deck.push(
    ...effect.revealed.filter(
      (card) => card.instanceId !== selected?.instanceId,
    ),
  );
  if (effect.sourceCardNumber === "OP16-026") {
    const eligibleInstanceIds = player.hand
      .filter((card) => {
        const definition = db.require(card.cardNumber);
        return (
          definition.category === "character" && (definition.cost ?? 99) <= 2
        );
      })
      .map((card) => card.instanceId);
    if (eligibleInstanceIds.length > 0) {
      state.pendingEffect = {
        kind: "free-play",
        playerId: effect.playerId,
        sourceCardNumber: effect.sourceCardNumber,
        sourceInstanceId: effect.sourceInstanceId,
        eligibleInstanceIds,
      };
    }
  }
  if (effect.thenTrash && player.hand.length > 0) {
    state.pendingEffect = {
      kind: "navy-discard",
      playerId: effect.playerId,
      sourceCardNumber: effect.sourceCardNumber,
      sourceInstanceId: effect.sourceInstanceId,
      eligibleInstanceIds: player.hand.map((card) => card.instanceId),
      remaining: effect.thenTrash,
      optional: false,
      after: { kind: "none" },
    };
  }
  if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return selected
    ? [
        {
          type: "card-revealed",
          playerId: effect.playerId,
          cardNumber: selected.cardNumber,
          sourceCardNumber: effect.sourceCardNumber,
          ...(searchRevealIsPublic(effect.sourceCardNumber, db)
            ? {}
            : { visibleTo: effect.playerId }),
        },
      ]
    : [];
}

export function resolveDrawTrash({
  state,
  effect,
  optionId,
  db,
}: EffectContext<"draw-trash">): PublicEvent[] {
  const player = state.players[effect.playerId];
  const handIndex = player.hand.findIndex(
    (card) => card.instanceId === optionId,
  );
  const [card] = player.hand.splice(handIndex, 1);
  if (!card) throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  player.trash.push(card);
  markHandTrashedByEffect(state, effect.playerId);
  const source = db.require(effect.sourceCardNumber);
  const events =
    source.types.includes("Navy") &&
    player.leaderCardNumber === "OP12-040" &&
    !leaderEffectsNegated(state, effect.playerId)
      ? drawCards(state, effect.playerId, 1, effect.sourceCardNumber)
      : [];
  if (effect.trashCount > 1) {
    state.pendingEffect = { ...effect, trashCount: effect.trashCount - 1 };
  } else if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return events;
}

export function resolveBottomDeckCharacter({
  state,
  effect,
  optionId,
}:
  | EffectContext<"bottom-deck-character">
  | EffectContext<"prevent-attack">): PublicEvent[] {
  if (optionId === "skip") {
    if (effect.resumePhase && effect.resumePlayerId) {
      state.phase = effect.resumePhase;
      state.activePlayer = effect.resumePlayerId;
    }
    return [];
  }
  if (!effect.eligibleInstanceIds.includes(optionId)) {
    throw new Error(`INVALID_EFFECT_OPTION: ${optionId}`);
  }
  const ownerId = (["p1", "p2"] as const).find((playerId) =>
    state.players[playerId].board.some((card) => card.instanceId === optionId),
  );
  if (!ownerId) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  const targetPlayer = state.players[ownerId];
  const target = targetPlayer.board.find(
    (card) => card.instanceId === optionId,
  );
  if (!target) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
  if (effect.kind === "bottom-deck-character") {
    targetPlayer.board = targetPlayer.board.filter(
      (card) => card.instanceId !== optionId,
    );
    targetPlayer.restedDon.push(...(target.attachedDon ?? []));
    targetPlayer.deck.push({
      instanceId: target.instanceId,
      cardNumber: target.cardNumber,
    });
  } else {
    target.cannotAttackUntilTurn = effect.expiresAtTurn;
    target.cannotAttackSourceCardNumber = effect.sourceCardNumber;
  }
  const eligibleInstanceIds = effect.eligibleInstanceIds.filter(
    (candidate) => candidate !== optionId,
  );
  if (effect.remaining > 1 && eligibleInstanceIds.length > 0) {
    state.pendingEffect = {
      ...effect,
      eligibleInstanceIds,
      remaining: effect.remaining - 1,
    };
  } else if (effect.resumePhase && effect.resumePlayerId) {
    state.phase = effect.resumePhase;
    state.activePlayer = effect.resumePlayerId;
  }
  return effect.kind === "prevent-attack"
    ? [
        {
          type: "attack-prevented",
          playerId: effect.playerId,
          targetInstanceId: target.instanceId,
          targetCardNumber: target.cardNumber,
          expiresAtTurn: effect.expiresAtTurn,
          sourceCardNumber: effect.sourceCardNumber,
        },
      ]
    : [
        {
          type: "card-moved",
          playerId: ownerId,
          cardInstanceId: target.instanceId,
          cardNumber: target.cardNumber,
          from: "board",
          to: "deck",
          position: "bottom",
          sourceCardNumber: effect.sourceCardNumber,
        },
      ];
}
