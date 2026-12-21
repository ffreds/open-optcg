import {
  cards as defaultCardDatabase,
  clauseText,
  hasCardName,
  type CardDatabase,
  type ClauseMarker,
} from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import { getCounterEventProgram } from "./card-mechanics.js";
import {
  attackBannedByOwnText,
  characterEffectsSwitchedOff,
  hasStaticKeyword,
  type Keyword,
} from "./static-abilities.js";
import {
  battleParticipant,
  battleTargetMatches,
  conditionMatches,
  type BattleParticipant,
  type MechanicEffect,
} from "./mechanics.js";
import {
  boardOwner,
  currentPower,
  donPowerApplies,
  effectiveCost,
} from "./queries.js";
import type { BoardCard, CardInstance, GameState } from "./model.js";

export const opponentOf = (playerId: PlayerId): PlayerId =>
  playerId === "p1" ? "p2" : "p1";

export const leaderInstanceId = (playerId: PlayerId): string =>
  `${playerId}-leader`;

export function effectiveBoardCost(
  state: GameState,
  card: BoardCard,
  db: CardDatabase = defaultCardDatabase,
): number {
  const owner = boardOwner(state, card);
  return owner ? effectiveCost(state, owner, card, db) : 0;
}

export function actionCardLabel(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  includeAttachedDon: boolean,
  db: CardDatabase = defaultCardDatabase,
): string {
  const player = state.players[playerId];
  if (instanceId === leaderInstanceId(playerId)) {
    const definition = db.require(player.leaderCardNumber);
    return `${definition.name} [${definition.cardNumber}] (Leader, ${currentPower(state, playerId, instanceId, includeAttachedDon)} power)`;
  }
  const card = player.board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (!card) throw new Error(`MISSING_CARD: ${instanceId}`);
  const definition = db.require(card.cardNumber);
  return `${definition.name} [${definition.cardNumber}] (Character, ${currentPower(state, playerId, instanceId, includeAttachedDon)} power, ${card.rested ? "rested" : "active"})`;
}

export function activationSummary(
  cardNumber: string,
  ...markers: readonly ClauseMarker[]
): string {
  const definition = defaultCardDatabase.require(cardNumber);
  const clause = markers.reduce<string | undefined>(
    (found, marker) => found ?? clauseText(cardNumber, marker),
    undefined,
  );
  const label = `Activate ${definition.name} [${cardNumber}]`;
  return clause ? `${label}: ${clause}` : label;
}

export function hasRush(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if ((card.rushUntilTurn ?? -1) >= state.turn) return true;
  return hasStaticKeyword(state, playerId, card, "Rush", db);
}

export function hasRushCharacter(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if ((card.rushCharacterUntilTurn ?? -1) >= state.turn) return true;
  return hasStaticKeyword(state, playerId, card, "Rush: Character", db);
}

// Attacker wins ties in OPCG, so defense must exceed attack (+ 1).
export function counterShortfall(
  attackPower: number,
  defensePower: number,
): number {
  return Math.max(0, attackPower - defensePower + 1);
}

export function counterEventPower(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = defaultCardDatabase,
): number | undefined {
  if (["OP15-074", "OP15-075", "OP15-076"].includes(cardNumber)) {
    return battleTargetName(state, db) === "Enel" ? 2_000 : 0;
  }
  if (cardNumber === "OP15-078") return 1_000;
  if (cardNumber === "OP12-098") {
    return state.players[playerId].board.some(
      (card) =>
        db.require(card.cardNumber).types.includes("Revolutionary Army") &&
        effectiveCost(state, playerId, card) >= 8,
    )
      ? 4_000
      : 2_000;
  }
  if (cardNumber === "OP12-057" || cardNumber === "OP07-056") return 4_000;
  if (cardNumber === "OP11-079") return undefined;
  if (cardNumber === "OP17-096") {
    const giantOut = (["p1", "p2"] as const).some((pid) =>
      state.players[pid].board.some(
        (card) => effectiveCost(state, pid, card) >= 12,
      ),
    );
    return giantOut ? 4_000 : 0;
  }
  if (cardNumber === "OP17-018") {
    const qualifying = state.players[playerId].board.filter(
      (card) => (db.require(card.cardNumber).power ?? 0) >= 8_000,
    ).length;
    return qualifying >= 2 ? 4_000 : 0;
  }
  if (cardNumber === "OP17-116") {
    const qualifying = state.players[playerId].board.filter(
      (card) => db.require(card.cardNumber).rules.hasTrigger,
    ).length;
    return qualifying >= 2 ? 4_000 : 0;
  }
  if (["OP17-037", "OP17-038", "OP17-076"].includes(cardNumber)) {
    return undefined;
  }
  if (cardNumber === "OP17-077") {
    const program = getCounterEventProgram(cardNumber);
    const remaining =
      state.players[playerId].activeDon.length - (program?.cost ?? 0);
    if (remaining < 1) return 0;
    const participant = battleParticipant(state, playerId);
    if (!participant) return 0;
    return battleTargetMatches({ isLeader: true }, participant) ? 4_000 : 0;
  }
  const program = getCounterEventProgram(cardNumber);
  if (!program) {
    return 3_000;
  }
  if (program.powerWhen) {
    const held = conditionMatches(
      state,
      {
        sourcePlayerId: playerId,
        source: { instanceId: `${playerId}-counter-event`, cardNumber },
      },
      program.powerWhen,
      {},
      db,
    );
    if (!held) return 0;
  }
  if (!program.target) {
    // Does not evaluate leading 'if' nodes because activate-counter-event adds this return value before running program; evaluating would double it.
    if (program.power === 0 && program.program) {
      let effect: MechanicEffect = program.program.effect;
      while (effect.kind === "if") effect = effect.then;
      if (effect.kind === "optional") return undefined;
    }
    return program.power;
  }
  const participant = battleParticipant(state, playerId);
  if (!participant) return 0;
  return battleTargetMatches(program.target, participant) ? program.power : 0;
}

// Offer/summary only: resolves mandatory 'if' nodes that counterEventPower skips; never add this return value at resolution.
export function counterEventForecastPower(
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  db: CardDatabase = defaultCardDatabase,
): number | undefined {
  const base = counterEventPower(state, playerId, cardNumber, db);
  if (base !== 0) return base;
  const program = getCounterEventProgram(cardNumber);
  if (!program) return base;
  // Per Bandai OP12-059 ruling, the Event moves from hand to trash before its condition resolves, so forecast checks the post-move state.
  const player = state.players[playerId];
  const instanceId = player.hand.find(
    (card) => card.cardNumber === cardNumber,
  )?.instanceId;
  const asPlayed = instanceId
    ? {
        ...state,
        players: {
          ...state.players,
          [playerId]: {
            ...player,
            hand: player.hand.filter((card) => card.instanceId !== instanceId),
            trash: [...player.trash, { instanceId, cardNumber }],
          },
        },
      }
    : state;
  if (program.powerWhen) {
    return counterEventPower(asPlayed, playerId, cardNumber, db);
  }
  if (!program.program || program.target) return base;
  const participant = battleParticipant(state, playerId);
  if (!participant) return 0;
  return resolvedProgramPower(
    program.program.effect,
    asPlayed,
    playerId,
    cardNumber,
    participant,
    db,
  );
}

function resolvedProgramPower(
  effect: MechanicEffect,
  state: GameState,
  playerId: PlayerId,
  cardNumber: string,
  participant: BattleParticipant,
  db: CardDatabase,
): number | undefined {
  switch (effect.kind) {
    case "battle-power":
      return effect.player === "self" &&
        battleTargetMatches(effect.target, participant)
        ? effect.amount
        : 0;
    case "sequence": {
      let total = 0;
      for (const child of effect.effects) {
        const value = resolvedProgramPower(
          child,
          state,
          playerId,
          cardNumber,
          participant,
          db,
        );
        if (value === undefined) return undefined;
        total += value;
      }
      return total;
    }
    case "if": {
      const held = conditionMatches(
        state,
        {
          sourcePlayerId: playerId,
          source: { instanceId: `${playerId}-counter-event`, cardNumber },
        },
        effect.condition,
        {},
        db,
      );
      const branch = held ? effect.then : effect.else;
      return branch
        ? resolvedProgramPower(
            branch,
            state,
            playerId,
            cardNumber,
            participant,
            db,
          )
        : 0;
    }
    case "optional": {
      const inner = effect.effect;
      if (
        inner.kind === "choose" &&
        inner.selector.player === "self" &&
        inner.selector.zone === "hand" &&
        (inner.chooser === undefined || inner.chooser === "self")
      ) {
        if (state.players[playerId].hand.length < inner.min) return 0;
        return resolvedProgramPower(
          inner.effect,
          state,
          playerId,
          cardNumber,
          participant,
          db,
        );
      }
      return undefined;
    }
    case "select":
    case "choose":
    case "choice":
      return undefined;
    default:
      return 0;
  }
}

export function battleForecast(
  attackPower: number,
  defensePower: number,
  stake?: string,
): string {
  const shortfall = counterShortfall(attackPower, defensePower);
  return shortfall === 0
    ? `${attackPower} attack vs ${defensePower} defense: attack fails, target survives and the defender spends nothing`
    : `${attackPower} attack vs ${defensePower} defense: target is hit${stake ? ` and ${stake}` : ""} unless ${shortfall} more Counter power is added, from any number of cards`;
}

export function battleStake(
  state: GameState,
  defenderPlayerId: PlayerId,
  targetInstanceId: string,
  attacker?: { playerId: PlayerId; instanceId: string },
  db: CardDatabase = defaultCardDatabase,
): string {
  if (targetInstanceId !== leaderInstanceId(defenderPlayerId)) {
    return "the Character is K.O.'d";
  }
  const life = state.players[defenderPlayerId].life.length;
  if (life === 0) return "the attacker wins the game";
  const points =
    attacker &&
    hasKeyword(
      state,
      attacker.playerId,
      attacker.instanceId,
      "Double Attack",
      db,
    )
      ? 2
      : 1;
  const taken = Math.min(points, life);
  const banish =
    attacker !== undefined &&
    hasKeyword(state, attacker.playerId, attacker.instanceId, "Banish", db);
  const destination = banish
    ? "to their trash, without activating a [Trigger]"
    : "to their hand";
  if (taken > 1) {
    return `the defender loses ${taken} of their ${life} Life cards ${destination}`;
  }
  return `the defender loses 1 of their ${life} Life card${life === 1 ? "" : "s"} ${destination}`;
}

export function recordEventActivation(
  state: GameState,
  playerId: PlayerId,
  baseCost: number,
): void {
  const current =
    state.eventsActivatedOnTurn?.turn === state.turn
      ? state.eventsActivatedOnTurn
      : { turn: state.turn };
  state.eventsActivatedOnTurn = {
    ...current,
    [playerId]: Math.max(current[playerId] ?? 0, baseCost),
  };
}

export function canAttack(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if (state.phase !== "main" || state.activePlayer !== playerId) return false;
  return couldAttackThisTurn(state, playerId, instanceId, db);
}

export function couldAttackThisTurn(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  // CR 6-5-6-1: neither player can attack on their first turn; state.turn counts player-turns, so turns 1 and 2 are each player's first turn.
  if (state.turn <= 2) return false;
  const player = state.players[playerId];
  if (instanceId === leaderInstanceId(playerId)) {
    if (db.require(player.leaderCardNumber).rules.cannotAttack) {
      return false;
    }
    if ((player.leaderCannotAttackUntilTurn ?? -1) >= state.turn) return false;
    return !player.leaderRested;
  }
  const card = player.board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (
    card &&
    db.require(card.cardNumber).rules.cannotAttack &&
    !characterEffectsSwitchedOff(state, playerId, card)
  ) {
    return false;
  }
  if (card && attackBannedByOwnText(state, playerId, card, db)) return false;
  return Boolean(
    card &&
    !card.rested &&
    (card.cannotAttackUntilTurn ?? -1) < state.turn &&
    ((card.attackTaxUntilTurn ?? -1) < state.turn ||
      player.hand.length >= (card.attackTaxHandCards ?? 0)) &&
    // CR 7-1-1-1: resting pays for attack declaration, so a cannot-be-rested Character cannot declare an attack.
    (card.cannotRestUntilTurn ?? -1) < state.turn &&
    db.require(card.cardNumber).power !== null &&
    ((card.playedTurn ?? 0) < state.turn ||
      hasRush(state, playerId, card) ||
      hasRushCharacter(state, playerId, card)),
  );
}

export function restLocked(
  state: GameState,
  card: { instanceId: string; cannotRestUntilTurn?: number },
): boolean {
  return (card.cannotRestUntilTurn ?? -1) >= state.turn;
}

export function canBlock(
  state: GameState,
  playerId: PlayerId,
  card: BoardCard,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if (card.rested) return false;
  if ((card.cannotRestUntilTurn ?? -1) >= state.turn) return false;
  // Checked here rather than in hasKeyword: Kuzan disables activating [Blocker] without removing the keyword for UI or keyword checks.
  if ((card.blockerDisabledUntilTurn ?? -1) >= state.turn) return false;
  if (state.activeAttack?.blockersDisabled === true) return false;
  // Given DON!! adds power only on its owner's turn, and a Blocker never acts on its own turn (CR 6-5-5-2).
  const power = () =>
    currentPower(
      state,
      playerId,
      card.instanceId,
      donPowerApplies(state, playerId),
      db,
    );
  const minPower = state.activeAttack?.blockersDisabledMinPower;
  if (minPower !== undefined && power() >= minPower) return false;
  const maxPower = state.activeAttack?.blockersDisabledMaxPower;
  if (maxPower !== undefined && power() <= maxPower) return false;
  return hasKeyword(state, playerId, card.instanceId, "Blocker", db);
}

export function canLeaderBlock(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  const attack = state.activeAttack;
  if (!attack || attack.defenderPlayerId !== playerId) return false;
  if (attack.targetInstanceId === leaderInstanceId(playerId)) return false;
  if (attack.blockersDisabled === true) return false;
  if (state.players[playerId].leaderRested) return false;
  return hasKeyword(state, playerId, leaderInstanceId(playerId), "Blocker", db);
}

export function hasKeyword(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  keyword: Keyword,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  if (instanceId === leaderInstanceId(playerId)) {
    const player = state.players[playerId];
    if (
      keyword === "Unblockable" &&
      (player.leaderUnblockableUntilTurn ?? -1) >= state.turn
    ) {
      return true;
    }
    if (
      keyword === "Double Attack" &&
      (player.leaderDoubleAttackUntilTurn ?? -1) >= state.turn
    ) {
      return true;
    }
    if (
      keyword === "Blocker" &&
      (player.leaderBlockerUntilTurn ?? -1) >= state.turn
    ) {
      return true;
    }
    if (
      keyword === "Banish" &&
      (player.leaderBanishUntilTurn ?? -1) >= state.turn
    ) {
      return true;
    }
    return hasStaticKeyword(
      state,
      playerId,
      { instanceId, cardNumber: player.leaderCardNumber },
      keyword,
      db,
      true,
    );
  }
  const card = state.players[playerId].board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (!card) return false;
  if (keyword === "Blocker" && (card.blockerUntilTurn ?? -1) >= state.turn) {
    return true;
  }
  if (
    keyword === "Unblockable" &&
    (card.unblockableUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  if (keyword === "Rush" && (card.rushUntilTurn ?? -1) >= state.turn) {
    return true;
  }
  if (
    keyword === "Rush: Character" &&
    (card.rushCharacterUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  if (keyword === "Banish" && (card.banishUntilTurn ?? -1) >= state.turn) {
    return true;
  }
  if (
    keyword === "Double Attack" &&
    (card.doubleAttackUntilTurn ?? -1) >= state.turn
  ) {
    return true;
  }
  return hasStaticKeyword(state, playerId, card, keyword, db);
}

function battleTargetName(
  state: GameState,
  db: CardDatabase = defaultCardDatabase,
): string | undefined {
  const attack = state.activeAttack;
  if (!attack) return undefined;
  const defender = state.players[attack.defenderPlayerId];
  if (attack.targetInstanceId === leaderInstanceId(attack.defenderPlayerId)) {
    return db.require(defender.leaderCardNumber).name;
  }
  const card = defender.board.find(
    (candidate) => candidate.instanceId === attack.targetInstanceId,
  );
  return card ? db.require(card.cardNumber).name : undefined;
}

export function isUnblockableAttack(
  state: GameState,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  return hasKeyword(
    state,
    attack.attackerPlayerId,
    attack.attackerInstanceId,
    "Unblockable",
    db,
  );
}

const PRISONER_NAME = "Prisoner of Impel Down";

export function offerBuggyBlockerEffect(state: GameState): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  const defender = state.players[attack.defenderPlayerId];
  const buggy = defender.board.find((card) => {
    const activatedKey = `${state.turn}:${attack.defenderPlayerId}:${card.instanceId}:buggy-blocker`;
    const offeredKey = `${activatedKey}:offered:${attack.attackerInstanceId}`;
    return (
      card.cardNumber === "OP16-048" &&
      !state.oncePerTurn.includes(activatedKey) &&
      !state.oncePerTurn.includes(offeredKey)
    );
  });
  // OP16 Q&A + CR 10-1-4-1 allow a matching-name Leader to gain [Blocker]; exclude rested cards so once-per-turn isn't wasted.
  const eligibleInstanceIds = [
    ...(hasCardName(defender.leaderCardNumber, PRISONER_NAME) &&
    !defender.leaderRested
      ? [leaderInstanceId(attack.defenderPlayerId)]
      : []),
    ...defender.board
      .filter(
        (card) => hasCardName(card.cardNumber, PRISONER_NAME) && !card.rested,
      )
      .map((card) => card.instanceId),
  ];
  if (!buggy || eligibleInstanceIds.length === 0) return false;
  state.pendingEffect = {
    kind: "grant-prisoner-blocker",
    playerId: attack.defenderPlayerId,
    sourceCardNumber: "OP16-048",
    sourceInstanceId: buggy.instanceId,
    eligibleInstanceIds,
    resumePlayerId: attack.defenderPlayerId,
  };
  state.oncePerTurn.push(
    `${state.turn}:${attack.defenderPlayerId}:${buggy.instanceId}:buggy-blocker:offered:${attack.attackerInstanceId}`,
  );
  state.phase = "block";
  state.activePlayer = attack.defenderPlayerId;
  return true;
}

export function survivesEmptyDeck(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  return db.require(state.players[playerId].leaderCardNumber).rules
    .survivesEmptyDeck;
}

export function winsOnEmptyDeck(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): boolean {
  return db.require(state.players[playerId].leaderCardNumber).rules
    .winsOnEmptyDeck;
}

export function handHasCategory(
  player: { hand: readonly CardInstance[] },
  required: { categories: readonly string[]; count: number },
  db: CardDatabase = defaultCardDatabase,
): boolean {
  return (
    player.hand.filter((card) =>
      required.categories.includes(db.require(card.cardNumber).category),
    ).length >= required.count
  );
}
