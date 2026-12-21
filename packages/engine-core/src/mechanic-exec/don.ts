import {
  cardAttributes,
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
} from "@one-piece-sim/cards";
import { type PlayerId } from "@one-piece-sim/protocol";

import { fieldDonCount, returnDonToDeck } from "../don.js";

import { boardCardAttributes } from "../mechanic-conditions.js";

import {
  opponentOf,
  resolvePlayer,
  type EffectStepHandler,
} from "./helpers.js";

export const donHandlers: {
  [
    K in
      | "attach-don"
      | "give-rested-don"
      | "return-don"
      | "return-don-choice"
      | "rest-don"
      | "return-given-don"
      | "activate-don"
      | "add-don-at-end-of-turn"
      | "equalize-don-at-end-of-turn"
      | "deck-top-to-life-at-end-of-turn"
      | "rest-don-at-next-main"
      | "hold-don-from-refresh"
      | "discount-next-play"
      | "add-don"
      | "activate-don-at-end-of-turn"
  ]: EffectStepHandler<K>;
} = {
  "attach-don": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const givenPool: string[] = [];
    if (effect.from === "given") {
      if (effect.target !== "leader" && effect.target.each) {
        throw new Error("ATTACH_DON_GIVEN_EACH_UNSUPPORTED");
      }
      const excluded =
        effect.target === "leader"
          ? `${playerId}-leader`
          : (execution.bindings[effect.target.binding]?.[0] ?? "");
      // Skip gathering if target is off-field; putDonBack writes to local givenPool, which would otherwise delete taken DON!! from the game.
      if (
        excluded !== `${playerId}-leader` &&
        !player.board.some((card) => card.instanceId === excluded)
      ) {
        return null;
      }
      let remaining = effect.count;
      const take = (pile: string[]) => {
        givenPool.push(...pile.splice(0, Math.min(remaining, pile.length)));
        remaining = effect.count - givenPool.length;
      };
      for (const card of player.board) {
        if (remaining <= 0) break;
        if (card.instanceId === excluded) continue;
        take(card.attachedDon ?? []);
      }
      if (remaining > 0 && excluded !== `${playerId}-leader`) {
        take(player.leaderAttachedDon);
      }
    }
    const sourcePiles =
      effect.from === "given"
        ? [givenPool]
        : effect.from === "active"
          ? [player.activeDon]
          : effect.from === "rested"
            ? [player.restedDon]
            : [player.activeDon, player.restedDon];
    const cameFrom = new Map<string, string[]>();
    const takeDon = (count: number): string[] => {
      const taken: string[] = [];
      for (const pile of sourcePiles) {
        if (taken.length >= count) break;
        const share = pile.splice(0, count - taken.length);
        for (const card of share) cameFrom.set(card, pile);
        taken.push(...share);
      }
      return taken;
    };
    const putDonBack = (cards: readonly string[]): void => {
      for (const card of [...cards].reverse()) {
        (cameFrom.get(card) ?? sourcePiles[0]!).unshift(card);
      }
    };
    const moved = takeDon(effect.count);
    if (effect.target === "leader") {
      player.leaderAttachedDon.push(...moved);
      events.push({
        type: "don-attached",
        playerId,
        targetInstanceId: `${playerId}-leader`,
        count: moved.length,
      });
    } else if (effect.target.each) {
      putDonBack(moved);
      for (const instanceId of execution.bindings[effect.target.binding] ??
        []) {
        const target = player.board.find(
          (card) => card.instanceId === instanceId,
        );
        const pile =
          instanceId === `${playerId}-leader`
            ? player.leaderAttachedDon
            : target && (target.attachedDon ??= []);
        if (!pile) continue;
        const share = takeDon(effect.count);
        if (share.length === 0) break;
        pile.push(...share);
        events.push({
          type: "don-attached",
          playerId,
          targetInstanceId: instanceId,
          count: share.length,
        });
      }
    } else {
      const targetId = execution.bindings[effect.target.binding]?.[0];
      const target = player.board.find((card) => card.instanceId === targetId);
      const pile =
        targetId === `${playerId}-leader`
          ? player.leaderAttachedDon
          : target && (target.attachedDon ??= []);
      if (!pile) {
        putDonBack(moved);
        return null;
      }
      pile.push(...moved);
      events.push({
        type: "don-attached",
        playerId,
        targetInstanceId: targetId!,
        count: moved.length,
      });
    }
    return null;
  },
  "give-rested-don": (effect, ctx) => {
    const { state, execution, db } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const from = effect.from ?? "rested";
    const available = (ownerId: PlayerId): number => {
      const owner = state.players[ownerId];
      return from === "cost-area"
        ? owner.activeDon.length + owner.restedDon.length
        : from === "active"
          ? owner.activeDon.length
          : owner.restedDon.length;
    };
    const typeMatches = (
      cardNumber: string,
      attributes: () => readonly string[],
    ): boolean =>
      (effect.type === undefined || hasCardType(cardNumber, effect.type)) &&
      (effect.name === undefined || hasCardName(cardNumber, effect.name)) &&
      (effect.anyOfTypes === undefined ||
        effect.anyOfTypes.some((type) => hasCardType(cardNumber, type))) &&
      (effect.anyOfAttributes === undefined ||
        effect.anyOfAttributes.some((attribute) =>
          attributes().includes(attribute),
        )) &&
      (effect.typeIncluding === undefined ||
        hasCardTypeIncluding(cardNumber, effect.typeIncluding));
    const owners: PlayerId[] = effect.eitherOwner
      ? [playerId, opponentOf(playerId)]
      : [playerId];
    const eligibleInstanceIds = owners
      .filter((ownerId) => available(ownerId) > 0)
      .flatMap((ownerId) => {
        const owner = state.players[ownerId];
        return [
          ...(typeMatches(owner.leaderCardNumber, () =>
            cardAttributes(db.require(owner.leaderCardNumber)),
          )
            ? [`${ownerId}-leader`]
            : []),
          ...(effect.recipient === "leader" ? [] : owner.board)
            .filter((card) =>
              typeMatches(card.cardNumber, () =>
                boardCardAttributes(state, card, db),
              ),
            )
            .map((card) => card.instanceId),
        ];
      });
    if (owners.every((ownerId) => available(ownerId) === 0)) return null;
    return {
      kind: "give-rested-don",
      execution,
      playerId,
      eligibleInstanceIds,
      count: effect.count,
      ...(effect.type === undefined ? {} : { type: effect.type }),
      ...(from === "rested" ? {} : { from }),
      ...(effect.eitherOwner ? { eitherOwner: true as const } : {}),
    };

    return null;
  },
  "return-don": (effect, ctx) => {
    const { state, execution, events, signals } = ctx;

    signals.push({
      kind: "don-returned",
      playerId: resolvePlayer(execution.context, effect.player),
      count: effect.count,
    });
    returnDonToDeck(
      state,
      resolvePlayer(execution.context, effect.player),
      effect.count,
      execution.context.source,
      events,
      effect.from,
    );
    return null;
  },
  "return-don-choice": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    if (fieldDonCount(state, playerId) < effect.min) return null;
    return {
      kind: "return-don-choice",
      execution,
      player: effect.player,
      min: effect.min,
      effect: effect.effect,
    };

    return null;
  },
  "rest-don": (effect, ctx) => {
    const { state, execution } = ctx;

    const player =
      state.players[resolvePlayer(execution.context, effect.player)];
    player.restedDon.push(...player.activeDon.splice(0, effect.count));
    return null;
  },
  "return-given-don": (effect, ctx) => {
    const { state, execution } = ctx;

    const player =
      state.players[resolvePlayer(execution.context, effect.player)];
    if (effect.binding !== undefined) {
      const playerId = resolvePlayer(execution.context, effect.player);
      for (const holder of execution.bindings[effect.binding] ?? []) {
        const pile =
          holder === `${playerId}-leader`
            ? player.leaderAttachedDon
            : player.board.find((card) => card.instanceId === holder)
                ?.attachedDon;
        player.restedDon.push(...(pile?.splice(0, 1) ?? []));
      }
      return null;
    }
    let remaining = effect.count;
    const take = (pile: string[]) => {
      const moved = pile.splice(0, Math.min(remaining, pile.length));
      player.restedDon.push(...moved);
      remaining -= moved.length;
    };
    for (const card of player.board) {
      if (remaining <= 0) break;
      take(card.attachedDon ?? []);
    }
    if (remaining > 0) take(player.leaderAttachedDon);
    return null;
  },
  "activate-don": (effect, ctx) => {
    const { state, execution, events, db } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const fromCharacter =
      db.get(execution.context.source.cardNumber)?.category === "character";
    if (
      fromCharacter &&
      (player.cannotActivateDonByCharacterUntilTurn ?? -1) >= state.turn
    ) {
      return null;
    }
    const activated = player.restedDon.splice(0, effect.count);
    player.activeDon.push(...activated);
    if (activated.length > 0) {
      events.push({
        type: "don-activated",
        playerId,
        count: activated.length,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "add-don-at-end-of-turn": (effect, ctx) => {
    const { state, execution } = ctx;

    const target =
      state.players[resolvePlayer(execution.context, effect.player)];
    target.addDonAtEndOfTurn = (target.addDonAtEndOfTurn ?? 0) + effect.count;
    return null;
  },
  "equalize-don-at-end-of-turn": (effect, ctx) => {
    const { state, execution } = ctx;

    const target =
      state.players[resolvePlayer(execution.context, effect.player)];
    target.endOfTurnDonEqualize = [
      ...(target.endOfTurnDonEqualize ?? []),
      {
        turn: state.turn,
        sourceCardNumber: execution.context.source.cardNumber,
        sourceInstanceId: execution.context.source.instanceId,
      },
    ];
    return null;
  },
  "deck-top-to-life-at-end-of-turn": (effect, ctx) => {
    const { state, execution } = ctx;

    const target =
      state.players[resolvePlayer(execution.context, effect.player)];
    target.endOfTurnLifeFromDeck = [
      ...(target.endOfTurnLifeFromDeck ?? []),
      { turn: state.turn, count: effect.count },
    ];
    return null;
  },
  "rest-don-at-next-main": (effect, ctx) => {
    const { state, execution } = ctx;

    const target =
      state.players[resolvePlayer(execution.context, effect.player)];
    target.donRestedAtNextMain =
      (target.donRestedAtNextMain ?? 0) + effect.count;
    return null;
  },
  "hold-don-from-refresh": (effect, ctx) => {
    const { state, execution } = ctx;

    const target =
      state.players[resolvePlayer(execution.context, effect.player)];
    target.donHeldFromRefresh = Math.min(effect.count, target.restedDon.length);
    return null;
  },
  "discount-next-play": (effect, ctx) => {
    const { state, execution } = ctx;

    state.players[
      resolvePlayer(execution.context, effect.player)
    ].playDiscount = {
      name: effect.name,
      minCost: effect.minCost,
      amount: effect.amount,
      turn: state.turn,
    };
    return null;
  },
  "add-don": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const moved = player.donDeck.splice(0, effect.count);
    if (effect.rested) player.restedDon.push(...moved);
    else player.activeDon.push(...moved);
    if (moved.length > 0) {
      events.push({
        type: "don-added",
        playerId,
        count: moved.length,
        rested: effect.rested,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "activate-don-at-end-of-turn": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    state.endOfTurnDonActivation = [
      ...(state.endOfTurnDonActivation ?? []),
      { playerId, turn: state.turn, count: effect.count },
    ];
    return null;
  },
};
