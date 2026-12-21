import {
  type BattleTargetFilter,
  type CardSelector,
  type CardZone,
  type MechanicCondition,
  type MechanicProgram,
} from "../mechanics.js";

export interface EventMainProgram {
  cost: number;
  donMinus?: number;
  restDon?: number;
  // Offer gate only (excludes the Event itself, which leaves hand on play); program must still perform the trash.
  trashFromHand?: number;
  program: MechanicProgram;
}

// power is added to the battle's Counter total before program runs; program must not re-apply it.
export interface CounterEventProgram {
  cost: number;
  donMinus?: number;
  trashFromHand?: number;
  power: number;
  target?: BattleTargetFilter;
  powerWhen?: MechanicCondition;
  program?: MechanicProgram;
}

// Programs must be optional-wrapped: declining skips marking [Once Per Turn], which is recorded only on acceptance.
export interface OnOpponentAttackProgram {
  oncePerTurn: boolean;
  requires?: {
    handCards?: number;
    fieldDon?: number;
    activeDon?: number;
    sourceActive?: boolean;
    handCardsOfCategory?: { categories: readonly string[]; count: number };
    handCardsMatching?: {
      match: Omit<CardSelector, "player" | "zone">;
      count: number;
    };
    lifeCardsMatching?: {
      match: Omit<CardSelector, "player" | "zone">;
      count: number;
    };
    everyCharacterMatches?: Omit<CardSelector, "player">;
    battleAttacker?: { filter: BattleTargetFilter; attribute?: string };
    leaderTypeIncluding?: string;
  };
  program: MechanicProgram;
}

export interface LeaderWatcherProgram {
  oncePerTurn: boolean;
  requires?: {
    handCards?: number;
    leaderTypeIncluding?: string;
  };
  program: MechanicProgram;
}

// opponentEffectOnly gates on effect-vs-battle cause only; createOnKoResult does not know which player's effect ran it.
export interface OnKoProgram {
  opponentEffectOnly: boolean;
  program: MechanicProgram;
}

export type OnKoEntry = MechanicProgram | OnKoProgram;

export interface OnBlockProgram {
  oncePerTurn: boolean;
  requires?: {
    handCards?: number;
    activeDon?: number;
    fieldDon?: number;
  };
  program: MechanicProgram;
}

export interface WhenAttackingProgram {
  oncePerTurn: boolean;
  requires?: OnOpponentAttackProgram["requires"];
  program: MechanicProgram;
}

export type WhenAttackingEntry = MechanicProgram | WhenAttackingProgram;

export interface ActivateMainProgram {
  oncePerTurn: boolean;
  requires?: {
    fieldDon?: number;
    activeDon?: number;
    handCards?: number;
    lifeCards?: number;
    givenDon?: number;
    restedDon?: number;
    // Counts DON!! on source toward restedDon when cost trashes source; returned DON!! become rested before effect resolves (OP12-014 ruling 2).
    restedDonCountsSourceGiven?: boolean;
    donActivationAllowed?: boolean;
    sourceActive?: boolean;
    sourceRested?: boolean;
    handCardsMatching?: {
      match: Omit<CardSelector, "player" | "zone">;
      count: number;
    };
    lifeCardsMatching?: {
      match: Omit<CardSelector, "player" | "zone">;
      count: number;
    };
  };
  program: MechanicProgram;
}

// Dispatched only from the declarative rest node and attack declaration, not blocking or legacy imperative rests.
export interface WhenRestedProgram {
  yourTurnOnly: boolean;
  source?: "opponent-character-effect" | "opponent-effect";
  program: MechanicProgram;
}

// cost is a closed set because replacements suspend inside battles/effects; a free MechanicProgram would lose the resumption point.
export interface ReplacementProgram {
  opponentEffectOnly: boolean;
  // Also triggers on any K.O. (including battle or own effect) in addition to whatever opponentEffectOnly and removal match.
  alsoAnyKo?: boolean;
  opponentOnly?: boolean;
  effectOnly?: boolean;
  // Evaluated with the threatened card as source and its controller as acting player, not the protector card.
  requires?: MechanicCondition;
  oncePerTurn: boolean;
  mandatory?: true;
  leaderAttachedDon?: number;
  opponentTurnOnly?: boolean;
  battleOnly?: boolean;
  removal?: "ko" | "off-field";
  redirect?: "own-life-face-down";
  // Filter on friendly Characters protected; when omitted, protects only the source card itself (not all Characters).
  protects?: Omit<CardSelector, "player" | "zone">;
  excludesSelf?: boolean;
  label: string;
  cost:
    | {
        kind: "trash-from-hand";
        count: number;
        match?: Omit<CardSelector, "player" | "zone">;
        restsSelf?: boolean;
      }
    | { kind: "ko-self" }
    | {
        kind: "rest-own-cards";
        count: number;
        match?: Omit<CardSelector, "player" | "zone">;
        zones?: readonly CardZone[];
        includeLeader?: boolean;
      }
    | { kind: "leader-power-penalty"; amount: number }
    | { kind: "power-penalty"; amount: number }
    // Always payable even at or below amount power (Bandai OP-13 Q&A OP13-017 Q1).
    | { kind: "self-power-penalty"; amount: number }
    | { kind: "trash-life"; count: number }
    | { kind: "bury-from-trash"; count: number }
    | { kind: "life-to-hand"; count: number }
    | { kind: "rest-don"; count: number }
    | { kind: "none" }
    | { kind: "turn-life-face-up" }
    | {
        kind: "return-don";
        count: number;
        restsSelf?: boolean;
      }
    | { kind: "trash-self" }
    | { kind: "rest-opponent-characters"; count: number }
    | {
        kind: "bottom-deck-own-character";
        count: number;
        match?: Omit<CardSelector, "player" | "zone">;
      }
    | { kind: "trash-self-and-draw"; draw: number }
    | { kind: "rest-self" }
    | { kind: "return-self-to-hand" }
    | { kind: "bottom-deck-self" };
}
