import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { officialImageUrls } from "./fetch-reference/src/card-images.js";
import { cardRegistry } from "@one-piece-sim/cards";
import {
  deckManifests,
  requireSupportedDeck,
  sealedExpansion,
  sealedSetPrefix,
  SEALED_EXPANSIONS,
  SEALED_LEADER,
  SEALED_LEADER_IMAGE_URL,
  SEALED_LEADER_SOURCE_PAGE,
  type SealedExpansion,
} from "@one-piece-sim/decks";

const BANDAI_CARD_LIST = "https://en.onepiece-cardgame.com/cardlist/";
const SEALED_LEADER_PSEUDO_DECK = "SEALED";
const BOOSTERS_PSEUDO_DECK = "BOOSTERS";
const ALL_OUTPUT_DIR = "all";
const CONVERTED_EXTENSION = ".webp";
const CONVERTED_QUALITY = 80;
const CONVERTED_EFFORT = 6;

interface Options {
  deckIds: readonly string[];
  all: boolean;
  output: string;
  force: boolean;
  raw: boolean;
}

interface DownloadRecord {
  cardNumber: string;
  pageUrl: string;
  imageUrl: string;
  file: string;
  sha256: string;
  bytes: number;
  sourceBytes?: number;
}

export { officialImageUrls };

export function parseOptions(args: readonly string[]): Options {
  const deckId = args.find((arg) => !arg.startsWith("--"));
  const all = args.includes("--all");
  if ((!deckId && !all) || (deckId && all)) {
    throw new Error(
      `Usage: pnpm art:download (<deck-id> | ${SEALED_EXPANSIONS.map((expansion) => expansion.code).join(" | ")} | ${BOOSTERS_PSEUDO_DECK} | ${SEALED_LEADER_PSEUDO_DECK} | --all) [--output=<directory>] [--force] [--raw]\n\n` +
        "A deck-id downloads that deck's cards into <output>/<deck-id>/. " +
        "A sealed expansion's set code downloads every card of that set (there " +
        "is no deck manifest for one -- they only exist as sealed pools) into " +
        "<output>/<set-code>/. " +
        `${BOOSTERS_PSEUDO_DECK} downloads one official pack photo per sealed ` +
        `expansion into <output>/${BOOSTERS_PSEUDO_DECK}/. ` +
        `${SEALED_LEADER_PSEUDO_DECK} downloads the single sealed-format Leader ` +
        `(${SEALED_LEADER}, "Rainbow Luffy") into <output>/${SEALED_LEADER_PSEUDO_DECK}/, ` +
        "from a retailer product photo since it has no Bandai listing either. " +
        "--all downloads every card in the registry into " +
        "<output>/all/, so custom decks get art without being a registered deck.\n\n" +
        "Art is converted to WebP as it is fetched, and the converted file is what " +
        "gets cached; --raw keeps the source PNG/JPEG instead, for comparing quality.\n\n" +
        "The build never fetches art: `pnpm web:build --with-art` inlines what this " +
        "command has put in local-art/ together with whatever `pnpm assets:download` " +
        "has put in open-optcg-assets/art/, and that second command builds the pack a " +
        "player loads into the published app.",
    );
  }
  const outputArg = args.find((arg) => arg.startsWith("--output="));
  return {
    deckIds: all ? [] : [deckId!],
    all,
    output: resolve(outputArg?.slice("--output=".length) || "local-art"),
    force: args.includes("--force"),
    raw: args.includes("--raw"),
  };
}

export function supportedCardNumbers(): string[] {
  return [...cardRegistry.values()]
    .filter((card) => !card.cardNumber.startsWith("FIX-"))
    .map((card) => card.cardNumber)
    .sort((left, right) => left.localeCompare(right));
}

function expansionCardNumbers(expansion: string): string[] {
  const prefix = sealedSetPrefix(expansion);
  return supportedCardNumbers().filter((cardNumber) =>
    cardNumber.startsWith(prefix),
  );
}

async function fetchBytes(url: string, expectedType: string): Promise<Buffer> {
  const response = await fetch(url, {
    headers: { "user-agent": "open-optcg-local-art-importer/0.1" },
    redirect: "follow",
  });
  if (!response.ok)
    throw new Error(`${response.status} ${response.statusText}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes(expectedType)) {
    throw new Error(`Unexpected content type ${contentType || "unknown"}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function existingRecord(
  cardNumber: string,
  destination: string,
  file: string,
): Promise<DownloadRecord | null> {
  try {
    const bytes = await readFile(destination);
    return {
      cardNumber,
      pageUrl: "existing file",
      imageUrl: "existing file",
      file,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
    };
  } catch {
    return null;
  }
}

export function dedupeAcrossDecks(
  reused: Map<string, string>,
  cardNumber: string,
  destination: string,
): string | null {
  const source = reused.get(cardNumber);
  if (source) return source;
  reused.set(cardNumber, destination);
  return null;
}

type DeckDownloadOptions = Omit<Options, "deckIds" | "all"> & {
  deckId: string;
};

const DEFAULT_CONCURRENCY = 5;

function effectiveConcurrency(): number {
  const raw = process.env.ART_DOWNLOAD_CONCURRENCY;
  if (!raw) return DEFAULT_CONCURRENCY;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : DEFAULT_CONCURRENCY;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]!, index);
      }
    },
  );
  await Promise.all(runners);
  return results;
}

export function artExtension(cardNumber: string, raw = false): string {
  if (!raw) return CONVERTED_EXTENSION;
  return cardNumber === SEALED_LEADER ? ".jpg" : ".png";
}

// Lazy-load native sharp so --raw runs do not load it.
async function sharp(bytes: Buffer) {
  const { default: sharpModule } = await import("sharp");
  return sharpModule(bytes);
}

export async function convertArt(bytes: Buffer): Promise<Buffer> {
  return (await sharp(bytes))
    .webp({ quality: CONVERTED_QUALITY, effort: CONVERTED_EFFORT })
    .toBuffer();
}

// Threshold 40 strips OP17's soft drop shadow so all pack photos trim to the same 3:5 ratio.
async function convertBoosterPackArt(bytes: Buffer): Promise<Buffer> {
  return (await sharp(bytes))
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 40 })
    .webp({ quality: CONVERTED_QUALITY, effort: CONVERTED_EFFORT })
    .toBuffer();
}

// Remove stale .png/.jpg files after WebP write so readCardArtDir doesn't pick them by readdir order.
async function removeSupersededArt(destination: string): Promise<void> {
  const superseded = destination.endsWith(CONVERTED_EXTENSION)
    ? [".png", ".jpg"]
    : destination.endsWith(".png")
      ? [".jpg"]
      : [];
  const stem = destination.slice(0, destination.lastIndexOf("."));
  for (const extension of superseded) {
    await rm(`${stem}${extension}`, { force: true });
  }
}

async function fetchCardImage(
  cardNumber: string,
): Promise<{ pageUrl: string; imageUrl: string; bytes: Buffer }> {
  if (cardNumber === SEALED_LEADER) {
    const bytes = await fetchBytes(SEALED_LEADER_IMAGE_URL, "image/jpeg");
    return {
      pageUrl: SEALED_LEADER_SOURCE_PAGE,
      imageUrl: SEALED_LEADER_IMAGE_URL,
      bytes,
    };
  }
  const pageUrl = new URL(BANDAI_CARD_LIST);
  pageUrl.searchParams.set("search", "true");
  pageUrl.searchParams.set("freewords", cardNumber);
  const html = (await fetchBytes(pageUrl.href, "text/html")).toString("utf8");
  const imagePath = officialImageUrls(html, cardNumber)[0];
  if (!imagePath) throw new Error(`ART_NOT_FOUND: ${cardNumber}`);
  const imageUrl = new URL(imagePath, pageUrl).href;
  const bytes = await fetchBytes(imageUrl, "image/png");
  return { pageUrl: pageUrl.href, imageUrl, bytes };
}

async function downloadCard(
  options: DeckDownloadOptions,
  reused: Map<string, string>,
  cardNumber: string,
): Promise<DownloadRecord> {
  const extension = artExtension(cardNumber, options.raw);
  const file = `${cardNumber}${extension}`;
  const destination = join(options.output, file);
  if (!options.force) {
    const existing = await existingRecord(cardNumber, destination, file);
    if (existing) {
      console.log(`Kept ${file}`);
      reused.set(cardNumber, destination);
      return existing;
    }
  }

  const reuseSource = dedupeAcrossDecks(reused, cardNumber, destination);
  if (reuseSource) {
    await copyFile(reuseSource, destination);
    const record = await existingRecord(cardNumber, destination, file);
    console.log(`Reused ${file} (from ${reuseSource})`);
    return { ...record!, pageUrl: reuseSource, imageUrl: reuseSource };
  }

  const { pageUrl, imageUrl, bytes } = await fetchCardImage(cardNumber);
  const stored = options.raw ? bytes : await convertArt(bytes);
  const temporary = `${destination}.tmp`;
  try {
    await writeFile(temporary, stored);
    await rename(temporary, destination);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
  await removeSupersededArt(destination);
  console.log(`Downloaded ${file}`);
  reused.set(cardNumber, destination);
  return {
    cardNumber,
    pageUrl,
    imageUrl,
    file,
    sha256: createHash("sha256").update(stored).digest("hex"),
    bytes: stored.length,
    ...(options.raw ? {} : { sourceBytes: bytes.length }),
  };
}

interface DownloadManifest {
  deckId: string;
  fetchedAt: string;
  source: string;
  notice: string;
  downloads: DownloadRecord[];
  failed?: readonly string[];
}

async function writeDownloadManifest(
  output: string,
  manifest: DownloadManifest,
): Promise<void> {
  await writeFile(
    join(output, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

async function downloadDeckArt(
  options: DeckDownloadOptions,
  reused: Map<string, string> = new Map(),
): Promise<void> {
  const deck = requireSupportedDeck(options.deckId);
  if (options.deckId.startsWith("FIXTURE-")) {
    throw new Error(`NO_OFFICIAL_ART: ${options.deckId}`);
  }
  const cardNumbers = [...new Set([deck.leader, ...Object.keys(deck.cards)])];
  await mkdir(options.output, { recursive: true });

  const downloads = await mapWithConcurrency(
    cardNumbers,
    effectiveConcurrency(),
    (cardNumber) => downloadCard(options, reused, cardNumber),
  );

  await writeDownloadManifest(options.output, {
    deckId: options.deckId,
    fetchedAt: new Date().toISOString(),
    source: BANDAI_CARD_LIST,
    notice:
      "Bandai states that website images may not be reproduced without permission.",
    downloads,
  });
  console.log(
    `Ready to import ${downloads.length} images from ${options.output}`,
  );
}

async function downloadAllSupportedCards(
  options: Options,
  reused: Map<string, string>,
): Promise<void> {
  const output = join(options.output, ALL_OUTPUT_DIR);
  const cardNumbers = supportedCardNumbers();
  await mkdir(output, { recursive: true });

  const downloads: DownloadRecord[] = [];
  const failed: string[] = [];
  await mapWithConcurrency(
    cardNumbers,
    effectiveConcurrency(),
    async (cardNumber) => {
      try {
        downloads.push(
          await downloadCard(
            {
              deckId: ALL_OUTPUT_DIR,
              output,
              force: options.force,
              raw: options.raw,
            },
            reused,
            cardNumber,
          ),
        );
      } catch (error) {
        failed.push(cardNumber);
        console.warn(
          `Skipped ${cardNumber} (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    },
  );
  downloads.sort((left, right) =>
    left.cardNumber.localeCompare(right.cardNumber),
  );

  await writeDownloadManifest(output, {
    deckId: ALL_OUTPUT_DIR,
    fetchedAt: new Date().toISOString(),
    source: BANDAI_CARD_LIST,
    notice:
      "Bandai states that website images may not be reproduced without permission.",
    downloads,
    ...(failed.length > 0 ? { failed } : {}),
  });
  console.log(
    `Ready to import ${downloads.length} images from ${output}` +
      (failed.length > 0
        ? ` (${failed.length} skipped: ${failed.join(", ")})`
        : ""),
  );
}

async function downloadExpansionArt(
  options: DeckDownloadOptions,
): Promise<void> {
  const cardNumbers = expansionCardNumbers(options.deckId);
  await mkdir(options.output, { recursive: true });
  const reused = new Map<string, string>();

  const downloads: DownloadRecord[] = [];
  const failed: string[] = [];
  await mapWithConcurrency(
    cardNumbers,
    effectiveConcurrency(),
    async (cardNumber) => {
      try {
        downloads.push(await downloadCard(options, reused, cardNumber));
      } catch (error) {
        failed.push(cardNumber);
        console.warn(
          `Skipped ${cardNumber} (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    },
  );
  downloads.sort((left, right) =>
    left.cardNumber.localeCompare(right.cardNumber),
  );

  await writeDownloadManifest(options.output, {
    deckId: options.deckId,
    fetchedAt: new Date().toISOString(),
    source: BANDAI_CARD_LIST,
    notice:
      "Bandai states that website images may not be reproduced without permission.",
    downloads,
    ...(failed.length > 0 ? { failed } : {}),
  });
  console.log(
    `Ready to import ${downloads.length} images from ${options.output}` +
      (failed.length > 0
        ? ` (${failed.length} skipped: ${failed.join(", ")})`
        : ""),
  );
}

async function downloadBoosterPackArt(
  options: DeckDownloadOptions,
): Promise<void> {
  await mkdir(options.output, { recursive: true });
  const downloads: DownloadRecord[] = [];
  const failed: string[] = [];
  await mapWithConcurrency(
    SEALED_EXPANSIONS,
    effectiveConcurrency(),
    async (expansion) => {
      try {
        downloads.push(await downloadBoosterPack(options, expansion));
      } catch (error) {
        failed.push(expansion.code);
        console.warn(
          `Skipped ${expansion.code} pack photo (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    },
  );
  downloads.sort((left, right) =>
    left.cardNumber.localeCompare(right.cardNumber),
  );
  await writeDownloadManifest(options.output, {
    deckId: BOOSTERS_PSEUDO_DECK,
    fetchedAt: new Date().toISOString(),
    source: SEALED_EXPANSIONS.map((expansion) => expansion.productPage).join(
      ", ",
    ),
    notice:
      "Bandai states that website images may not be reproduced without permission.",
    downloads,
    ...(failed.length > 0 ? { failed } : {}),
  });
  console.log(
    `Ready to import ${downloads.length} pack photos from ${options.output}` +
      (failed.length > 0
        ? ` (${failed.length} skipped: ${failed.join(", ")})`
        : ""),
  );
}

async function downloadBoosterPack(
  options: DeckDownloadOptions,
  expansion: SealedExpansion,
): Promise<DownloadRecord> {
  const key = `${expansion.code}-PACK`;
  const file = `${key}${CONVERTED_EXTENSION}`;
  const destination = join(options.output, file);
  if (!options.force) {
    const existing = await existingRecord(key, destination, file);
    if (existing) {
      console.log(`Kept ${file}`);
      return existing;
    }
  }
  const bytes = await fetchBytes(expansion.packImageUrl, "image/webp");
  const stored = await convertBoosterPackArt(bytes);
  const temporary = `${destination}.tmp`;
  try {
    await writeFile(temporary, stored);
    await rename(temporary, destination);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
  console.log(`Downloaded ${file}`);
  return {
    cardNumber: key,
    pageUrl: expansion.productPage,
    imageUrl: expansion.packImageUrl,
    file,
    sha256: createHash("sha256").update(stored).digest("hex"),
    bytes: stored.length,
    sourceBytes: bytes.length,
  };
}

async function downloadSealedLeaderArt(
  options: DeckDownloadOptions,
): Promise<void> {
  await mkdir(options.output, { recursive: true });
  const download = await downloadCard(options, new Map(), SEALED_LEADER);
  await writeDownloadManifest(options.output, {
    deckId: SEALED_LEADER_PSEUDO_DECK,
    fetchedAt: new Date().toISOString(),
    source: SEALED_LEADER_SOURCE_PAGE,
    notice:
      "Retailer product photo of a promo with no Bandai listing. For local personal use only.",
    downloads: [download],
  });
  console.log(`Ready to import 1 image from ${options.output}`);
}

async function runArtDownload(options: Options): Promise<void> {
  const reused = new Map<string, string>();
  if (options.all) {
    await downloadAllSupportedCards(options, reused);
    return;
  }
  for (const deckId of options.deckIds) {
    if (deckId === BOOSTERS_PSEUDO_DECK) {
      await downloadBoosterPackArt({
        deckId,
        output: join(options.output, deckId),
        force: options.force,
        raw: options.raw,
      });
      continue;
    }
    if (sealedExpansion(deckId)) {
      await downloadExpansionArt({
        deckId,
        output: join(options.output, deckId),
        force: options.force,
        raw: options.raw,
      });
      continue;
    }
    if (deckId === SEALED_LEADER_PSEUDO_DECK) {
      await downloadSealedLeaderArt({
        deckId,
        output: join(options.output, deckId),
        force: options.force,
        raw: options.raw,
      });
      continue;
    }
    if (!(deckId in deckManifests)) {
      throw new Error(`UNKNOWN_DECK: ${deckId}`);
    }
    await downloadDeckArt(
      {
        deckId,
        output: join(options.output, deckId),
        force: options.force,
        raw: options.raw,
      },
      reused,
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void runArtDownload(parseOptions(process.argv.slice(2))).catch(
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
}
