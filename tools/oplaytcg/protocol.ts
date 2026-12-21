/**
 * The slice of OPlayTCG's match protocol the adapter reads and writes.
 *
 * OPlayTCG (oplaytcg.com) runs its rules engine on its own server and speaks
 * JSON over a WebSocket: `wss://coliseum.oplaytcg.com/cpu/` for a game against
 * its AI. The client opens with a signed `cpu` ticket naming both decks, the
 * server answers `welcome` and then one `state` per change -- the whole engine
 * state as the seat may see it, with every hidden card's `code` set to
 * `"hidden"`, plus `offers` describing derived stats and legal table actions --
 * and the client answers a decision with an `intent`, which the server takes
 * (the next `state`) or refuses (`reject`).
 *
 * None of this is published. It is read off the client and its traffic, so
 * every field here is one the adapter reads, and a field the server renames is
 * a field this file names.
 */

export type OplaySeat = 0 | 1;

export interface OplayStatModifier {
  amount: number;
  duration?: string;
  sourceInstanceId?: string;
  /** True when the modifier sets the card's base power rather than adding to it. */
  baseOverride?: boolean;
}

export interface OplayInstance {
  instanceId: string;
  /** The printed number, `"DON"` for a DON!! card, `"hidden"` when the seat may not see it. */
  code: string;
  owner: OplaySeat;
  zone: string;
  orientation: "active" | "rested";
  /** DON!! instances given to this card; they leave their owner's `costArea` list. */
  attachedDon: string[];
  /** The turn the card entered its zone, counting both players' turns. */
  enteredTurn: number | null;
  faceUp?: boolean;
  powerModifiers?: OplayStatModifier[];
  costModifiers?: OplayStatModifier[];
  grantedKeywords?: string[];
  grantedKeywordsUntilTurn?: { keyword: string; untilTurn: number }[];
  cannotAttackUntilTurn?: number | null;
  cannotRestUntilTurn?: number | null;
  skipNextRefresh?: boolean;
  effectsNegated?: boolean;
}

export interface OplayPlayer {
  id: OplaySeat;
  leaderInstanceId: string;
  deck: string[];
  hand: string[];
  characters: string[];
  stage: string | null;
  trash: string[];
  /** Top first. */
  life: string[];
  donDeck: string[];
  /** The DON!! in the cost area that are not given to a card. */
  costArea: string[];
  hasMulliganed?: boolean;
}

export interface OplayBattle {
  attackerInstanceId: string;
  targetInstanceId: string;
  /** `block`, `counter`, `damage`, ... */
  step: string;
}

export interface OplayQueuedEffect {
  id: number;
  player: OplaySeat;
  sourceInstanceId: string;
  code?: string;
  abilityIndex?: number;
  trigger?: string;
}

export interface OplayView {
  turnPlayer: OplaySeat;
  /** Counting both players' turns from 1. */
  turnNumber: number;
  phase: string;
  firstPlayer: OplaySeat;
  players: Record<"0" | "1", OplayPlayer>;
  instances: Record<string, OplayInstance>;
  battle: OplayBattle | null;
  setup: {
    pendingFirstChoice?: { chooser: OplaySeat } | null;
    pendingMulligan?: OplaySeat[];
  } | null;
  result:
    { kind: "ongoing" } | { kind: "win"; winner: OplaySeat; reason?: string };
  activatedThisTurn?: string[];
  attackCharsOnPlayThisTurn?: string[];
  canAttackActiveThisTurn?: string[];
  noBlockerAttackers?: string[];
  handTrashedThisTurn?: [boolean, boolean];
  charactersKOdThisTurnByOwner?: OplaySeat[];
  maxEventBaseCostActivatedThisTurn?: [number, number];
  effectQueue?: OplayQueuedEffect[];
  /** `pendingEffect`, `pendingDeckLook`, ...: see `PENDING_KINDS`. */
  [pending: string]: unknown;
}

export interface OplayVeto {
  code?: string;
  reason?: string;
  params?: Record<string, unknown>;
}

export interface OplayCardFacts {
  p?: number;
  c?: number;
  pm?: number;
  kw?: string[];
  rushChr?: boolean;
  taunt?: boolean;
  /** The card can attack now. */
  atk?: boolean;
  /** Why it cannot, when an effect forbids it. */
  atkVeto?: OplayVeto;
}

export interface OplayActivateOffer {
  idx: number;
  sel?: { count: number; from: string; verb?: string; roles?: unknown };
  pool?: string[];
}

export interface OplayOffers {
  v?: number;
  viewer?: OplaySeat;
  facts?: Record<string, OplayCardFacts>;
  players?: { onPlayNegated?: boolean }[];
  main?: {
    player: OplaySeat;
    hand?: Record<string, { veto?: OplayVeto | null; inertMain?: boolean }>;
    replace?: Record<string, Record<string, OplayVeto | null>>;
    attack?: Record<
      string,
      { targets: string[]; leaderVeto?: OplayVeto | null }
    >;
    activate?: Record<string, OplayActivateOffer[]>;
  };
  battle?: {
    defender?: OplaySeat;
    blockers?: string[];
    counters?: Record<
      string,
      {
        ability?: boolean;
        cost?: number;
        value?: number | null;
        inert?: boolean;
      }
    >;
    outcome?: {
      attackerPower: number;
      defenderPower: number;
      attackerWon: boolean;
      targetIsLeader: boolean;
      result: string;
    };
  };
  decision?: {
    activationCost?: {
      payable?: boolean;
      sel?: { count: number; from: string; verb?: string };
      pool?: string[];
    };
    effect?: {
      trigger?: string;
      askedInCostWindow?: boolean;
      verbs?: { k: string; n?: number; kw?: string }[];
      group?: { limits?: unknown[]; index: number; total: number };
      offered?: string[];
      budget?: number | null;
    };
    listPick?: {
      costOf?: Record<string, number>;
      canDecline?: boolean;
      confirmBlock?: unknown;
    };
    modeChoice?: {
      options?: { es?: string; en?: string; ja?: string }[];
      lifeChoice?: string;
    };
    handToLife?: {
      eligible?: string[];
    };
    koReplacementDonPick?: {
      player: OplaySeat;
    } | null;
  } | null;
}

export interface OplayState {
  t: "state";
  seq: number;
  view: OplayView;
  events: { type: string; [field: string]: unknown }[];
  /**
   * Derived card facts (`p`, `c`, `kw`, `atk`, `atkVeto`) and server-computed
   * legal action offers (`main`, `battle`, `decision`) for the viewing seat.
   */
  offers?: OplayOffers;
  reqId?: number;
}

export interface OplayCard {
  code: string;
  type: "LEADER" | "CHARACTER" | "EVENT" | "STAGE";
  power: number | null;
  cost: number | null;
  counter: number | null;
}

/** The deck half of the `cpu` ticket, for each seat. */
export interface OplayTicketSide {
  leader: string;
  /** The 50 printed numbers, Leader excluded. */
  deck: string[];
  cards: OplayCard[];
}

export interface OplayTicket {
  human: OplayTicketSide & { userId: string; deckId?: number };
  cpu: OplayTicketSide & { level: string; cpuDeckId: string };
}

export interface OplayWelcome {
  t: "welcome";
  matchId: string;
  seat: OplaySeat;
  rejoinToken?: string;
  cards: OplayCard[];
}

/** An engine move, as the server's `intent` message carries it. */
export interface OplayIntent {
  type: string;
  player: OplaySeat;
  [field: string]: unknown;
}

/**
 * The pending decisions, in the order the client asks whose turn it is to
 * answer: the first one set is the open question, and it is
 * `pending.player`'s, or the turn player's when it names nobody.
 */
export const PENDING_KINDS = [
  "pendingEffect",
  "pendingOrderChoice",
  "pendingLifeTrigger",
  "pendingDeckLook",
  "pendingDiscard",
  "pendingScry",
  "pendingVariableSelect",
  "pendingLifeScry",
  "pendingLifeReorder",
  "pendingDeckSearch",
  "pendingTrashEventActivate",
  "pendingActivationCost",
  "pendingHandPlay",
  "pendingModalChoice",
  "pendingCostGuess",
  "pendingLifePlacement",
  "pendingHandToLife",
  "pendingLifeEndToHand",
  "pendingKOReplacement",
  "pendingRestReplacement",
  "pendingDamageReplacement",
  "pendingOpponentBounce",
  "pendingOpponentDonChoice",
  "pendingOpponentPlay",
  "pendingStartGameStage",
  "pendingOpponentTrashToDeck",
  "pendingStartOfTurn",
  "pendingConditionalReturn",
  "pendingDeckBottomOrder",
  "pendingEffectPlayRoom",
  "pendingDonChoice",
  "pendingMill",
  "pendingLifeToHand",
  "pendingRevealLifePlay",
  "pendingOpponentReturnDon",
  "pendingSelfReturnDon",
  "pendingDeckToLife",
  "pendingOpponentLifeToHand",
  "pendingOpponentAddDon",
  "pendingTrashLife",
  "pendingAttackTax",
] as const;

export type PendingKind = (typeof PENDING_KINDS)[number];

export type OplayDecision =
  | { kind: "turn-order"; player: OplaySeat }
  | { kind: "mulligan"; player: OplaySeat }
  | { kind: "block" | "counter"; player: OplaySeat; battle: OplayBattle }
  | { kind: "main"; player: OplaySeat }
  /**
   * The battle has reached damage and waits for its attacker to resolve it:
   * a step with nothing to choose, which the client takes for a person by
   * itself but a seat it does not drive has to take.
   */
  | { kind: "resolve-battle"; player: OplaySeat }
  | {
      kind: "pending";
      player: OplaySeat;
      pending: PendingKind;
      value: Record<string, unknown>;
    };

/**
 * Whose decision the state is waiting on, and what kind: the client's own
 * reading of a state (setup first, then the pending list in order), with the
 * battle steps and the main phase, which are not pendings, after it.
 */
export function openDecision(view: OplayView): OplayDecision | undefined {
  if (view.result.kind !== "ongoing") return undefined;
  const setup = view.setup;
  if (setup?.pendingFirstChoice) {
    return { kind: "turn-order", player: setup.pendingFirstChoice.chooser };
  }
  const mulligan = setup?.pendingMulligan?.[0];
  if (mulligan !== undefined) return { kind: "mulligan", player: mulligan };
  for (const pending of PENDING_KINDS) {
    const raw = view[pending];
    if (raw === null || raw === undefined) continue;
    const value = Array.isArray(raw) ? (raw[0] as unknown) : raw;
    if (Array.isArray(raw) && raw.length === 0) continue;
    if (typeof value !== "object" || value === null) continue;
    const record = value as Record<string, unknown>;
    const player =
      record.player === 0 || record.player === 1
        ? record.player
        : view.turnPlayer;
    return { kind: "pending", player, pending, value: record };
  }
  const battle = view.battle;
  if (battle && (battle.step === "block" || battle.step === "counter")) {
    const defender = view.instances[battle.targetInstanceId]?.owner;
    if (defender === undefined) return undefined;
    return { kind: battle.step, player: defender, battle };
  }
  if (battle?.step === "damage") {
    const attacker = view.instances[battle.attackerInstanceId]?.owner;
    if (attacker === undefined) return undefined;
    return { kind: "resolve-battle", player: attacker };
  }
  if (view.phase === "main" && !battle) {
    return { kind: "main", player: view.turnPlayer };
  }
  return undefined;
}
