import type {
  GameResultReason,
  Phase,
  PlayerId,
  PublicEvent,
  TimeLimitProcedure,
} from "@one-piece-sim/protocol";
import type {
  MechanicEffect,
  MechanicInvocation,
  MechanicPendingChoice,
} from "./mechanics.js";

import type { RngState } from "@one-piece-sim/protocol";
import { RULES_VERSION } from "./rules-version.js";

export type { RngState };

export interface CardInstance {
  instanceId: string;
  cardNumber: string;
  faceUp?: boolean;
}

export interface BasePowerSetter {
  value: number;
  expiresAtTurn: number;
  // Battle-scoped override; expiresAtTurn remains set as a fallback so a missed battle end cannot leak past the turn.
  battleScoped?: true;
}

export interface BoardCard extends CardInstance {
  rested: boolean;
  playedTurn?: number;
  attachedDon?: string[];
  powerModifiers?: PowerModifier[];
  costModifiers?: CostModifier[];
  cannotRestUntilTurn?: number;
  cannotRestSourceCardNumber?: string;
  cannotRefreshUntilTurn?: number;
  cannotAttackUntilTurn?: number;
  attackTaxUntilTurn?: number;
  attackTaxHandCards?: number;
  attackTaxSourceCardNumber?: string;
  cannotAttackSourceCardNumber?: string;
  blockerUntilTurn?: number;
  unblockableUntilTurn?: number;
  rushUntilTurn?: number;
  banishUntilTurn?: number;
  attacksActiveUntilTurn?: number;
  koImmuneToOpponentEffectsUntilTurn?: number;
  koImmuneToEffectsUntilTurn?: number;
  // Array kept per rule 4-9-2-1 (highest applies, lower revives when higher expires); optional to preserve state hashes.
  basePowerOverrides?: BasePowerSetter[];
  battleKoImmuneUntilTurn?: number;
  blockerDisabledUntilTurn?: number;
  doubleAttackUntilTurn?: number;
  rushCharacterUntilTurn?: number;
  grantedAttributes?: { attributes: string[]; expiresAtTurn: number };
  rememberedTarget?: { instanceId: string; turn: number };
}

export interface StageCard extends CardInstance {
  rested: boolean;
}

export interface PowerModifier {
  amount: number;
  expiresAtTurn: number;
  sourceCardNumber?: string;
  sourceInstanceId?: string;
  battleScoped?: true;
}

export interface CostModifier {
  amount: number;
  expiresAtTurn: number;
}

export interface PlayerState {
  leaderCardNumber: string;
  deck: CardInstance[];
  hand: CardInstance[];
  life: CardInstance[];
  board: BoardCard[];
  stage: StageCard | null;
  trash: CardInstance[];
  donDeck: string[];
  activeDon: string[];
  restedDon: string[];
  leaderAttachedDon: string[];
  leaderPowerModifiers: PowerModifier[];
  leaderRested: boolean;
  activateDonAtEndOfTurn: number;
  playDiscount?: {
    name: string;
    minCost: number;
    amount: number;
    turn: number;
  };
  // Bandai CR 4-9-2-1: highest active setter replaces printed power before static layers and modifiers apply.
  leaderBasePowers?: BasePowerSetter[];
  leaderUnblockableUntilTurn?: number;
  leaderDoubleAttackUntilTurn?: number;
  leaderBlockerUntilTurn?: number;
  leaderBanishUntilTurn?: number;
  leaderAttacksActiveUntilTurn?: number;
  endOfTurnCardActions?: readonly {
    kind: "set-active";
    instanceId: string;
    turn: number;
  }[];
  endOfTurnPrograms?: readonly {
    turn: number;
    source: { instanceId: string; cardNumber: string };
    effect: MechanicEffect;
    bindings?: Readonly<Record<string, readonly string[]>>;
  }[];
  endOfTurnDonEqualize?: readonly {
    turn: number;
    sourceCardNumber: string;
    sourceInstanceId: string;
  }[];
  endOfTurnLifeFromDeck?: readonly { turn: number; count: number }[];
  cannotActivateDonByCharacterUntilTurn?: number;
  donHeldFromRefresh?: number;
  donRestedAtNextMain?: number;
  leaderCannotRefreshUntilTurn?: number;
  // Bandai OP15-022 Q1: player still loses at end of turn even if deck is refilled later that turn, so record the turn it emptied.
  deckEmptiedOnTurn?: number;
  leaderCannotAttackUntilTurn?: number;
  cannotAttackLeadersUntilTurn?: number;
  cannotLifeToHandUntilTurn?: number;
  mulliganDecision: "pending" | "keep" | "mulligan";
  // Self-invalidating: observe() only reveals this while its instance matches the relevant deck's top card.
  knownOwnDeckTop?: CardInstance;
  knownOpponentDeckTop?: CardInstance;
  cannotPlayCharactersUntilTurn?: number;
  installedReplacements?: readonly {
    cardNumber: string;
    expiresAtTurn: number;
    // Bandai EB02-030#1: snapshots field at resolution (excludes later plays); undefined means all Characters for legacy replay compat.
    protects?: readonly string[];
  }[];
  cannotPlayCharactersMinCost?: number;
  leaderCannotAttackCharactersUntilTurn?: number;
  leaderCannotAttackCharactersMaxBaseCost?: number;
  cannotDrawByEffectUntilTurn?: number;
  onPlayNegatedUntilTurn?: number;
  // Only bars paying a card's own cost; effects may still play Characters from hand (OP13-028#1).
  cannotPlayFromHandUntilTurn?: number;
  addDonAtEndOfTurn?: number;
  // Keep optional (omit when 0) so games without extra turns preserve existing state hashes; consumed in completeEndTurn.
  extraTurns?: number;
}

export interface ActiveAttack {
  attackerPlayerId: PlayerId;
  defenderPlayerId: PlayerId;
  attackerInstanceId: string;
  targetInstanceId: string;
  battleAttackBonus: number;
  counterPower: number;
  blockersDisabled?: boolean;
  // Set by a partial blocker ban: [Blocker] Characters at or above this power cannot block this battle.
  blockersDisabledMinPower?: number;
  // [Blocker] Characters at or below this power cannot block this battle (OP01-120 Shanks).
  blockersDisabledMaxPower?: number;
  // Snapshot at attack declaration for [On Your Opponent's Attack] [DON!! xN] checks; mid-attack DON!! grants don't enable them (OP15-012 Q5).
  defenderLeaderDonAtDeclaration?: number;
  koReplacementOffered?: boolean;
  damageReplacementOffered?: boolean;
  onOpponentAttackOffered?: string[];
  // Pending [Once Per Turn] key; marked in oncePerTurn only on non-skip answer so declining does not spend the turn's use.
  onOpponentAttackPending?: {
    sourceInstanceId: string;
    oncePerTurnKey: string;
  };
  leaderWatcherOffered?: string[];
  leaderWatcherPending?: {
    sourceInstanceId: string;
    oncePerTurnKey: string;
  };
}

export interface PendingTrigger {
  playerId: PlayerId;
  card: CardInstance;
  resume?: {
    phase: "main" | "block" | "counter";
    playerId: PlayerId;
  };
  // Parks effect-damage Life card before Trigger eligibility is checked; settleEffectDamage either opens Trigger or moves card to hand.
  fromEffect?: boolean;
}

export interface DonReturnRecord {
  playerId: PlayerId;
  sourceCardNumber: string;
  sourceInstanceId: string;
  origins: string[];
  // Snapshot of field DON!! remaining after auto-pick; excludes DON!! added by return reactions so newly added DON!! cannot be swapped.
  onFieldAtPayment: string[];
}

export type PendingEffect =
  | {
      kind: "return-don";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      origins: string[];
      onFieldAtPayment?: string[];
      resumePhase: Phase;
      resumePlayerId: PlayerId;
      displaced: PendingEffect | null;
    }
  | {
      kind: "mechanic-choice";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      choice: MechanicPendingChoice;
      continuations?: MechanicInvocation[];
      endOfTurn?: true;
      activatedBy?: PlayerId;
    }
  | {
      kind: "character-area-replacement";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      card: CardInstance;
      rested: boolean;
    }
  | {
      kind: "st35-attack-cost";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: "ST35-003" | "OP12-090";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePlayerId: PlayerId;
    }
  | {
      kind: "reduce-cost";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      amount: number;
      expiresAtTurn: number;
      resumePlayerId: PlayerId;
    }
  | {
      kind: "p105-life-cost";
      playerId: PlayerId;
      sourceCardNumber: "P-105";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "add-top-deck-to-life";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
    }
  | {
      kind: "ko-character";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "rest-character";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining?: number;
      afterRest?: "give-three-don-to-leader" | "schedule-active-don";
    }
  | {
      kind: "draw-trash";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      trashCount: number;
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "kinemon-cost";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
    }
  | {
      kind: "prevent-rest";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      expiresAtTurn: number;
    }
  | {
      kind: "search-top-five";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      revealed: CardInstance[];
      eligibleInstanceIds: string[];
      thenTrash?: number;
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "free-play";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      returnDon?: number;
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "navy-discard";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining: number;
      optional: boolean;
      leaderDrawCount?: number;
      after:
        | { kind: "draw"; count: number }
        | {
            kind: "bottom-deck";
            targetPlayerId: PlayerId;
            eligibleInstanceIds: string[];
            remaining: number;
          }
        | {
            kind: "prevent-attack";
            targetPlayerId: PlayerId;
            eligibleInstanceIds: string[];
            expiresAtTurn: number;
            remaining: number;
          }
        | { kind: "opponent-discard"; targetPlayerId: PlayerId }
        | { kind: "none" };
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "slave-arrow-cost";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      step: "cost" | "target";
      eligibleInstanceIds: string[];
      power: number;
      resumePhase: "counter";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "replacement-choice";
      playerId: PlayerId;
      sourcePlayerId: PlayerId;
      targetInstanceId: string;
      sourceCardNumber: string;
      sourceInstanceId: string;
      options: Array<{ optionId: string; summary: string; mandatory?: true }>;
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "bottom-deck-character";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining: number;
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "prevent-attack";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining: number;
      expiresAtTurn: number;
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "hand-trash-replacement";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining: number;
      // Deferred draws owed for cards already trashed in this payment; drawn only after the last trash so drawn cards cannot pay the rest.
      leaderDrawCount?: number;
      resumePhase?: "main" | "block" | "counter";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "opponent-discard";
      playerId: PlayerId;
      sourcePlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      remaining?: number;
      resumePhase: "main" | "block";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "battle-ko-replacement";
      playerId: PlayerId;
      targetInstanceId: string;
      sourceCardNumber: string;
      sourceInstanceId: string;
      lifeProtection?: boolean;
      mechanicOptions?: { optionId: string; summary: string }[];
    }
  // Offered before Life/0-Life loss check (EB05-052#1); accepting cancels all battle damage including [Double Attack] (EB05-052#2).
  | {
      kind: "damage-replacement";
      playerId: PlayerId;
      protectorInstanceIds: string[];
      sourceCardNumber: string;
      sourceInstanceId: string;
    }
  | {
      kind: "navy-search";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      revealed: CardInstance[];
      eligibleInstanceIds: string[];
      remaining: number;
      drawAfter?: number;
    }
  | {
      kind: "reduce-power";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      amount: number;
      expiresAtTurn: number;
      remaining: number;
      applyAllAtOnce?: boolean;
      resumePhase: "main" | "block";
      resumePlayerId: PlayerId;
      afterKoPowerAtMost?: number;
    }
  | {
      kind: "give-rested-don";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      maxCount: number;
      remainingTargets?: number;
      from?: "active";
      resumePhase: "main";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "return-own-for-free-play";
      playerId: PlayerId;
      sourceCardNumber: "OP16-045";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "grant-prisoner-blocker";
      playerId: PlayerId;
      sourceCardNumber: "OP16-048";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePlayerId: PlayerId;
    }
  | {
      kind: "bad-manners-counter";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "discard-for-life";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "discard-supernova-draw-two";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "bege-life-swap";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      stage: "take-life" | "place-life";
      eligibleInstanceIds: string[];
    }
  | {
      kind: "move-character-to-life";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "free-play-rested";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "trash-opponent-life";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      resumePhase?: "main";
      resumePlayerId?: PlayerId;
    }
  | {
      kind: "kid-leader-end-turn";
      playerId: PlayerId;
      sourceCardNumber: "OP10-099";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "borsalino-end-turn";
      playerId: PlayerId;
      sourceCardNumber: "OP16-073";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
    }
  | {
      kind: "st34-discard";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      after: "linlin" | "perospero";
    }
  | {
      kind: "st34-guess-cost";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      outcome: "oven" | "perospero" | "counter-event" | "cognac";
      resumePhase: "main" | "block" | "counter";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "set-base-power-zero";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      expiresAtTurn: number;
    }
  | {
      kind: "st34-power-boost";
      playerId: PlayerId;
      sourceCardNumber: "EB03-032";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      amount: 2000;
      expiresAtTurn: number;
    }
  | {
      kind: "st34-don-minus-ko";
      playerId: PlayerId;
      targetPlayerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase: "block";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "katakuri-leader";
      playerId: PlayerId;
      sourceCardNumber: "OP11-062";
      sourceInstanceId: string;
      resumePhase: "block";
      resumePlayerId: PlayerId;
    }
  | {
      kind: "nami-leader";
      playerId: PlayerId;
      sourceCardNumber: "OP11-041";
      sourceInstanceId: string;
      eligibleInstanceIds: string[];
      resumePhase: "block";
      resumePlayerId: PlayerId;
    };

// CR 3-1-6: a card that leaves the field comes back as a new card, so a card entering the field keeps nothing its earlier copy had, including its [Once Per Turn] uses and any negation of its effects.
export function forgetEarlierCopy(state: GameState, instanceId: string): void {
  state.oncePerTurn = state.oncePerTurn.filter(
    (key) => !key.split(":").includes(instanceId),
  );
  if (!state.negatedEffects) return;
  const kept = state.negatedEffects.filter(
    (entry) => entry.instanceId !== instanceId,
  );
  // Omitted rather than [] when empty, so the state hash matches a game where negation never occurred.
  if (kept.length === 0) delete state.negatedEffects;
  else state.negatedEffects = kept;
}

// Displaced pending effects can still hold revealed cards in no zone; state readers must walk the full chain or those cards vanish.
export function pendingEffectChain(
  effect: PendingEffect | null,
): PendingEffect[] {
  const chain: PendingEffect[] = [];
  let current = effect;
  while (current) {
    chain.push(current);
    current = current.kind === "return-don" ? current.displaced : null;
  }
  return chain;
}

// Zeroes counterPower because pre-block buffs belong to the prior target; [On Block] buffs run after this and stay.
export function retargetAttack(
  attack: ActiveAttack,
  targetInstanceId: string,
): void {
  attack.targetInstanceId = targetInstanceId;
  attack.counterPower = 0;
}

export interface GameState {
  // A Character that stands at the end of its battle (ST02-010); settled once the battle and its On K.O. effects are over.
  standAfterBattle?: { playerId: PlayerId; instanceId: string };
  // Kept on GameState (not activeAttack) and settled in applyAction once pendingTrigger clears so [Double Attack] points don't collide.
  pendingBattleDamage?: {
    playerId: PlayerId;
    remaining: number;
    banish?: true;
  };
  characterKoedOnTurn?: { p1?: number; p2?: number };
  eventsActivatedOnTurn?: {
    turn: number;
    p1?: number;
    p2?: number;
  };
  protocolVersion: "1";
  rulesVersion: typeof RULES_VERSION;
  gameId: string;
  revision: number;
  seed: string;
  rngState: RngState;
  turn: number;
  // Decision-maker the engine waits on (changes mid-turn for Block/Counter/pending); use turnPlayerId for turn-scoped rules.
  activePlayer: PlayerId;
  turnPlayerId: PlayerId;
  phase: Phase;
  players: Record<PlayerId, PlayerState>;
  winner: PlayerId | null;
  // Test positions only (test/support bareTable): skips the immediate CR 9-2-1-2 deck-out check so one interaction can be isolated on empty decks. Real games never set it.
  deckOutCheckSuspended?: true;
  resultReason: GameResultReason | null;
  timeLimit?: {
    turns: number;
    lifeDrawnLast?: PlayerId;
    decidedBy?: TimeLimitProcedure;
  };
  recordedShuffles?: {
    orders: Record<PlayerId, string[][]>;
    dealt: Record<PlayerId, string[][]>;
  };
  pendingEffect: PendingEffect | null;
  // Drained in resolveEffect only after the full pending-effect chain unwinds; omit (never []) when empty to preserve state hash.
  pendingContinuations?: MechanicInvocation[];
  // OP05-098 Q&A: condition checked when Life leaves (before Trigger), resolves after Trigger and all [Double Attack] damage settle.
  pendingDamageReactions?: MechanicInvocation[];
  // Kept on GameState (not pendingEffect) as non-effect decisions can suspend turn start; resumeStartOfTurn clears it once settled.
  startOfTurnSuspended?: true;
  donReturn: DonReturnRecord | null;
  pendingEffectResume: null | {
    phase: "main" | "block" | "counter" | "trigger";
    playerId: PlayerId;
  };
  activeAttack: ActiveAttack | null;
  pendingTrigger: PendingTrigger | null;
  // Kept on GameState (not BoardCard) because [On K.O.] checks negation after the card leaves the field; stays listed until turn end.
  negatedEffects?: { instanceId: string; expiresAtTurn: number }[];
  handTrashedByEffectOnTurn?: { p1?: number; p2?: number };
  endOfTurnDonActivation?: {
    playerId: PlayerId;
    turn: number;
    count: number;
  }[];
  oncePerTurn: string[];
  eventSequence: number;
  events: PublicEvent[];
}

export type GameAction =
  | {
      type: "mulligan-decision";
      actionId: string;
      revision: number;
      decision: "keep" | "mulligan";
    }
  | {
      type: "play-card";
      actionId: string;
      revision: number;
      cardInstanceId: string;
    }
  | {
      type: "resolve-effect";
      actionId: string;
      revision: number;
      optionId: string;
    }
  | {
      type: "attach-don";
      actionId: string;
      revision: number;
      targetInstanceId: string;
    }
  | {
      type: "activate-main";
      actionId: string;
      revision: number;
      optionId: string;
    }
  | {
      type: "attack";
      actionId: string;
      revision: number;
      attackerInstanceId: string;
      targetInstanceId: string;
    }
  | {
      type: "block";
      actionId: string;
      revision: number;
      blockerInstanceId: string;
    }
  | {
      type: "counter";
      actionId: string;
      revision: number;
      cardInstanceId: string;
    }
  | {
      type: "activate-counter-event";
      actionId: string;
      revision: number;
      eventInstanceId: string;
    }
  | {
      type: "resolve-trigger";
      actionId: string;
      revision: number;
      optionId: string;
    }
  | { type: "pass"; actionId: string; revision: number };

export interface TransitionResult {
  state: GameState;
  events: PublicEvent[];
}
