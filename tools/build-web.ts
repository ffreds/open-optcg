import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { build, transform, type Plugin } from "esbuild";
import {
  parseDeckStandings,
  type DeckStandings,
} from "../packages/web/src/deck-standings.js";

const artFlag = process.argv.find(
  (argument) => argument === "--with-art" || argument.startsWith("--with-art="),
);
const withArt = Boolean(artFlag);
const artPackPath = artFlag?.includes("=")
  ? artFlag.slice(artFlag.indexOf("=") + 1)
  : undefined;
const externalArtFlag = process.argv.find(
  (argument) =>
    argument === "--external-art" || argument.startsWith("--external-art="),
);
const externalArt = Boolean(externalArtFlag);
const externalArtBase = externalArtFlag?.includes("=")
  ? `${externalArtFlag.slice(externalArtFlag.indexOf("=") + 1).replace(/\/+$/, "")}/`
  : null;
if (process.argv.includes("--no-art")) {
  console.warn(
    "--no-art is now the default; pass --with-art to inline local art.",
  );
}

const testHooks = process.argv.includes("--test-hooks");

const textFlag = process.argv.find(
  (argument) =>
    argument === "--with-text" || argument.startsWith("--with-text="),
);
const textPackPath = textFlag?.includes("=")
  ? textFlag.slice(textFlag.indexOf("=") + 1)
  : undefined;
const modelFlag = process.argv.find((argument) =>
  argument.startsWith("--model="),
);
const root = process.cwd();
const outputDir = join(root, "dist");
const webRoot = join(root, "packages/web/src");
const assetRoot = join(webRoot, "assets");
const cardArtRoots = artPackPath
  ? [resolve(root, artPackPath)]
  : [join(root, "local-art"), join(root, "open-optcg-assets/art")];

const ART_ANCHORS: Readonly<Record<string, string>> = {
  "mat-self": "--art-mat-self",
  "mat-opponent": "--art-mat-opponent",
  "sprite-st31": "--art-sprite-st31",
  "sprite-xebec": "--art-sprite-xebec",
  "sprite-mihawk": "--art-sprite-mihawk",
  table: "--art-table",
  chart: "--art-chart",
  "card-back": "--art-card-back",
  "don-back": "--art-don-back",
  "card-frame": "--art-card-frame",
  "card-slot": "--art-card-slot",
  "character-area": "--art-character-area",
  "hand-tray": "--art-hand-tray",
  don: "--art-don",
  lobby: "--art-lobby",
  home: "--art-home",
  "menu-card": "--art-menu-card",
  "mode-1v1": "--art-mode-1v1",
  "mode-sealed": "--art-mode-sealed",
  vs: "--art-vs",
};
const IMAGE_MEDIA_TYPES: Readonly<Record<string, string>> = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

async function buildStylesheet(): Promise<string> {
  const stylesRoot = join(webRoot, "styles");
  const entry = join(stylesRoot, "index.css");
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
  });
  const index = await readFile(entry, "utf8");
  const orphans = (await readdir(stylesRoot))
    .filter((name) => name.endsWith(".css") && name !== "index.css")
    .filter((name) => !index.includes(`@import "./${name}"`));
  if (orphans.length) {
    throw new Error(`WEB_STYLESHEET_NOT_IMPORTED: ${orphans.join(", ")}`);
  }
  return result.outputFiles[0]!.text;
}

async function buildArtAnchorCss(): Promise<string> {
  let entries: string[];
  try {
    entries = await readdir(assetRoot);
  } catch {
    return "";
  }
  const declarations: string[] = [];
  for (const entry of entries.sort()) {
    const extension = extname(entry).toLowerCase();
    const mediaType = IMAGE_MEDIA_TYPES[extension];
    const anchor = ART_ANCHORS[entry.slice(0, -extension.length)];
    if (!mediaType || !anchor) continue;
    const data = await readFile(join(assetRoot, entry));
    declarations.push(
      `${anchor}:url("data:${mediaType};base64,${data.toString("base64")}")`,
    );
    console.log(`Inlined ${entry} as ${anchor}`);
  }
  return declarations.length ? `:root{${declarations.join(";")}}\n` : "";
}

async function readCardArtDir(
  directoryPath: string,
  files: Record<string, string>,
): Promise<void> {
  for (const entry of await readdir(directoryPath)) {
    const extension = extname(entry).toLowerCase();
    if (!IMAGE_MEDIA_TYPES[extension]) continue;
    const cardNumber = entry.slice(0, -extension.length).toUpperCase();
    files[cardNumber] ??= join(directoryPath, entry);
  }
}

async function readCardArtRoot(
  artRoot: string,
  files: Record<string, string>,
): Promise<number> {
  const before = Object.keys(files).length;
  let directories;
  try {
    directories = await readdir(artRoot, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const directory of directories) {
    if (!directory.isDirectory()) continue;
    await readCardArtDir(join(artRoot, directory.name), files);
  }
  await readCardArtDir(artRoot, files);
  return Object.keys(files).length - before;
}

async function collectCardArtFiles(): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const artRoot of cardArtRoots) {
    const added = await readCardArtRoot(artRoot, files);
    if (added) console.log(`Found art for ${added} cards in ${artRoot}`);
  }
  return files;
}

async function buildLocalCardArt(): Promise<{
  art: Record<string, string>;
  filesToCopy: Array<{ source: string; filename: string }>;
}> {
  const art: Record<string, string> = {};
  const filesToCopy: Array<{ source: string; filename: string }> = [];
  if (!withArt) return { art, filesToCopy };
  const files = await collectCardArtFiles();
  if (!Object.keys(files).length) {
    throw new Error(
      `WEB_ART_NOT_FOUND: looked in ${cardArtRoots.join(", ")}\n` +
        "  pnpm art:download --all   writes local-art/all/\n" +
        "  pnpm assets:download      writes open-optcg-assets/art/\n" +
        "  --with-art=<dir>          reads a folder you already have",
    );
  }
  const baseUrl = externalArtBase ?? "art/";
  for (const [cardNumber, file] of Object.entries(files)) {
    const extension = extname(file).toLowerCase();
    if (externalArt) {
      const filename = `${cardNumber}${extension}`;
      art[cardNumber] = `${baseUrl}${filename}`;
      if (externalArtBase === null)
        filesToCopy.push({ source: file, filename });
    } else {
      const mediaType = IMAGE_MEDIA_TYPES[extension]!;
      const data = await readFile(file);
      art[cardNumber] = `data:${mediaType};base64,${data.toString("base64")}`;
    }
  }
  return { art, filesToCopy };
}

async function buildBuiltInPrintedText(): Promise<Record<
  string,
  { effect: string; trigger: string }
> | null> {
  if (!textFlag) return null;
  const candidates = textPackPath
    ? [textPackPath, join(textPackPath, "printed-text.json")]
    : [
        join(root, "packages/cards/printed-text.json"),
        join(root, "open-optcg-assets/printed-text.json"),
      ];
  for (const candidate of candidates) {
    let source;
    try {
      source = await readFile(candidate, "utf8");
    } catch {
      continue;
    }
    const parsed: unknown = JSON.parse(source);
    const cards =
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { version?: unknown }).version === 1
        ? (parsed as { cards?: unknown }).cards
        : null;
    if (typeof cards !== "object" || cards === null) {
      throw new Error(`WEB_TEXT_PACK_INVALID: ${candidate}`);
    }
    const text: Record<string, { effect: string; trigger: string }> = {};
    for (const [cardNumber, entry] of Object.entries(
      cards as Record<string, { effect?: string; trigger?: string }>,
    )) {
      text[cardNumber] = {
        effect: entry.effect ?? "",
        trigger: entry.trigger ?? "",
      };
    }
    console.log(
      `Inlined printed text for ${Object.keys(text).length} cards from ${candidate}`,
    );
    return text;
  }
  throw new Error(
    `WEB_TEXT_PACK_NOT_FOUND: looked in ${candidates.join(", ")}\n` +
      "  pnpm assets:download   writes open-optcg-assets/printed-text.json\n" +
      "  pnpm reference:fetch && pnpm reference:audit   writes the repository's own cache\n" +
      "  --with-text=<file-or-folder>   reads a pack you already have",
  );
}

/**
 * The page and its workers read the engine, cards, decks and agents from the
 * one copy core-bundle.ts sets on globalThis, instead of each bundling its
 * own: the page ran three copies of the same code before. Any import of a
 * workspace package resolves here to that object.
 */
const sharedCore: Plugin = {
  name: "shared-core",
  setup(builder) {
    builder.onResolve({ filter: /^@one-piece-sim\// }, (args) => ({
      path: args.path,
      namespace: "shared-core",
    }));
    builder.onLoad({ filter: /.*/, namespace: "shared-core" }, (args) => {
      const key = JSON.stringify(args.path);
      return {
        contents: `const core = globalThis.__openOptcgCore;
if (!core || !(${key} in core)) throw new Error("SHARED_CORE_MISSING: " + ${key});
module.exports = core[${key}];`,
        loader: "js",
      };
    });
  },
};

async function buildWorker(
  entry: string,
  emptyError: string,
  define?: Record<string, string>,
): Promise<string> {
  const result = await build({
    entryPoints: [join(webRoot, entry)],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    write: false,
    minify: true,
    logLevel: "silent",
    plugins: [sharedCore],
    ...(define ? { define } : {}),
  });
  const source = result.outputFiles[0]?.text;
  if (!source) throw new Error(emptyError);
  return source;
}

const externalModel = process.argv.includes("--external-model");
const scorerPack = await readFile(
  modelFlag
    ? resolve(root, modelFlag.slice(modelFlag.indexOf("=") + 1))
    : join(webRoot, "scorer-model.json"),
  "utf8",
).catch((error: unknown) => {
  if (modelFlag) throw error;
  return null;
});
if (scorerPack) {
  const header = JSON.parse(scorerPack) as { source?: string };
  console.log(
    `${externalModel ? "Linked" : "Inlined"} the System-1 scorer from ${header.source ?? "?"} (${Math.round(Buffer.byteLength(scorerPack) / 1024)} KB)`,
  );
}

const adaptersRoot = join(webRoot, "scorer-adapters");
const scorerSource = scorerPack
  ? (JSON.parse(scorerPack) as { source?: string }).source
  : undefined;
const scorerAdapters: string[] = [];
for (const file of (await readdir(adaptersRoot).catch(() => [])).sort()) {
  if (!file.endsWith(".json")) continue;
  const text = await readFile(join(adaptersRoot, file), "utf8");
  const adapter = JSON.parse(text) as {
    base?: string;
    deck?: { id?: string };
  };
  if (!scorerSource || adapter.base !== scorerSource) {
    console.log(
      `Left out the ${adapter.deck?.id ?? file} adapter: trained over ${adapter.base ?? "?"}, the pack is ${scorerSource ?? "absent"}`,
    );
    continue;
  }
  scorerAdapters.push(text);
  console.log(
    `${externalModel ? "Linked" : "Inlined"} the ${adapter.deck?.id ?? file} deck adapter (${Math.round(Buffer.byteLength(text) / 1024)} KB)`,
  );
}

const learnedModelFile =
  scorerPack && externalModel
    ? `{"pack":${scorerPack},"adapters":[${scorerAdapters.join(",")}]}`
    : null;
const learnedModel = learnedModelFile
  ? {
      url: "learned-model.json",
      version: createHash("sha256")
        .update(learnedModelFile)
        .digest("hex")
        .slice(0, 16),
    }
  : null;
const inlinePack = learnedModel ? null : scorerPack;
const inlineAdapters = learnedModel ? [] : scorerAdapters;

const deckStandingsText = await readFile(
  join(webRoot, "deck-standings.json"),
  "utf8",
).catch(() => null);
let deckStandings: DeckStandings | null = null;
if (deckStandingsText) {
  try {
    deckStandings = parseDeckStandings(deckStandingsText);
    console.log(
      `Inlined the deck standings from ${deckStandings.model} (${Object.keys(deckStandings.decks).length} decks${deckStandings.builds ? `, ${Object.keys(deckStandings.builds).length} build rates` : ""})`,
    );
  } catch (error) {
    console.log(
      `Left out deck-standings.json: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const workerSource = await buildWorker("worker.ts", "EMPTY_WEB_WORKER_BUNDLE", {
  __SCORER_PACK__: inlinePack ?? "null",
  __SCORER_ADAPTERS__: `[${inlineAdapters.join(",")}]`,
  __SCORER_PACK_BY_MESSAGE__: learnedModel ? "true" : "false",
});
const analyticsWorkerSource = await buildWorker(
  "analytics-worker.ts",
  "EMPTY_ANALYTICS_WORKER_BUNDLE",
  {
    __SCORER_PACK__: inlinePack ?? "null",
    __SCORER_ADAPTERS__: `[${inlineAdapters.join(",")}]`,
    __SCORER_PACK_BY_MESSAGE__: learnedModel ? "true" : "false",
  },
);

const { art: builtInCardArt, filesToCopy: externalArtFiles } =
  await buildLocalCardArt();
const builtInPrintedText = await buildBuiltInPrintedText();

const coreBuild = await build({
  entryPoints: [join(webRoot, "core-bundle.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  write: false,
  minify: true,
  logLevel: "silent",
});
const coreSource = coreBuild.outputFiles[0]?.text;
if (!coreSource) throw new Error("EMPTY_SHARED_CORE_BUNDLE");

const appBuild = await build({
  entryPoints: [join(webRoot, "main.ts")],
  plugins: [sharedCore],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  write: false,
  minify: true,
  define: {
    __WORKER_SOURCE__: JSON.stringify(workerSource),
    __ANALYTICS_WORKER_SOURCE__: JSON.stringify(analyticsWorkerSource),
    __BUILT_IN_CARD_ART__: JSON.stringify(builtInCardArt),
    __BUILT_IN_PRINTED_TEXT__: JSON.stringify(builtInPrintedText),
    __SCORER_AVAILABLE__: scorerPack ? "true" : "false",
    __LEARNED_MODEL__: JSON.stringify(learnedModel),
    __DECK_STANDINGS__: JSON.stringify(deckStandings),
    __TEST_HOOKS__: testHooks ? "true" : "false",
  },
  logLevel: "silent",
});
const appSource = appBuild.outputFiles[0]?.text;
if (!appSource) throw new Error("EMPTY_WEB_APP_BUNDLE");

const fontRoot = join(root, "node_modules");
const variableFaces: readonly [
  family: string,
  weights: string,
  file: string,
][] = [
  [
    "Bricolage Grotesque",
    "200 800",
    "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  ],
  [
    "Instrument Sans",
    "400 700",
    "@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2",
  ],
];
const staticFaces: readonly [family: string, weight: number, file: string][] = [
  [
    "IBM Plex Mono",
    400,
    "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
  ],
  [
    "IBM Plex Mono",
    500,
    "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2",
  ],
  [
    "IBM Plex Mono",
    600,
    "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2",
  ],
  ["Roboto", 400, "@fontsource/roboto/files/roboto-latin-400-normal.woff2"],
  ["Roboto", 700, "@fontsource/roboto/files/roboto-latin-700-normal.woff2"],
  [
    "Roboto Condensed",
    700,
    "@fontsource/roboto-condensed/files/roboto-condensed-latin-700-normal.woff2",
  ],
];

const [
  template,
  styleSheet,
  iconSource,
  artAnchorCss,
  variableData,
  staticData,
] = await Promise.all([
  readFile(join(webRoot, "index.html"), "utf8"),
  buildStylesheet(),
  readFile(join(root, "tools/assets/app-icon.svg"), "utf8"),
  buildArtAnchorCss(),
  Promise.all(
    variableFaces.map(([, , file]) => readFile(join(fontRoot, file))),
  ),
  Promise.all(staticFaces.map(([, , file]) => readFile(join(fontRoot, file)))),
]);

const fontFaces = [
  ...variableFaces.map(
    ([family, weights], index) =>
      `@font-face{font-family:"${family}";font-style:normal;font-weight:${weights};font-display:swap;src:url("data:font/woff2;base64,${variableData[index]!.toString("base64")}") format("woff2-variations")}`,
  ),
  ...staticFaces.map(
    ([family, weight], index) =>
      `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url("data:font/woff2;base64,${staticData[index]!.toString("base64")}") format("woff2")}`,
  ),
].join("\n");

// artAnchorCss must follow the authored stylesheet to override styles/art-anchors.css; generated blocks minify separately.
const minifyGenerated = async (source: string) =>
  source
    ? (await transform(source, { loader: "css", minify: true })).code
    : source;
const css = [
  await minifyGenerated(fontFaces),
  styleSheet,
  await minifyGenerated(artAnchorCss),
].join("\n");
const favicon = `data:image/svg+xml,${encodeURIComponent(
  iconSource
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .trim(),
)}`;

const html = template
  .replace("__APP_ICON__", () => favicon)
  .replace("__APP_CSS__", () => css)
  .replace("__CORE_JS__", () => coreSource.replaceAll("</script", "<\\/script"))
  .replace("__APP_JS__", () => appSource.replaceAll("</script", "<\\/script"));

if (/(?:src|href)=["'](?!data:|#)/i.test(html)) {
  throw new Error("WEB_ARTIFACT_HAS_EXTERNAL_RUNTIME_FILE");
}
if (!/<link rel="icon" href="data:image\/svg\+xml,/.test(html)) {
  throw new Error("WEB_ARTIFACT_MISSING_INLINE_FAVICON");
}
if (!html.includes(workerSource.slice(0, 80))) {
  throw new Error("WEB_ARTIFACT_MISSING_INLINE_WORKER");
}
if (!html.includes(analyticsWorkerSource.slice(0, 80))) {
  throw new Error("WEB_ARTIFACT_MISSING_INLINE_ANALYTICS_WORKER");
}

const output = join(outputDir, "open-optcg.html");
await mkdir(outputDir, { recursive: true });
await writeFile(output, html);
if (externalArtFiles.length > 0) {
  const artDir = join(outputDir, "art");
  await mkdir(artDir, { recursive: true });
  await Promise.all(
    externalArtFiles.map(({ source, filename }) =>
      copyFile(source, join(artDir, filename)),
    ),
  );
  console.log(`Copied ${externalArtFiles.length} card images to ${artDir}`);
}
if (learnedModelFile && learnedModel) {
  await writeFile(join(outputDir, learnedModel.url), learnedModelFile);
  console.log(
    `Wrote ${join(outputDir, learnedModel.url)} (version ${learnedModel.version}); serve it beside the page`,
  );
}
console.log(
  `Built ${output} (${Buffer.byteLength(html).toLocaleString()} bytes, ${Object.keys(builtInCardArt).length} card images${externalArt ? " (external)" : ""}, ${builtInPrintedText ? `${Object.keys(builtInPrintedText).length} cards of printed text` : "no printed text"})`,
);
