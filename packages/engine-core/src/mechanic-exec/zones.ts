import {
  boardCardNames,
  eligibleReplacements,
  replacementCoveredTargets,
  replacementCostEffect,
} from "../replacement-eligibility.js";
import { type CardInstance, forgetOncePerTurnUses } from "../model.js";
import { searchRevealIsPublic } from "../queries.js";
import { knockOut } from "../removal.js";
import {
  charactersArriveRested,
  faceUpLifeBanksToDeck,
  isRemovalImmune,
} from "../static-abilities.js";

import { type MechanicEffect } from "../mechanic-dsl.js";
import { eventPlay, stagePlay } from "../mechanic-conditions.js";

import {
  effectPlayBarredFromHand,
  findCardZone,
  insertCard,
  koProtectorsKey,
  movePosition,
  moveSource,
  orderedZonePositionOf,
  playOntoBoard,
  playSource,
  removeCard,
  resolvePlayer,
  visibilityOf,
  zoneCards,
  type EffectStepHandler,
} from "./helpers.js";

export const zonesHandlers: {
  [K in "play" | "move" | "knock-out"]: EffectStepHandler<K>;
} = {
  play: (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const playerId = resolvePlayer(execution.context, effect.player ?? "self");
    const player = state.players[playerId];
    if (
      (player.cannotPlayCharactersUntilTurn ?? -1) >= state.turn &&
      instanceIds.every((instanceId) => {
        if (stagePlay(state, instanceId, execution.context, db)) return false;
        const located = findCardZone(state, instanceId);
        const card = located
          ? zoneCards(state, located.playerId, located.zone).find(
              (candidate) => candidate.instanceId === instanceId,
            )
          : undefined;
        const cost = card ? (db.require(card.cardNumber).cost ?? 0) : 0;
        return cost >= (player.cannotPlayCharactersMinCost ?? 0);
      })
    ) {
      return null;
    }
    for (const [index, instanceId] of instanceIds.entries()) {
      if (effectPlayBarredFromHand(state, instanceId, db)) continue;
      if (eventPlay(state, instanceId, db)) continue;
      if (stagePlay(state, instanceId, execution.context, db)) {
        const previous = player.stage;
        if (previous) {
          player.trash.push({
            instanceId: previous.instanceId,
            cardNumber: previous.cardNumber,
          });
        }
        // A Trigger's own card sits outside all zones during resolution, so fall back to execution.context.source when !located.
        const located = findCardZone(state, instanceId);
        const card = located
          ? removeCard(state, instanceId).card
          : {
              instanceId: execution.context.source.instanceId,
              cardNumber: execution.context.source.cardNumber,
            };
        forgetOncePerTurnUses(state, card.instanceId);
        player.stage = {
          instanceId: card.instanceId,
          cardNumber: card.cardNumber,
          rested: effect.rested ?? false,
        };
        if (located && located.zone !== "hand") {
          events.push({
            type: "card-moved",
            playerId,
            cardInstanceId: card.instanceId,
            cardNumber: card.cardNumber,
            from: located.zone,
            to: "stage",
            sourceCardNumber: execution.context.source.cardNumber,
          });
        }
        events.push({
          type: "stage-played",
          playerId,
          cardInstanceId: card.instanceId,
          cardNumber: card.cardNumber,
        });
        signals.push({
          kind: "card-played",
          card: { instanceId: card.instanceId, cardNumber: card.cardNumber },
          playerId,
          ...playSource(execution.context, db),
        });
        continue;
      }
      if (player.board.length >= 5) {
        const located = findCardZone(state, instanceId);
        const ownTrigger =
          !located && instanceId === execution.context.source.instanceId;
        if (!located && !ownTrigger) break;
        // Making room stops this step for a choice, so the cards after this one are queued to be played once it is settled.
        const waiting = instanceIds.slice(index + 1);
        if (waiting.length > 0) {
          const binding = `${effect.binding}-after-room`;
          execution.bindings[binding] = waiting;
          execution.queue.unshift({ ...effect, binding });
        }
        return {
          kind: "area-replacement",
          execution,
          playerId,
          card: {
            instanceId,
            cardNumber: located
              ? zoneCards(state, located.playerId, located.zone).find(
                  (card) => card.instanceId === instanceId,
                )!.cardNumber
              : execution.context.source.cardNumber,
          },
          rested: effect.rested ?? false,
          ...(ownTrigger ? { ownTrigger: true as const } : {}),
        };
      }
      const placed = playOntoBoard(
        state,
        playerId,
        instanceId,
        (effect.rested ?? false) || charactersArriveRested(state, playerId, db),
        execution.context,
      );
      events.push(...placed.events);
      signals.push(...placed.signals);
    }
    return null;
  },
  move: (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const destination = effect.to.player;
    const mover = moveSource(state, execution, effect.sourceBinding);
    if (effect.to.zone === "hand") {
      const moverId = execution.context.sourcePlayerId;
      const barred =
        (state.players[moverId].cannotLifeToHandUntilTurn ?? -1) >= state.turn;
      if (
        barred &&
        instanceIds.some((instanceId) =>
          state.players[moverId].life.some(
            (card) => card.instanceId === instanceId,
          ),
        )
      ) {
        return null;
      }
    }
    for (const [index, instanceId] of instanceIds.entries()) {
      if (
        instanceId === execution.context.source.instanceId &&
        findCardZone(state, instanceId) === undefined
      ) {
        const playerId =
          destination === "owner" || destination === "self"
            ? execution.context.sourcePlayerId
            : resolvePlayer(execution.context, destination);
        const card: CardInstance = {
          instanceId,
          cardNumber: execution.context.source.cardNumber,
          ...(effect.faceUp === undefined ? {} : { faceUp: effect.faceUp }),
        };
        insertCard(
          state,
          playerId,
          effect.to.zone,
          card,
          effect.to.position ?? "bottom",
        );
        events.push({
          type: "card-moved",
          playerId,
          cardInstanceId: instanceId,
          cardNumber: card.cardNumber,
          from: "life",
          to: effect.to.zone,
        });
        continue;
      }
      if (!effect.skipReplacements) {
        const boardOwner = (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ),
        );
        const threatened = boardOwner
          ? state.players[boardOwner].board.find(
              (card) => card.instanceId === instanceId,
            )
          : undefined;
        if (
          boardOwner &&
          threatened &&
          isRemovalImmune(
            state,
            boardOwner,
            threatened,
            execution.context.sourcePlayerId,
            execution.context.source.cardNumber,
            db,
            "off-field",
            execution.context.source.instanceId,
          )
        ) {
          continue;
        }
        const excluded = effect.excludeProtectors ?? [];
        const eligible =
          boardOwner && threatened
            ? eligibleReplacements(
                state,
                execution.context.sourcePlayerId,
                boardOwner,
                threatened,
                db,
                "effect",
                "off-field",
              ).filter(
                ({ protector }) => !excluded.includes(protector.instanceId),
              )
            : [];
        if (boardOwner && threatened && eligible.length > 0) {
          const remaining = instanceIds.slice(index + 1);
          const thenRest = (
            effectNow: MechanicEffect,
            restBind: string,
            rest: readonly string[],
            restExcluded?: readonly string[],
          ): MechanicEffect => {
            if (rest.length === 0) return effectNow;
            execution.bindings[restBind] = [...rest];
            return {
              kind: "sequence",
              effects: [
                effectNow,
                {
                  ...effect,
                  binding: restBind,
                  ...(restExcluded === undefined
                    ? {}
                    : { excludeProtectors: restExcluded }),
                },
              ],
            };
          };
          const moveBind = `${effect.binding}-move-${instanceId}`;
          execution.bindings[moveBind] = [instanceId];
          const declinedNames = boardCardNames(
            state,
            boardOwner,
            [
              ...new Set([
                instanceId,
                ...eligible.flatMap(({ protector, entry }) =>
                  replacementCoveredTargets(
                    state,
                    execution.context.sourcePlayerId,
                    boardOwner,
                    { protector, entry },
                    remaining,
                    db,
                    "off-field",
                  ),
                ),
              ]),
            ],
            db,
          );
          return {
            kind: "choice",
            execution,
            chooserPlayerId: boardOwner,
            branches: [
              {
                id: `remove:${instanceId}`,
                label: `Remove ${declinedNames} from the field`,
                effect: thenRest(
                  {
                    ...effect,
                    binding: moveBind,
                    skipReplacements: true,
                  },
                  `${effect.binding}-after-replacement`,
                  remaining,
                  [
                    ...excluded,
                    ...eligible.map(({ protector }) => protector.instanceId),
                  ],
                ),
              },
              ...eligible.map(({ protector, entry }) => {
                const bind = `${effect.binding}-replace-${protector.instanceId}`;
                execution.bindings[bind] = [protector.instanceId];
                const covered = replacementCoveredTargets(
                  state,
                  execution.context.sourcePlayerId,
                  boardOwner,
                  { protector, entry },
                  remaining,
                  db,
                  "off-field",
                );
                // Bandai OP05-001 Q&A 3: when one replacement saves multiple targets, a penalty on "that Character" applies to all covered cards.
                execution.bindings[`${bind}-threatened`] = [
                  instanceId,
                  ...covered,
                ];
                return {
                  id: `replace:${protector.instanceId}`,
                  label: `${entry.label} to save ${boardCardNames(state, boardOwner, [instanceId, ...covered], db)}`,
                  effect: thenRest(
                    replacementCostEffect(
                      { protector, entry },
                      boardOwner === execution.context.sourcePlayerId,
                      bind,
                    ),
                    `${bind}-after-replacement`,
                    remaining.filter((rest) => !covered.includes(rest)),
                  ),
                };
              }),
            ],
          };
        }
      }
      const originPosition = orderedZonePositionOf(state, instanceId);
      const {
        card,
        playerId: ownerId,
        zone: from,
      } = removeCard(state, instanceId);
      const banked =
        from === "life" &&
        effect.to.zone === "hand" &&
        card.faceUp === true &&
        faceUpLifeBanksToDeck(state, ownerId, db);
      const toZone = banked ? "deck" : effect.to.zone;
      const toPosition = banked ? "bottom" : effect.to.position;
      const playerId = banked
        ? ownerId
        : destination === "owner"
          ? ownerId
          : resolvePlayer(execution.context, destination);
      const moved = {
        instanceId: card.instanceId,
        cardNumber: card.cardNumber,
        // Omit faceUp when false so state hashes match setup; life-to-life preserves faceUp when undefined (OP10-116 Q&A 2).
        ...(effect.faceUp === true ||
        (effect.faceUp === undefined &&
          from === "life" &&
          effect.to.zone === "life" &&
          card.faceUp === true)
          ? { faceUp: true }
          : {}),
        ...(toZone === "board"
          ? {
              rested: effect.rested ?? false,
              playedTurn: state.turn,
              attachedDon: [],
              powerModifiers: [],
            }
          : {}),
      };
      insertCard(state, playerId, toZone, moved, toPosition ?? "bottom");
      if (from === "hand" && toZone === "trash") {
        state.handTrashedByEffectOnTurn = {
          ...state.handTrashedByEffectOnTurn,
          [ownerId]: state.turn,
        };
      }
      signals.push({
        kind: "card-moved",
        card: { instanceId: card.instanceId, cardNumber: card.cardNumber },
        ownerId,
        from,
        to: toZone,
        sourceCardNumber: mover.cardNumber,
        sourcePlayerId: mover.playerId,
      });
      events.push({
        type: "card-moved",
        playerId,
        ...visibilityOf(card, from, toZone, playerId, effect.faceUp),
        from,
        to: toZone,
        ...movePosition(from, toZone, toPosition, originPosition),
        ...(effect.faceUp === undefined ? {} : { faceUp: effect.faceUp }),
        sourceCardNumber: mover.cardNumber,
      });
      if (
        from === "deck" &&
        toZone === "hand" &&
        searchRevealIsPublic(execution.context.source.cardNumber, db)
      ) {
        events.push({
          type: "card-revealed" as const,
          playerId,
          cardNumber: card.cardNumber,
          sourceCardNumber: execution.context.source.cardNumber,
        });
      }
    }
    return null;
  },
  "knock-out": (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];
    if (!effect.remainder && !effect.skipReplacements) {
      for (const instanceId of instanceIds) {
        const ownerId = (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ),
        );
        const threatened = ownerId
          ? state.players[ownerId].board.find(
              (card) => card.instanceId === instanceId,
            )
          : undefined;
        execution.bindings[koProtectorsKey(instanceId)] =
          ownerId && threatened
            ? eligibleReplacements(
                state,
                execution.context.sourcePlayerId,
                ownerId,
                threatened,
                db,
              ).map(({ protector }) => protector.instanceId)
            : [];
      }
    }
    const koOrder = (() => {
      if (effect.skipReplacements || instanceIds.length < 2) return instanceIds;
      const offered = instanceIds.filter((instanceId) => {
        const ownerId = (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ),
        );
        const threatened = ownerId
          ? state.players[ownerId].board.find(
              (card) => card.instanceId === instanceId,
            )
          : undefined;
        return (
          ownerId !== undefined &&
          threatened !== undefined &&
          eligibleReplacements(
            state,
            execution.context.sourcePlayerId,
            ownerId,
            threatened,
            db,
          ).length > 0
        );
      });
      return [
        ...offered,
        ...instanceIds.filter((instanceId) => !offered.includes(instanceId)),
      ];
    })();
    for (const [index, instanceId] of koOrder.entries()) {
      const ownerId = (["p1", "p2"] as const).find((candidate) =>
        state.players[candidate].board.some(
          (card) => card.instanceId === instanceId,
        ),
      );
      if (ownerId) {
        const immuneTarget = state.players[ownerId].board.find(
          (card) => card.instanceId === instanceId,
        );
        if (
          immuneTarget &&
          isRemovalImmune(
            state,
            ownerId,
            immuneTarget,
            execution.context.sourcePlayerId,
            execution.context.source.cardNumber,
            db,
            "ko",
            execution.context.source.instanceId,
          )
        ) {
          continue;
        }
        const threatened = state.players[ownerId].board.find(
          (card) => card.instanceId === instanceId,
        );
        const protectorsBefore =
          execution.bindings[koProtectorsKey(instanceId)];
        const excluded = effect.excludeProtectors ?? [];
        const eligible =
          effect.skipReplacements || !threatened
            ? []
            : eligibleReplacements(
                state,
                execution.context.sourcePlayerId,
                ownerId,
                threatened,
                db,
              ).filter(
                ({ protector }) =>
                  (protectorsBefore === undefined ||
                    protectorsBefore.includes(protector.instanceId)) &&
                  !excluded.includes(protector.instanceId),
              );
        if (eligible.length > 0 && threatened) {
          const remaining = koOrder.slice(index + 1);
          const thenRest = (
            effectNow: MechanicEffect,
            restBind: string,
            rest: readonly string[],
            restExcluded?: readonly string[],
          ): MechanicEffect => {
            if (rest.length === 0) return effectNow;
            execution.bindings[restBind] = [...rest];
            return {
              kind: "sequence",
              effects: [
                effectNow,
                {
                  kind: "knock-out",
                  binding: restBind,
                  remainder: true,
                  ...(restExcluded === undefined
                    ? {}
                    : { excludeProtectors: restExcluded }),
                },
              ],
            };
          };
          const koBind = `${effect.binding}-ko-${instanceId}`;
          execution.bindings[koBind] = [instanceId];
          const declinedNames = boardCardNames(
            state,
            ownerId,
            [
              ...new Set([
                instanceId,
                ...eligible.flatMap(({ protector, entry }) =>
                  replacementCoveredTargets(
                    state,
                    execution.context.sourcePlayerId,
                    ownerId,
                    { protector, entry },
                    remaining,
                    db,
                    "ko",
                  ),
                ),
              ]),
            ],
            db,
          );
          const prevented = eligible.some(({ entry }) => entry.mandatory);
          return {
            kind: "choice",
            execution,
            chooserPlayerId: ownerId,
            branches: [
              ...(prevented
                ? []
                : [
                    {
                      id: `ko:${instanceId}`,
                      label: `K.O. ${declinedNames}`,
                      effect: thenRest(
                        {
                          kind: "knock-out",
                          binding: koBind,
                          skipReplacements: true,
                        },
                        `${effect.binding}-after-replacement`,
                        remaining,
                        [
                          ...excluded,
                          ...eligible.map(
                            ({ protector }) => protector.instanceId,
                          ),
                        ],
                      ),
                    },
                  ]),
              ...eligible.map(({ protector, entry }) => {
                const bind = `${effect.binding}-replace-${protector.instanceId}`;
                execution.bindings[bind] = [protector.instanceId];
                const covered = replacementCoveredTargets(
                  state,
                  execution.context.sourcePlayerId,
                  ownerId,
                  { protector, entry },
                  remaining,
                  db,
                  "ko",
                );
                // OP05-001 Q&A 3: bind all targets spared by this replacement so an "instead" penalty applies to each of them.
                execution.bindings[`${bind}-threatened`] = [
                  instanceId,
                  ...covered,
                ];
                return {
                  id: `replace:${protector.instanceId}`,
                  label: `${entry.label} to save ${boardCardNames(state, ownerId, [instanceId, ...covered], db)}`,
                  effect: thenRest(
                    replacementCostEffect(
                      { protector, entry },
                      ownerId === execution.context.sourcePlayerId,
                      bind,
                    ),
                    `${bind}-after-replacement`,
                    remaining.filter((rest) => !covered.includes(rest)),
                  ),
                };
              }),
            ],
          };
        }
        const removed = knockOut(
          state,
          ownerId,
          instanceId,
          execution.context.source.cardNumber,
        );
        if (!removed) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
        signals.push({
          kind: "card-moved",
          card: removed.card,
          ownerId,
          from: "board",
          to: "trash",
          ko: true,
          sourceCardNumber: execution.context.source.cardNumber,
          sourcePlayerId: execution.context.sourcePlayerId,
        });
        events.push(...removed.events);
        continue;
      }
      const stageOwnerId = (["p1", "p2"] as const).find(
        (candidate) =>
          state.players[candidate].stage?.instanceId === instanceId,
      );
      if (!stageOwnerId) {
        if (effect.remainder) continue;
        throw new Error(`INVALID_KO_SOURCE_ZONE: ${instanceId}`);
      }
      const stage = state.players[stageOwnerId].stage;
      if (!stage) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      state.players[stageOwnerId].stage = null;
      state.players[stageOwnerId].trash.push({
        instanceId: stage.instanceId,
        cardNumber: stage.cardNumber,
      });
      signals.push({
        kind: "card-moved",
        card: { instanceId: stage.instanceId, cardNumber: stage.cardNumber },
        ownerId: stageOwnerId,
        from: "board",
        to: "trash",
        ko: true,
      });
      // Protocol invariant: Stage K.O. intentionally emits character-ko rather than adding a separate event type.
      events.push({
        type: "character-ko",
        playerId: stageOwnerId,
        cardInstanceId: stage.instanceId,
        cardNumber: stage.cardNumber,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
};
