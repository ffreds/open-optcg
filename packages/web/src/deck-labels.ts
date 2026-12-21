import { requireKnownCard } from "@one-piece-sim/cards";
import {
  deckDisplayName,
  deckFormat,
  findDeckManifest,
  starterDeckNumber,
  type DeckManifest,
} from "@one-piece-sim/decks";
import { escapeHtml } from "./card-text.js";

export interface SavedDeck {
  name: string;
  deck: DeckManifest;
}

export function leaderColors(deck: DeckManifest): [string, string] {
  const colors = requireKnownCard(deck.leader).colors?.map((color) =>
    color.toLowerCase(),
  ) ?? ["red"];
  return [colors[0] ?? "red", colors[1] ?? colors[0] ?? "red"];
}

export function deckManifestFor(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): DeckManifest | undefined {
  return savedDecks[deck]?.deck ?? findDeckManifest(deck);
}

export function deckLabel(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const saved = savedDecks[deck];
  if (saved) return saved.name;
  if (!deck.startsWith("CUSTOM-")) return deckDisplayName(deck);
  const leader = deckLeaderName(deck, savedDecks);
  return leader === "—" ? "Custom deck" : leader;
}

export function deckLeaderName(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const manifest = deckManifestFor(deck, savedDecks);
  return manifest ? requireKnownCard(manifest.leader).name : "—";
}

export function deckLeaderLine(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const manifest = deckManifestFor(deck, savedDecks);
  if (!manifest) return "No deck";
  const leader = requireKnownCard(manifest.leader);
  const format = deckFormat(manifest) === "extra" ? "Extra" : "Standard";
  return `${leader.cardNumber} · ${leader.colors?.join("/") ?? "No colour"} · ${format}`;
}

export function deckAccent(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const manifest = deckManifestFor(deck, savedDecks);
  return manifest ? leaderColors(manifest)[0] : "neutral";
}

export function deckShortName(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const saved = savedDecks[deck];
  if (saved) return saved.name;
  const starter = starterDeckNumber(deck);
  if (starter !== undefined) return `ST${String(starter).padStart(2, "0")}`;
  const leader = deckLeaderName(deck, savedDecks);
  return leader === "—" ? deckLabel(deck, savedDecks) : leader;
}

export function deckChip(
  deck: string,
  savedDecks: Record<string, SavedDeck>,
): string {
  const label =
    deck.startsWith("CUSTOM-") && !savedDecks[deck]
      ? "CUSTOM"
      : deckShortName(deck, savedDecks);
  return `<span class="deck-chip" data-deck-color="${deckAccent(deck, savedDecks)}" title="${escapeHtml(deckLabel(deck, savedDecks))}">${escapeHtml(label)}</span>`;
}
