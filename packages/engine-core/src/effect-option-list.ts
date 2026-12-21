import {
  cards as defaultCardDatabase,
  clauseParts,
  clauseText,
  type CardDatabase,
} from "@one-piece-sim/cards";
import { PlayerId } from "@one-piece-sim/protocol";
import {
  onceKeyOf,
  isClauseOpeningOptional,
  optionalClauseMarker,
} from "./card-mechanics.js";
import { parseGiftOption } from "./mechanic-choices.js";
import {
  describeMoveDestination,
  getMechanicChoiceOptions,
  parseOrderOption,
  parseOrderSplit,
  type MechanicEffect,
  type MechanicInvocation,
} from "./mechanics.js";
import { type CardInstance, type GameState } from "./model.js";
import { orderSummary } from "./offered-action.js";
import { damageReplacementOption } from "./damage-replacement.js";
import { isRemovalImmune } from "./static-abilities.js";
import {
  activeDonOwner,
  DON_POOL_ACTIVE,
  DON_POOL_RESTED,
  donPoolSize,
  donReturnPools,
} from "./don.js";

function optionalEffectSummary(
  cardNumber: string,
  optional: MechanicEffect | undefined,
  db: CardDatabase,
): string {
  const card = `${db.require(cardNumber).name} [${cardNumber}]`;
  if (onceKeyOf(optional) !== undefined)
    return `Apply ${card}'s optional effect`;
  const marker = optionalClauseMarker(cardNumber);
  if (optional && !isClauseOpeningOptional(cardNumber, optional)) {
    const clause = marker === undefined ? card : `${card} ${marker}`;
    return `Continue ${clause}: ${describeOptionalStep(optional) ?? "apply the next step"}`;
  }
  if (marker === undefined) return `Apply ${card}'s optional effect`;
  const clause = clauseText(cardNumber, marker);
  if (clause) return `Activate ${card}: ${clause}`;
  const cost = clauseParts(cardNumber, marker)?.cost;
  return cost
    ? `Activate ${card} ${marker}: ${cost}`
    : `Activate ${card} ${marker}`;
}

function describeOptionalStep(effect: MechanicEffect): string | undefined {
  if (effect.kind !== "select" || effect.count !== 1) return undefined;
  const { selector, effect: inner } = effect;
  if (inner.kind !== "move" || inner.binding !== effect.bind) return undefined;
  const filtered = Object.keys(selector).some(
    (key) => key !== "player" && key !== "zone" && key !== "position",
  );
  if (
    filtered ||
    (selector.zone !== "deck" && selector.zone !== "life") ||
    (selector.position !== "top" && selector.position !== "bottom") ||
    (selector.player !== "self" && selector.player !== "opponent")
  ) {
    return undefined;
  }
  const whose = selector.player === "self" ? "your" : "their";
  const pile = selector.zone === "life" ? "Life cards" : "deck";
  const taken = `the ${selector.position} card of ${whose} ${pile}`;
  return inner.to.zone === "trash"
    ? `trash ${taken}`
    : `add ${taken} to ${describeMoveDestination(inner.to)}`;
}

function findCardByInstanceId(
  state: GameState,
  instanceId: string,
): CardInstance | null {
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    if (instanceId === `${playerId}-leader`) {
      return { instanceId, cardNumber: player.leaderCardNumber };
    }
    const zones: readonly (CardInstance | null)[] = [
      ...player.deck,
      ...player.hand,
      ...player.life.filter((card) => card.faceUp === true),
      ...player.board,
      player.stage,
      ...player.trash,
    ];
    const found = zones.find((card) => card?.instanceId === instanceId);
    if (found) return found;
  }
  return null;
}

function reactionSourceName(
  reactions: readonly MechanicInvocation[],
  optionId: string,
  db: CardDatabase,
): string {
  const instanceId = optionId.slice("reaction:".length);
  const source = reactions.find(
    (reaction) => reaction.context.source.instanceId === instanceId,
  )?.context.source;
  if (!source) throw new Error(`MISSING_EFFECT_TARGET: ${instanceId}`);
  return `${db.require(source.cardNumber).name} [${source.cardNumber}]`;
}

export function hiddenPickPosition(
  state: GameState,
  instanceId: string,
):
  | { owner: PlayerId; zone: "deck" | "life"; position?: "top" | "bottom" }
  | undefined {
  const pending = state.pendingEffect;
  const blindDeck =
    pending?.kind === "mechanic-choice" &&
    pending.choice.kind === "cards" &&
    pending.choice.selector.position !== undefined &&
    [pending.choice.selector.zone].flat().includes("deck");
  for (const owner of ["p1", "p2"] as const) {
    const player = state.players[owner];
    for (const [zone, cards] of [
      ["deck", blindDeck ? player.deck : []],
      ["life", player.life.filter((card) => card.faceUp !== true)],
    ] as const) {
      if (!cards.some((card) => card.instanceId === instanceId)) continue;
      const all = zone === "deck" ? player.deck : player.life;
      const position =
        all[0]?.instanceId === instanceId
          ? "top"
          : all.at(-1)?.instanceId === instanceId
            ? "bottom"
            : undefined;
      return { owner, zone, ...(position ? { position } : {}) };
    }
  }
  return undefined;
}

function describeCardOption(
  state: GameState,
  instanceId: string,
  db: CardDatabase,
): string {
  const hidden = hiddenPickPosition(state, instanceId);
  if (hidden) {
    const whose =
      hidden.owner === state.pendingEffect?.playerId
        ? "your"
        : "your opponent's";
    if (hidden.zone === "deck") {
      return `the ${hidden.position ?? "top"} card of ${whose} deck`;
    }
    return hidden.position
      ? `${whose} ${hidden.position} Life card`
      : `one of ${whose} face-down Life cards`;
  }
  const visible = findCardByInstanceId(state, instanceId);
  if (visible) return db.require(visible.cardNumber).name;
  const donOwner = activeDonOwner(state, instanceId);
  if (donOwner) return `1 active DON!! of ${donOwner}`;
  throw new Error(`MISSING_EFFECT_TARGET: ${instanceId}`);
}

function rawInstanceId(optionId: string): string {
  return optionId.split(":").at(-1) ?? optionId;
}

interface EffectOption {
  optionId: string;
  summary: string;
  optionCardNumber?: string;
}

export function getEffectOptions(
  state: GameState,
  db: CardDatabase = defaultCardDatabase,
): EffectOption[] {
  return computeEffectOptions(state, db).map((option) => {
    const instanceId = rawInstanceId(option.optionId);
    const optionCardNumber =
      option.optionCardNumber ??
      (hiddenPickPosition(state, instanceId)
        ? undefined
        : findCardByInstanceId(state, instanceId)?.cardNumber);
    return { ...option, ...(optionCardNumber ? { optionCardNumber } : {}) };
  });
}

function computeEffectOptions(
  state: GameState,
  db: CardDatabase = defaultCardDatabase,
): EffectOption[] {
  const effect = state.pendingEffect;
  if (!effect) return [];
  if (effect.kind === "return-don") {
    const remaining = effect.origins.length;
    const ordinal = remaining > 1 ? ` (${remaining} left)` : "";
    return donReturnPools(
      state,
      effect.playerId,
      effect.origins,
      effect.onFieldAtPayment,
    ).map((pool) => {
      const held = donPoolSize(
        state,
        effect.playerId,
        pool,
        effect.onFieldAtPayment,
      );
      const available =
        held + effect.origins.filter((origin) => origin === pool).length;
      if (pool === DON_POOL_ACTIVE || pool === DON_POOL_RESTED) {
        const posture = pool === DON_POOL_ACTIVE ? "an active" : "a rested";
        return {
          optionId: `return-don:${pool}`,
          summary: `Return ${posture} DON!! (${available} there)${ordinal}`,
        };
      }
      return {
        optionId: `return-don:${pool}`,
        summary: `Return a DON!! given to ${describeCardOption(state, pool, db)} (${available} given)${ordinal}`,
      };
    });
  }
  if (effect.kind === "character-area-replacement") {
    return effect.eligibleInstanceIds.map((optionId) => ({
      optionId,
      summary: `Trash ${describeCardOption(state, optionId, db)} to make room for ${db.require(effect.card.cardNumber).name}`,
    }));
  }
  if (effect.kind === "p105-life-cost") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Add ${describeCardOption(state, optionId, db)} to hand`,
      })),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "st35-attack-cost") {
    return [
      ...(state.players[effect.playerId].deck.length >= 2
        ? [
            {
              optionId: "apply",
              summary: "Trash 2 cards from the top of your deck",
            },
          ]
        : []),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "reduce-cost") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Reduce ${describeCardOption(state, optionId, db)}'s cost`,
      })),
      { optionId: "skip", summary: "Choose no Character" },
    ];
  }

  if (
    effect.kind === "mechanic-choice" &&
    effect.choice.kind === "order-to-bottom"
  ) {
    const choice = effect.choice;
    const { instanceIds } = choice;
    return getMechanicChoiceOptions(state, choice, db).map((optionId) => {
      const order = parseOrderOption(optionId, instanceIds.length) ?? [];
      const names = order.map((index) =>
        describeCardOption(state, instanceIds[index]!, db),
      );
      if (!choice.alternate) {
        const destination =
          choice.to.zone === "deck" && choice.to.position === "bottom"
            ? undefined
            : describeMoveDestination(choice.to);
        return {
          optionId,
          summary: orderSummary(
            names,
            destination === undefined ? undefined : { primary: destination },
          ),
        };
      }
      return {
        optionId,
        summary: orderSummary(names, {
          primary: describeMoveDestination(choice.to),
          alternate: describeMoveDestination(choice.alternate),
          atPrimary: parseOrderSplit(optionId, names.length) ?? names.length,
        }),
      };
    });
  }
  if (
    effect.kind === "mechanic-choice" &&
    effect.choice.kind === "blind-hand-pick"
  ) {
    const { instanceIds, targetPlayerId } = effect.choice;
    const whose =
      targetPlayerId === effect.playerId ? "your" : "your opponent's";
    return getMechanicChoiceOptions(state, effect.choice, db).map(
      (optionId, index) => ({
        optionId,
        summary: `Choose face-down card ${index + 1} of ${instanceIds.length} from ${whose} hand`,
      }),
    );
  }
  if (effect.kind === "mechanic-choice") {
    const choice = effect.choice;
    return getMechanicChoiceOptions(state, choice, db).map((optionId) => ({
      optionId,
      summary:
        choice.kind === "choice"
          ? (choice.branches.find((branch) => branch.id === optionId)?.label ??
            optionId)
          : choice.kind === "area-replacement"
            ? `Trash ${describeCardOption(state, optionId, db)} to make room for ${
                db.require(choice.card.cardNumber).name
              }`
            : choice.kind === "rest-opponent-cards"
              ? optionId === "skip"
                ? "Rest no more cards"
                : optionId === "don"
                  ? "Rest 1 opponent DON!!"
                  : `Rest ${describeCardOption(state, optionId, db)}`
              : choice.kind === "return-don-choice"
                ? `Return ${optionId.slice("return:".length)} DON!! to your DON!! deck`
                : choice.kind === "order-reactions"
                  ? `Resolve ${reactionSourceName(choice.reactions, optionId, db)}'s effect first`
                  : choice.kind === "give-rested-don"
                    ? optionId === "skip"
                      ? "Give no DON!!"
                      : (() => {
                          const gift = parseGiftOption(state, choice, optionId);
                          return `Give ${String(gift?.count ?? 1)} ${choice.from === "active" ? "active" : "rested"} DON!! to ${describeCardOption(state, gift?.recipient ?? optionId, db)}`;
                        })()
                    : optionId === "apply"
                      ? optionalEffectSummary(
                          effect.sourceCardNumber,
                          choice.kind === "optional"
                            ? choice.effect
                            : undefined,
                          db,
                        )
                      : optionId === "skip" &&
                          choice.kind === "optional" &&
                          onceKeyOf(choice.effect) === undefined &&
                          !isClauseOpeningOptional(
                            effect.sourceCardNumber,
                            choice.effect,
                          )
                        ? `Skip this step of ${db.require(effect.sourceCardNumber).name} [${effect.sourceCardNumber}]'s effect`
                        : optionId === "skip"
                          ? `Don't apply ${db.require(effect.sourceCardNumber).name} [${effect.sourceCardNumber}]'s effect`
                          : optionId === "done"
                            ? "Choose no more cards"
                            : `Choose ${describeCardOption(state, optionId, db)}`,
    }));
  }
  if (effect.kind === "add-top-deck-to-life") {
    return [
      { optionId: "apply", summary: "Add the top deck card to Life" },
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "search-top-five") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = effect.revealed.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_SEARCH_CARD: ${optionId}`);
        return {
          optionId: `search-select:${optionId}`,
          optionCardNumber: card.cardNumber,
          summary: `Add ${db.require(card.cardNumber).name} to hand`,
        };
      }),
      { optionId: "search-select:skip", summary: "Add no card" },
    ];
  }
  if (effect.kind === "free-play") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = state.players[effect.playerId].hand.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
        return {
          optionId,
          summary: `Play ${db.require(card.cardNumber).name} for free`,
        };
      }),
      { optionId: "skip", summary: "Play no card" },
    ];
  }
  if (effect.kind === "navy-discard") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = state.players[effect.playerId].hand.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
        return {
          optionId,
          summary: `Trash ${db.require(card.cardNumber).name}`,
        };
      }),
      ...(effect.optional
        ? [{ optionId: "skip", summary: "Skip card effect" }]
        : []),
    ];
  }
  if (effect.kind === "hand-trash-replacement") {
    return effect.eligibleInstanceIds.map((optionId) => {
      const card = state.players[effect.playerId].hand.find(
        (candidate) => candidate.instanceId === optionId,
      );
      if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
      return {
        optionId,
        summary: `Trash ${db.require(card.cardNumber).name}`,
      };
    });
  }
  if (
    effect.kind === "bottom-deck-character" ||
    effect.kind === "prevent-attack"
  ) {
    return [
      ...effect.eligibleInstanceIds
        .filter((optionId) => {
          if (effect.kind !== "bottom-deck-character") return true;
          const target = state.players[effect.targetPlayerId].board.find(
            (card) => card.instanceId === optionId,
          );
          return (
            !target ||
            !isRemovalImmune(
              state,
              effect.targetPlayerId,
              target,
              effect.playerId,
              undefined,
              db,
              "off-field",
            )
          );
        })
        .map((optionId) => ({
          optionId,
          summary:
            effect.kind === "bottom-deck-character"
              ? `Place ${describeCardOption(state, optionId, db)} at the bottom of its owner's deck`
              : `Prevent ${describeCardOption(state, optionId, db)} from attacking`,
        })),
      { optionId: "skip", summary: "Choose no more Characters" },
    ];
  }
  if (effect.kind === "damage-replacement") {
    return [
      ...effect.protectorInstanceIds.map((instanceId) => ({
        optionId: damageReplacementOption(instanceId),
        summary: `Trash ${describeCardOption(state, instanceId, db)} instead of taking the damage`,
      })),
      { optionId: "skip", summary: "Take the damage" },
    ];
  }
  if (effect.kind === "battle-ko-replacement") {
    return [
      ...(effect.lifeProtection === false
        ? []
        : [
            {
              optionId: "apply",
              summary:
                "Add the top Life card to your hand instead of losing this Character",
            },
          ]),
      ...(effect.mechanicOptions ?? []),
      { optionId: "skip", summary: "Let the Character be K.O.'d" },
    ];
  }
  if (effect.kind === "opponent-discard") {
    return effect.eligibleInstanceIds.map((optionId) => {
      const card = state.players[effect.playerId].hand.find(
        (candidate) => candidate.instanceId === optionId,
      );
      if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
      return {
        optionId,
        summary: `Trash ${db.require(card.cardNumber).name}`,
      };
    });
  }
  if (effect.kind === "navy-search") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = effect.revealed.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_SEARCH_CARD: ${optionId}`);
        return {
          optionId,
          optionCardNumber: card.cardNumber,
          summary: `Add ${db.require(card.cardNumber).name} to hand`,
        };
      }),
      { optionId: "skip", summary: "Choose no more cards" },
    ];
  }
  if (effect.kind === "free-play-rested") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = state.players[effect.playerId].hand.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
        return {
          optionId,
          summary: `Play ${db.require(card.cardNumber).name} rested`,
        };
      }),
      { optionId: "skip", summary: "Play no card" },
    ];
  }
  if (
    effect.kind === "discard-for-life" ||
    effect.kind === "discard-supernova-draw-two"
  ) {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = state.players[effect.playerId].hand.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
        return {
          optionId,
          summary: `Trash ${db.require(card.cardNumber).name}`,
        };
      }),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "bege-life-swap") {
    if (effect.stage === "take-life") {
      return [
        { optionId: "top", summary: "Take the top Life card" },
        ...(state.players[effect.playerId].life.length > 1
          ? [{ optionId: "bottom", summary: "Take the bottom Life card" }]
          : []),
        { optionId: "skip", summary: "Skip card effect" },
      ];
    }
    return [
      ...effect.eligibleInstanceIds.map((optionId) => {
        const card = state.players[effect.playerId].hand.find(
          (candidate) => candidate.instanceId === optionId,
        );
        if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
        return {
          optionId,
          summary: `Place ${db.require(card.cardNumber).name} on Life face-up`,
        };
      }),
      { optionId: "skip", summary: "Place no card" },
    ];
  }
  if (effect.kind === "move-character-to-life") {
    return [
      ...effect.eligibleInstanceIds
        .filter((optionId) => {
          const target = state.players[effect.targetPlayerId].board.find(
            (card) => card.instanceId === optionId,
          );
          return (
            !target ||
            !isRemovalImmune(
              state,
              effect.targetPlayerId,
              target,
              effect.playerId,
              undefined,
              db,
              "off-field",
            )
          );
        })
        .flatMap((optionId) => [
          {
            optionId: `top:${optionId}`,
            summary: `Move ${describeCardOption(state, optionId, db)} to the top of Life face-up`,
          },
          {
            optionId: `bottom:${optionId}`,
            summary: `Move ${describeCardOption(state, optionId, db)} to the bottom of Life face-up`,
          },
        ]),
      { optionId: "skip", summary: "Move no Character" },
    ];
  }
  if (effect.kind === "trash-opponent-life") {
    return [
      { optionId: "apply", summary: "Trash the top Life card" },
      { optionId: "skip", summary: "Trash no Life card" },
    ];
  }
  if (effect.kind === "kid-leader-end-turn") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Set ${describeCardOption(state, optionId, db)} active and give it Blocker`,
      })),
      { optionId: "skip", summary: "Skip Leader effect" },
    ];
  }
  if (effect.kind === "borsalino-end-turn") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `DON!! −2: set ${describeCardOption(state, optionId, db)} active and give it Blocker`,
      })),
      { optionId: "skip", summary: "Skip Borsalino effect" },
    ];
  }
  if (effect.kind === "reduce-power") {
    const amount = effect.applyAllAtOnce
      ? effect.amount * effect.remaining
      : effect.amount;
    return [
      ...state.players[effect.targetPlayerId].board.map((card) => ({
        optionId: card.instanceId,
        summary: `Give ${db.require(card.cardNumber).name} ${amount} power`,
      })),
      { optionId: "skip", summary: "Stop reducing power" },
    ];
  }
  if (effect.kind === "give-rested-don") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Give rested DON!! to ${optionId.endsWith("-leader") ? "Leader" : db.require(state.players[effect.playerId].board.find((card) => card.instanceId === optionId)!.cardNumber).name}`,
      })),
      { optionId: "skip", summary: "Give no DON!!" },
    ];
  }
  if (effect.kind === "bad-manners-counter") {
    const seenCardNumbers = new Set<string>();
    const discards = effect.eligibleInstanceIds.flatMap((optionId) => {
      const card = state.players[effect.playerId].hand.find(
        (candidate) => candidate.instanceId === optionId,
      );
      if (!card) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
      if (seenCardNumbers.has(card.cardNumber)) return [];
      seenCardNumbers.add(card.cardNumber);
      const definition = db.require(card.cardNumber);
      return [
        {
          optionId,
          summary: `Trash ${definition.name} [${definition.cardNumber}]`,
        },
      ];
    });
    return [
      ...discards,
      { optionId: "skip", summary: "Trash nothing: no card gains +3000" },
    ];
  }
  if (effect.kind === "draw-trash") {
    return state.players[effect.playerId].hand.map((card) => ({
      optionId: card.instanceId,
      summary: `Trash ${db.require(card.cardNumber).name}`,
    }));
  }
  if (effect.kind === "kinemon-cost") {
    const player = state.players[effect.playerId];
    return [
      ...(!player.leaderRested
        ? [{ optionId: "leader", summary: "Rest your Leader" }]
        : []),
      ...(player.activeDon.length > 0
        ? [{ optionId: "don", summary: "Rest 1 DON!!" }]
        : []),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "prevent-rest") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Prevent ${describeCardOption(state, optionId, db)} from being rested`,
      })),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "st34-discard") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Trash ${db.require(state.players[effect.playerId].hand.find((card) => card.instanceId === optionId)!.cardNumber).name}`,
      })),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "st34-guess-cost") {
    return Array.from({ length: 11 }, (_, cost) => ({
      optionId: `cost:${cost}`,
      summary: `Choose cost ${cost}`,
    }));
  }
  if (effect.kind === "set-base-power-zero") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Set ${describeCardOption(state, optionId, db)}'s base power to 0`,
      })),
      { optionId: "skip", summary: "Choose no Character" },
    ];
  }
  if (effect.kind === "st34-don-minus-ko") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Return 1 DON!! and K.O. ${describeCardOption(state, optionId, db)}`,
      })),
      ...(effect.eligibleInstanceIds.length === 0
        ? [
            {
              optionId: "apply",
              summary: "Return 1 DON!! and K.O. no Character",
            },
          ]
        : []),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "katakuri-leader") {
    return [
      { optionId: "apply", summary: "Return 1 DON!! and gain +1000 power" },
      { optionId: "skip", summary: "Skip Leader effect" },
    ];
  }
  if (effect.kind === "nami-leader") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Trash ${describeCardOption(state, optionId, db)} to give this Leader +2000 power`,
      })),
      { optionId: "skip", summary: "Skip Leader effect" },
    ];
  }
  if (effect.kind === "st34-power-boost") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Give ${describeCardOption(state, optionId, db)} +2000 power`,
      })),
      { optionId: "skip", summary: "Choose no Katakuri" },
    ];
  }
  if (effect.kind === "return-own-for-free-play") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Return ${db.require(state.players[effect.playerId].board.find((card) => card.instanceId === optionId)!.cardNumber).name} to hand`,
      })),
      { optionId: "skip", summary: "Skip card effect" },
    ];
  }
  if (effect.kind === "grant-prisoner-blocker") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Give ${describeCardOption(state, optionId, db)} Blocker for this turn`,
      })),
      { optionId: "skip", summary: "Give no card Blocker" },
    ];
  }
  if (effect.kind === "replacement-choice") {
    if (effect.options.some((option) => option.mandatory)) {
      return effect.options.map(({ optionId, summary }) => ({
        optionId,
        summary,
      }));
    }
    return [
      ...effect.options,
      {
        optionId: "skip",
        summary: `Allow ${
          db.require(
            state.players[effect.playerId].board.find(
              (card) => card.instanceId === effect.targetInstanceId,
            )?.cardNumber ?? effect.sourceCardNumber,
          ).name
        } to be K.O.'d`,
      },
    ];
  }
  if (effect.kind === "slave-arrow-cost" && effect.step === "target") {
    const player = state.players[effect.playerId];
    const attacked = state.activeAttack?.targetInstanceId;
    return effect.eligibleInstanceIds.map((optionId) => {
      const name =
        optionId === `${effect.playerId}-leader`
          ? "your Leader"
          : db.require(
              player.board.find((card) => card.instanceId === optionId)!
                .cardNumber,
            ).name;
      const aside =
        optionId === attacked ? "" : ", which is not the card being attacked";
      return {
        optionId,
        summary: `+${effect.power} power on ${name} during this battle${aside}`,
      };
    });
  }
  if (effect.kind === "slave-arrow-cost") {
    return [
      ...effect.eligibleInstanceIds.map((optionId) => ({
        optionId,
        summary: `Return ${db.require(state.players[effect.playerId].board.find((card) => card.instanceId === optionId)!.cardNumber).name} to hand for +${effect.power} power`,
      })),
      { optionId: "skip", summary: "Pay no cost, so Slave Arrow adds nothing" },
    ];
  }
  const targetPlayer = state.players[effect.targetPlayerId];
  return [
    ...effect.eligibleInstanceIds.flatMap((optionId) => {
      const target = targetPlayer.board.find(
        (card) => card.instanceId === optionId,
      );
      if (!target) throw new Error(`MISSING_EFFECT_TARGET: ${optionId}`);
      if (
        effect.kind === "ko-character" &&
        isRemovalImmune(state, effect.targetPlayerId, target, effect.playerId)
      ) {
        return [];
      }
      return [
        {
          optionId,
          summary:
            effect.kind === "ko-character"
              ? `K.O. ${db.require(target.cardNumber).name}`
              : `Rest ${db.require(target.cardNumber).name}`,
        },
      ];
    }),
    { optionId: "skip", summary: "Skip card effect" },
  ];
}
