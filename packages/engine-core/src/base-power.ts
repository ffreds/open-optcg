import type { BasePowerSetter } from "./model.js";

export function storedBasePower(
  setters: readonly BasePowerSetter[] | undefined,
  turn: number,
): number | undefined {
  let highest: number | undefined;
  for (const setter of setters ?? []) {
    if (setter.expiresAtTurn < turn) continue;
    if (highest === undefined || setter.value > highest) highest = setter.value;
  }
  return highest;
}

function outlasts(a: BasePowerSetter, b: BasePowerSetter): boolean {
  if (a.expiresAtTurn !== b.expiresAtTurn)
    return a.expiresAtTurn > b.expiresAtTurn;
  return !a.battleScoped || Boolean(b.battleScoped);
}

export function withBasePowerSetter(
  setters: readonly BasePowerSetter[] | undefined,
  added: BasePowerSetter,
  turn: number,
): BasePowerSetter[] {
  const live = [...(setters ?? []), added].filter(
    (setter) => setter.expiresAtTurn >= turn,
  );
  return live.filter(
    (setter, index) =>
      !live.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          other.value >= setter.value &&
          outlasts(other, setter) &&
          !(
            otherIndex > index &&
            other.value === setter.value &&
            outlasts(setter, other)
          ),
      ),
  );
}

// Return undefined rather than [] when empty so a card with no remaining setters hashes identically to one that never had any.
export function withoutBasePowerSetters(
  setters: readonly BasePowerSetter[] | undefined,
  drop: (setter: BasePowerSetter) => boolean,
): BasePowerSetter[] | undefined {
  const kept = (setters ?? []).filter((setter) => !drop(setter));
  return kept.length > 0 ? kept : undefined;
}
