import type { PlayerId } from "@one-piece-sim/protocol";

export const SNAPSHOT_VERSION = 1;

export interface SimCard {
  id: string;
  cardNumber: string;
}

export type SimKeyword =
  | "Blocker"
  | "Rush"
  | "Rush: Character"
  | "Double Attack"
  | "Banish"
  | "Unblockable";

export interface SimModifier {
  amount: number;
  expiresAtTurn?: number;
  battleScoped?: boolean;
}

export interface SimFieldCard extends SimCard {
  rested: boolean;
  don: number;
  // Wire contract: sim's live power (including DON!! only on owner's turn); delta from engine power becomes a turn modifier.
  power?: number;
  cost?: number;
  powerModifiers?: SimModifier[];
  basePowerOverrides?: { value: number; expiresAtTurn?: number }[];
  costModifiers?: SimModifier[];
  keywords?: SimKeyword[];
  keywordExpiries?: Partial<Record<SimKeyword, number>>;
  playedThisTurn?: boolean;
  activatedThisTurn?: boolean;
  cannotAttack?: boolean;
  cannotAttackUntilTurn?: number;
  cannotRestUntilTurn?: number;
  cannotRefresh?: boolean;
  cannotBlock?: boolean;
  attacksActive?: boolean;
  effectsNegated?: boolean;
}

export interface SimSide {
  // 50 card numbers, Leader excluded; required for model's seat, otherwise catalog list fills hidden zones that observe() withholds
  deckList?: string[];
  leader: SimFieldCard;
  hand: SimCard[] | number;
  characters: SimFieldCard[];
  stage: (SimCard & { rested: boolean; activatedThisTurn?: boolean }) | null;
  trash: SimCard[];
  life: number;
  // 0-based index from top of Life
  faceUpLife?: { index: number; card: SimCard }[];
  knownDeckTop?: SimCard;
  deckCount: number;
  // Top-first; populated only in recorded games so engine mirrors deals, never exposed to players or policy
  deck?: SimCard[];
  lifeCards?: SimCard[];
  don: { active: number; rested: number };
  onPlayNegated?: boolean;
  handTrashedThisTurn?: boolean;
  characterKoedThisTurn?: boolean;
  maxEventCostThisTurn?: number;
}

export interface SimBattle {
  attacker: string;
  target: string;
  attackPower: number;
  counterPower?: number;
}

export type SimEffectPrompt =
  | "target"
  | "cost"
  | "don-return"
  | "don-count"
  | "mode"
  | "cost-guess"
  | "order"
  | "position"
  | "replacement"
  | "discard"
  | "play"
  | "play-room"
  | "search";

export type SimStep =
  | { kind: "mulligan" }
  | { kind: "main" }
  | ({ kind: "block" | "counter" } & SimBattle)
  | {
      kind: "trigger";
      card?: SimCard;
      battle?: SimBattle;
    }
  | {
      kind: "effect";
      source: string;
      sourceCard?: string;
      candidates: string[];
      // Top-first deck cards shown to model; hidden from table, so engine deck is synced to match
      revealed: SimCard[];
      remaining: number;
      min?: number;
      optional?: boolean;
      prompt?: SimEffectPrompt;
      battle?: SimBattle;
      verbs?: { kind: string; amount?: number }[];
      modes?: { text: string; available: boolean }[];
      replacement?: {
        target: string;
        removal?: "trash" | "deck";
        costKind?: "trashFromHand" | "returnDon" | "life" | "trashToDeck";
        count: number;
      };
      playRoomCard?: SimCard;
      playRoomRested?: boolean;
    };

// Server-published legal moves; intersected with engine offers so model never picks a forbidden action or target
export interface TableLegalOffers {
  playableHand?: string[];
  replaceTargets?: Record<string, string[]>;
  attacks?: Record<string, string[]>;
  activations?: Record<
    string,
    { index: number; costCount?: number; costCandidates?: string[] }[]
  >;
  blockers?: string[];
  counters?: string[];
}

export interface TableSnapshot {
  version: typeof SNAPSHOT_VERSION;
  // 1-based count of both players' turns
  turn: number;
  turnPlayer: PlayerId;
  seat: PlayerId;
  step: SimStep;
  players: Record<PlayerId, SimSide>;
  refused?: boolean;
  repeat?: number;
  // Engine move summaries refused earlier this turn; held for the turn so rebuilt positions do not re-offer them
  withheld?: string[];
  buttons?: string[];
  labels?: string[];
  guess?: number | null;
  // Recorded mode: snapshots carry both hands, decks, and Life piles, and seat is the current decision owner
  record?: boolean;
  person?: PlayerId;
  game?: string;
  first?: PlayerId;
  legal?: TableLegalOffers;
}

// choose selects cards in order (empty confirms nothing; decline passes optional); defer hands back decisions with no plugin counterpart
export type SimMove =
  | { kind: "keep" }
  | { kind: "mulligan" }
  | { kind: "play"; card: string; replace?: string }
  | { kind: "attach-don"; target: string }
  | {
      kind: "activate";
      card: string;
      target?: string;
      abilityIndex?: number;
      costCards?: string[];
    }
  | { kind: "attack"; attacker: string; target: string }
  | { kind: "block"; blocker: string }
  | { kind: "counter"; card: string; target?: string }
  | { kind: "end-turn" }
  | { kind: "no-block" }
  | { kind: "no-counter" }
  | {
      kind: "choose";
      cards: string[];
      decline?: boolean;
      button?: string;
      guess?: number;
      modeIndex?: number;
      count?: number;
      position?: "top" | "bottom";
      donPool?: "active" | "rested" | "attached";
      // Prompt expects additional cards and stays open; confirm is not pressed.
      more?: boolean;
    }
  | { kind: "trigger"; activate: boolean }
  | { kind: "defer"; reason: string };
