import {
  hasCardName,
  hasCardType,
  hasCardTypeIncluding,
} from "@one-piece-sim/cards";
import type {
  GrantableKeyword,
  PlayerId,
  PlayerRestriction,
  PublicEvent,
} from "@one-piece-sim/protocol";
import type { CardInstance, GameState } from "./model.js";
import type { Keyword } from "./static-abilities.js";

export type PlayerRef = "self" | "opponent";

export const leaderBattledCharacterKey = (
  turn: number,
  playerId: PlayerId,
): string => `${turn}:${playerId}:leader-battled-character`;
export interface MoveDestination {
  player: PlayerRef | "owner";
  zone: CardZone;
  position?: ZonePosition;
}

export function describeMoveDestination(to: MoveDestination): string {
  const pile =
    to.zone === "life" ? "Life cards" : to.zone === "deck" ? "deck" : to.zone;
  const owned =
    to.player === "self"
      ? `your ${pile}`
      : to.player === "opponent"
        ? `their ${pile}`
        : `the ${pile}`;
  const end =
    to.position === "top"
      ? "the top of "
      : to.position === "bottom"
        ? "the bottom of "
        : "";
  return `${end}${owned}`;
}

export type CardZone = "deck" | "hand" | "life" | "board" | "trash" | "stage";
export type ZonePosition = "top" | "bottom" | "edge";

// Pair with includeLeader: true for "your cards" costs or targets, since Leaders sit in no zone.
export const OWN_CARDS_ZONES = [
  "board",
  "stage",
] as const satisfies readonly CardZone[];

// Bandai OP-14 Q&A (OP14-020 Q2): "your/opponent's cards" includes Leader, Characters, Stage, and active DON!!.
export const restableCards = (player: "self" | "opponent"): CardSelector => ({
  player,
  zone: OWN_CARDS_ZONES,
  includeLeader: true,
  rested: false,
  canRest: true,
  includeActiveDon: true,
});

export interface MechanicContext {
  sourcePlayerId: PlayerId;
  source: CardInstance;
  // True when running [Trigger]; needed because Character Triggers don't count as "using a Character's effect" (OP12-081).
  viaTrigger?: true;
}

export interface CardSelector {
  player: PlayerRef | "either";
  zone: CardZone | readonly CardZone[];
  includeLeader?: boolean;
  includeActiveDon?: true;
  position?: ZonePosition;
  category?: string;
  type?: string;
  name?: string;
  typeIncluding?: string;
  anyOf?: readonly {
    zone?: CardZone;
    name?: string;
    type?: string;
    typeIncluding?: string;
    category?: string;
    color?: string;
    attribute?: string;
    hasTrigger?: boolean;
    maxPower?: number;
    minCost?: number;
  }[];
  keyword?: Keyword;
  canRest?: boolean;
  excludeAttackTarget?: boolean;
  color?: string;
  attribute?: string;
  minGivenDon?: number;
  maxCostFromZoneCount?: {
    player: PlayerRef | "either";
    zone: CardZone;
  };
  maxCostFromFieldDon?: PlayerRef;
  costEqualsGivenDon?: boolean;
  remembered?: boolean;
  minCost?: number;
  maxCost?: number;
  minBaseCost?: number;
  maxBaseCost?: number;
  maxPower?: number;
  minPower?: number;
  maxCurrentPower?: number;
  minCurrentPower?: number;
  limit?: number;
  hasTrigger?: boolean;
  // Bandai P-011 Q1/Q2: [Trigger] counts as a base effect (fails this filter), while a [Counter] value does not.
  noBaseEffect?: boolean;
  lacksClause?: string;
  hasClause?: string;
  excludeName?: string;
  sameNameAsBinding?: string;
  // A multicolour card is excluded if it shares any colour with the bound card.
  differentColorFromBinding?: string;
  rested?: boolean;
  faceUp?: boolean;
  excludeSource?: boolean;
  binding?: string;
  excludeBinding?: string;
  positionCount?: number;
}

export interface BattleTargetFilter {
  isLeader?: boolean;
  type?: string;
  typeIncluding?: string;
  anyOfTypes?: readonly string[];
  name?: string;
  anyOf?: readonly BattleTargetFilter[];
}

export interface BattleParticipant {
  instanceId: string;
  cardNumber: string;
  isLeader: boolean;
}

export function battleParticipant(
  state: GameState,
  playerId: PlayerId,
): BattleParticipant | null {
  const attack = state.activeAttack;
  if (!attack) return null;
  const instanceId =
    playerId === attack.attackerPlayerId
      ? attack.attackerInstanceId
      : playerId === attack.defenderPlayerId
        ? attack.targetInstanceId
        : null;
  if (instanceId === null) return null;
  if (instanceId === `${playerId}-leader`) {
    return {
      instanceId,
      cardNumber: state.players[playerId].leaderCardNumber,
      isLeader: true,
    };
  }
  const card = state.players[playerId].board.find(
    (candidate) => candidate.instanceId === instanceId,
  );
  if (!card) return null;
  return { instanceId, cardNumber: card.cardNumber, isLeader: false };
}

export function battleTargetMatches(
  filter: BattleTargetFilter | undefined,
  participant: BattleParticipant,
): boolean {
  if (!filter) return true;
  if (
    filter.isLeader !== undefined &&
    filter.isLeader !== participant.isLeader
  ) {
    return false;
  }
  if (
    filter.type !== undefined &&
    !hasCardType(participant.cardNumber, filter.type)
  ) {
    return false;
  }
  if (
    filter.typeIncluding !== undefined &&
    !hasCardTypeIncluding(participant.cardNumber, filter.typeIncluding)
  ) {
    return false;
  }
  if (
    filter.anyOfTypes !== undefined &&
    !filter.anyOfTypes.some((type) => hasCardType(participant.cardNumber, type))
  ) {
    return false;
  }
  if (
    filter.name !== undefined &&
    !hasCardName(participant.cardNumber, filter.name)
  ) {
    return false;
  }
  if (
    filter.anyOf !== undefined &&
    !filter.anyOf.some((branch) => battleTargetMatches(branch, participant))
  ) {
    return false;
  }
  return true;
}

export type MechanicCondition =
  | { kind: "any-of"; conditions: readonly MechanicCondition[] }
  // Use all-of rather than nested ifs: bareGateCondition only inspects the outermost condition when gating [Activate: Main].
  | { kind: "all-of"; conditions: readonly MechanicCondition[] }
  | {
      kind: "zone-count";
      player: PlayerRef;
      zone: CardZone;
      operator: "eq" | "lte" | "gte";
      value: number;
    }
  | { kind: "leader-has-type"; player: PlayerRef; type: string }
  | { kind: "leader-type-including"; player: PlayerRef; text: string }
  | { kind: "source-current-power"; operator: "lte" | "gte"; value: number }
  | { kind: "leader-has-name"; player: PlayerRef; name: string }
  | { kind: "leader-has-attribute"; player: PlayerRef; attribute: string }
  | { kind: "leader-has-color"; player: PlayerRef; color: string }
  // Bandai CR 6-2-4: rested cards on the field includes Leader, Character, Stage, and rested DON!! in the cost area.
  | {
      kind: "rested-cards";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | { kind: "leader-multicolored"; player: PlayerRef }
  | { kind: "combined-life"; operator: "lte" | "gte"; value: number }
  | {
      kind: "life-versus";
      player: PlayerRef;
      operator: "lt" | "gt" | "lte" | "gte";
    }
  | {
      kind: "hand-count-versus";
      player: PlayerRef;
      operator: "lt" | "gt";
      by?: number;
    }
  | {
      kind: "character-count-versus";
      player: PlayerRef;
      operator: "lt" | "gt";
      by?: number;
    }
  | {
      kind: "given-don";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | {
      kind: "field-don";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | {
      kind: "field-don-versus";
      player: PlayerRef;
      operator: "lte" | "gte" | "lt" | "gt";
      by?: number;
    }
  // Checks the turn player (attacker during an open battle), not activePlayer which shifts to the defender for Block/Counter.
  | { kind: "turn-player"; player: PlayerRef }
  | {
      kind: "selector-count";
      player: PlayerRef | "either";
      selector: Omit<CardSelector, "player">;
      operator: "eq" | "lte" | "gte";
      value: number;
      distinctNames?: boolean;
    }
  | {
      kind: "active-don";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | {
      kind: "rested-don";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | {
      kind: "leader-power";
      player: PlayerRef;
      operator: "lte" | "gte";
      value: number;
    }
  | { kind: "source-played-this-turn" }
  | { kind: "leader-battled-character"; player: PlayerRef }
  | { kind: "source-attached-don"; operator: "lte" | "gte"; value: number }
  | { kind: "source-cost"; operator: "lte" | "gte"; value: number }
  | { kind: "character-koed-this-turn"; player: PlayerRef }
  | {
      kind: "deck-top-cost";
      player: PlayerRef;
      value: number;
      operator?: "eq" | "lte" | "gte";
    }
  // False on an empty board: Bandai Q&A rules "only X" unmet with 0 Characters (not vacuous truth).
  | {
      kind: "every-character-matches";
      player: PlayerRef;
      selector: Omit<CardSelector, "player">;
    }
  | { kind: "battle-attacker"; filter: BattleTargetFilter; attribute?: string }
  | { kind: "battle-target"; filter: BattleTargetFilter }
  | {
      kind: "selector-cost-total";
      player: PlayerRef | "either";
      selector: Omit<CardSelector, "player">;
      operator: "lte" | "gte";
      value: number;
    }
  | {
      kind: "event-activated-this-turn";
      player: PlayerRef;
      minBaseCost: number;
    };

export type MechanicEffect =
  | { kind: "sequence"; effects: MechanicEffect[] }
  | {
      kind: "if";
      condition: MechanicCondition;
      then: MechanicEffect;
      else?: MechanicEffect;
    }
  | {
      kind: "optional";
      effect: MechanicEffect;
      chooser?: PlayerRef;
    }
  | {
      kind: "choice";
      chooser?: PlayerRef;
      branches: readonly {
        id: string;
        label: string;
        effect?: MechanicEffect;
      }[];
    }
  | {
      kind: "select";
      selector: CardSelector;
      bind: string;
      count: number | "all";
      effect: MechanicEffect;
    }
  | {
      kind: "look-at";
      player: PlayerRef;
      count: number | "all";
      bind: string;
      zone?: CardZone;
    }
  | {
      kind: "choose";
      selector: CardSelector;
      bind: string;
      min: number;
      max: number;
      chooser?: PlayerRef;
      maxTotalCost?: number;
      maxTotalPower?: number;
      distinctNames?: boolean;
      // CR 8-4-4-1: must pick up to max if candidates fit; omit for uncounted budgets, which Q&A reads as "any number" (0 allowed).
      exhaustive?: boolean;
      already?: "negated";
      effect: MechanicEffect;
    }
  | {
      kind: "move";
      binding: string;
      to: MoveDestination;
      faceUp?: boolean;
      rested?: boolean;
      skipReplacements?: true;
      // Multi-target removal is one event: protectors declined on one target stay excluded for the remaining targets in this node.
      excludeProtectors?: readonly string[];
      // Attributes a replacement-cost move to the protector card (via binding) rather than the removing program's source.
      sourceBinding?: string;
    }
  | {
      kind: "play";
      binding: string;
      rested?: boolean;
      player?: PlayerRef;
    }
  | {
      kind: "draw";
      player: PlayerRef;
      count: number;
      perCards?: { binding: string; each: number };
    }
  | { kind: "trash-top"; player: PlayerRef; count: number }
  | { kind: "trash-hand-down-to"; player: PlayerRef; size: number }
  | { kind: "trash-life-down-to"; player: PlayerRef; size: number }
  | {
      kind: "bind-battle-target";
      player: PlayerRef;
      bind: string;
      effect: MechanicEffect;
    }
  | { kind: "reveal"; binding: string }
  | { kind: "reveal-deck-top"; player: PlayerRef }
  | { kind: "shuffle-deck"; player: PlayerRef }
  | {
      kind: "pick-from-hand";
      player: PlayerRef;
      pick: "blind" | "random";
      bind: string;
      effect: MechanicEffect;
    }
  | {
      kind: "modify-power";
      binding: string;
      amount: number;
      // 0 = this turn; 1 = end of opponent's next turn (this turn if resolved on theirs, Bandai ST21-015 Q&A 2); 2 = end of your next turn.
      expiresAfterTurns: number;
      perGivenDonOf?: string;
      perCards?: { binding: string; each: number };
      perCostOf?: string;
    }
  | {
      kind: "battle-power";
      player: PlayerRef;
      amount: number;
      target?: BattleTargetFilter;
      perCard?: string;
    }
  | {
      kind: "modify-cost";
      binding: string;
      amount: number;
      expiresAfterTurns: number;
    }
  | {
      kind: "attach-don";
      player: PlayerRef;
      // "given" takes from own board (Characters before Leader, excluding target); "cost-area" takes from opponent's cost area, active first.
      from: "active" | "rested" | "given" | "cost-area";
      count: number;
      target: "leader" | { binding: string; each?: true };
    }
  | {
      kind: "order-to-bottom";
      binding: string;
      to: MoveDestination;
      // All cards go to the single chosen end, never split between top and bottom (Bandai OP15-066 Q&A 1).
      alternate?: MoveDestination;
      byOwner?: true;
      also?: readonly string[];
    }
  | {
      kind: "rest-opponent-cards";
      player: PlayerRef;
      count: number;
      maxCost?: number;
      donOnly?: true;
      match?: Omit<CardSelector, "player" | "zone">;
    }
  | {
      kind: "give-rested-don";
      player: PlayerRef;
      count: number;
      type?: string;
      recipient?: "leader";
      name?: string;
      anyOfTypes?: readonly string[];
      anyOfAttributes?: readonly string[];
      typeIncluding?: string;
      from?: "active" | "rested" | "cost-area";
      // Per OP15-010 Q1/Q3, DON!! cannot cross owners: recipient's owner pays, player only sets list order, activator still chooses.
      eitherOwner?: true;
    }
  | {
      kind: "restrict";
      binding: string;
      restriction:
        | "cannot-attack"
        | "cannot-rest"
        | "cannot-refresh"
        | "cannot-block"
        // Opponent-effect K.O. immunity only; battle K.O. and controller's own effects still apply.
        | "ko-immune"
        // Blocks K.O. by any effect (including controller's own), but not battle K.O.
        | "effect-ko-immune"
        | "battle-ko-immune"
        | "attack-taxed";
      expiresAfterTurns: number;
      handTrashCost?: number;
    }
  | {
      kind: "restrict-player";
      player: PlayerRef;
      minBaseCost?: number;
      maxBaseCost?: number;
      restriction: PlayerRestriction;
      expiresAfterTurns: number;
    }
  | {
      kind: "update";
      binding: string;
      faceUp?: boolean;
      rested?: boolean;
    }
  | {
      kind: "knock-out";
      binding: string;
      // Internal: set only on the replacement prompt's accept branch so answering does not re-trigger the prompt.
      skipReplacements?: true;
      excludeProtectors?: readonly string[];
      // Internal: skips off-field targets instead of failing, since an earlier replacement may move later targets.
      remainder?: true;
    }
  | { kind: "rest"; binding: string }
  | {
      kind: "discount-next-play";
      player: PlayerRef;
      name: string;
      minCost: number;
      amount: number;
    }
  | { kind: "negate"; binding: string; expiresAfterTurns: number }
  | {
      kind: "deal-damage";
      player: PlayerRef;
      // Internal: set only on the damage-replacement prompt's take-damage branch to prevent re-prompting.
      skipReplacements?: true;
    }
  | {
      kind: "return-don";
      player: PlayerRef;
      count: number;
      from?: "active";
    }
  | {
      kind: "return-don-choice";
      player: PlayerRef;
      min: number;
      effect: MechanicEffect;
    }
  | {
      kind: "return-given-don";
      player: PlayerRef;
      count: number;
      binding?: string;
    }
  | { kind: "rest-don"; player: PlayerRef; count: number }
  | { kind: "activate-don"; player: PlayerRef; count: number }
  | { kind: "hold-don-from-refresh"; player: PlayerRef; count: number }
  | { kind: "rest-don-at-next-main"; player: PlayerRef; count: number }
  | {
      kind: "activate-don-at-end-of-turn";
      player: PlayerRef;
      count: number;
    }
  | { kind: "add-don-at-end-of-turn"; player: PlayerRef; count: number }
  | { kind: "equalize-don-at-end-of-turn"; player: PlayerRef }
  | {
      kind: "deck-top-to-life-at-end-of-turn";
      player: PlayerRef;
      count: number;
    }
  | {
      kind: "add-don";
      player: PlayerRef;
      count: number;
      rested: boolean;
    }
  | {
      kind: "grant-keyword";
      binding: string;
      keyword: GrantableKeyword;
      expiresAfterTurns: number;
    }
  | {
      kind: "set-leader-base-power";
      player: PlayerRef;
      value: number;
      expiresAfterTurns: number;
    }
  | {
      kind: "set-base-power";
      binding: string;
      value: number;
      expiresAfterTurns: number;
    }
  | {
      kind: "copy-power";
      from: string;
      to: string;
      expiresAfterTurns: number;
      base?: true;
    }
  | {
      kind: "swap-base-power";
      first: string;
      second?: string;
      scope: "turn" | "battle";
    }
  | {
      kind: "grant-attribute";
      binding: string;
      attribute: string;
      expiresAfterTurns: number;
    }
  | { kind: "redirect-attack"; binding: string }
  | {
      kind: "at-end-of-turn";
      binding: string;
      action: "bury" | "set-active";
    }
  | { kind: "at-end-of-turn-effect"; effect: MechanicEffect }
  // Aborts remaining effects in the program if the once-per-turn use is already spent (guards double-queued reactions).
  | { kind: "spend-once-per-turn"; key: string }
  | {
      kind: "grant-attack-active";
      binding: string;
      expiresAfterTurns: number;
    }
  | { kind: "remember-target"; binding: string }
  // Must be the last effect in its program: if the Event suspends on a choice, the outer program cannot resume.
  // minPower: only [Blocker] Characters with at least this much power are shut off (ST01-002).
  | { kind: "disable-blockers"; minPower?: number; maxPower?: number }
  | {
      kind: "install-replacement";
      player: PlayerRef;
      cardNumber: string;
      expiresAfterTurns: number;
    }
  | { kind: "extra-turn"; player: PlayerRef }
  | {
      kind: "activate-event";
      binding: string;
      // Per EB03-031 Q&A, runs the [Main] effect without counting as an Event activation for watchers or counters.
      mainOnly?: true;
    }
  | { kind: "activate-trigger"; binding: string };

export interface MechanicProgram {
  effect: MechanicEffect;
  // Per OP09-081 Q&A, treated as [On Play] for negation: while [On Play] is negated, the Trigger still activates and does nothing.
  runsOnPlay?: true;
}

export interface MechanicProgramInvocation {
  context: MechanicContext;
  program: MechanicProgram;
  bindings?: Record<string, string[]>;
  automatic?: true;
  declinable?: MechanicProgram;
  orderGroup?: string;
  onField?: true;
  // Deferred mid-program reactions; held behind prior triggers and batched together for ordering once the program finishes (OP06-042 Q&A).
  duringEffect?: true;
  answersOwnExit?: true;
}

export interface OnPlayHandlerInvocation {
  context: MechanicContext;
  onPlayHandler: true;
  orderGroup?: string;
  onField?: true;
  duringEffect?: true;
}

export type MechanicInvocation =
  MechanicProgramInvocation | OnPlayHandlerInvocation;

export interface MechanicExecution {
  context: MechanicContext;
  bindings: Record<string, string[]>;
  queue: MechanicEffect[];
}

export type MechanicPendingChoice =
  | {
      kind: "optional";
      execution: MechanicExecution;
      effect: MechanicEffect;
      chooserPlayerId?: PlayerId;
    }
  | {
      kind: "choice";
      execution: MechanicExecution;
      branches: readonly {
        id: string;
        label: string;
        effect?: MechanicEffect;
      }[];
      chooserPlayerId?: PlayerId;
    }
  | {
      kind: "return-don-choice";
      execution: MechanicExecution;
      player: PlayerRef;
      min: number;
      effect: MechanicEffect;
    }
  // Card being played stays in its origin zone until replacement resolves to preserve zone invariants.
  | {
      kind: "area-replacement";
      execution: MechanicExecution;
      playerId: PlayerId;
      card: CardInstance;
      rested: boolean;
      // Trigger card playing itself waits in trash while resolving and plays as its own Trigger, not as a card out of trash.
      ownTrigger?: true;
    }
  | {
      kind: "cards";
      execution: MechanicExecution;
      selector: CardSelector;
      bind: string;
      min: number;
      max: number;
      selected: string[];
      chooserPlayerId?: PlayerId;
      maxTotalCost?: number;
      maxTotalPower?: number;
      distinctNames?: boolean;
      exhaustive?: boolean;
      already?: "negated";
      effect: MechanicEffect;
    }

  // Engine offers one option; caller may submit any permutation index list, which applyAction validates against the offered order.
  | {
      kind: "order-to-bottom";
      execution: MechanicExecution;
      binding: string;
      to: MoveDestination;
      alternate?: MoveDestination;
      instanceIds: string[];
      chooserPlayerId?: PlayerId;
    }
  // Hidden-info invariant: instanceIds are in RNG order and must never leak to options, summaries, or observe(); expose only index.
  | {
      kind: "blind-hand-pick";
      execution: MechanicExecution;
      targetPlayerId: PlayerId;
      bind: string;
      instanceIds: string[];
      effect: MechanicEffect;
    }
  // execution is a dummy context with an empty queue for shared readers of execution.context; nothing is ever run off it.
  | {
      kind: "order-reactions";
      execution: MechanicExecution;
      reactions: MechanicInvocation[];
    }
  | {
      kind: "rest-opponent-cards";
      execution: MechanicExecution;
      targetPlayerId: PlayerId;
      eligibleInstanceIds: string[];
      remaining: number;
    }
  | {
      kind: "give-rested-don";
      execution: MechanicExecution;
      playerId: PlayerId;
      eligibleInstanceIds: string[];
      count: number;
      type?: string;
      from?: "active" | "cost-area";
      // When set, eligibleInstanceIds spans both players and each DON!! is taken from the recipient owner's pile, not playerId's.
      eitherOwner?: true;
    };

export interface MechanicResult {
  pending: MechanicPendingChoice | null;
  events: PublicEvent[];
  signals: MechanicSignal[];
}

export type MechanicSignal =
  | {
      kind: "card-moved";
      card: CardInstance;
      ownerId: PlayerId;
      from: CardZone;
      to: CardZone;
      sourceCardNumber?: string;
      sourcePlayerId?: PlayerId;
      byLeaderAttack?: true;
      ko?: true;
    }
  | {
      kind: "card-played";
      card: CardInstance;
      playerId: PlayerId;
      bySourceCategory?: string;
    }
  | {
      kind: "card-rested";
      card: CardInstance;
      ownerId: PlayerId;
      sourcePlayerId: PlayerId;
      sourceIsCharacter: boolean;
    }
  // Raised only by the return-don DSL node; unconditional reactions live in ON_DON_RETURNED_REACTIONS inside returnDonToDeck.
  | {
      kind: "don-returned";
      playerId: PlayerId;
      count: number;
    }
  | { kind: "trigger-activated"; playerId: PlayerId }
  | { kind: "event-activated"; playerId: PlayerId }
  | { kind: "blocker-activated"; playerId: PlayerId }
  // Raised only by the draw DSL node; Draw Phase draws (by rule) and legacy imperative draws in effects.ts do not emit it.
  | { kind: "card-drawn"; playerId: PlayerId; count: number };
