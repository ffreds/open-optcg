export { nextInt, seedRng, shuffle, type RngState } from "./rng.js";
export { sha256Bytes, sha256Hex, sha256HexPortable } from "./sha256.js";

import { z } from "zod";

export const PROTOCOL_VERSION = "1" as const;
export type PlayerId = "p1" | "p2";
export type Phase =
  "mulligan" | "main" | "block" | "counter" | "trigger" | "finished";

export interface ResolvedDeck {
  leader: string;
  cards: readonly string[];
  seedKey?: string;
}

// Each array is [5 opening hand cards, ...deck from top] per shuffle in order; shuffles past list end fall back to seed.
export type RecordedShuffles = Record<PlayerId, readonly (readonly string[])[]>;

export interface TimeLimit {
  turns: number;
}

export const STANDARD_TIME_LIMIT: Readonly<TimeLimit> = Object.freeze({
  turns: 20,
});

export const TIME_LIMIT_ADDITIONAL_TURNS = 3;

export const timeLimitSchema = z.object({
  turns: z.number().int().min(1),
});

export type TimeLimitProcedure =
  "life" | "deck" | "characters" | "life-drawn" | "final-turn";

export type GameResultReason = "deck-exhaustion" | "life" | "time";

export interface TimeLimitObservation {
  calledOnTurn: number;
  finalTurn: number;
  called: boolean;
  turnsLeft: number | null;
  decidedBy: TimeLimitProcedure | null;
}

export const requestSchema = z.discriminatedUnion("method", [
  z.object({
    v: z.literal(PROTOCOL_VERSION),
    id: z.string().min(1),
    method: z.literal("game.create"),
    params: z.object({
      p1Deck: z.string(),
      p2Deck: z.string(),
      seed: z.string(),
      timeLimit: timeLimitSchema.optional(),
    }),
  }),
  z.object({
    v: z.literal(PROTOCOL_VERSION),
    id: z.string().min(1),
    method: z.literal("game.observe"),
    params: z.object({ gameId: z.string(), playerId: z.enum(["p1", "p2"]) }),
  }),
  z.object({
    v: z.literal(PROTOCOL_VERSION),
    id: z.string().min(1),
    method: z.literal("game.act"),
    params: z.object({
      gameId: z.string(),
      revision: z.number().int(),
      actionId: z.string(),
    }),
  }),
]);

export type ProtocolRequest = z.infer<typeof requestSchema>;

export type CardZoneName =
  | "hand"
  | "board"
  | "trash"
  | "deck"
  | "life"
  | "stage"
  | "leader"
  | "revealed";

export interface ActionCost {
  returnsDon?: number;
  trashesFromHand?: number;
  restsDon?: number;
}

export type PayoffKind =
  | "draw"
  | "play"
  | "knock-out"
  | "set-active"
  | "rest"
  | "to-hand"
  | "to-life"
  | "to-deck"
  | "trash"
  | "search"
  | "power"
  | "cost"
  | "keyword"
  | "don"
  | "restrict"
  | "other";

/** Every {@link PayoffKind}, in the order an encoding numbers them. */
export const PAYOFF_KINDS: readonly PayoffKind[] = [
  "draw",
  "play",
  "knock-out",
  "set-active",
  "rest",
  "to-hand",
  "to-life",
  "to-deck",
  "trash",
  "search",
  "power",
  "cost",
  "keyword",
  "don",
  "restrict",
  "other",
];

export type EffectOption =
  | { kind: "skip" }
  | { kind: "confirm"; choice: "apply" | "done" | "activate" }
  | { kind: "cost"; cost: number }
  | { kind: "position"; position: "top" | "bottom" }
  | { kind: "resource"; resource: "leader" | "don" }
  | { kind: "don-return-count"; count: number }
  // Hidden-info invariant: positions are engine-shuffled so position leaks nothing about the card in hand.
  | {
      kind: "face-down";
      owner: "self" | "opponent";
      zone: "hand";
      position: number;
      of: number;
    }
  | { kind: "mode"; mode: string }
  | {
      kind: "card";
      owner: "self" | "opponent";
      zone: CardZoneName;
      card: KnownCardRef;
      rested?: boolean;
      currentPower?: number;
      via?: KnownCardRef;
      amount?: number;
    }
  | {
      kind: "don-return";
      pool: "active" | "rested" | "attached";
      card?: KnownCardRef;
      available: number;
      remaining: number;
    }
  // Wire format: engine offers one option; submit custom orders by rewriting actionId's trailing :effect:order:i,j,... permutation.
  | {
      kind: "order";
      cards: KnownCardRef[];
      destination?: string;
      // Wire format: when set, actionId ends in |N (0 or cards.length per Bandai OP15-066#1); first N go to destination, rest here.
      alternate?: string;
    }
  | { kind: "other" };

export type LegalAction =
  | {
      actionId: string;
      type: "mulligan-decision";
      decision: "keep" | "mulligan";
      summary: string;
    }
  | {
      actionId: string;
      type: "play-card";
      cardInstanceId: string;
      summary: string;
    }
  | {
      actionId: string;
      type: "resolve-effect";
      optionId: string;
      optionCardNumber?: string;
      effectKind: string;
      sourceCardNumber: string;
      option: EffectOption;
      grants?: { keyword: string; expiresThisTurn: boolean };
      donGift?: { count: number; from: "active" | "rested" | "cost-area" };
      modifiesPower?: { amount: number; expiresThisTurn: boolean };
      destination?: {
        zone: CardZoneName;
        player: "self" | "opponent" | "owner";
      };
      cost?: ActionCost;
      payoff?: readonly PayoffKind[];
      ramps?: { active: number; rested: number };
      summary: string;
    }
  | {
      actionId: string;
      type: "attach-don";
      targetInstanceId: string;
      summary: string;
    }
  | {
      actionId: string;
      type: "activate-main";
      optionId: string;
      sourceCardNumber: string;
      sourceInstanceId: string;
      targetInstanceId?: string;
      amount?: number;
      position?: "top" | "bottom";
      // Empty "up to N" activations remain legal per CR 8-4-4-1; only set for pure-selection programs, so absent means unknown.
      selectsNothing?: true;
      changesNothing?: true;
      donGift?: {
        count: number;
        from: "active" | "rested" | "cost-area";
        priced?: true;
      };
      grants?: { keyword: string; expiresThisTurn: boolean };
      cost?: ActionCost;
      ramps?: { active: number; rested: number };
      summary: string;
    }
  | {
      actionId: string;
      type: "attack";
      attackerInstanceId: string;
      targetInstanceId: string;
      attackPower?: number;
      targetPower?: number;
      effectiveTargetPower?: number;
      counterShortfall?: number;
      donToReach?: number;
      donToWinBattle?: number;
      unspentActiveDon?: number;
      attackerIsBlocker?: boolean;
      attackerIsLeader?: boolean;
      whenAttackingInert?: true;
      summary: string;
    }
  | {
      actionId: string;
      type: "block";
      blockerInstanceId: string;
      summary: string;
    }
  | {
      actionId: string;
      type: "counter";
      cardInstanceId: string;
      counterPower?: number;
      // Absent targets the defender; per Bandai Q&A (Keywords 4), Counter may boost any friendly Leader/Character, ordered last.
      targetInstanceId?: string;
      summary: string;
    }
  | {
      actionId: string;
      type: "activate-counter-event";
      eventInstanceId: string;
      sourceCardNumber: string;
      counterPower?: number;
      summary: string;
    }
  | {
      actionId: string;
      type: "resolve-trigger";
      optionId: string;
      sourceCardNumber: string;
      targetInstanceId?: string;
      selectsNothing?: true;
      selfPowerForTheTurn?: true;
      ramps?: { active: number; rested: number };
      summary: string;
    }
  | {
      actionId: string;
      type: "pass";
      unspentActiveDon?: number;
      availablePlayCount?: number;
      availableActivationCount?: number;
      eligibleAttackCount?: number;
      summary: string;
    };

export type PlayerRestriction =
  | "cannot-play-characters"
  | "cannot-draw-by-effect"
  | "cannot-play-from-hand"
  | "cannot-activate-don-by-character"
  | "on-play-negated"
  | "leader-cannot-attack-characters"
  | "cannot-attack-leaders"
  | "cannot-life-to-hand";

export type PublicEvent =
  | { type: "game-created"; activePlayer: PlayerId }
  | {
      type: "mulligan-decided";
      playerId: PlayerId;
      decision: "keep" | "mulligan";
    }
  | { type: "setup-complete"; activePlayer: PlayerId }
  | {
      type: "card-played";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string;
    }
  | {
      type: "card-moved";
      /** Owner of the card, which is not always the player who moved it. */
      playerId: PlayerId;
      // Both null when redacted by observe(); omitting cardInstanceId prevents tracking a hidden card across zones.
      cardInstanceId: string | null;
      cardNumber: string | null;
      from: CardZoneName;
      to: CardZoneName;
      position?: "top" | "bottom";
      faceUp?: boolean;
      sourceCardNumber?: string;
      identityVisibleTo?: PlayerId;
    }
  | {
      type: "life-flipped";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string | null;
      faceUp: boolean;
      position: "top" | "bottom";
      sourceCardNumber?: string;
    }
  | {
      type: "character-ko";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string;
      sourceCardNumber: string;
    }
  | {
      type: "character-trashed";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string;
      reason: "character-area-limit";
    }
  | {
      type: "character-rested";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string;
      sourceCardNumber: string;
    }
  | {
      type: "don-attached";
      playerId: PlayerId;
      targetInstanceId: string;
      count: number;
      // Absent only for manual Main-phase attach; log readers treat a missing sourceCardNumber as ending an ability's step group.
      sourceCardNumber?: string;
    }
  | {
      type: "don-activated";
      playerId: PlayerId;
      count: number;
      sourceCardNumber: string;
    }
  | {
      type: "don-added";
      playerId: PlayerId;
      count: number;
      rested: boolean;
      sourceCardNumber: string;
    }
  | {
      type: "don-returned";
      playerId: PlayerId;
      count: number;
      sourceCardNumber: string;
    }
  | {
      type: "stage-played";
      playerId: PlayerId;
      cardInstanceId: string;
      cardNumber: string;
    }
  | {
      type: "player-restricted";
      playerId: PlayerId;
      restriction: PlayerRestriction;
      untilTurn: number;
      minBaseCost?: number;
      maxBaseCost?: number;
      sourceCardNumber: string;
    }
  | {
      type: "attack-declared";
      playerId: PlayerId;
      attackerInstanceId: string;
      targetInstanceId: string;
      power: number;
    }
  | {
      type: "attack-blocked";
      playerId: PlayerId;
      blockerInstanceId: string;
    }
  | {
      type: "attack-redirected";
      playerId: PlayerId;
      targetInstanceId: string;
      sourceCardNumber: string;
    }
  | {
      type: "battle-resolved";
      attackerPlayerId: PlayerId;
      defenderPlayerId: PlayerId;
      targetInstanceId: string;
      attackPower: number;
      defensePower: number;
      outcome: "defended" | "character-ko" | "damage" | "game-win";
    }
  | {
      type: "counter-used";
      playerId: PlayerId;
      cardNumber: string;
      power: number;
      targetInstanceId?: string;
    }
  | {
      type: "event-activated";
      playerId: PlayerId;
      cardNumber: string;
      // True when another card used this Event's [Main] without activating it; "when you activate an Event" clauses do not fire.
      mainOnly?: true;
    }
  | {
      type: "ability-triggered";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
      noEffect?: true;
    }
  | {
      type: "ability-activated";
      playerId: PlayerId;
      sourceCardNumber: string;
      sourceInstanceId: string;
    }
  | {
      type: "power-changed";
      playerId: PlayerId;
      targetInstanceId: string;
      amount: number;
      expiresAtTurn: number;
      sourceCardNumber?: string;
      sourceInstanceId?: string;
    }
  | {
      type: "base-power-set";
      playerId: PlayerId;
      targetInstanceId: string;
      basePower: number;
      // CR 4-9-2-1: highest base-power setter wins; if outranked, this setter stays active and applies if the higher one expires first.
      outrankedBy?: number;
      expiresAtTurn: number;
      sourceCardNumber?: string;
      sourceInstanceId?: string;
    }
  | {
      type: "attack-prevented";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "refresh-prevented";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "rest-prevented";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "keyword-granted";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      keyword: GrantableKeyword;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "attack-active-granted";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "damage-taken";
      playerId: PlayerId;
      lifeRemaining: number;
    }
  | {
      type: "effect-negated";
      playerId: PlayerId;
      targetInstanceId: string;
      targetCardNumber: string;
      expiresAtTurn: number;
      sourceCardNumber: string;
    }
  | {
      type: "cards-drawn";
      playerId: PlayerId;
      count: number;
      sourceCardNumber?: string;
    }
  | {
      type: "card-revealed";
      playerId: PlayerId;
      cardNumber: string;
      sourceCardNumber: string;
      visibleTo?: PlayerId;
    }
  | {
      type: "characters-refreshed";
      playerId: PlayerId;
      cardInstanceIds: string[];
    }
  | { type: "turn-ended"; playerId: PlayerId; nextPlayerId: PlayerId }
  | {
      type: "time-called";
      turn: number;
      turnPlayerId: PlayerId;
      finalTurn: number;
    }
  | {
      type: "extra-turn-granted";
      playerId: PlayerId;
      sourceCardNumber: string;
    }
  | {
      type: "game-ended";
      winner: PlayerId;
      reason: "deck-exhaustion" | "life" | "card-effect" | "time";
      procedure?: TimeLimitProcedure;
    };

export type CardKeyword =
  | "Blocker"
  | "Rush"
  | "Rush: Character"
  | "Banish"
  | "Unblockable"
  | "Double Attack";

export type CardCategory = "leader" | "character" | "event" | "stage";

export interface ClauseSummary {
  cost?: string;
  power?: number;
  hasOtherEffect: boolean;
}

export interface CardRules {
  keywords: readonly CardKeyword[];
  donRequirement: number;
  donDeckSize: number;
  hasTrigger: boolean;
  hasCounterEvent: boolean;
  // Excludes [Trigger]; 'no base effect' filters must check this and hasTrigger together (Bandai P-011 ruling 1).
  hasPrintedEffect: boolean;
  clauses: readonly string[];
  tokens: readonly string[];
  nameAliases: readonly string[];
  identityWildcard: boolean;
  cannotAttack: boolean;
  mentionsCannotAttack: boolean;
  survivesEmptyDeck: boolean;
  winsOnEmptyDeck: boolean;
  deckTypeRestriction: string;
  deckEventCostLimit: number | null;
  deckCostLimit: number | null;
  openingStageType: string;
  searchRevealPublic: boolean;
  clauseSummaries: Readonly<Record<string, ClauseSummary>>;
  copyLimit: number;
  eventRestricted: boolean;
  triggerIsDeadWeightDebuff: boolean;
  buffsAllCharacters: boolean;
  koClauseMentionsLife: boolean;
  costBoosts: readonly number[];
  addsDonFromDonDeck: boolean;
  eventConditionDependsOnPool: boolean;
  removalText: boolean;
  advantageText: boolean;
}

export interface CardFacts {
  cardNumber: string;
  name: string;
  category: CardCategory;
  // Printed cost; carries printed Life value for Leaders.
  cost: number;
  power: number;
  counter: number;
  colors: readonly string[];
  types: readonly string[];
  attribute: string | null;
  keywords: readonly CardKeyword[];
  donRequirement: number;
  donDeckSize: number;
  hasTrigger: boolean;
  hasCounterEvent: boolean;
  rules: CardRules;
  // Display only; optional (absent without a text pack), so rules/legality code must never read these.
  effect?: string;
  trigger?: string;
}

export interface KnownCardRef {
  instanceId: string;
  cardNumber: string;
  name: string;
  category: string;
  cost: number | null;
  power: number | null;
  counter: number | null;
}

export interface PlayerKnowledge {
  ownDeckTop: KnownCardRef | null;
  opponentDeckTop: KnownCardRef | null;
}

export interface PowerModifierObservation {
  amount: number;
  expiresAtTurn: number;
  sourceCardNumber?: string;
  sourceInstanceId?: string;
  battleScoped?: true;
}

export type GrantableKeyword =
  | "Unblockable"
  | "Blocker"
  | "Rush"
  | "Double Attack"
  | "Rush: Character"
  | "Banish";

export interface GrantedKeywordObservation {
  keyword: GrantableKeyword;
  expiresAtTurn: number;
}

export interface StaticPowerContributionObservation {
  amount: number;
  sourceCardNumber: string;
}

// Ordered top-first in the Life array.
export interface LifeCardObservation {
  faceUp: boolean;
  // Omitted when faceUp is false; exposing instanceId would leak hidden card identity across zones.
  instanceId?: string;
  cardNumber?: string;
  name?: string;
}

// Own side only: reason can name cards in hand, so exposing it for the opponent leaks hidden information.
export interface DormantAbilityObservation {
  clause: string;
  reason: string;
}

export interface Agent {
  chooseAction(
    observation: GameObservation,
    signal?: AbortSignal,
  ): Promise<LegalAction>;
}

export interface GameObservation {
  gameId: string;
  revision: number;
  viewer: PlayerId;
  turn: number;
  // Deciding player (differs from turnPlayer during Block/Counter steps or opponent pending effects).
  activePlayer: PlayerId;
  turnPlayer: PlayerId;
  phase: Phase;
  winner: PlayerId | null;
  resultReason: GameResultReason | null;
  timeLimit?: TimeLimitObservation;
  self: {
    hand: Array<{
      instanceId: string;
      cardNumber: string;
      name: string;
      cost: number;
      // Play cost from hand; hand discounts do not carry onto the field as board currentCost.
      currentCost: number;
      counter: number;
      currentCounter: number;
    }>;
    onPlayNegated: boolean;
    deckCount: number;
    lifeCount: number;
    /** The Life stack, ordered top-first. */
    life: LifeCardObservation[];
    activeDon: number;
    restedDon: number;
    donDeckCount: number;
    donHeldFromRefresh?: number;
    donRestedAtNextMain?: number;
    extraTurns?: number;
    installedReplacements?: readonly string[];
    trash: Array<{ cardNumber: string; name: string }>;
    leader: {
      cardNumber: string;
      name: string;
      power: number;
      rested: boolean;
      couldAttack: boolean;
      cannotRefreshUntilTurn?: number;
      attachedDon: number;
      currentPower: number;
      basePower?: number;
      leaderReactionSpent: boolean;
      powerModifiers: PowerModifierObservation[];
      staticPowerModifiers: StaticPowerContributionObservation[];
      grantedKeywords?: GrantedKeywordObservation[];
      attacksActiveUntilTurn?: number;
      effectiveKeywords: readonly CardKeyword[];
      conditionalKeywords?: readonly CardKeyword[];
      dormantAbility?: DormantAbilityObservation;
    };
    board: Array<{
      instanceId: string;
      cardNumber: string;
      name: string;
      cost: number;
      currentCost: number;
      power: number;
      rested: boolean;
      blocker: boolean;
      couldAttack: boolean;
      playedTurn: number;
      summoningSick?: boolean;
      cannotAttackUntilTurn?: number;
      cannotAttackSourceCardNumber?: string;
      cannotRestUntilTurn?: number;
      cannotRestSourceCardNumber?: string;
      cannotRefreshUntilTurn?: number;
      negated?: boolean;
      grantedKeywords?: GrantedKeywordObservation[];
      attacksActiveUntilTurn?: number;
      effectiveKeywords: readonly CardKeyword[];
      attachedDon: number;
      conditionalKeywords?: readonly CardKeyword[];
      dormantAbility?: DormantAbilityObservation;

      currentPower: number;
      // Present only when a "becomes N" override differs from printed power; modifier arrays are deltas off this base.
      basePower?: number;
      powerModifiers: PowerModifierObservation[];
      staticPowerModifiers: StaticPowerContributionObservation[];
    }>;
    stage: null | {
      instanceId: string;
      cardNumber: string;
      name: string;
      cost: number;
      rested: boolean;
      dormantAbility?: DormantAbilityObservation;
    };
    knowledge: PlayerKnowledge;
  };
  opponent: {
    handCount: number;
    onPlayNegated: boolean;
    deckCount: number;
    lifeCount: number;
    /** The Life stack, ordered top-first. */
    life: LifeCardObservation[];
    activeDon: number;
    restedDon: number;
    donDeckCount: number;
    donHeldFromRefresh?: number;
    donRestedAtNextMain?: number;
    extraTurns?: number;
    installedReplacements?: readonly string[];
    trash: Array<{ cardNumber: string; name: string }>;
    leader: {
      cardNumber: string;
      name: string;
      power: number;
      rested: boolean;
      couldAttack: boolean;
      attachedDon: number;
      currentPower: number;
      // Present only when a "becomes N" override differs from printed power; modifier arrays are deltas off this base.
      basePower?: number;
      leaderReactionSpent: boolean;
      powerModifiers: PowerModifierObservation[];
      staticPowerModifiers: StaticPowerContributionObservation[];
      grantedKeywords?: GrantedKeywordObservation[];
      attacksActiveUntilTurn?: number;
      effectiveKeywords: readonly CardKeyword[];
      conditionalKeywords?: readonly CardKeyword[];
    };
    board: Array<{
      instanceId: string;
      cardNumber: string;
      name: string;
      cost: number;
      currentCost: number;
      power: number;
      rested: boolean;
      blocker: boolean;
      couldAttack: boolean;
      playedTurn: number;
      summoningSick?: boolean;
      cannotAttackUntilTurn?: number;
      cannotAttackSourceCardNumber?: string;
      cannotRestUntilTurn?: number;
      cannotRestSourceCardNumber?: string;
      cannotRefreshUntilTurn?: number;
      negated?: boolean;
      grantedKeywords?: GrantedKeywordObservation[];
      attacksActiveUntilTurn?: number;
      effectiveKeywords: readonly CardKeyword[];
      conditionalKeywords?: readonly CardKeyword[];
      attachedDon: number;
      currentPower: number;
      // Present only when a "becomes N" override differs from printed power; modifier arrays are deltas off this base.
      basePower?: number;
      powerModifiers: PowerModifierObservation[];
      staticPowerModifiers: StaticPowerContributionObservation[];
    }>;
    stage: null | {
      instanceId: string;
      cardNumber: string;
      name: string;
      cost: number;
      rested: boolean;
    };
  };
  activeBattle: null | {
    attackerInstanceId: string;
    targetInstanceId: string;
    attackPower: number;
    targetPower: number;
    counterPower: number;
    // Counter power still needed to survive (0 if already safe); attacker wins ties, so shortfall is attack - (target + counter) + 1.
    counterShortfall: number;
    lifeCost: number;
  };
  pendingTriggerCardNumber: string | null;
  // Only includes cardNumbers currently identifiable to viewer (public zones, own hand, face-up Life, remembered tops, legal actions).
  cardFacts: Record<string, CardFacts>;
  legalActions: LegalAction[];
  publicEvents: PublicEvent[];
  stateHash: string;
}
