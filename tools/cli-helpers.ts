import {
  deckManifests,
  requireSupportedDeck,
  type DeckManifest,
} from "@one-piece-sim/decks";

export function parseFlags(
  argv: readonly string[],
): Map<string, string | boolean> {
  const parsed = new Map<string, string | boolean>();
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (!argument.startsWith("--")) continue;
    const [key, inline] = argument.slice(2).split("=", 2);
    if (!key) continue;
    const next = argv[index + 1];
    if (inline !== undefined) parsed.set(key, inline);
    else if (next && !next.startsWith("--")) parsed.set(key, argv[++index]!);
    else parsed.set(key, true);
  }
  return parsed;
}

export function optionalFlagString(
  flags: ReadonlyMap<string, string | boolean>,
  key: string,
): string | undefined {
  const value = flags.get(key);
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new Error(`--${key} requires a value`);
  return value;
}

export function flagString(
  flags: ReadonlyMap<string, string | boolean>,
  key: string,
  fallback: string,
): string {
  return optionalFlagString(flags, key) ?? fallback;
}

export function positiveInteger(raw: string, flag: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1)
    throw new Error(`${flag} must be a positive integer`);
  return parsed;
}

export function requireDeck(value: string): string {
  requireSupportedDeck(value);
  return value;
}

export function leaderOf(deckId: string): string {
  return requireSupportedDeck(deckId).leader;
}

export function manifestFor(
  deckId: string,
  custom?: DeckManifest,
): DeckManifest {
  return custom ?? deckManifests[deckId]!;
}

export function mcNemarZ(aOnly: number, bOnly: number): number {
  const discordant = aOnly + bOnly;
  if (discordant === 0) return 0;
  return (aOnly - bOnly) / Math.sqrt(discordant);
}

export function zAgainstEven(wins: number, games: number): number {
  if (games === 0) return 0;
  return (wins - games / 2) / Math.sqrt(games * 0.25);
}

export function significance(z: number): string {
  return Math.abs(z) >= 2.576 ? "**" : Math.abs(z) >= 1.96 ? "*" : "";
}
