import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, join, resolve } from "node:path";
import { build } from "esbuild";
import { Github } from "./table-bridge/github.js";
import {
  appAsset,
  binaryAsset,
  pluginAsset,
  platformOf,
  type Platform,
} from "./optcgsim/launcher/platform.js";
import { MODEL_TAG_PREFIX } from "./table-bridge/model-source.js";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const all = (name: string): string[] =>
  args.flatMap((arg, index) =>
    arg === `--${name}` && args[index + 1] ? [args[index + 1]!] : [],
  );

const tag = flag("tag");
if (!tag || !tag.startsWith("bridge-")) {
  console.error(
    "usage: pnpm bridge:release --tag bridge-v1 [--plugin macos=<dll>] [--binary macos=<exe>] [--model model-vN] [--no-publish]",
  );
  process.exit(1);
}
const outDir = resolve(flag("out") ?? "dist/bridge");
const publish = !args.includes("--no-publish");

mkdirSync(outDir, { recursive: true });
const launcherPath = join(outDir, "launcher.mjs");
await build({
  entryPoints: ["tools/optcgsim/launcher/cli.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: launcherPath,
  banner: { js: "#!/usr/bin/env node" },
  logLevel: "warning",
});
console.log(`launcher: ${launcherPath} (${sha256(launcherPath)})`);

const plugins = new Map<Platform, string>();
for (const entry of all("plugin")) {
  const [platform, path] = entry.split("=");
  if (!platform || !path) {
    console.error(`--plugin wants <platform>=<path>, got ${entry}`);
    process.exit(1);
  }
  plugins.set(platform as Platform, resolve(path));
}
if (plugins.size === 0) {
  const built = resolve(
    "tools/optcgsim/plugin/bin/Release/netstandard2.1/OpenOptcgBridge.dll",
  );
  if (existsSync(built)) plugins.set(platformOf(), built);
}
if (plugins.size === 0) {
  console.warn(
    "no plugin DLL: pass --plugin <platform>=<path>, or build it first " +
      "(tools/optcgsim/README.md, step 3)",
  );
}

const binaries = new Map<Platform, string>();
for (const entry of all("binary")) {
  const [platform, path] = entry.split("=");
  if (!platform || !path) {
    console.error(`--binary wants <platform>=<path>, got ${entry}`);
    process.exit(1);
  }
  binaries.set(platform as Platform, resolve(path));
}
if (binaries.size === 0) {
  const built = resolve(
    "dist/bridge",
    process.platform === "win32"
      ? "open-optcg-bridge.exe"
      : "open-optcg-bridge",
  );
  if (existsSync(built)) binaries.set(platformOf(), built);
}

const apps = new Map<Platform, string>();
for (const entry of all("app")) {
  const [platform, path] = entry.split("=");
  if (!platform || !path) {
    console.error(`--app wants <platform>=<path>, got ${entry}`);
    process.exit(1);
  }
  if (!appAsset(platform as Platform)) {
    console.error(`--app is macOS only; ${platform} has no .app`);
    process.exit(1);
  }
  apps.set(platform as Platform, resolve(path));
}
if (apps.size === 0 && process.platform === "darwin") {
  const built = resolve("dist/bridge/open-optcg-bridge-macos.app.zip");
  if (existsSync(built)) apps.set("macos", built);
}

const model = flag("model") ?? (await newestModelTag());
const manifest = {
  tag,
  builtAt: new Date().toISOString(),
  model,
  launcher: { asset: basename(launcherPath), sha256: sha256(launcherPath) },
  plugin: Object.fromEntries(
    [...plugins].map(([platform, path]) => [
      platform,
      { asset: pluginAsset(platform), sha256: sha256(path) },
    ]),
  ),
  binary: Object.fromEntries(
    [...binaries].map(([platform, path]) => [
      platform,
      { asset: binaryAsset(platform), sha256: sha256(path) },
    ]),
  ),
  app: Object.fromEntries(
    [...apps].map(([platform, zip]) => [
      platform,
      { asset: appAsset(platform)!, sha256: sha256(zip) },
    ]),
  ),
};
const manifestPath = join(outDir, "bridge-manifest.json");
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`manifest: ${manifestPath} (model ${model ?? "none"})`);

if (!publish) {
  console.log("--no-publish: assets are in", outDir);
  process.exit(0);
}

const assets = [launcherPath, manifestPath];
for (const [platform, path] of plugins) {
  const target = join(outDir, pluginAsset(platform));
  writeFileSync(target, readFileSync(path));
  assets.push(target);
}
for (const [platform, path] of binaries) {
  const target = join(outDir, binaryAsset(platform));
  writeFileSync(target, readFileSync(path));
  assets.push(target);
}
for (const [platform, path] of apps) {
  const target = join(outDir, appAsset(platform)!);
  writeFileSync(target, readFileSync(path));
  assets.push(target);
}
publishRelease(tag, assets, manifest);

function publishRelease(
  releaseTag: string,
  files: string[],
  published: typeof manifest,
): void {
  const notes = [
    "The open-optcg bridge for OPTCGSim: a launcher, the BepInEx plugin, and the learned model.",
    "",
    published.model
      ? `Weights: \`${published.model}\` (fetched at run time).`
      : "Weights: none published yet.",
    "",
    "Install with the launcher (`bridge:launch`), or follow `tools/optcgsim/README.md`.",
  ].join("\n");
  const exists = releaseExists(releaseTag);
  if (exists) {
    console.log(`release ${releaseTag} exists; uploading assets`);
    run("gh", ["release", "upload", releaseTag, ...files, "--clobber"]);
  } else {
    console.log(`creating release ${releaseTag}`);
    run("gh", [
      "release",
      "create",
      releaseTag,
      ...files,
      "--title",
      `Bridge ${releaseTag.replace(/^bridge-/, "")}`,
      "--notes",
      notes,
    ]);
  }
}

function releaseExists(releaseTag: string): boolean {
  try {
    execFileSync("gh", ["release", "view", releaseTag], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function run(command: string, commandArgs: string[]): void {
  execFileSync(command, commandArgs, { stdio: "inherit" });
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function newestModelTag(): Promise<string | null> {
  try {
    return (
      (await new Github("daavoo/open-optcg").newest(MODEL_TAG_PREFIX))?.tag ??
      null
    );
  } catch (error) {
    console.warn(
      `could not read the newest model release: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}
