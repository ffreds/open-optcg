import {
  type CardDatabase,
  cards as defaultCardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import type { CardInstance, GameState } from "./model.js";
import { effectiveCost } from "./queries.js";
import { activeDonOwner, fieldDonCount } from "./don.js";
import type {
  MechanicPendingChoice,
  MechanicResult,
  MechanicSignal,
} from "./mechanic-dsl.js";
import { replacementRegistry } from "./replacement-eligibility.js";
import { currentPowerOfBoardCard, selectCards } from "./mechanic-conditions.js";
import {
  choiceCandidates,
  continueExecution,
  effectPlayableCandidates,
  faceDownOption,
  findCardZone,
  flatten,
  formatOrderOption,
  formatSplitOrderOption,
  opponentOf,
  orderReactionOptions,
  parseFaceDownOption,
  parseOrderOption,
  parseOrderSplit,
  playOntoBoard,
  resolvePlayer,
} from "./mechanics.js";

type GiftChoice = Extract<MechanicPendingChoice, { kind: "give-rested-don" }>;

function giftOwner(
  state: GameState,
  pending: GiftChoice,
  recipient: string,
): PlayerId {
  const opponent = opponentOf(pending.playerId);
  return pending.eitherOwner &&
    (recipient === `${opponent}-leader` ||
      state.players[opponent].board.some(
        (card) => card.instanceId === recipient,
      ))
    ? opponent
    : pending.playerId;
}

function giftPools(
  state: GameState,
  pending: GiftChoice,
  ownerId: PlayerId,
): string[][] {
  const player = state.players[ownerId];
  // OP15-023 Q2/Q3 lets the chooser pick active vs rested DON!! from cost area; drain rested first for self, active first for opponent.
  return pending.from === "cost-area"
    ? pending.eitherOwner &&
      ownerId === pending.execution.context.sourcePlayerId
      ? [player.restedDon, player.activeDon]
      : [player.activeDon, player.restedDon]
    : pending.from === "active"
      ? [player.activeDon]
      : [player.restedDon];
}

function giftCeiling(
  state: GameState,
  pending: GiftChoice,
  recipient: string,
): number {
  const held = giftPools(state, pending, giftOwner(state, pending, recipient))
    .map((pool) => pool.length)
    .reduce((sum, size) => sum + size, 0);
  return Math.min(pending.count, held);
}

const fewerGiftOption = (recipient: string, count: number): string =>
  `give:${recipient}:${String(count)}`;

export function parseGiftOption(
  state: GameState,
  pending: GiftChoice,
  optionId: string,
): { recipient: string; count: number } | undefined {
  if (pending.eligibleInstanceIds.includes(optionId)) {
    return {
      recipient: optionId,
      count: giftCeiling(state, pending, optionId),
    };
  }
  const match = /^give:(.+):(\d+)$/.exec(optionId);
  if (!match) return undefined;
  const recipient = match[1]!;
  const count = Number(match[2]);
  if (
    !pending.eligibleInstanceIds.includes(recipient) ||
    count < 1 ||
    count >= giftCeiling(state, pending, recipient)
  ) {
    return undefined;
  }
  return { recipient, count };
}

export function getMechanicChoiceOptions(
  state: GameState,
  pending: MechanicPendingChoice,
  db: CardDatabase = defaultCardDatabase,
): string[] {
  if (pending.kind === "optional") return ["apply", "skip"];
  if (pending.kind === "choice") {
    return pending.branches.map((branch) => branch.id);
  }
  if (pending.kind === "area-replacement") {
    return state.players[pending.playerId].board.map(
      (character) => character.instanceId,
    );
  }
  if (pending.kind === "order-to-bottom") {
    // Only one canonical order is listed to avoid factorial options; applyAction accepts any permutation from the caller.
    const order = pending.instanceIds.map((_, index) => index);
    if (!pending.alternate) return [formatOrderOption(order)];
    // Bandai OP15-066 ruling 1: cards cannot be split between ends, so only all-at-0 and all-at-N are offered (caller permutes within).
    return [
      formatSplitOrderOption(order, 0),
      formatSplitOrderOption(order, order.length),
    ];
  }
  if (pending.kind === "rest-opponent-cards") {
    return [
      ...pending.eligibleInstanceIds,
      ...(state.players[pending.targetPlayerId].activeDon.length > 0
        ? ["don"]
        : []),
      "skip",
    ];
  }
  if (pending.kind === "give-rested-don") {
    return [
      ...pending.eligibleInstanceIds,
      ...pending.eligibleInstanceIds.flatMap((recipient) => {
        const fewer: string[] = [];
        for (
          let count = giftCeiling(state, pending, recipient) - 1;
          count >= 1;
          count -= 1
        ) {
          fewer.push(fewerGiftOption(recipient, count));
        }
        return fewer;
      }),
      "skip",
    ];
  }
  if (pending.kind === "blind-hand-pick") {
    // Hidden-info invariant: emit positional options, never instanceIds, so callers/UI/visibleCardNumbers cannot resolve hand card identity.
    return pending.instanceIds.map((_, index) => faceDownOption(index));
  }
  if (pending.kind === "order-reactions") {
    return orderReactionOptions(pending.reactions);
  }
  if (pending.kind === "return-don-choice") {
    const available = fieldDonCount(
      state,
      resolvePlayer(pending.execution.context, pending.player),
    );
    const counts: string[] = [];
    for (let count = pending.min; count <= available; count += 1) {
      counts.push(`return:${String(count)}`);
    }
    return counts;
  }
  const eligible = choiceCandidates(
    state,
    pending,
    effectPlayableCandidates(
      state,
      selectCards(
        state,
        pending.execution.context,
        pending.selector,
        pending.execution.bindings,
        db,
      ),
      pending.effect,
      pending.bind,
      db,
    ),
  );
  let options = eligible
    .map((card) => card.instanceId)
    .filter((instanceId) => !pending.selected.includes(instanceId));
  const firstDon = options.find(
    (instanceId) => activeDonOwner(state, instanceId) !== undefined,
  );
  options = options.filter(
    (instanceId) =>
      instanceId === firstDon ||
      activeDonOwner(state, instanceId) === undefined,
  );
  if (
    pending.distinctNames ||
    pending.maxTotalCost !== undefined ||
    pending.maxTotalPower !== undefined
  ) {
    const selectedCards = eligible.filter((card) =>
      pending.selected.includes(card.instanceId),
    );
    const costPlayerOf = (card: CardInstance): PlayerId =>
      pending.selector.player === "either"
        ? (findCardZone(state, card.instanceId)?.playerId ??
          pending.execution.context.sourcePlayerId)
        : resolvePlayer(pending.execution.context, pending.selector.player);
    if (pending.distinctNames) {
      const chosenNames = new Set(
        selectedCards.map((card) => db.require(card.cardNumber).name),
      );
      options = options.filter((instanceId) => {
        const card = eligible.find(
          (candidate) => candidate.instanceId === instanceId,
        );
        return card
          ? !chosenNames.has(db.require(card.cardNumber).name)
          : false;
      });
    }
    if (pending.maxTotalCost !== undefined) {
      const used = selectedCards.reduce(
        (total, card) =>
          total + effectiveCost(state, costPlayerOf(card), card, db),
        0,
      );
      const remaining = pending.maxTotalCost - used;
      options = options.filter((instanceId) => {
        const card = eligible.find(
          (candidate) => candidate.instanceId === instanceId,
        );
        return card
          ? effectiveCost(state, costPlayerOf(card), card, db) <= remaining
          : false;
      });
    }
    if (pending.maxTotalPower !== undefined) {
      const powerOf = (card: CardInstance): number =>
        currentPowerOfBoardCard(state, costPlayerOf(card), card.instanceId, db);
      const used = selectedCards.reduce(
        (total, card) => total + powerOf(card),
        0,
      );
      const remaining = pending.maxTotalPower - used;
      options = options.filter((instanceId) => {
        const card = eligible.find(
          (candidate) => candidate.instanceId === instanceId,
        );
        return card ? powerOf(card) <= remaining : false;
      });
    }
  }
  const mayStop =
    !pending.exhaustive ||
    options.length === 0 ||
    pending.max <= pending.selected.length;
  if (mayStop && pending.selected.length >= pending.min) options.push("done");
  return options;
}

export function takeForcedChoices(
  state: GameState,
  pending: MechanicPendingChoice,
  db: CardDatabase,
): void {
  if (pending.kind !== "cards" || !pending.exhaustive) return;
  const candidates = (choice: MechanicPendingChoice): string[] =>
    getMechanicChoiceOptions(state, choice, db).filter(
      (option) => option !== "done",
    );
  while (pending.selected.length < pending.max) {
    const options = candidates(pending);
    if (options.length === 0) return;
    if (options.length === 1) {
      pending.selected.push(options[0] as string);
      continue;
    }
    if (pending.selected.length + options.length > pending.max) return;
    const probe: MechanicPendingChoice = {
      ...pending,
      selected: [...pending.selected],
    };
    for (const option of options) {
      probe.selected.push(option);
      const left = candidates(probe);
      const crowdedOut = options.some(
        (other) => !probe.selected.includes(other) && !left.includes(other),
      );
      if (crowdedOut) return;
    }
    pending.selected.push(...options);
    return;
  }
}

export function resolveMechanicChoice(
  state: GameState,
  pending: MechanicPendingChoice,
  optionId: string,
  db: CardDatabase = defaultCardDatabase,
): MechanicResult {
  if (pending.kind === "order-reactions") {
    throw new Error("ORDER_REACTIONS_RESOLVED_BY_QUEUE");
  }
  if (pending.kind === "optional") {
    if (optionId !== "apply" && optionId !== "skip") {
      throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    }
    if (optionId === "apply") flatten(pending.effect, pending.execution.queue);
    return continueExecution(state, pending.execution, db);
  }
  if (pending.kind === "return-don-choice") {
    const count = Number(optionId.slice("return:".length));
    if (
      !optionId.startsWith("return:") ||
      !Number.isInteger(count) ||
      count < pending.min ||
      count >
        fieldDonCount(
          state,
          resolvePlayer(pending.execution.context, pending.player),
        )
    ) {
      throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    }
    flatten(
      {
        kind: "sequence",
        effects: [
          { kind: "return-don", player: pending.player, count },
          pending.effect,
        ],
      },
      pending.execution.queue,
    );
    return continueExecution(state, pending.execution, db);
  }
  if (pending.kind === "choice") {
    const branch = pending.branches.find(
      (candidate) => candidate.id === optionId,
    );
    if (!branch) throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    // Record [Once Per Turn] replacement usage only when taken here, not when offered, so declining does not spend it.
    if (optionId.startsWith("replace:") && pending.chooserPlayerId) {
      const protectorId = optionId.slice("replace:".length);
      const protectorCardNumber =
        protectorId === `${pending.chooserPlayerId}-leader`
          ? state.players[pending.chooserPlayerId].leaderCardNumber
          : state.players[pending.chooserPlayerId].board.find(
              (card) => card.instanceId === protectorId,
            )?.cardNumber;
      const entry =
        protectorCardNumber === undefined
          ? undefined
          : replacementRegistry.get(protectorCardNumber);
      if (entry?.oncePerTurn) {
        state.oncePerTurn.push(
          `${state.turn}:${pending.chooserPlayerId}:${protectorId}:replacement`,
        );
      }
    }
    if (branch.effect) flatten(branch.effect, pending.execution.queue);
    return continueExecution(state, pending.execution, db);
  }
  if (pending.kind === "area-replacement") {
    const player = state.players[pending.playerId];
    const boardIndex = player.board.findIndex(
      (character) => character.instanceId === optionId,
    );
    if (boardIndex < 0) throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    const [trashed] = player.board.splice(boardIndex, 1);
    if (!trashed) throw new Error(`MISSING_MECHANIC_CARD: ${optionId}`);
    player.restedDon.push(...(trashed.attachedDon ?? []));
    player.trash.push({
      instanceId: trashed.instanceId,
      cardNumber: trashed.cardNumber,
    });
    if (pending.ownTrigger) {
      // Remove the Trigger card from trash before playing it so it resolves as its own Trigger rather than a trash-recurred play.
      const waiting = player.trash.findIndex(
        (card) => card.instanceId === pending.card.instanceId,
      );
      if (waiting >= 0) player.trash.splice(waiting, 1);
    }
    const placement = playOntoBoard(
      state,
      pending.playerId,
      pending.card.instanceId,
      pending.rested,
      pending.execution.context,
    );
    const continued = continueExecution(state, pending.execution, db);
    return {
      pending: continued.pending,
      events: [
        {
          type: "character-trashed",
          playerId: pending.playerId,
          cardInstanceId: trashed.instanceId,
          cardNumber: trashed.cardNumber,
          reason: "character-area-limit",
        },
        ...placement.events,
        ...continued.events,
      ],
      signals: [...placement.signals, ...continued.signals],
    };
  }
  if (pending.kind === "blind-hand-pick") {
    const index = parseFaceDownOption(optionId, pending.instanceIds.length);
    if (index === undefined) {
      throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    }
    pending.execution.bindings[pending.bind] = [pending.instanceIds[index]!];
    flatten(pending.effect, pending.execution.queue);
    return continueExecution(state, pending.execution, db);
  }
  if (pending.kind === "order-to-bottom") {
    const order = parseOrderOption(optionId, pending.instanceIds.length);
    if (!order) {
      throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    }
    const execution = pending.execution;
    const ordered = order.map((index) => pending.instanceIds[index]!);
    const atPrimary = pending.alternate
      ? (parseOrderSplit(optionId, ordered.length) ?? ordered.length)
      : ordered.length;
    // Bandai OP15-066 ruling 1: all cards go to one end (top or bottom), never split between them.
    if (atPrimary !== 0 && atPrimary !== ordered.length) {
      throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
    }
    execution.bindings[pending.binding] = ordered.slice(0, atPrimary);
    if (pending.alternate && atPrimary < ordered.length) {
      const rest = `${pending.binding}-alternate`;
      execution.bindings[rest] = ordered.slice(atPrimary);
      execution.queue.unshift({
        kind: "move",
        binding: rest,
        to: pending.alternate,
      });
    }
    if (atPrimary > 0) {
      execution.queue.unshift({
        kind: "move",
        binding: pending.binding,
        to: pending.to,
      });
    }
    return continueExecution(state, execution, db);
  }
  if (pending.kind === "rest-opponent-cards") {
    const events: PublicEvent[] = [];
    const restSignals: MechanicSignal[] = [];
    const target = state.players[pending.targetPlayerId];
    let eligibleInstanceIds = pending.eligibleInstanceIds;
    if (optionId === "don") {
      const moved = target.activeDon.splice(0, 1);
      if (moved.length === 0) throw new Error("INVALID_MECHANIC_OPTION: don");
      target.restedDon.push(...moved);
    } else if (optionId !== "skip") {
      if (!eligibleInstanceIds.includes(optionId)) {
        throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
      }
      const card = target.board.find((entry) => entry.instanceId === optionId);
      if (!card) throw new Error(`MISSING_MECHANIC_CARD: ${optionId}`);
      card.rested = true;
      events.push({
        type: "character-rested",
        playerId: pending.targetPlayerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        sourceCardNumber: pending.execution.context.source.cardNumber,
      });
      restSignals.push({
        kind: "card-rested",
        card: { instanceId: card.instanceId, cardNumber: card.cardNumber },
        ownerId: pending.targetPlayerId,
        sourcePlayerId: pending.execution.context.sourcePlayerId,
        sourceIsCharacter:
          db.get(pending.execution.context.source.cardNumber)?.category ===
          "character",
      });
      eligibleInstanceIds = eligibleInstanceIds.filter(
        (candidate) => candidate !== optionId,
      );
    }
    if (
      optionId !== "skip" &&
      pending.remaining > 1 &&
      (eligibleInstanceIds.length > 0 || target.activeDon.length > 0)
    ) {
      return {
        pending: {
          ...pending,
          eligibleInstanceIds,
          remaining: pending.remaining - 1,
        },
        events,
        signals: restSignals,
      };
    }
    const continued = continueExecution(state, pending.execution, db);
    return {
      ...continued,
      events: [...events, ...continued.events],
      signals: [...restSignals, ...continued.signals],
    };
  }
  if (pending.kind === "give-rested-don") {
    const events: PublicEvent[] = [];
    if (optionId !== "skip") {
      const gift = parseGiftOption(state, pending, optionId);
      if (!gift) throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
      const ownerId = giftOwner(state, pending, gift.recipient);
      const player = state.players[ownerId];
      const moved: string[] = [];
      for (const pool of giftPools(state, pending, ownerId)) {
        if (moved.length >= gift.count) break;
        moved.push(...pool.splice(0, gift.count - moved.length));
      }
      if (gift.recipient === `${ownerId}-leader`) {
        player.leaderAttachedDon.push(...moved);
      } else {
        const target = player.board.find(
          (card) => card.instanceId === gift.recipient,
        );
        if (!target) {
          throw new Error(`MISSING_MECHANIC_CARD: ${gift.recipient}`);
        }
        target.attachedDon ??= [];
        target.attachedDon.push(...moved);
      }
      events.push({
        type: "don-attached",
        playerId: ownerId,
        targetInstanceId: gift.recipient,
        count: moved.length,
      });
    }
    const continued = continueExecution(state, pending.execution, db);
    return {
      ...continued,
      events: [...events, ...continued.events],
    };
  }
  const options = getMechanicChoiceOptions(state, pending, db);
  if (!options.includes(optionId)) {
    throw new Error(`INVALID_MECHANIC_OPTION: ${optionId}`);
  }
  if (optionId !== "done") pending.selected.push(optionId);
  takeForcedChoices(state, pending, db);
  if (
    optionId !== "done" &&
    pending.selected.length < pending.max &&
    getMechanicChoiceOptions(state, pending, db).some(
      (option) => option !== "done",
    )
  ) {
    return { pending, events: [], signals: [] };
  }
  pending.execution.bindings[pending.bind] = [...pending.selected];
  flatten(pending.effect, pending.execution.queue);
  return continueExecution(state, pending.execution, db);
}
