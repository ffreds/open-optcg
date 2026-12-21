// Kept separate from `card-mechanics.ts` to avoid a circular import TDZ with `mechanics/index.ts` during module evaluation.
import type { CardKeyword } from "@one-piece-sim/protocol";
import type { MechanicCondition, MechanicProgram } from "./mechanics.js";

export interface ReactionRule {
  cardNumber: string;
  controller: "leader" | "board" | "stage";
  signal:
    | {
        kind: "card-moved";
        from: "life" | "board" | "hand" | "trash";
        to?: "trash" | "hand" | "board";
        ko?: true;
        sourceType?: string;
        sourceLeaderName?: string;
        movedType?: string;
        movedTypeIncluding?: string;
        movedAnyOfTypes?: readonly string[];
        movedMinPower?: number;
        movedAttribute?: string;
        // Checks printed keyword, not live negated state (Bandai EB05-010 ruling 1: a negated [Blocker] still counts as having [Blocker]).
        movedLacksKeyword?: CardKeyword;
        movedOwner?: "self" | "opponent";
        bySource?: "self" | "opponent";
        byLeaderAttack?: true;
      }
    | {
        kind: "card-played";
        category: string;
        playedBy: "self" | "opponent";
        minBaseCost?: number;
        hasTrigger?: boolean;
        bySourceCategory?: string;
      }
    | {
        kind: "don-returned";
        returnedBy: "self";
        minCount?: number;
      }
    | { kind: "card-rested"; restedBy: "self" | "opponent" }
    | { kind: "trigger-activated" }
    | { kind: "event-activated"; activatedBy: "self" | "opponent" }
    | { kind: "blocker-activated"; activatedBy: "self" | "opponent" }
    | { kind: "card-drawn"; drawnBy: "self" | "opponent" };
  ownTurn: boolean;
  // Evaluated before spending `[Once Per Turn]` (with the reacting card as source), unlike an `if` inside the program.
  condition?: MechanicCondition;
  opponentTurn?: boolean;
  oncePerTurn: boolean;
  // Controller may decline and keep [Once Per Turn] for a later signal (OP07-038 Q&A 1); mandatory reactions omit this.
  optionalActivation?: true;
  oncePerCopy?: true;
  maxHandSize?: number;
  leaderAttachedDon?: number;
  sourceAttachedDon?: number;
  answersOwnExit?: true;
  program: MechanicProgram;
}

// Registration order defines the order a player's reactions to one signal are offered in.
export let REACTION_RULES: readonly ReactionRule[] = [];

export function registerReactionRules(rules: readonly ReactionRule[]): void {
  REACTION_RULES = rules;
}
