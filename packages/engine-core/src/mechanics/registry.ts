import type { DamageReplacementProgram } from "../damage-replacement.js";
import type { MechanicProgram } from "../mechanics.js";
import type {
  ActivateMainProgram,
  OnBlockProgram,
  OnKoEntry,
  CounterEventProgram,
  EventMainProgram,
  LeaderWatcherProgram,
  OnOpponentAttackProgram,
  ReplacementProgram,
  WhenAttackingEntry,
  WhenRestedProgram,
} from "./types.js";

type Entries<T> = readonly (readonly [string, T])[];

export interface SetMechanics {
  eventMain?: Entries<EventMainProgram>;
  counterEvent?: Entries<CounterEventProgram>;
  onOpponentAttack?: Entries<OnOpponentAttackProgram>;
  leaderWatcher?: Entries<LeaderWatcherProgram>;
  whenAttacking?: Entries<WhenAttackingEntry>;
  whenRested?: Entries<WhenRestedProgram>;
  activateMain?: Entries<ActivateMainProgram>;
  onPlay?: Entries<MechanicProgram>;
  onBlock?: Entries<OnBlockProgram>;
  onKo?: Entries<OnKoEntry>;
  onEndOfYourTurn?: Entries<MechanicProgram>;
  onStartOfYourTurn?: Entries<MechanicProgram>;
  trigger?: Entries<MechanicProgram>;
  replacement?: Entries<ReplacementProgram>;
  damageReplacement?: Entries<DamageReplacementProgram>;
}

const CLAUSES = [
  "eventMain",
  "counterEvent",
  "onOpponentAttack",
  "leaderWatcher",
  "whenAttacking",
  "whenRested",
  "activateMain",
  "onPlay",
  "onBlock",
  "onKo",
  "onEndOfYourTurn",
  "onStartOfYourTurn",
  "trigger",
  "replacement",
  "damageReplacement",
] as const satisfies readonly (keyof SetMechanics)[];

export type MergedMechanics = {
  readonly [K in keyof SetMechanics]-?: ReadonlyMap<
    string,
    NonNullable<SetMechanics[K]>[number][1]
  >;
};

export function mergeSetMechanics(
  modules: readonly {
    readonly name: string;
    readonly mechanics: SetMechanics;
  }[],
): MergedMechanics {
  const merged: Record<string, Map<string, unknown>> = {};
  const sources = new Map<string, string>();
  for (const clause of CLAUSES) merged[clause] = new Map();
  for (const { name, mechanics } of modules) {
    for (const clause of CLAUSES) {
      for (const [cardNumber, program] of mechanics[clause] ?? []) {
        const key = `${clause}:${cardNumber}`;
        const existing = sources.get(key);
        if (existing !== undefined) {
          throw new Error(
            `duplicate mechanic registration: ${cardNumber} ${clause} is registered in both ${existing} and ${name}`,
          );
        }
        sources.set(key, name);
        merged[clause]!.set(cardNumber, program);
      }
    }
  }
  return merged as unknown as MergedMechanics;
}
