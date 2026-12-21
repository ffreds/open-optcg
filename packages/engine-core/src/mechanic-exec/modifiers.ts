import { type PlayerId } from "@one-piece-sim/protocol";
import { flipLife } from "../life.js";

import { type BoardCard, retargetAttack } from "../model.js";
import { currentPower, donPowerApplies, effectiveCost } from "../queries.js";

import { isRestImmune, negateEffects } from "../static-abilities.js";
import { activeDonOwner } from "../don.js";

import { battleParticipant, battleTargetMatches } from "../mechanic-dsl.js";
import {
  addBasePowerSetter,
  baseCardPower,
  givenDonOfBinding,
  printedCostOfBinding,
  selectCards,
  setBaseCardPower,
} from "../mechanic-conditions.js";

import {
  flatten,
  ownTurnExpiry,
  resolvePlayer,
  type EffectStepHandler,
} from "./helpers.js";

export const modifiersHandlers: {
  [
    K in
      | "rest-opponent-cards"
      | "restrict-player"
      | "battle-power"
      | "copy-power"
      | "set-base-power"
      | "bind-battle-target"
      | "swap-base-power"
      | "disable-blockers"
      | "set-leader-base-power"
      | "restrict"
      | "rest"
      | "grant-attack-active"
      | "grant-keyword"
      | "redirect-attack"
      | "grant-attribute"
      | "negate"
      | "modify-power"
      | "modify-cost"
      | "update"
  ]: EffectStepHandler<K>;
} = {
  "rest-opponent-cards": (effect, ctx) => {
    const { state, execution, db } = ctx;

    const targetPlayerId = resolvePlayer(execution.context, effect.player);
    const target = state.players[targetPlayerId];
    const eligible = effect.match
      ? new Set(
          selectCards(
            state,
            execution.context,
            { ...effect.match, player: effect.player, zone: "board" },
            execution.bindings,
            db,
          ).map((card) => card.instanceId),
        )
      : undefined;
    const eligibleInstanceIds = (effect.donOnly === true ? [] : target.board)
      .filter(
        (card) =>
          !card.rested &&
          (card.cannotRestUntilTurn ?? -1) < state.turn &&
          !isRestImmune(state, targetPlayerId, card, db) &&
          (effect.maxCost === undefined ||
            effectiveCost(state, targetPlayerId, card, db) <= effect.maxCost) &&
          (eligible === undefined || eligible.has(card.instanceId)),
      )
      .map((card) => card.instanceId);
    if (eligibleInstanceIds.length === 0 && target.activeDon.length === 0) {
      return null;
    }
    return {
      kind: "rest-opponent-cards",
      execution,
      targetPlayerId,
      eligibleInstanceIds,
      remaining: effect.count,
    };

    return null;
  },
  "restrict-player": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const targetPlayerId = resolvePlayer(execution.context, effect.player);
    const target = state.players[targetPlayerId];
    const until = state.turn + effect.expiresAfterTurns;
    if (effect.restriction === "cannot-activate-don-by-character") {
      target.cannotActivateDonByCharacterUntilTurn = until;
    } else if (effect.restriction === "leader-cannot-attack-characters") {
      target.leaderCannotAttackCharactersUntilTurn = until;
      if (effect.maxBaseCost === undefined) {
        delete target.leaderCannotAttackCharactersMaxBaseCost;
      } else {
        target.leaderCannotAttackCharactersMaxBaseCost = effect.maxBaseCost;
      }
    } else if (effect.restriction === "cannot-attack-leaders") {
      target.cannotAttackLeadersUntilTurn = until;
    } else if (effect.restriction === "cannot-life-to-hand") {
      target.cannotLifeToHandUntilTurn = until;
    } else if (effect.restriction === "cannot-draw-by-effect") {
      target.cannotDrawByEffectUntilTurn = until;
    } else if (effect.restriction === "cannot-play-from-hand") {
      target.cannotPlayFromHandUntilTurn = until;
    } else if (effect.restriction === "on-play-negated") {
      target.onPlayNegatedUntilTurn = until;
    } else {
      target.cannotPlayCharactersUntilTurn = until;
      if (effect.minBaseCost !== undefined) {
        target.cannotPlayCharactersMinCost = effect.minBaseCost;
      } else {
        delete target.cannotPlayCharactersMinCost;
      }
    }
    // triggerProgramCanAct dry-runs Triggers and requires an emitted event to offer a restriction-only Trigger.
    events.push({
      type: "player-restricted",
      playerId: targetPlayerId,
      restriction: effect.restriction,
      untilTurn: until,
      ...(effect.minBaseCost === undefined
        ? {}
        : { minBaseCost: effect.minBaseCost }),
      ...(effect.maxBaseCost === undefined
        ? {}
        : { maxBaseCost: effect.maxBaseCost }),
      sourceCardNumber: execution.context.source.cardNumber,
    });
    return null;
  },
  "battle-power": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const attack = state.activeAttack;
    const playerId = resolvePlayer(execution.context, effect.player);
    const participant = battleParticipant(state, playerId);
    if (
      !attack ||
      !participant ||
      !battleTargetMatches(effect.target, participant)
    ) {
      return null;
    }
    const amount =
      effect.perCard === undefined
        ? effect.amount
        : effect.amount * (execution.bindings[effect.perCard]?.length ?? 0);
    if (amount === 0) return null;
    if (playerId === attack.attackerPlayerId) {
      attack.battleAttackBonus += amount;
    } else {
      attack.counterPower += amount;
    }
    events.push({
      type: "power-changed",
      playerId,
      targetInstanceId: participant.instanceId,
      amount,
      expiresAtTurn: state.turn,
      sourceCardNumber: execution.context.source.cardNumber,
      sourceInstanceId: execution.context.source.instanceId,
    });
    return null;
  },
  "copy-power": (effect, ctx) => {
    const { state, execution, db } = ctx;

    const sourceId = (execution.bindings[effect.from] ?? [])[0];
    if (sourceId === undefined) return null;
    const sourceLeaderPlayerId = (["p1", "p2"] as const).find(
      (candidate) => sourceId === `${candidate}-leader`,
    );
    const sourceOwner =
      sourceLeaderPlayerId ??
      (["p1", "p2"] as const).find((candidate) =>
        state.players[candidate].board.some(
          (card) => card.instanceId === sourceId,
        ),
      );
    if (!sourceOwner) return null;
    // CR 6-5-5-2 and 6-2-3: attached DON!! stays until Refresh but only grants +1000 on owner's turn, so pass donPowerApplies.
    const copied = effect.base
      ? (baseCardPower(state, sourceId, db) ?? 0)
      : currentPower(
          state,
          sourceOwner,
          sourceId,
          donPowerApplies(state, sourceOwner),
          db,
        );
    for (const instanceId of execution.bindings[effect.to] ?? []) {
      const owner = (["p1", "p2"] as const).find((candidate) =>
        state.players[candidate].board.some(
          (card) => card.instanceId === instanceId,
        ),
      );
      if (!owner) continue;
      const target = state.players[owner].board.find(
        (card) => card.instanceId === instanceId,
      );
      if (!target) continue;
      addBasePowerSetter(
        state,
        instanceId,
        {
          value: copied,
          expiresAtTurn: state.turn + effect.expiresAfterTurns,
        },
        db,
      );
    }
    return null;
  },
  "set-base-power": (effect, ctx) => {
    const { state, execution, events, db } = ctx;

    const expiresAtTurn = state.turn + effect.expiresAfterTurns;
    for (const instanceId of execution.bindings[effect.binding] ?? []) {
      const written = addBasePowerSetter(
        state,
        instanceId,
        { value: effect.value, expiresAtTurn },
        db,
      );
      if (!written) continue;
      events.push({
        type: "base-power-set",
        playerId: written.owner,
        targetInstanceId: instanceId,
        basePower: effect.value,
        ...(written.outrankedBy === undefined
          ? {}
          : { outrankedBy: written.outrankedBy }),
        expiresAtTurn,
        sourceCardNumber: execution.context.source.cardNumber,
        sourceInstanceId: execution.context.source.instanceId,
      });
    }
    return null;
  },
  "bind-battle-target": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const participant = battleParticipant(state, playerId);
    execution.bindings[effect.bind] = participant
      ? [participant.instanceId]
      : [];
    flatten(effect.effect, execution.queue);
    return null;
  },
  "swap-base-power": (effect, ctx) => {
    const { state, execution, events, db } = ctx;

    const first = execution.bindings[effect.first]?.[0];
    const second =
      effect.second === undefined
        ? execution.bindings[effect.first]?.[1]
        : execution.bindings[effect.second]?.[0];
    if (!first || !second || first === second) return null;
    const firstBase = baseCardPower(state, first, db);
    const secondBase = baseCardPower(state, second, db);
    if (firstBase === undefined || secondBase === undefined) return null;
    for (const [targetInstanceId, basePower] of [
      [first, secondBase],
      [second, firstBase],
    ] as const) {
      const written = setBaseCardPower(
        state,
        targetInstanceId,
        basePower,
        effect.scope,
        db,
      );
      if (!written) continue;
      events.push({
        type: "base-power-set",
        playerId: written.owner,
        targetInstanceId,
        basePower,
        ...(written.outrankedBy === undefined
          ? {}
          : { outrankedBy: written.outrankedBy }),
        expiresAtTurn: state.turn,
        sourceCardNumber: execution.context.source.cardNumber,
        sourceInstanceId: execution.context.source.instanceId,
      });
    }
    return null;
  },
  "disable-blockers": (effect, ctx) => {
    const { state } = ctx;

    if (!state.activeAttack) return null;
    if (effect.maxPower !== undefined) {
      const current = state.activeAttack.blockersDisabledMaxPower;
      state.activeAttack.blockersDisabledMaxPower =
        current === undefined
          ? effect.maxPower
          : Math.max(current, effect.maxPower);
    } else if (effect.minPower === undefined) {
      state.activeAttack.blockersDisabled = true;
    } else {
      const current = state.activeAttack.blockersDisabledMinPower;
      state.activeAttack.blockersDisabledMinPower =
        current === undefined
          ? effect.minPower
          : Math.min(current, effect.minPower);
    }
    return null;
  },
  "set-leader-base-power": (effect, ctx) => {
    const { state, execution, events, db } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const expiresAtTurn = state.turn + effect.expiresAfterTurns;
    const written = addBasePowerSetter(
      state,
      `${playerId}-leader`,
      { value: effect.value, expiresAtTurn },
      db,
    );
    events.push({
      type: "base-power-set",
      playerId,
      targetInstanceId: `${playerId}-leader`,
      basePower: effect.value,
      ...(written?.outrankedBy === undefined
        ? {}
        : { outrankedBy: written.outrankedBy }),
      expiresAtTurn,
      sourceCardNumber: execution.context.source.cardNumber,
      sourceInstanceId: execution.context.source.instanceId,
    });
    return null;
  },
  restrict: (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (candidate) => instanceId === `${candidate}-leader`,
      );
      if (leaderPlayerId) {
        if (
          effect.restriction !== "cannot-refresh" &&
          effect.restriction !== "cannot-attack"
        ) {
          throw new Error(`LEADER_RESTRICTION_UNSUPPORTED: ${instanceId}`);
        }
        const expiresAtTurn = state.turn + effect.expiresAfterTurns;
        if (effect.restriction === "cannot-attack") {
          state.players[leaderPlayerId].leaderCannotAttackUntilTurn =
            expiresAtTurn;
          events.push({
            type: "attack-prevented",
            playerId: leaderPlayerId,
            targetInstanceId: instanceId,
            targetCardNumber: state.players[leaderPlayerId].leaderCardNumber,
            expiresAtTurn,
            sourceCardNumber: execution.context.source.cardNumber,
          });
          continue;
        }
        state.players[leaderPlayerId].leaderCannotRefreshUntilTurn =
          expiresAtTurn;
        events.push({
          type: "refresh-prevented",
          playerId: leaderPlayerId,
          targetInstanceId: instanceId,
          targetCardNumber: state.players[leaderPlayerId].leaderCardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
        continue;
      }
      const ownerId = (["p1", "p2"] as const).find((candidate) =>
        state.players[candidate].board.some(
          (card) => card.instanceId === instanceId,
        ),
      );
      const target = ownerId
        ? state.players[ownerId].board.find(
            (card) => card.instanceId === instanceId,
          )
        : undefined;
      if (!ownerId || !target) {
        throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      }
      const expiresAtTurn = state.turn + effect.expiresAfterTurns;
      if (effect.restriction === "cannot-attack") {
        target.cannotAttackUntilTurn = expiresAtTurn;
        target.cannotAttackSourceCardNumber =
          execution.context.source.cardNumber;
        events.push({
          type: "attack-prevented",
          playerId: ownerId,
          targetInstanceId: instanceId,
          targetCardNumber: target.cardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
      } else if (effect.restriction === "cannot-rest") {
        target.cannotRestUntilTurn = expiresAtTurn;
        target.cannotRestSourceCardNumber = execution.context.source.cardNumber;
        events.push({
          type: "rest-prevented",
          playerId: ownerId,
          targetInstanceId: instanceId,
          targetCardNumber: target.cardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
      } else if (effect.restriction === "attack-taxed") {
        target.attackTaxUntilTurn = expiresAtTurn;
        target.attackTaxHandCards = effect.handTrashCost ?? 1;
        target.attackTaxSourceCardNumber = execution.context.source.cardNumber;
        events.push({
          type: "attack-prevented",
          playerId: ownerId,
          targetInstanceId: instanceId,
          targetCardNumber: target.cardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
      } else if (effect.restriction === "cannot-block") {
        target.blockerDisabledUntilTurn = expiresAtTurn;
      } else if (effect.restriction === "battle-ko-immune") {
        target.battleKoImmuneUntilTurn = expiresAtTurn;
      } else if (effect.restriction === "ko-immune") {
        target.koImmuneToOpponentEffectsUntilTurn = expiresAtTurn;
      } else if (effect.restriction === "effect-ko-immune") {
        target.koImmuneToEffectsUntilTurn = expiresAtTurn;
      } else {
        target.cannotRefreshUntilTurn = expiresAtTurn;
        events.push({
          type: "refresh-prevented",
          playerId: ownerId,
          targetInstanceId: instanceId,
          targetCardNumber: target.cardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
      }
    }
    return null;
  },
  rest: (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const donOwner = activeDonOwner(state, instanceId);
      if (donOwner) {
        const player = state.players[donOwner];
        player.activeDon = player.activeDon.filter((id) => id !== instanceId);
        player.restedDon.push(instanceId);
        continue;
      }
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (playerId) => instanceId === `${playerId}-leader`,
      );
      if (leaderPlayerId) {
        state.players[leaderPlayerId].leaderRested = true;
        continue;
      }
      const ownerId = (["p1", "p2"] as const).find(
        (candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ) || state.players[candidate].stage?.instanceId === instanceId,
      );
      const target = ownerId
        ? (state.players[ownerId].board.find(
            (card) => card.instanceId === instanceId,
          ) ??
          (state.players[ownerId].stage?.instanceId === instanceId
            ? state.players[ownerId].stage
            : undefined))
        : undefined;
      if (!ownerId || !target) {
        throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      }
      // Bandai Q&A EB02-011 (ruling 4): cannot-be-rested holds against either player's card effects, so skip regardless of source.
      if (
        ((target as Partial<BoardCard>).cannotRestUntilTurn ?? -1) >= state.turn
      ) {
        continue;
      }
      target.rested = true;
      if (state.players[ownerId].stage?.instanceId !== instanceId) {
        events.push({
          type: "character-rested",
          playerId: ownerId,
          cardInstanceId: target.instanceId,
          cardNumber: target.cardNumber,
          sourceCardNumber: execution.context.source.cardNumber,
        });
        signals.push({
          kind: "card-rested",
          card: {
            instanceId: target.instanceId,
            cardNumber: target.cardNumber,
          },
          ownerId,
          sourcePlayerId: execution.context.sourcePlayerId,
          sourceIsCharacter:
            db.get(execution.context.source.cardNumber)?.category ===
            "character",
        });
      }
    }
    return null;
  },
  "grant-attack-active": (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const expiresAtTurn = state.turn + effect.expiresAfterTurns;
    for (const instanceId of instanceIds) {
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (playerId) => instanceId === `${playerId}-leader`,
      );
      if (leaderPlayerId) {
        state.players[leaderPlayerId].leaderAttacksActiveUntilTurn =
          expiresAtTurn;
        events.push({
          type: "attack-active-granted",
          playerId: leaderPlayerId,
          targetInstanceId: instanceId,
          targetCardNumber: state.players[leaderPlayerId].leaderCardNumber,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
        continue;
      }
      const target = [
        ...state.players.p1.board,
        ...state.players.p2.board,
      ].find((card) => card.instanceId === instanceId);
      if (!target) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      target.attacksActiveUntilTurn = expiresAtTurn;
      events.push({
        type: "attack-active-granted",
        playerId: state.players.p1.board.includes(target) ? "p1" : "p2",
        targetInstanceId: target.instanceId,
        targetCardNumber: target.cardNumber,
        expiresAtTurn,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "grant-keyword": (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (playerId) => instanceId === `${playerId}-leader`,
      );
      if (leaderPlayerId) {
        const expiresAtTurn = ownTurnExpiry(
          state,
          execution,
          effect.expiresAfterTurns,
        );
        if (effect.keyword === "Unblockable") {
          state.players[leaderPlayerId].leaderUnblockableUntilTurn =
            expiresAtTurn;
        } else if (effect.keyword === "Double Attack") {
          state.players[leaderPlayerId].leaderDoubleAttackUntilTurn =
            expiresAtTurn;
        } else if (effect.keyword === "Banish") {
          state.players[leaderPlayerId].leaderBanishUntilTurn = expiresAtTurn;
        } else if (
          effect.keyword !== "Rush" &&
          effect.keyword !== "Rush: Character"
        ) {
          throw new Error(`LEADER_KEYWORD_UNSUPPORTED: ${effect.keyword}`);
        }
        events.push({
          type: "keyword-granted",
          playerId: leaderPlayerId,
          targetInstanceId: instanceId,
          targetCardNumber: state.players[leaderPlayerId].leaderCardNumber,
          keyword: effect.keyword,
          expiresAtTurn,
          sourceCardNumber: execution.context.source.cardNumber,
        });
        continue;
      }
      const target = [
        ...state.players.p1.board,
        ...state.players.p2.board,
      ].find((card) => card.instanceId === instanceId);
      // Target may leave the board during an earlier step (e.g. full-board replacement); skip rather than throwing.
      if (!target) continue;
      const expiresAtTurn = ownTurnExpiry(
        state,
        execution,
        effect.expiresAfterTurns,
      );
      if (effect.keyword === "Unblockable") {
        target.unblockableUntilTurn = expiresAtTurn;
      } else if (effect.keyword === "Rush") {
        target.rushUntilTurn = expiresAtTurn;
      } else if (effect.keyword === "Double Attack") {
        target.doubleAttackUntilTurn = expiresAtTurn;
      } else if (effect.keyword === "Rush: Character") {
        target.rushCharacterUntilTurn = expiresAtTurn;
      } else if (effect.keyword === "Banish") {
        target.banishUntilTurn = expiresAtTurn;
      } else {
        target.blockerUntilTurn = expiresAtTurn;
      }
      const targetOwnerId = state.players.p1.board.includes(target)
        ? "p1"
        : "p2";
      events.push({
        type: "keyword-granted",
        playerId: targetOwnerId,
        targetInstanceId: target.instanceId,
        targetCardNumber: target.cardNumber,
        keyword: effect.keyword,
        expiresAtTurn,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "redirect-attack": (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const attack = state.activeAttack;
    const target = instanceIds[0];
    if (attack && target !== undefined && target !== attack.targetInstanceId) {
      retargetAttack(attack, target);
      events.push({
        type: "attack-redirected",
        playerId: attack.defenderPlayerId,
        targetInstanceId: target,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "grant-attribute": (effect, ctx) => {
    const { state, execution } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const expiresAtTurn = state.turn + effect.expiresAfterTurns;
    for (const instanceId of instanceIds) {
      const target = [
        ...state.players.p1.board,
        ...state.players.p2.board,
      ].find((card) => card.instanceId === instanceId);
      if (!target) continue;
      const live =
        (target.grantedAttributes?.expiresAtTurn ?? -1) >= state.turn
          ? (target.grantedAttributes?.attributes ?? [])
          : [];
      target.grantedAttributes = {
        attributes: [...new Set([...live, effect.attribute])],
        expiresAtTurn,
      };
    }
    return null;
  },
  negate: (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (candidate) => instanceId === `${candidate}-leader`,
      );
      const ownerId =
        leaderPlayerId ??
        (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ),
        );
      const target = leaderPlayerId
        ? {
            instanceId,
            cardNumber: state.players[leaderPlayerId].leaderCardNumber,
          }
        : ownerId
          ? state.players[ownerId].board.find(
              (card) => card.instanceId === instanceId,
            )
          : undefined;
      if (!ownerId || !target) {
        throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      }
      const expiresAtTurn = state.turn + effect.expiresAfterTurns;
      negateEffects(state, instanceId, expiresAtTurn);
      events.push({
        type: "effect-negated",
        playerId: ownerId,
        targetInstanceId: instanceId,
        targetCardNumber: target.cardNumber,
        expiresAtTurn,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "modify-power": (effect, ctx) => {
    const { state, execution, events, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const multiplier =
      effect.perGivenDonOf === undefined
        ? 1
        : givenDonOfBinding(state, execution, effect.perGivenDonOf);
    const steps =
      effect.perCards === undefined
        ? 1
        : Math.floor(
            (execution.bindings[effect.perCards.binding]?.length ?? 0) /
              effect.perCards.each,
          );
    const costOf =
      effect.perCostOf === undefined
        ? 1
        : printedCostOfBinding(state, execution, effect.perCostOf, db);
    const amount = effect.amount * multiplier * steps * costOf;
    if (amount === 0) return null;
    const expiresAtTurn = ownTurnExpiry(
      state,
      execution,
      effect.expiresAfterTurns,
    );
    const sourceCardNumber = execution.context.source.cardNumber;
    const sourceInstanceId = execution.context.source.instanceId;
    for (const instanceId of instanceIds) {
      const modifier = {
        amount,
        expiresAtTurn,
        sourceCardNumber,
        sourceInstanceId,
      };
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (playerId) => instanceId === `${playerId}-leader`,
      );
      let owner: PlayerId;
      if (leaderPlayerId) {
        state.players[leaderPlayerId].leaderPowerModifiers.push(modifier);
        owner = leaderPlayerId;
      } else {
        const onP1 = state.players.p1.board.find(
          (card) => card.instanceId === instanceId,
        );
        const target =
          onP1 ??
          state.players.p2.board.find((card) => card.instanceId === instanceId);
        if (!target) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
        target.powerModifiers ??= [];
        target.powerModifiers.push(modifier);
        owner = onP1 ? "p1" : "p2";
      }
      events.push({
        type: "power-changed",
        playerId: owner,
        targetInstanceId: instanceId,
        amount,
        expiresAtTurn,
        sourceCardNumber,
        sourceInstanceId,
      });
    }
    return null;
  },
  "modify-cost": (effect, ctx) => {
    const { state, execution } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const target = [
        ...state.players.p1.board,
        ...state.players.p2.board,
      ].find((card) => card.instanceId === instanceId);
      if (!target) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      target.costModifiers ??= [];
      target.costModifiers.push({
        amount: effect.amount,
        expiresAtTurn: ownTurnExpiry(
          state,
          execution,
          effect.expiresAfterTurns,
        ),
      });
    }
    return null;
  },
  update: (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const leaderPlayerId = (["p1", "p2"] as const).find(
        (candidate) => instanceId === `${candidate}-leader`,
      );
      if (leaderPlayerId) {
        if (effect.rested !== undefined) {
          state.players[leaderPlayerId].leaderRested = effect.rested;
        }
        continue;
      }
      const target = [
        ...state.players.p1.life,
        ...state.players.p1.board,
        ...(state.players.p1.stage ? [state.players.p1.stage] : []),
        ...state.players.p2.life,
        ...state.players.p2.board,
        ...(state.players.p2.stage ? [state.players.p2.stage] : []),
      ].find((card) => card.instanceId === instanceId);
      if (!target) throw new Error(`MISSING_MECHANIC_CARD: ${instanceId}`);
      if (effect.faceUp !== undefined) {
        const owner = (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].life.some(
            (card) => card.instanceId === instanceId,
          ),
        );
        if (owner) {
          events.push(
            ...flipLife(
              state,
              owner,
              instanceId,
              effect.faceUp,
              execution.context.source.cardNumber,
            ),
          );
        } else {
          target.faceUp = effect.faceUp;
        }
      }
      if (effect.rested !== undefined && "rested" in target) {
        const boardOwner = (["p1", "p2"] as const).find((candidate) =>
          state.players[candidate].board.some(
            (card) => card.instanceId === instanceId,
          ),
        );
        const restsCharacter =
          effect.rested && boardOwner !== undefined && !target.rested;
        if (
          restsCharacter &&
          ((target as Partial<BoardCard>).cannotRestUntilTurn ?? -1) >=
            state.turn
        ) {
          continue;
        }
        target.rested = effect.rested;
        if (restsCharacter) {
          events.push({
            type: "character-rested",
            playerId: boardOwner,
            cardInstanceId: target.instanceId,
            cardNumber: target.cardNumber,
            sourceCardNumber: execution.context.source.cardNumber,
          });
          signals.push({
            kind: "card-rested",
            card: {
              instanceId: target.instanceId,
              cardNumber: target.cardNumber,
            },
            ownerId: boardOwner,
            sourcePlayerId: execution.context.sourcePlayerId,
            sourceIsCharacter:
              db.get(execution.context.source.cardNumber)?.category ===
              "character",
          });
        }
      }
    }
    return null;
  },
};
