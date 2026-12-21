// Preserve keys with undefined values to match structuredClone; omitting them breaks stateHash and state invariants.
export function cloneGameData<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const length = value.length;
    const copy = new Array<unknown>(length);
    for (let index = 0; index < length; index += 1)
      copy[index] = cloneGameData(value[index]);
    return copy as T;
  }
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (prototype !== Object.prototype && prototype !== null)
    return structuredClone(value);
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(value))
    copy[key] = cloneGameData((value as Record<string, unknown>)[key]);
  return copy as T;
}
