import { sha256Hex } from "@one-piece-sim/protocol";

const MAX_ARRAY_INDEX = 4294967294;

function isArrayIndexKey(key: string): boolean {
  if (key.length === 0 || key.length > 10) return false;
  if (key === "0") return true;
  if (key.charCodeAt(0) === 48) return false;
  for (let index = 0; index < key.length; index += 1) {
    const code = key.charCodeAt(index);
    if (code < 48 || code > 57) return false;
  }
  return Number(key) <= MAX_ARRAY_INDEX;
}

interface OrderedKey {
  key: string;
  prefix: string;
}

const keyOrders = new Map<string, readonly OrderedKey[]>();

function orderedKeys(record: Record<string, unknown>): readonly OrderedKey[] {
  const enumerated = Object.keys(record);
  const signature = enumerated.join("\u0000");
  const cached = keyOrders.get(signature);
  if (cached) return cached;
  const keys = [...enumerated].sort((left, right) => left.localeCompare(right));
  const indexKeys: string[] = [];
  const namedKeys: string[] = [];
  for (const key of keys) {
    (isArrayIndexKey(key) ? indexKeys : namedKeys).push(key);
  }
  indexKeys.sort((left, right) => Number(left) - Number(right));
  const ordered = [...indexKeys, ...namedKeys].map((key) => ({
    key,
    prefix: JSON.stringify(key) + ":",
  }));
  keyOrders.set(signature, ordered);
  return ordered;
}

function serialize(value: unknown): string | undefined {
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "number":
      return Number.isFinite(value) ? String(value) : "null";
    case "boolean":
      return value ? "true" : "false";
    case "object":
      break;
    default:
      return JSON.stringify(value);
  }
  if (value === null) return "null";
  if (Array.isArray(value)) {
    let text = "[";
    for (let index = 0; index < value.length; index += 1) {
      if (index > 0) text += ",";
      text += serialize(value[index]) ?? "null";
    }
    return text + "]";
  }
  let text = "{";
  let first = true;
  const record = value as Record<string, unknown>;
  for (const { key, prefix } of orderedKeys(record)) {
    const childText = serialize(record[key]);
    if (childText === undefined) continue;
    if (!first) text += ",";
    first = false;
    text += prefix + childText;
  }
  return text + "}";
}

export function canonicalJson(value: unknown): string {
  return serialize(value) as string;
}

export function hashState(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}
