import { strToU8, zipSync } from "fflate";
import type { DeckManifest } from "@one-piece-sim/decks";
import {
  sampleContents,
  type SampleGame,
  type SampleSlot,
} from "./analytics.js";
import type { AnalyticsPilot } from "./analytics-worker.js";
import { BrowserGameController, type MatchConfig } from "./controller.js";
import { buildDiagnosticsJsonl } from "./diagnostics.js";

export interface SampleDownloadInput {
  self: string;
  opponent: string;
  samples: readonly SampleGame[];
  pilot: AnalyticsPilot;
  customDecks: Readonly<Record<string, DeckManifest>>;
  name(deck: string): string;
  exportedAt: string;
}

export interface SampleDownload {
  filename: string;
  bytes: Uint8Array<ArrayBuffer>;
  files: string[];
  missing: SampleSlot[];
}

export function slotPhrase(seat: SampleSlot["seat"]): string {
  return seat === "first" ? "won going first" : "won going second";
}

export function buildSampleDownload(
  input: SampleDownloadInput,
): SampleDownload {
  const { filled, missing } = sampleContents(
    input.samples,
    input.self,
    input.opponent,
  );
  const entries: Record<string, Uint8Array> = {};
  const files: string[] = [];
  const manifestGames = filled.map(({ slot, game }, index) => {
    const file = `${index + 1}-${slug(input.name(slot.deck))}-${slug(slotPhrase(slot.seat))}.jsonl`;
    const trace = BrowserGameController.load({
      version: 1,
      config: sampleConfig(game, input),
      actions: game.actionIds,
    }).trace();
    entries[file] = strToU8(
      buildDiagnosticsJsonl({
        trace,
        llmRecords: [],
        exportedAt: input.exportedAt,
      }),
    );
    files.push(file);
    return {
      file,
      deck: slot.deck,
      seat: slot.seat,
      opponent: slot.seat === "first" ? game.secondDeck : game.firstDeck,
      seed: game.seed,
      actions: game.actionIds.length,
    };
  });
  const manifest = {
    exportedAt: input.exportedAt,
    matchup: { self: input.self, opponent: input.opponent },
    pilot: input.pilot,
    about:
      "For each deck, the first game of the run it won going first and the first it won going second. Each .jsonl is a match trace: load it from the lobby to watch it or play on.",
    games: manifestGames,
    missing: missing.map((slot) => ({
      deck: slot.deck,
      seat: slot.seat,
      reason: `${input.name(slot.deck)} never ${slotPhrase(slot.seat)} in this run`,
    })),
  };
  entries["manifest.json"] = strToU8(`${JSON.stringify(manifest, null, 2)}\n`);
  const pair =
    input.self === input.opponent
      ? `${slug(input.name(input.self))}-mirror`
      : `${slug(input.name(input.self))}-vs-${slug(input.name(input.opponent))}`;
  return {
    filename: `open-optcg-sample-${pair}.zip`,
    // Copy into a fresh Uint8Array<ArrayBuffer> because fflate returns Uint8Array<ArrayBufferLike>, which Blob rejects.
    bytes: new Uint8Array(zipSync(entries)),
    files,
    missing,
  };
}

function sampleConfig(
  game: SampleGame,
  input: SampleDownloadInput,
): MatchConfig {
  const first = input.customDecks[game.firstDeck];
  const second = input.customDecks[game.secondDeck];
  return {
    p1Deck: game.firstDeck,
    p2Deck: game.secondDeck,
    ...(first ? { p1CustomDeck: first } : {}),
    ...(second ? { p2CustomDeck: second } : {}),
    p1Controller: input.pilot,
    p2Controller: input.pilot,
    seed: game.seed,
    startingPlayer: "p1",
  };
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "deck"
  );
}
