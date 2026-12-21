import type { LegalAction } from "@one-piece-sim/protocol";
import type { AttackAction, EffectAction } from "./generic-policy.js";
import type {
  PolicyContext,
  PolicyModule,
  ScoreContribution,
} from "./policy-module.js";
import {
  tacticsFor,
  type ActivateMainAction,
  type AttachDonAction,
  type BlockAction,
  type CounterAction,
  type HandCard,
  type Tactics,
  type TriggerAction,
} from "./tactics.js";

const DEFAULT_WEIGHT = 10;

export const WEIGHT = {
  format: 10,
  archetype: 20,
  subArchetype: 40,
  deck: 80,
  commitment: 400,
} as const;

export interface Heuristic {
  readonly because: string;
  readonly name?: string;
  readonly tier: "rank" | "rank-among" | "veto";
  readonly gate?: (t: Tactics) => boolean;
  readonly contribute: (t: Tactics, action: LegalAction) => number | undefined;
}

type Sign = 1 | -1;

class HeuristicBuilder {
  #gate: ((t: Tactics) => boolean) | undefined;
  #weight = DEFAULT_WEIGHT;
  #name: string | undefined;

  constructor(
    private readonly because: string,
    private readonly sign: Sign,
    private readonly tier: "rank" | "rank-among" | "veto" = "rank",
  ) {}

  when(gate: (t: Tactics) => boolean): this {
    const existing = this.#gate;
    this.#gate = existing ? (t) => existing(t) && gate(t) : gate;
    return this;
  }

  by(weight: number): this {
    this.#weight = Math.abs(weight);
    return this;
  }

  as(name: string): this {
    this.#name = name;
    return this;
  }

  play(subject: (card: HandCard, t: Tactics) => boolean | number): Heuristic {
    return this.#build((t, action) => {
      if (action.type !== "play-card") return undefined;
      const card = t.playedCard(action);
      if (!card) return undefined;
      return magnitude(subject(card, t));
    });
  }

  attack(
    subject: (attack: AttackAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("attack", subject);
  }

  attachDon(
    subject: (action: AttachDonAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("attach-don", subject);
  }

  activate(
    subject: (action: ActivateMainAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("activate-main", subject);
  }

  effect(
    subject: (action: EffectAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("resolve-effect", subject);
  }

  counter(
    subject: (action: CounterAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("counter", subject);
  }

  block(
    subject: (action: BlockAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("block", subject);
  }

  trigger(
    subject: (action: TriggerAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#ofType("resolve-trigger", subject);
  }

  action(
    subject: (action: LegalAction, t: Tactics) => boolean | number,
  ): Heuristic {
    return this.#build((t, action) => magnitude(subject(action, t)));
  }

  #ofType<K extends LegalAction["type"]>(
    type: K,
    subject: (
      action: Extract<LegalAction, { type: K }>,
      t: Tactics,
    ) => boolean | number,
  ): Heuristic {
    return this.#build((t, action) => {
      if (action.type !== type) return undefined;
      return magnitude(subject(action as Extract<LegalAction, { type: K }>, t));
    });
  }

  #build(
    contribute: (t: Tactics, action: LegalAction) => number | undefined,
  ): Heuristic {
    const gate = this.#gate;
    const weight = this.#weight;
    const sign = this.sign;
    const name = this.#name;
    return {
      because: this.because,
      tier: this.tier,
      ...(name === undefined ? {} : { name }),
      ...(gate ? { gate } : {}),
      contribute: (t, action) => {
        const raw = contribute(t, action);
        if (raw === undefined || raw === 0) return undefined;
        return sign * weight * raw;
      },
    };
  }
}

function magnitude(value: boolean | number): number | undefined {
  if (value === false) return undefined;
  if (value === true) return 1;
  return Number.isFinite(value) ? value : undefined;
}

export function prefer(because: string): HeuristicBuilder {
  return new HeuristicBuilder(because, 1);
}

export function preferAmong(because: string): HeuristicBuilder {
  return new HeuristicBuilder(because, 1, "rank-among");
}

export function avoid(because: string): HeuristicBuilder {
  return new HeuristicBuilder(because, -1);
}

export function never(because: string): HeuristicBuilder {
  return new HeuristicBuilder(because, 1, "veto");
}

class MustActBuilder {
  #gate: ((t: Tactics) => boolean) | undefined;
  #name: string | undefined;

  constructor(private readonly because: string) {}

  when(gate: (t: Tactics) => boolean): this {
    const existing = this.#gate;
    this.#gate = existing ? (t) => existing(t) && gate(t) : gate;
    return this;
  }

  as(name: string): this {
    this.#name = name;
    return this;
  }

  insteadOfPass(available: (t: Tactics) => boolean): Heuristic {
    const gate = this.#gate;
    const name = this.#name;
    return {
      because: this.because,
      tier: "veto",
      ...(name === undefined ? {} : { name }),
      ...(gate ? { gate } : {}),
      contribute: (t, action) => {
        if (action.type !== "pass") return undefined;
        return available(t) ? 1 : undefined;
      },
    };
  }
}

export function mustAct(because: string): MustActBuilder {
  return new MustActBuilder(because);
}

// Derived from observation rather than context.actions so rule evaluation stays independent of module registration order.
function deriveTactics(context: PolicyContext): Tactics {
  return tacticsFor(context.observation);
}

function sumContributions(
  rules: readonly Heuristic[],
  t: Tactics,
  action: LegalAction,
): ScoreContribution {
  let score = 0;
  const because: string[] = [];
  for (const rule of rules) {
    if (rule.gate && !rule.gate(t)) continue;
    const delta = rule.contribute(t, action);
    if (delta === undefined || delta === 0) continue;
    score += delta;
    because.push(rule.because);
  }
  if (score === 0) return undefined;
  return { score, reason: because.join("; ") };
}

export function heuristicModules(
  id: string,
  rules: readonly Heuristic[],
): PolicyModule[] {
  const unnamed = rules.filter((rule) => rule.name === undefined);
  return [
    ...(unnamed.length > 0 ? [heuristics(id, unnamed)] : []),
    ...rules
      .filter((rule) => rule.name !== undefined)
      .map((rule) => heuristics(`${id}#${rule.name}`, [rule])),
  ];
}

export function heuristics(
  id: string,
  rules: readonly Heuristic[],
): PolicyModule {
  const rankRules = rules.filter((rule) => rule.tier === "rank");
  const rankAmongRules = rules.filter((rule) => rule.tier === "rank-among");
  const vetoRules = rules.filter((rule) => rule.tier === "veto");

  return {
    id,
    ...(rankRules.length > 0
      ? {
          rank: (context: PolicyContext, action: LegalAction) =>
            sumContributions(rankRules, deriveTactics(context), action),
        }
      : {}),
    ...(rankAmongRules.length > 0
      ? {
          rankAmong: (context: PolicyContext, action: LegalAction) =>
            sumContributions(rankAmongRules, deriveTactics(context), action),
        }
      : {}),
    ...(vetoRules.length > 0
      ? {
          veto(
            context: PolicyContext,
            action: LegalAction,
          ): string | undefined {
            const t = deriveTactics(context);
            for (const rule of vetoRules) {
              if (rule.gate && !rule.gate(t)) continue;
              const delta = rule.contribute(t, action);
              if (delta !== undefined && delta !== 0) return rule.because;
            }
            return undefined;
          },
        }
      : {}),
  };
}
