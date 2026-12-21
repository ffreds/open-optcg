import { nextInt, shuffle, type PlayerId } from "@one-piece-sim/protocol";
import { dealDamage } from "../life.js";
import {
  damageReplacementOption,
  damageReplacementProtectors,
} from "../damage-replacement.js";

import { recordDeckTopKnowledge } from "../queries.js";

import { returnDonToDeck } from "../don.js";
import { shuffleCards } from "../recorded-shuffle.js";
import { type MechanicPendingChoice } from "../mechanic-dsl.js";
import { conditionMatches, selectCards } from "../mechanic-conditions.js";
import {
  getMechanicChoiceOptions,
  takeForcedChoices,
} from "../mechanic-choices.js";
import {
  END_OF_TURN_OWED_BINDING,
  choiceCandidates,
  effectPlayableCandidates,
  findCardZone,
  findInstanceCardNumber,
  flatten,
  getEventMainProgram,
  getTriggerProgram,
  opponentOf,
  resolvePlayer,
  zoneCards,
  type EffectStepHandler,
} from "./helpers.js";

export const controlHandlers: {
  [
    K in
      | "sequence"
      | "if"
      | "optional"
      | "choice"
      | "select"
      | "look-at"
      | "deal-damage"
      | "choose"
      | "draw"
      | "install-replacement"
      | "extra-turn"
      | "trash-top"
      | "spend-once-per-turn"
      | "at-end-of-turn-effect"
      | "order-to-bottom"
      | "shuffle-deck"
      | "pick-from-hand"
      | "trash-life-down-to"
      | "trash-hand-down-to"
      | "reveal-deck-top"
      | "reveal"
      | "activate-event"
      | "activate-trigger"
      | "remember-target"
      | "at-end-of-turn"
  ]: EffectStepHandler<K>;
} = {
  sequence: (effect, ctx) => {
    const { execution } = ctx;

    execution.queue.unshift(...effect.effects);
    return null;
  },
  if: (effect, ctx) => {
    const { state, execution, db } = ctx;

    const selected = conditionMatches(
      state,
      execution.context,
      effect.condition,
      execution.bindings,
      db,
    )
      ? effect.then
      : effect.else;
    if (selected) flatten(selected, execution.queue);
    return null;
  },
  optional: (effect, ctx) => {
    const { execution } = ctx;

    const chooserPlayerId =
      effect.chooser === undefined || effect.chooser === "self"
        ? undefined
        : resolvePlayer(execution.context, effect.chooser);
    return {
      kind: "optional",
      execution,
      effect: effect.effect,
      ...(chooserPlayerId ? { chooserPlayerId } : {}),
    };

    return null;
  },
  choice: (effect, ctx) => {
    const { execution } = ctx;

    const chooserPlayerId =
      effect.chooser === undefined || effect.chooser === "self"
        ? undefined
        : resolvePlayer(execution.context, effect.chooser);
    return {
      kind: "choice",
      execution,
      branches: effect.branches,
      ...(chooserPlayerId ? { chooserPlayerId } : {}),
    };

    return null;
  },
  select: (effect, ctx) => {
    const { state, execution, db } = ctx;

    const eligible = selectCards(
      state,
      execution.context,
      effect.selector,
      execution.bindings,
      db,
    );
    execution.bindings[effect.bind] = (
      effect.count === "all" ? eligible : eligible.slice(0, effect.count)
    ).map((card) => card.instanceId);
    flatten(effect.effect, execution.queue);
    return null;
  },
  "look-at": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const pile = zoneCards(state, playerId, effect.zone ?? "deck");
    const looked =
      effect.count === "all" ? [...pile] : pile.slice(0, effect.count);
    execution.bindings[effect.bind] = looked.map((card) => card.instanceId);
    events.push(
      ...looked.map((card) => ({
        type: "card-revealed" as const,
        playerId,
        cardNumber: card.cardNumber,
        sourceCardNumber: execution.context.source.cardNumber,
        visibleTo: execution.context.sourcePlayerId,
      })),
    );
    return null;
  },
  "deal-damage": (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;

    const targetPlayerId = resolvePlayer(execution.context, effect.player);
    // Bandai EB05-052 ruling 3: damage-replacement protectors also intercept effect damage; protector self-trash skips removal replacements.
    const protectors =
      effect.skipReplacements === true
        ? []
        : damageReplacementProtectors(state, targetPlayerId);
    if (protectors.length > 0) {
      for (const protector of protectors) {
        execution.bindings[damageReplacementOption(protector.instanceId)] = [
          protector.instanceId,
        ];
      }
      execution.queue.unshift({
        kind: "choice",
        chooser:
          targetPlayerId === execution.context.sourcePlayerId
            ? "self"
            : "opponent",
        branches: [
          ...protectors.map((protector) => ({
            id: damageReplacementOption(protector.instanceId),
            label: `Trash ${db.require(protector.cardNumber).name} instead of taking the damage`,
            effect: {
              kind: "move" as const,
              binding: damageReplacementOption(protector.instanceId),
              to: { player: "owner" as const, zone: "trash" as const },
              skipReplacements: true as const,
              sourceBinding: damageReplacementOption(protector.instanceId),
            },
          })),
          {
            id: "take-damage",
            label: "Take the damage",
            effect: { ...effect, skipReplacements: true as const },
          },
        ],
      });
      return null;
    }
    events.push(...dealDamage(state, targetPlayerId));
    const damaged = state.pendingTrigger?.card;
    if (damaged) {
      signals.push({
        kind: "card-moved",
        card: damaged,
        ownerId: targetPlayerId,
        from: "life",
        to: "hand",
      });
    }
    return null;
  },
  choose: (effect, ctx) => {
    const { state, execution, db } = ctx;

    const eligible = choiceCandidates(
      state,
      effect,
      effectPlayableCandidates(
        state,
        selectCards(
          state,
          execution.context,
          effect.selector,
          execution.bindings,
          db,
        ),
        effect.effect,
        effect.bind,
        db,
      ),
    );
    if (eligible.length < effect.min) return null;
    if (
      eligible.length === 0 ||
      (effect.min === 0 &&
        effect.effect.kind === "play" &&
        (state.players[execution.context.sourcePlayerId]
          .cannotPlayCharactersUntilTurn ?? -1) >= state.turn &&
        eligible.every(
          (card) =>
            db.require(card.cardNumber).category !== "stage" &&
            (db.require(card.cardNumber).cost ?? 0) >=
              (state.players[execution.context.sourcePlayerId]
                .cannotPlayCharactersMinCost ?? 0),
        ))
    ) {
      execution.bindings[effect.bind] = [];
      flatten(effect.effect, execution.queue);
      return null;
    }
    const chooserPlayerId =
      effect.chooser === undefined || effect.chooser === "self"
        ? undefined
        : resolvePlayer(execution.context, effect.chooser);
    const pending: MechanicPendingChoice = {
      kind: "cards",
      execution,
      selector: effect.selector,
      bind: effect.bind,
      min: effect.min,
      max: effect.max,
      selected: [],
      ...(chooserPlayerId ? { chooserPlayerId } : {}),
      ...(effect.maxTotalCost !== undefined
        ? { maxTotalCost: effect.maxTotalCost }
        : {}),
      ...(effect.maxTotalPower !== undefined
        ? { maxTotalPower: effect.maxTotalPower }
        : {}),
      ...(effect.distinctNames ? { distinctNames: true } : {}),
      ...(effect.exhaustive ? { exhaustive: true } : {}),
      effect: effect.effect,
    };
    takeForcedChoices(state, pending, db);
    if (
      !getMechanicChoiceOptions(state, pending, db).some(
        (option) => option !== "done",
      )
    ) {
      execution.bindings[effect.bind] = [...pending.selected];
      flatten(effect.effect, execution.queue);
      return null;
    }
    return pending;
  },
  draw: (effect, ctx) => {
    const { state, execution, events, signals } = ctx;

    if (
      resolvePlayer(execution.context, effect.player) ===
        execution.context.sourcePlayerId &&
      (state.players[execution.context.sourcePlayerId]
        .cannotDrawByEffectUntilTurn ?? -1) >= state.turn
    ) {
      return null;
    }
    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const perCards = effect.perCards;
    const count =
      effect.count +
      (perCards
        ? (execution.bindings[perCards.binding] ?? []).length * perCards.each
        : 0);
    const drawn = player.deck.splice(0, count);
    player.hand.push(...drawn);
    if (drawn.length > 0) {
      events.push({
        type: "cards-drawn",
        playerId,
        count: drawn.length,
        sourceCardNumber: execution.context.source.cardNumber,
      });
      signals.push({ kind: "card-drawn", playerId, count: drawn.length });
    }
    return null;
  },
  "install-replacement": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const expiresAtTurn = state.turn + effect.expiresAfterTurns;
    // Replace an active entry from the same cardNumber so a second cast updates covered Characters without doubling replacement offers.
    const earlier = (player.installedReplacements ?? []).find(
      (entry) =>
        entry.cardNumber === effect.cardNumber &&
        entry.expiresAtTurn >= state.turn,
    );
    const protects = [
      ...new Set([
        ...(earlier?.protects ?? []),
        ...player.board.map((card) => card.instanceId),
      ]),
    ];
    player.installedReplacements = [
      ...(player.installedReplacements ?? []).filter(
        (entry) => entry.cardNumber !== effect.cardNumber,
      ),
      { cardNumber: effect.cardNumber, expiresAtTurn, protects },
    ];
    return null;
  },
  "extra-turn": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    player.extraTurns = (player.extraTurns ?? 0) + 1;
    events.push({
      type: "extra-turn-granted",
      playerId,
      sourceCardNumber: execution.context.source.cardNumber,
    });
    return null;
  },
  "trash-top": (effect, ctx) => {
    const { state, execution, events, signals } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    const trashed = player.deck.splice(0, effect.count);
    player.trash.push(...trashed);
    for (const card of trashed) {
      signals.push({
        kind: "card-moved",
        card: { instanceId: card.instanceId, cardNumber: card.cardNumber },
        ownerId: playerId,
        from: "deck",
        to: "trash",
      });
      events.push({
        type: "card-moved",
        playerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        from: "deck",
        to: "trash",
        position: "top",
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "spend-once-per-turn": (effect, ctx) => {
    const { state, execution, events } = ctx;

    if (state.oncePerTurn.includes(effect.key)) {
      execution.queue.length = 0;
      return null;
    }
    state.oncePerTurn.push(effect.key);
    events.push({
      type: "ability-triggered",
      playerId: execution.context.sourcePlayerId,
      sourceCardNumber: execution.context.source.cardNumber,
      sourceInstanceId: execution.context.source.instanceId,
    });
    return null;
  },
  "at-end-of-turn-effect": (effect, ctx) => {
    const { state, execution } = ctx;

    const player = state.players[execution.context.sourcePlayerId];
    player.endOfTurnPrograms = [
      ...(player.endOfTurnPrograms ?? []),
      {
        turn: state.turn,
        source: {
          instanceId: execution.context.source.instanceId,
          cardNumber: execution.context.source.cardNumber,
        },
        effect: effect.effect,
      },
    ];
    return null;
  },
  "order-to-bottom": (effect, ctx) => {
    const { state, execution } = ctx;

    if (effect.also) {
      const { also, ...placement } = effect;
      execution.bindings[effect.binding] = [effect.binding, ...also].flatMap(
        (bind) => execution.bindings[bind] ?? [],
      );
      execution.queue.unshift(placement);
      return null;
    }
    const instanceIds = execution.bindings[effect.binding] ?? [];
    const ownerOf = (instanceId: string): PlayerId =>
      effect.byOwner
        ? (findCardZone(state, instanceId)?.playerId ??
          execution.context.sourcePlayerId)
        : execution.context.sourcePlayerId;
    const owners = [...new Set(instanceIds.map(ownerOf))];
    if (owners.length > 1) {
      const first = state.turnPlayerId;
      for (const owner of [opponentOf(first), first]) {
        const bind = `${effect.binding}-${owner}`;
        execution.bindings[bind] = instanceIds.filter(
          (instanceId) => ownerOf(instanceId) === owner,
        );
        execution.queue.unshift({ ...effect, binding: bind });
      }
      return null;
    }
    const owner = owners[0] ?? execution.context.sourcePlayerId;
    const placeAll = () => {
      execution.queue.unshift({
        kind: "move",
        binding: effect.binding,
        to: effect.to,
      });
    };
    if (instanceIds.length <= 1 && !effect.alternate) {
      placeAll();
      return null;
    }
    if (instanceIds.length === 0) {
      placeAll();
      return null;
    }
    const identities = new Set(
      instanceIds.map(
        (instanceId) => findInstanceCardNumber(state, instanceId) ?? "",
      ),
    );
    if (identities.size <= 1 && !effect.alternate) {
      placeAll();
      return null;
    }
    return {
      kind: "order-to-bottom",
      execution,
      binding: effect.binding,
      to: effect.to,
      ...(effect.alternate ? { alternate: effect.alternate } : {}),
      instanceIds: [...instanceIds],
      ...(owner !== execution.context.sourcePlayerId
        ? { chooserPlayerId: owner }
        : {}),
    };

    return null;
  },
  "shuffle-deck": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const player = state.players[playerId];
    player.deck = shuffleCards(state, playerId, player.deck);
    delete player.knownOwnDeckTop;
    delete state.players[opponentOf(playerId)].knownOpponentDeckTop;
    return null;
  },
  "pick-from-hand": (effect, ctx) => {
    const { state, execution } = ctx;

    const targetPlayerId = resolvePlayer(execution.context, effect.player);
    const hand = state.players[targetPlayerId].hand;
    if (hand.length <= 1 || effect.pick === "random") {
      let picked = hand.map((card) => card.instanceId);
      if (hand.length > 1) {
        const drawn = nextInt(state.rngState, hand.length);
        state.rngState = drawn.state;
        picked = [hand[drawn.value]!.instanceId];
      }
      execution.bindings[effect.bind] = picked;
      flatten(effect.effect, execution.queue);
      return null;
    }
    const shuffled = shuffle(
      hand.map((card) => card.instanceId),
      state.rngState,
    );
    state.rngState = shuffled.state;
    return {
      kind: "blind-hand-pick",
      execution,
      targetPlayerId,
      bind: effect.bind,
      instanceIds: shuffled.items,
      effect: effect.effect,
    };

    return null;
  },
  "trash-life-down-to": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const excess = state.players[playerId].life.length - effect.size;
    if (excess <= 0) return null;
    flatten(
      {
        kind: "select",
        selector: {
          player: effect.player,
          zone: "life",
          position: "top",
          positionCount: excess,
        },
        bind: "trash-life-down-to",
        count: "all",
        effect: {
          kind: "move",
          binding: "trash-life-down-to",
          to: { player: effect.player, zone: "trash" },
        },
      },
      execution.queue,
    );
    return null;
  },
  "trash-hand-down-to": (effect, ctx) => {
    const { state, execution } = ctx;

    const playerId = resolvePlayer(execution.context, effect.player);
    const excess = state.players[playerId].hand.length - effect.size;
    if (excess <= 0) return null;
    flatten(
      {
        kind: "choose",
        selector: {
          player: effect.player,
          zone: "hand",
        },
        bind: "trash-hand-down-to",
        min: excess,
        max: excess,
        ...(effect.player === "opponent"
          ? { chooser: "opponent" as const }
          : {}),
        effect: {
          kind: "move",
          binding: "trash-hand-down-to",
          to: { player: effect.player, zone: "trash" },
        },
      },
      execution.queue,
    );
    return null;
  },
  "reveal-deck-top": (effect, ctx) => {
    const { state, execution, events } = ctx;

    const ownerId = resolvePlayer(execution.context, effect.player);
    const top = state.players[ownerId].deck[0];
    if (top) {
      recordDeckTopKnowledge(state, execution.context.sourcePlayerId, ownerId);
      recordDeckTopKnowledge(state, ownerId, ownerId);
      events.push({
        type: "card-revealed",
        playerId: ownerId,
        cardNumber: top.cardNumber,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  reveal: (effect, ctx) => {
    const { state, execution, events } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    for (const instanceId of instanceIds) {
      const located = findCardZone(state, instanceId);
      if (!located) continue;
      const owner = located.playerId;
      const card = zoneCards(state, owner, located.zone).find(
        (candidate) => candidate.instanceId === instanceId,
      );
      if (!card) continue;
      events.push({
        type: "card-revealed",
        playerId: owner,
        cardNumber: card.cardNumber,
        sourceCardNumber: execution.context.source.cardNumber,
      });
    }
    return null;
  },
  "activate-event": (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const eventId = instanceIds[0];
    if (eventId === undefined) return null;
    const playerId = execution.context.sourcePlayerId;
    const player = state.players[playerId];
    const zone = (["hand", "trash"] as const).find((candidate) =>
      player[candidate].some((card) => card.instanceId === eventId),
    );
    if (!zone) return null;
    const index = player[zone].findIndex((card) => card.instanceId === eventId);
    const [eventCard] = player[zone].splice(index, 1);
    if (!eventCard) return null;
    const entry = getEventMainProgram(eventCard.cardNumber);
    player.trash.push(eventCard);
    events.push({
      type: "event-activated",
      playerId,
      cardNumber: eventCard.cardNumber,
      ...(effect.mainOnly === true ? { mainOnly: true as const } : {}),
    });
    if (!entry) return null;
    if (entry.donMinus) {
      returnDonToDeck(state, playerId, entry.donMinus, eventCard, events);
    }
    if (entry.restDon) {
      player.restedDon.push(...player.activeDon.splice(0, entry.restDon));
    }
    const nested = ctx.executeProgram(
      state,
      { sourcePlayerId: playerId, source: eventCard },
      entry.program,
      db,
    );
    events.push(...nested.events);
    signals.push(...nested.signals);
    if (nested.pending) return nested.pending;
    return null;
  },
  "activate-trigger": (effect, ctx) => {
    const { state, execution, events, signals, db } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const playerId = execution.context.sourcePlayerId;
    const card = state.players[playerId].hand.find(
      (candidate) => candidate.instanceId === instanceIds[0],
    );
    const program = card ? getTriggerProgram(card.cardNumber) : undefined;
    if (!card || !program) return null;
    signals.push({ kind: "trigger-activated", playerId });
    const nested = ctx.executeProgram(
      state,
      { sourcePlayerId: playerId, source: card, viaTrigger: true },
      program,
      db,
    );
    events.push(...nested.events);
    signals.push(...nested.signals);
    if (nested.pending) return nested.pending;
    return null;
  },
  "remember-target": (effect, ctx) => {
    const { state, execution } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const remembered = instanceIds[0];
    const owner = state.players[execution.context.sourcePlayerId].board.find(
      (card) => card.instanceId === execution.context.source.instanceId,
    );
    if (owner && remembered !== undefined) {
      owner.rememberedTarget = { instanceId: remembered, turn: state.turn };
    }
    return null;
  },
  "at-end-of-turn": (effect, ctx) => {
    const { state, execution } = ctx;
    const instanceIds = execution.bindings[effect.binding] ?? [];

    const playerId = execution.context.sourcePlayerId;
    const player = state.players[playerId];
    if (effect.action === "bury") {
      player.endOfTurnPrograms = [
        ...(player.endOfTurnPrograms ?? []),
        {
          turn: state.turn,
          source: {
            instanceId: execution.context.source.instanceId,
            cardNumber: execution.context.source.cardNumber,
          },
          effect: {
            kind: "move",
            binding: END_OF_TURN_OWED_BINDING,
            to: { player: "owner", zone: "deck", position: "bottom" },
          },
          bindings: { [END_OF_TURN_OWED_BINDING]: [...instanceIds] },
        },
      ];
      return null;
    }
    player.endOfTurnCardActions = [
      ...(player.endOfTurnCardActions ?? []),
      ...instanceIds.map((instanceId) => ({
        kind: "set-active" as const,
        instanceId,
        turn: state.turn,
      })),
    ];
    return null;
  },
};
