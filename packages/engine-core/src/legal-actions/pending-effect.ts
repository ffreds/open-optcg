import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import { describeEffectOption } from "../effect-options.js";
import { getEffectOptions, opponentOf } from "../effects.js";
import { type GameState } from "../model.js";
import type { MechanicEffect, PlayerRef } from "../mechanics.js";
import {
  costOfEffect,
  donAddedByOptionalPayoff,
  payoffOfEffect,
} from "./action-costs.js";
import {
  type ActionCost,
  type CardZoneName,
  type LegalAction,
  type PayoffKind,
  type PlayerId,
} from "@one-piece-sim/protocol";

function grantedByChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): { keyword: string; expiresThisTurn: boolean } | undefined {
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "cards") return undefined;
  const effect = choice.effect;
  if (effect.kind !== "grant-keyword") return undefined;
  return {
    keyword: effect.keyword,
    expiresThisTurn: effect.expiresAfterTurns === 0,
  };
}

function powerChangedByChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): { amount: number; expiresThisTurn: boolean } | undefined {
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "cards") return undefined;
  const effect = choice.effect;
  if (effect.kind !== "modify-power" || effect.binding !== choice.bind) {
    return undefined;
  }
  return {
    amount: effect.amount,
    expiresThisTurn: effect.expiresAfterTurns === 0,
  };
}

function donGivenByChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): { count: number; from: "active" | "rested" | "cost-area" } | undefined {
  const choice =
    pendingEffect.kind === "mechanic-choice" ? pendingEffect.choice : undefined;
  if (choice?.kind !== "give-rested-don") return undefined;
  return { count: choice.count, from: choice.from ?? "rested" };
}

function destinationOfChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
  decidingPlayerId: PlayerId,
): { zone: CardZoneName; player: "self" | "opponent" | "owner" } | undefined {
  // Program self/opponent refs are relative to controller, which differs from decidingPlayerId on opponent-decided choices
  const side = (
    controller: PlayerId,
    reference: PlayerRef | "owner",
  ): "self" | "opponent" | "owner" => {
    if (reference === "owner") return "owner";
    const resolved = reference === "self" ? controller : opponentOf(controller);
    return resolved === decidingPlayerId ? "self" : "opponent";
  };
  if (
    pendingEffect.kind === "search-top-five" ||
    pendingEffect.kind === "navy-search"
  ) {
    return { zone: "hand", player: side(pendingEffect.playerId, "self") };
  }
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "cards") return undefined;
  const effect = costPaidByChoice(choice) ?? choice.effect;
  if (effect.kind !== "move" || effect.binding !== choice.bind)
    return undefined;
  return {
    zone: effect.to.zone,
    player: side(choice.execution.context.sourcePlayerId, effect.to.player),
  };
}

function costPaidByChoice(choice: {
  bind: string;
  effect: MechanicEffect;
}): MechanicEffect | undefined {
  const { effect, bind } = choice;
  if (effect.kind !== "sequence") return undefined;
  const [first, ...rest] = effect.effects;
  if (!first || first.kind !== "move" || first.binding !== bind)
    return undefined;
  if (rest.some((step) => payoffNamesBinding(step, bind))) return undefined;
  return first;
}

function payoffNamesBinding(node: unknown, bind: string): boolean {
  if (typeof node === "string") return node === bind;
  if (Array.isArray(node)) {
    return node.some((entry) => payoffNamesBinding(entry, bind));
  }
  if (node && typeof node === "object") {
    return Object.entries(node).some(
      ([key, value]) =>
        key !== "perCard" &&
        key !== "perCards" &&
        payoffNamesBinding(value, bind),
    );
  }
  return false;
}

function costOfChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): ActionCost | undefined {
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "optional") return undefined;
  return costOfEffect(choice.effect);
}

function payoffOfChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): readonly PayoffKind[] | undefined {
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "optional") return undefined;
  return payoffOfEffect(choice.effect);
}

function donAddedByChoice(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): { active: number; rested: number } | undefined {
  if (pendingEffect.kind !== "mechanic-choice") return undefined;
  const choice = pendingEffect.choice;
  if (choice.kind !== "optional") return undefined;
  return donAddedByOptionalPayoff(choice.effect);
}

function effectKindOf(
  pendingEffect: NonNullable<GameState["pendingEffect"]>,
): string {
  if (
    pendingEffect.kind === "mechanic-choice" &&
    pendingEffect.choice.kind === "area-replacement"
  ) {
    return "area-replacement";
  }
  return pendingEffect.kind;
}

export function pendingEffectActions(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): LegalAction[] {
  const pendingEffect = state.pendingEffect;
  if (!pendingEffect) return [];
  const grants = grantedByChoice(pendingEffect);
  const donGift = donGivenByChoice(pendingEffect);
  const destination = destinationOfChoice(pendingEffect, playerId);
  const cost = costOfChoice(pendingEffect);
  const payoff = payoffOfChoice(pendingEffect);
  const ramps = donAddedByChoice(pendingEffect);
  const modifiesPower = powerChangedByChoice(pendingEffect);
  return getEffectOptions(state, db).map(
    ({ optionId, summary, ...optionMetadata }) => {
      const option = describeEffectOption(state, playerId, optionId, db);
      return {
        actionId: `r${state.revision}:effect:${optionId}`,
        type: "resolve-effect",
        optionId,
        ...optionMetadata,
        effectKind: effectKindOf(pendingEffect),
        sourceCardNumber: pendingEffect.sourceCardNumber,
        option,
        ...(grants ? { grants } : {}),
        ...(donGift
          ? {
              donGift:
                option.kind === "card" && option.amount !== undefined
                  ? { ...donGift, count: option.amount }
                  : donGift,
            }
          : {}),
        ...(destination && option.kind === "card" ? { destination } : {}),
        ...(modifiesPower && option.kind === "card" ? { modifiesPower } : {}),
        ...(cost && option.kind === "confirm" ? { cost } : {}),
        ...(payoff && option.kind === "confirm" ? { payoff } : {}),
        ...(ramps && option.kind === "confirm" ? { ramps } : {}),
        summary,
      };
    },
  );
}
