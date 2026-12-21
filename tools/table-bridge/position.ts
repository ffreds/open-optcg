import {
  applyAction,
  assertGameStateInvariants,
  createGame,
  currentPower,
  donPowerApplies,
  effectiveCost,
  getLegalActions,
  recordDeckTopKnowledge,
  type BoardCard,
  type CardInstance,
  type GameState,
} from "@one-piece-sim/engine-core";
import { cards } from "@one-piece-sim/cards";
import {
  deckBuildsFor,
  deckManifests,
  recommendedDeckFor,
} from "@one-piece-sim/decks";
import type { PlayerId, ResolvedDeck } from "@one-piece-sim/protocol";
import type {
  SimBattle,
  SimCard,
  SimFieldCard,
  SimSide,
  TableSnapshot,
} from "./snapshot.js";

const SEATS = ["p1", "p2"] as const;

export interface ImportedPosition {
  state: GameState;
  simIds: Map<string, string>;
  ownDeck: Record<string, number>;
}

export function other(player: PlayerId): PlayerId {
  return player === "p1" ? "p2" : "p1";
}

function syntheticDeckForLeader(leader: string): string[] {
  const leaderDef = cards.get(leader);
  const wantedColors = new Set(leaderDef?.colors ?? []);
  const colorMatches: string[] = [];
  const fallbackChars: string[] = [];
  for (const def of cards.cards()) {
    if (def.category.toUpperCase() !== "CHARACTER") continue;
    if (fallbackChars.length < 20) fallbackChars.push(def.cardNumber);
    if (
      colorMatches.length < 20 &&
      (def.colors ?? []).some((c) => wantedColors.has(c))
    ) {
      colorMatches.push(def.cardNumber);
    }
    if (colorMatches.length >= 20 && fallbackChars.length >= 20) break;
  }
  const source = colorMatches.length >= 13 ? colorMatches : fallbackChars;
  const out: string[] = [];
  for (const code of source) {
    while (out.length < 50) {
      out.push(code);
      if (out.filter((x) => x === code).length >= 4) break;
    }
    if (out.length >= 50) break;
  }
  return out;
}

function deckListFor(side: SimSide): string[] {
  if (side.deckList) return side.deckList;
  const leader = side.leader.cardNumber;
  const deckId = recommendedDeckFor(leader);
  const manifest =
    (deckId ? deckManifests[deckId] : undefined) ??
    Object.values(deckManifests).find((list) => list.leader === leader);
  if (manifest) {
    return Object.entries(manifest.cards).flatMap(([card, copies]) =>
      Array<string>(copies).fill(card),
    );
  }
  const build = deckBuildsFor(leader)[0];
  if (build) {
    return Object.entries(build.cards).flatMap(([card, copies]) =>
      Array<string>(copies).fill(card),
    );
  }
  return syntheticDeckForLeader(leader);
}

export function countCards(cards: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of cards) counts[card] = (counts[card] ?? 0) + 1;
  return counts;
}

function advanceTo(
  state: GameState,
  turn: number,
  turnPlayer: PlayerId,
): GameState {
  let guard = 0;
  while (state.turn < turn || state.activePlayer !== turnPlayer) {
    if (guard++ > 4 * turn + 8) throw new Error(`could not reach turn ${turn}`);
    const action = getLegalActions(state, state.activePlayer).find(
      (candidate) =>
        candidate.type === "pass" ||
        (candidate.type === "mulligan-decision" &&
          candidate.decision === "keep"),
    );
    if (!action) throw new Error(`no pass on the way to turn ${turn}`);
    state = applyAction(state, { ...action, revision: state.revision }).state;
  }
  return state;
}

class CardPool {
  readonly #remaining: string[];
  #next = 1;

  constructor(
    readonly player: PlayerId,
    list: readonly string[],
  ) {
    this.#remaining = [...list];
  }

  named(cardNumber: string): CardInstance {
    const index = this.#remaining.indexOf(cardNumber);
    if (index >= 0) this.#remaining.splice(index, 1);
    return this.#instance(cardNumber);
  }

  hidden(count: number): CardInstance[] {
    return this.#remaining
      .splice(0, Math.min(count, this.#remaining.length))
      .map((card) => this.#instance(card));
  }

  rest(): CardInstance[] {
    return this.hidden(this.#remaining.length);
  }

  #instance(cardNumber: string): CardInstance {
    return {
      instanceId: `${this.player}-card-${this.#next++}`,
      cardNumber,
    };
  }
}

export function engineCardNumber(simCardNumber: string): string {
  const number = simCardNumber.trim().toUpperCase().split("_")[0]!;
  if (!cards.get(number)) {
    throw new Error(`${simCardNumber} is not a card this engine knows`);
  }
  return number;
}

export function unknownCards(simCardNumbers: readonly string[]): string[] {
  return [
    ...new Set(
      simCardNumbers
        .map((number) => number.trim().toUpperCase().split("_")[0]!)
        .filter((number) => !cards.get(number)),
    ),
  ];
}

function cardNumbersOn(side: SimSide): string[] {
  return [
    side.leader.cardNumber,
    ...(side.deckList ?? []),
    ...(Array.isArray(side.hand) ? side.hand.map((c) => c.cardNumber) : []),
    ...side.characters.map((c) => c.cardNumber),
    ...(side.stage ? [side.stage.cardNumber] : []),
    ...side.trash.map((c) => c.cardNumber),
    ...(side.faceUpLife
      ? side.faceUpLife.map((entry) => entry.card.cardNumber)
      : []),
    ...(side.knownDeckTop ? [side.knownDeckTop.cardNumber] : []),
  ];
}

function assertKnownCards(snapshot: TableSnapshot): void {
  const missing = (side: SimSide): string[] =>
    unknownCards(cardNumbersOn(side));
  const own = snapshot.seat;
  const parts = [
    { whose: "the AI's deck", numbers: missing(snapshot.players[own]) },
    {
      whose: "the other deck",
      numbers: missing(snapshot.players[other(own)]),
    },
  ].filter((part) => part.numbers.length > 0);
  if (parts.length === 0) return;
  throw new Error(
    `cards this engine does not know: ${parts
      .map((part) => `${part.whose} has ${part.numbers.join(", ")}`)
      .join("; ")}`,
  );
}

export function normalized(snapshot: TableSnapshot): TableSnapshot {
  assertKnownCards(snapshot);
  const card = <T extends { cardNumber: string }>(entry: T): T => ({
    ...entry,
    cardNumber: engineCardNumber(entry.cardNumber),
  });
  const side = (entry: SimSide): SimSide => ({
    ...entry,
    ...(entry.deckList
      ? { deckList: entry.deckList.map(engineCardNumber) }
      : {}),
    leader: card(entry.leader),
    hand: Array.isArray(entry.hand) ? entry.hand.map(card) : entry.hand,
    characters: entry.characters.map(card),
    stage: entry.stage ? card(entry.stage) : null,
    trash: entry.trash.map(card),
    ...(entry.deck ? { deck: entry.deck.map(card) } : {}),
    ...(entry.lifeCards ? { lifeCards: entry.lifeCards.map(card) } : {}),
    ...(entry.faceUpLife
      ? {
          faceUpLife: entry.faceUpLife.map((item) => ({
            index: item.index,
            card: card(item.card),
          })),
        }
      : {}),
    ...(entry.knownDeckTop ? { knownDeckTop: card(entry.knownDeckTop) } : {}),
  });
  const step = snapshot.step;
  return {
    ...snapshot,
    step:
      step.kind === "effect"
        ? {
            ...step,
            revealed: step.revealed.map(card),
            ...(step.sourceCard
              ? { sourceCard: step.sourceCard.toUpperCase().split("_")[0]! }
              : {}),
          }
        : step.kind === "trigger"
          ? { ...step, ...(step.card ? { card: card(step.card) } : {}) }
          : step,
    players: { p1: side(snapshot.players.p1), p2: side(snapshot.players.p2) },
  };
}

export function importPosition(simSnapshot: TableSnapshot): ImportedPosition {
  const snapshot = normalized(simSnapshot);
  const lists = {
    p1: deckListFor(snapshot.players.p1),
    p2: deckListFor(snapshot.players.p2),
  };
  const deck = (player: PlayerId): ResolvedDeck => ({
    leader: snapshot.players[player].leader.cardNumber,
    cards: lists[player],
  });
  const startingPlayer =
    snapshot.first ??
    (snapshot.turn % 2 === 1
      ? snapshot.turnPlayer
      : other(snapshot.turnPlayer));
  let state = createGame({
    gameId: "optcgsim",
    p1: deck("p1"),
    p2: deck("p2"),
    seed: "optcgsim",
    startingPlayer,
  });
  if (snapshot.step.kind !== "mulligan") {
    state = advanceTo(state, snapshot.turn, snapshot.turnPlayer);
  }

  const simIds = new Map<string, string>();
  const triggerStep =
    snapshot.step.kind === "trigger" && snapshot.step.card
      ? snapshot.step
      : undefined;
  let triggerCard: CardInstance | undefined;
  const turnOffset = state.turn - snapshot.turn;
  for (const player of SEATS) {
    const placedTrigger = placeSide(
      state,
      player,
      snapshot.players[player],
      lists[player],
      simIds,
      snapshot.step.kind === "mulligan",
      snapshot.seat,
      turnOffset,
      triggerStep && player === snapshot.seat ? triggerStep.card : undefined,
    );
    if (placedTrigger) triggerCard = placedTrigger;
  }
  state.pendingEffect = null;
  state.pendingTrigger = null;
  state.activeAttack = null;
  state.turnPlayerId = snapshot.turnPlayer;
  const step = snapshot.step;
  let activeBattleSpec: SimBattle | undefined;
  const setBattle = (battle: SimBattle): void => {
    const engineId = (simId: string): string => {
      for (const [id, sim] of simIds) if (sim === simId) return id;
      throw new Error(`the attack names ${simId}, which is not on the table`);
    };
    const attacker = engineId(battle.attacker);
    const attackerPlayer = snapshot.turnPlayer;
    activeBattleSpec = battle;
    state.activeAttack = {
      attackerPlayerId: attackerPlayer,
      defenderPlayerId: other(attackerPlayer),
      attackerInstanceId: attacker,
      targetInstanceId: engineId(battle.target),
      battleAttackBonus: 0,
      counterPower: battle.counterPower ?? 0,
    };
  };
  if (step.kind === "mulligan") {
    if (state.activePlayer !== snapshot.seat) {
      const keep = getLegalActions(state, state.activePlayer).find(
        (action) => action.type === "mulligan-decision",
      );
      if (keep) {
        state = applyAction(state, { ...keep, revision: state.revision }).state;
      }
    }
  } else if (step.kind === "trigger" && triggerCard) {
    if (step.battle) setBattle(step.battle);
    state.phase = "trigger";
    state.activePlayer = snapshot.seat;
    state.pendingTrigger = {
      playerId: snapshot.seat,
      card: triggerCard,
      ...(step.battle
        ? {}
        : { resume: { phase: "main", playerId: snapshot.turnPlayer } }),
    };
  } else if (
    step.kind === "main" ||
    step.kind === "effect" ||
    step.kind === "trigger"
  ) {
    if (
      step.kind === "effect" &&
      step.battle &&
      snapshot.turnPlayer !== snapshot.seat
    ) {
      setBattle(step.battle);
      state.phase = "block";
      state.activePlayer = snapshot.seat;
    } else {
      state.phase = "main";
      state.activePlayer = snapshot.turnPlayer;
    }
  } else {
    state.phase = step.kind;
    state.activePlayer = other(snapshot.turnPlayer);
    setBattle(step);
  }

  // Run history/activations/cost for both seats after turnPlayerId/activeAttack are set and before carryPower so static power layers see them.
  for (const player of SEATS) {
    carryTurnHistory(state, player, snapshot.players[player]);
    carryActivations(state, player, snapshot.players[player], simIds);
    carryCost(state, player, snapshot.players[player], simIds);
  }
  for (const player of [other(snapshot.turnPlayer), snapshot.turnPlayer]) {
    carryPower(state, player, snapshot.players[player], simIds);
  }
  if (state.activeAttack && activeBattleSpec) {
    state.activeAttack.battleAttackBonus =
      activeBattleSpec.attackPower -
      currentPower(
        state,
        state.activeAttack.attackerPlayerId,
        state.activeAttack.attackerInstanceId,
      );
  }

  assertGameStateInvariants(state, { exactDonCount: false });
  return {
    state,
    simIds,
    ownDeck: countCards(lists[snapshot.seat]),
  };
}

function placeSide(
  state: GameState,
  player: PlayerId,
  side: SimSide,
  list: readonly string[],
  simIds: Map<string, string>,
  mulligan: boolean,
  viewerSeat: PlayerId,
  turnOffset: number,
  pendingTriggerCard?: SimCard,
): CardInstance | undefined {
  const mapTurn = (t: number | undefined): number =>
    t === undefined ? state.turn : Math.max(state.turn, t + turnOffset);
  const target = state.players[player];
  const pool = new CardPool(player, list);
  const named = (card: { id: string; cardNumber: string }): CardInstance => {
    const instance = pool.named(card.cardNumber);
    simIds.set(instance.instanceId, card.id);
    return instance;
  };
  const triggerInstance = pendingTriggerCard
    ? named(pendingTriggerCard)
    : undefined;

  const don = [
    ...target.donDeck,
    ...target.activeDon,
    ...target.restedDon,
    ...target.leaderAttachedDon,
    ...target.board.flatMap((card) => card.attachedDon ?? []),
  ];
  const takeDon = (count: number): string[] => don.splice(0, count);

  const field = (card: SimFieldCard): BoardCard => {
    const instance = named(card);
    if (card.effectsNegated) {
      state.negatedEffects = [
        ...(state.negatedEffects ?? []),
        { instanceId: instance.instanceId, expiresAtTurn: state.turn },
      ];
    }
    const keywords = new Set(card.keywords ?? []);
    return {
      ...instance,
      rested: card.rested,
      attachedDon: takeDon(card.don),
      playedTurn: card.playedThisTurn ? state.turn : state.turn - 1,
      ...(card.powerModifiers?.length
        ? {
            powerModifiers: card.powerModifiers.map((mod) => ({
              amount: mod.amount,
              expiresAtTurn: mapTurn(mod.expiresAtTurn),
              ...(mod.battleScoped ? { battleScoped: true as const } : {}),
            })),
          }
        : {}),
      ...(card.basePowerOverrides?.length
        ? {
            basePowerOverrides: card.basePowerOverrides.map((entry) => ({
              value: entry.value,
              expiresAtTurn: mapTurn(entry.expiresAtTurn),
            })),
          }
        : {}),
      ...(card.costModifiers?.length
        ? {
            costModifiers: card.costModifiers.map((mod) => ({
              amount: mod.amount,
              expiresAtTurn: mapTurn(mod.expiresAtTurn),
            })),
          }
        : {}),
      ...(card.cannotAttackUntilTurn !== undefined
        ? { cannotAttackUntilTurn: mapTurn(card.cannotAttackUntilTurn) }
        : card.cannotAttack
          ? { cannotAttackUntilTurn: state.turn }
          : {}),
      ...(card.cannotRestUntilTurn !== undefined
        ? { cannotRestUntilTurn: mapTurn(card.cannotRestUntilTurn) }
        : {}),
      ...(card.cannotRefresh ? { cannotRefreshUntilTurn: state.turn + 2 } : {}),
      ...(card.cannotBlock ? { blockerDisabledUntilTurn: state.turn } : {}),
      ...(card.attacksActive ? { attacksActiveUntilTurn: state.turn } : {}),
      ...(keywords.has("Blocker")
        ? { blockerUntilTurn: mapTurn(card.keywordExpiries?.Blocker) }
        : {}),
      ...(keywords.has("Rush")
        ? { rushUntilTurn: mapTurn(card.keywordExpiries?.Rush) }
        : {}),
      ...(keywords.has("Rush: Character")
        ? {
            rushCharacterUntilTurn: mapTurn(
              card.keywordExpiries?.["Rush: Character"],
            ),
          }
        : {}),
      ...(keywords.has("Double Attack")
        ? {
            doubleAttackUntilTurn: mapTurn(
              card.keywordExpiries?.["Double Attack"],
            ),
          }
        : {}),
      ...(keywords.has("Banish")
        ? { banishUntilTurn: mapTurn(card.keywordExpiries?.Banish) }
        : {}),
      ...(keywords.has("Unblockable")
        ? {
            unblockableUntilTurn: mapTurn(card.keywordExpiries?.Unblockable),
          }
        : {}),
    };
  };

  target.leaderCardNumber = side.leader.cardNumber;
  target.leaderRested = side.leader.rested;
  target.leaderAttachedDon = takeDon(side.leader.don);
  target.leaderPowerModifiers = (side.leader.powerModifiers ?? []).map(
    (mod) => ({
      amount: mod.amount,
      expiresAtTurn: mapTurn(mod.expiresAtTurn),
      ...(mod.battleScoped ? { battleScoped: true as const } : {}),
    }),
  );
  if (side.leader.basePowerOverrides?.length) {
    target.leaderBasePowers = side.leader.basePowerOverrides.map((entry) => ({
      value: entry.value,
      expiresAtTurn: mapTurn(entry.expiresAtTurn),
    }));
  }
  const leaderKeywords = new Set(side.leader.keywords ?? []);
  if (side.leader.cannotAttackUntilTurn !== undefined) {
    target.leaderCannotAttackUntilTurn = mapTurn(
      side.leader.cannotAttackUntilTurn,
    );
  } else if (side.leader.cannotAttack) {
    target.leaderCannotAttackUntilTurn = state.turn;
  }
  if (side.leader.cannotRefresh) {
    target.leaderCannotRefreshUntilTurn = state.turn + 2;
  }
  if (side.leader.attacksActive) {
    target.leaderAttacksActiveUntilTurn = state.turn;
  }
  if (leaderKeywords.has("Blocker")) target.leaderBlockerUntilTurn = state.turn;
  if (leaderKeywords.has("Double Attack")) {
    target.leaderDoubleAttackUntilTurn = state.turn;
  }
  if (leaderKeywords.has("Banish")) target.leaderBanishUntilTurn = state.turn;
  if (leaderKeywords.has("Unblockable")) {
    target.leaderUnblockableUntilTurn = state.turn;
  }
  if (side.onPlayNegated) {
    target.onPlayNegatedUntilTurn = state.turn;
  }
  simIds.set(`${player}-leader`, side.leader.id);
  target.board = side.characters.map(field);
  target.stage = side.stage
    ? { ...named(side.stage), rested: side.stage.rested }
    : null;
  target.trash = side.trash.map(named);
  target.hand = Array.isArray(side.hand)
    ? side.hand.map(named)
    : pool.hidden(side.hand);
  // Reserve known face-up Life and deck-top cards from pool before drawing hidden fillers so card conservation holds.
  const faceUpByIndex = new Map<number, CardInstance>();
  for (const entry of side.faceUpLife ?? []) {
    if (entry.index >= 0 && entry.index < side.life) {
      faceUpByIndex.set(entry.index, { ...named(entry.card), faceUp: true });
    }
  }
  const deckTop =
    !side.deck && side.knownDeckTop && side.deckCount > 0
      ? named(side.knownDeckTop)
      : undefined;
  target.life = side.lifeCards
    ? side.lifeCards.map(named)
    : Array.from({ length: side.life }, (_, idx) => {
        const revealed = faceUpByIndex.get(idx);
        return revealed ?? pool.hidden(1)[0]!;
      }).filter(Boolean);
  target.deck = side.deck
    ? side.deck.map(named)
    : deckTop
      ? [deckTop, ...pool.rest().slice(0, Math.max(0, side.deckCount - 1))]
      : pool.rest().slice(0, side.deckCount);
  if (deckTop) {
    recordDeckTopKnowledge(state, viewerSeat, player);
  }
  // Engine pre-places 1 DON!! at setup (counted as first DON!! Phase) before the sim shows it; keep in sync with shadow.ts.
  const preplaced =
    mulligan || (state.turn === 1 && player !== state.turnPlayerId) ? 1 : 0;
  target.activeDon = takeDon(side.don.active + preplaced);
  target.restedDon = takeDon(side.don.rested);
  target.donDeck = don;
  return triggerInstance;
}

function carryTurnHistory(
  state: GameState,
  player: PlayerId,
  side: SimSide,
): void {
  if (side.handTrashedThisTurn) {
    state.handTrashedByEffectOnTurn = {
      ...state.handTrashedByEffectOnTurn,
      [player]: state.turn,
    };
  }
  if (side.characterKoedThisTurn) {
    state.characterKoedOnTurn = {
      ...state.characterKoedOnTurn,
      [player]: state.turn,
    };
  }
  if (side.maxEventCostThisTurn && side.maxEventCostThisTurn > 0) {
    state.eventsActivatedOnTurn = {
      turn: state.turn,
      ...state.eventsActivatedOnTurn,
      [player]: side.maxEventCostThisTurn,
    };
  }
}

function carryActivations(
  state: GameState,
  player: PlayerId,
  side: SimSide,
  simIds: Map<string, string>,
): void {
  const engineIdOf = new Map(
    [...simIds].map(([engineId, simId]) => [simId, engineId]),
  );
  for (const card of [side.leader, ...side.characters, side.stage]) {
    if (!card?.activatedThisTurn) continue;
    const instanceId = engineIdOf.get(card.id);
    if (!instanceId) continue;
    state.oncePerTurn.push(
      `${state.turn}:${player}:${instanceId}:activate-main`,
      `${state.turn}:${player}:${instanceId}:on-opponent-attack`,
      `${state.turn}:${player}:${instanceId}:leader-watcher`,
    );
    if (card === side.leader && side.leader.cardNumber === "OP15-058") {
      state.oncePerTurn.push(`${state.turn}:${player}:enel-leader`);
    }
  }
}

function carryCost(
  state: GameState,
  player: PlayerId,
  side: SimSide,
  simIds: Map<string, string>,
): void {
  const target = state.players[player];
  const engineIdOf = new Map(
    [...simIds].map(([engineId, simId]) => [simId, engineId]),
  );
  for (const card of side.characters) {
    if (card.cost === undefined) continue;
    const instanceId = engineIdOf.get(card.id);
    if (!instanceId) continue;
    const boardCard = target.board.find(
      (candidate) => candidate.instanceId === instanceId,
    );
    if (!boardCard) continue;
    const difference = card.cost - effectiveCost(state, player, boardCard);
    if (difference === 0) continue;
    boardCard.costModifiers = [
      ...(boardCard.costModifiers ?? []),
      { amount: difference, expiresAtTurn: state.turn },
    ];
  }
}

function carryPower(
  state: GameState,
  player: PlayerId,
  side: SimSide,
  simIds: Map<string, string>,
): void {
  const target = state.players[player];
  const engineIdOf = new Map(
    [...simIds].map(([engineId, simId]) => [simId, engineId]),
  );
  const fields = [side.leader, ...side.characters];
  for (const card of fields) {
    if (card.power === undefined) continue;
    const instanceId = engineIdOf.get(card.id);
    if (!instanceId) continue;
    const difference =
      card.power -
      currentPower(state, player, instanceId, donPowerApplies(state, player));
    if (difference === 0) continue;
    const modifier = { amount: difference, expiresAtTurn: state.turn };
    if (instanceId === `${player}-leader`) {
      target.leaderPowerModifiers.push(modifier);
    } else {
      const boardCard = target.board.find(
        (candidate) => candidate.instanceId === instanceId,
      );
      if (boardCard) {
        boardCard.powerModifiers = [
          ...(boardCard.powerModifiers ?? []),
          modifier,
        ];
      }
    }
  }
}
