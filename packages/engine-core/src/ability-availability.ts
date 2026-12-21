import { type CardDatabase } from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import { getActivateMainProgram } from "./card-mechanics.js";
import {
  conditionFixedForGame,
  describeMechanicCondition,
} from "./condition-text.js";
import { fieldDonCount } from "./don.js";
import { leaderInstanceId, restLocked } from "./board.js";
import {
  SOURCE_BINDING,
  bareGateCondition,
  conditionMatches,
  selectCards,
  type MechanicCondition,
} from "./mechanics.js";
import type { ActivateMainProgram } from "./mechanics/types.js";
import type { CardInstance, GameState } from "./model.js";

export type ActivationSource = CardInstance & { rested?: boolean };

export interface DormantAbility {
  clause: string;
  reason: string;
}

function count(
  value: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${value} ${value === 1 ? singular : plural}`;
}

function unmetRequirement(
  state: GameState,
  playerId: PlayerId,
  source: ActivationSource,
  requires: ActivateMainProgram["requires"],
  db: CardDatabase,
): string | undefined {
  if (!requires) return undefined;
  const player = state.players[playerId];
  if (
    requires.fieldDon !== undefined &&
    fieldDonCount(state, playerId) < requires.fieldDon
  ) {
    return `${count(requires.fieldDon, "DON!! card")} in your cost area and given out`;
  }
  if (
    requires.activeDon !== undefined &&
    player.activeDon.length < requires.activeDon
  ) {
    return count(requires.activeDon, "active DON!! card");
  }
  if (
    requires.handCards !== undefined &&
    player.hand.length < requires.handCards
  ) {
    return `${count(requires.handCards, "card")} in hand`;
  }
  // A source leaving the field to pay its cost returns its attached DON!! rested before the rest of the cost is paid.
  const restedDon =
    player.restedDon.length +
    (requires.restedDonCountsSourceGiven
      ? ((source as { attachedDon?: readonly string[] }).attachedDon?.length ??
        0)
      : 0);
  if (requires.restedDon !== undefined && restedDon < requires.restedDon) {
    return count(requires.restedDon, "rested DON!! card");
  }
  if (
    requires.lifeCards !== undefined &&
    player.life.length < requires.lifeCards
  ) {
    return count(requires.lifeCards, "Life card");
  }
  if (
    requires.givenDon !== undefined &&
    player.leaderAttachedDon.length +
      player.board.reduce(
        (total, card) => total + (card.attachedDon?.length ?? 0),
        0,
      ) <
      requires.givenDon
  ) {
    return `${count(requires.givenDon, "given DON!! card")} on your field`;
  }
  if (
    requires.donActivationAllowed &&
    (player.cannotActivateDonByCharacterUntilTurn ?? -1) >= state.turn
  ) {
    return "DON!! to be settable active again, which its own text has barred for this turn";
  }
  if (requires.sourceActive || requires.sourceRested) {
    const rested =
      source.instanceId === leaderInstanceId(playerId)
        ? player.leaderRested
        : source.rested;
    if (requires.sourceActive && rested) return "this card to be active";
    if (requires.sourceActive && restLocked(state, source)) {
      return "this card to be restable, which an effect has barred";
    }
    if (requires.sourceRested && !rested) return "this card to be rested";
  }
  if (
    requires.handCardsMatching !== undefined &&
    selectCards(
      state,
      { sourcePlayerId: playerId, source },
      { ...requires.handCardsMatching.match, player: "self", zone: "hand" },
      {},
      db,
    ).length < requires.handCardsMatching.count
  ) {
    return `${count(requires.handCardsMatching.count, "particular card")} in hand, which its text names`;
  }
  if (
    requires.lifeCardsMatching !== undefined &&
    selectCards(
      state,
      { sourcePlayerId: playerId, source },
      { ...requires.lifeCardsMatching.match, player: "self", zone: "life" },
      {},
      db,
    ).length < requires.lifeCardsMatching.count
  ) {
    return `${count(requires.lifeCardsMatching.count, "particular Life card")}, which its text names`;
  }
  return undefined;
}

type GateState =
  { kind: "met" } | { kind: "never" } | { kind: "unmet"; text: string | null };

function gateState(
  state: GameState,
  playerId: PlayerId,
  source: ActivationSource,
  condition: MechanicCondition,
  db: CardDatabase,
): GateState {
  const met = conditionMatches(
    state,
    { sourcePlayerId: playerId, source },
    condition,
    { [SOURCE_BINDING]: [source.instanceId] },
    db,
  );
  if (met) return { kind: "met" };
  if (condition.kind === "all-of" || condition.kind === "any-of") {
    const parts = condition.conditions.map((inner) =>
      gateState(state, playerId, source, inner, db),
    );
    const unmet = parts.filter((part) => part.kind !== "met");
    if (
      condition.kind === "all-of" &&
      unmet.some((part) => part.kind === "never")
    ) {
      return { kind: "never" };
    }
    if (
      condition.kind === "any-of" &&
      unmet.every((part) => part.kind === "never")
    ) {
      return { kind: "never" };
    }
    const texts = unmet
      .filter(
        (part): part is { kind: "unmet"; text: string | null } =>
          part.kind === "unmet",
      )
      .map((part) => part.text);
    if (texts.length === 0 || texts.some((text) => text === null)) {
      return { kind: "unmet", text: null };
    }
    return {
      kind: "unmet",
      text: texts.join(condition.kind === "all-of" ? " and " : " or "),
    };
  }
  // An on-board instance from an earlier turn can never satisfy source-played-this-turn while on board.
  if (
    condition.kind === "source-played-this-turn" ||
    conditionFixedForGame(condition)
  ) {
    return { kind: "never" };
  }
  return { kind: "unmet", text: describeMechanicCondition(condition) };
}

function oncePerTurnSpent(
  state: GameState,
  playerId: PlayerId,
  source: ActivationSource,
  program: ActivateMainProgram,
): boolean {
  return (
    program.oncePerTurn &&
    state.oncePerTurn.includes(
      `${state.turn}:${playerId}:${source.instanceId}:activate-main`,
    )
  );
}

export function activateMainAvailable(
  state: GameState,
  playerId: PlayerId,
  source: ActivationSource,
  program: ActivateMainProgram,
  db: CardDatabase,
): boolean {
  if (oncePerTurnSpent(state, playerId, source, program)) return false;
  if (unmetRequirement(state, playerId, source, program.requires, db)) {
    return false;
  }
  const gate = bareGateCondition(program.program);
  return (
    gate === null || gateState(state, playerId, source, gate, db).kind === "met"
  );
}

export function dormantActivation(
  state: GameState,
  playerId: PlayerId,
  source: ActivationSource,
  db: CardDatabase,
): DormantAbility | undefined {
  const program = getActivateMainProgram(source.cardNumber);
  if (!program) return undefined;
  const clause = "[Activate: Main]";
  if (oncePerTurnSpent(state, playerId, source, program)) {
    return { clause, reason: "its one use this turn is spent" };
  }
  const requirement = unmetRequirement(
    state,
    playerId,
    source,
    program.requires,
    db,
  );
  if (requirement) return { clause, reason: `needs ${requirement}` };
  const gate = bareGateCondition(program.program);
  if (gate === null) return undefined;
  const outcome = gateState(state, playerId, source, gate, db);
  if (outcome.kind === "met" || outcome.kind === "never") return undefined;
  return {
    clause,
    reason:
      outcome.text === null
        ? "needs the condition its printed text states"
        : `needs ${outcome.text}`,
  };
}
