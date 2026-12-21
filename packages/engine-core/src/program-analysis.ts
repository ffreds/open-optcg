import type { CardDatabase } from "@one-piece-sim/cards";
import type { GameState } from "./model.js";
import {
  type BattleParticipant,
  battleTargetMatches,
  type CardSelector,
  type CardZone,
  type MechanicContext,
  type MechanicEffect,
  type MechanicProgram,
  type PlayerRef,
} from "./mechanic-dsl.js";
import {
  baseCardPower,
  conditionMatches,
  selectCards,
  stepIsPriceOnly,
} from "./mechanic-conditions.js";
import { resolvePlayer, SOURCE_BINDING } from "./mechanics.js";

// Injected at startup to avoid a circular import between set modules (which import this file) and mechanics/index.ts.
export let whenRestedCards: ReadonlySet<string> = new Set();

export function registerWhenRestedCards(cards: ReadonlySet<string>): void {
  whenRestedCards = cards;
}

interface Departed {
  instanceId: string;
  zone: CardZone;
}

function remaining(
  state: GameState,
  context: MechanicContext,
  selector: CardSelector,
  bindings: Record<string, string[]>,
  db: CardDatabase,
  departed: Departed | undefined,
): number {
  const cards = selectCards(state, context, selector, bindings, db);
  if (!departed) return cards.length;
  const zones: readonly CardZone[] =
    typeof selector.zone === "string" ? [selector.zone] : selector.zone;
  if (zones.includes(departed.zone)) return cards.length;
  return cards.filter((card) => card.instanceId !== departed.instanceId).length;
}

export function effectSelectsNothing(
  state: GameState,
  context: MechanicContext,
  effect: MechanicEffect,
  bindings: Record<string, string[]>,
  db: CardDatabase,
  departed?: Departed,
): boolean {
  switch (effect.kind) {
    case "choose": {
      const candidates = remaining(
        state,
        context,
        effect.selector,
        bindings,
        db,
        departed,
      );
      return candidates === 0 || candidates < effect.min;
    }
    case "select":
      return (
        remaining(state, context, effect.selector, bindings, db, departed) === 0
      );
    case "pick-from-hand":
      return (
        state.players[resolvePlayer(context, effect.player)].hand.length === 0
      );
    case "sequence": {
      let left = departed;
      let payoffs = 0;
      for (const step of effect.effects) {
        if (stepIsPriceOnly(context, step)) {
          if (step.kind === "move" && step.binding === SOURCE_BINDING) {
            left = {
              instanceId: context.source.instanceId,
              zone: step.to.zone,
            };
          }
          continue;
        }
        payoffs += 1;
        if (!effectSelectsNothing(state, context, step, bindings, db, left)) {
          return false;
        }
      }
      return payoffs > 0;
    }
    case "optional":
      return effectSelectsNothing(
        state,
        context,
        effect.effect,
        bindings,
        db,
        departed,
      );
    case "choice":
      return effect.branches.every(
        (branch) =>
          branch.effect === undefined ||
          effectSelectsNothing(
            state,
            context,
            branch.effect,
            bindings,
            db,
            departed,
          ),
      );
    case "if": {
      const taken = conditionMatches(
        state,
        context,
        effect.condition,
        bindings,
        db,
      )
        ? effect.then
        : effect.else;
      return (
        taken === undefined ||
        effectSelectsNothing(state, context, taken, bindings, db, departed)
      );
    }
    default:
      return false;
  }
}

export function programChangesNothing(
  state: GameState,
  context: MechanicContext,
  program: MechanicProgram,
  db: CardDatabase,
): boolean {
  const bindings: Record<string, string[]> = {
    [SOURCE_BINDING]: [context.source.instanceId],
  };
  const visit = (effect: MechanicEffect): boolean => {
    switch (effect.kind) {
      case "choose": {
        const candidates = selectCards(
          state,
          context,
          effect.selector,
          bindings,
          db,
        );
        if (candidates.length === 0 || candidates.length < effect.min) {
          return true;
        }
        const swap = effect.effect;
        if (
          swap.kind !== "swap-base-power" ||
          swap.first !== effect.bind ||
          swap.second !== undefined
        ) {
          return false;
        }
        const powers = new Set(
          candidates.map((card) => baseCardPower(state, card.instanceId, db)),
        );
        return powers.size === 1 && !powers.has(undefined);
      }
      case "select":
        return (
          selectCards(state, context, effect.selector, bindings, db).length ===
          0
        );
      case "sequence":
        return effect.effects.every(visit);
      case "if": {
        const taken = conditionMatches(
          state,
          context,
          effect.condition,
          bindings,
          db,
        )
          ? effect.then
          : effect.else;
        return taken === undefined || visit(taken);
      }
      default:
        return false;
    }
  };
  return visit(program.effect);
}

export function programBuffsOwnPowerForTheTurn(
  program: MechanicProgram,
): boolean {
  return effectBuffsOwnPowerForTheTurn(program.effect, new Set());
}

function effectBuffsOwnPowerForTheTurn(
  effect: MechanicEffect,
  ownBindings: ReadonlySet<string>,
): boolean {
  switch (effect.kind) {
    case "modify-power":
      return (
        effect.amount > 0 &&
        effect.expiresAfterTurns === 0 &&
        effect.perGivenDonOf === undefined &&
        effect.perCards === undefined &&
        effect.perCostOf === undefined &&
        ownBindings.has(effect.binding)
      );
    case "choose":
    case "select": {
      if (effect.selector.player !== "self") return false;
      const inner = new Set(ownBindings);
      inner.add(effect.bind);
      return effectBuffsOwnPowerForTheTurn(effect.effect, inner);
    }
    case "optional":
      return effectBuffsOwnPowerForTheTurn(effect.effect, ownBindings);
    case "sequence":
      return effect.effects.every((step) =>
        effectBuffsOwnPowerForTheTurn(step, ownBindings),
      );
    default:
      return false;
  }
}

export function programKeywordGrant(
  program: MechanicProgram,
): { keyword: string; expiresThisTurn: boolean } | undefined {
  let effect = program.effect;
  while (effect.kind === "optional" || effect.kind === "if") {
    if (effect.kind === "if" && effect.else !== undefined) return undefined;
    effect = effect.kind === "optional" ? effect.effect : effect.then;
  }
  if (effect.kind !== "choose" && effect.kind !== "select") return undefined;
  const granted = effect.effect;
  if (granted.kind !== "grant-keyword") return undefined;
  return {
    keyword: granted.keyword,
    expiresThisTurn: granted.expiresAfterTurns === 0,
  };
}

type DonGiftSource = "active" | "rested" | "cost-area";

export function programRestedDonGift(
  context: MechanicContext,
  program: MechanicProgram,
): { count: number; from: DonGiftSource; priced?: true } | undefined {
  let effect = program.effect;
  while (effect.kind === "optional" || effect.kind === "if") {
    if (effect.kind === "if" && effect.else !== undefined) return undefined;
    effect = effect.kind === "optional" ? effect.effect : effect.then;
  }
  const steps = effect.kind === "sequence" ? effect.effects : [effect];
  const payoffs = steps.filter((step) => !stepIsPriceOnly(context, step));
  const gift = payoffs[0];
  if (payoffs.length !== 1) return undefined;
  if (gift?.kind !== "give-rested-don" || gift.player !== "self") {
    return undefined;
  }
  return {
    count: gift.count,
    from: gift.from ?? "rested",
    ...(steps.length > payoffs.length ? { priced: true as const } : {}),
  };
}

export function programUsesBattlePower(program: MechanicProgram): boolean {
  const visit = (effect: MechanicEffect): boolean => {
    switch (effect.kind) {
      case "battle-power":
        return true;
      case "sequence":
        return effect.effects.some(visit);
      case "optional":
      case "select":
      case "choose":
        return visit(effect.effect);
      case "if":
        return visit(effect.then) || (effect.else ? visit(effect.else) : false);
      case "choice":
        return effect.branches.some((branch) =>
          branch.effect ? visit(branch.effect) : false,
        );
      default:
        return false;
    }
  };
  return visit(program.effect);
}

export function programRedirectSelectors(
  program: MechanicProgram,
): CardSelector[] {
  const visit = (effect: MechanicEffect): CardSelector[] => {
    switch (effect.kind) {
      case "choose":
      case "select":
        return [
          ...(redirects(effect.effect) ? [effect.selector] : []),
          ...visit(effect.effect),
        ];
      case "sequence":
        return effect.effects.flatMap(visit);
      case "optional":
        return visit(effect.effect);
      case "if":
        return [
          ...visit(effect.then),
          ...(effect.else ? visit(effect.else) : []),
        ];
      case "choice":
        return effect.branches.flatMap((branch) =>
          branch.effect ? visit(branch.effect) : [],
        );
      default:
        return [];
    }
  };
  const redirects = (effect: MechanicEffect): boolean =>
    effect.kind === "redirect-attack" ||
    (effect.kind === "sequence" && effect.effects.some(redirects));
  return visit(program.effect);
}

export function programBattlePower(
  program: MechanicProgram,
  playerRef: PlayerRef,
  participant: BattleParticipant,
): number {
  const visit = (effect: MechanicEffect): number => {
    switch (effect.kind) {
      case "battle-power":
        return effect.player === playerRef &&
          battleTargetMatches(effect.target, participant)
          ? effect.amount
          : 0;
      case "sequence":
        return effect.effects.reduce((total, child) => total + visit(child), 0);
      case "optional":
        return visit(effect.effect);
      case "select":
      case "choose":
        return visit(effect.effect);
      case "if":
        return Math.max(
          visit(effect.then),
          effect.else ? visit(effect.else) : 0,
        );
      case "choice":
        return Math.max(
          0,
          ...effect.branches.map((branch) =>
            branch.effect ? visit(branch.effect) : 0,
          ),
        );
      default:
        return 0;
    }
  };
  return visit(program.effect);
}
