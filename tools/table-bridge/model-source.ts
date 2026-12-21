import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type CompactAdapter,
  type CompactPack,
  isCompactPack,
} from "@one-piece-sim/agents/scorer";
import { Github, type ReleaseClient } from "./github.js";
import type { ModelLocation } from "./model-types.js";

export type { ModelLocation };

export const MODEL_TAG_PREFIX = "model-";
const PACK_ASSET = "scorer-model.json";
const ADAPTER_ASSET = /^scorer-adapter-.+\.json$/;

export interface ReleaseAsset {
  name: string;
  url: string;
}

export interface ReleaseInfo {
  tag: string;
  assets: ReleaseAsset[];
}

export interface ReleaseSource {
  newest(prefix: string): Promise<ReleaseInfo | undefined>;
  download(url: string): Promise<Uint8Array>;
}

export interface ResolveModelOptions {
  modelPath?: string;
  adapterDir?: string;
  cacheDir: string;
  source?: ReleaseSource;
  offline?: boolean;
  fallbackPath?: string;
  log?: (line: string) => void;
}

export async function resolveModel(
  options: ResolveModelOptions,
): Promise<ModelLocation> {
  const log = options.log ?? ((): void => {});
  if (options.modelPath) {
    return {
      ...readModelFiles(options.modelPath, options.adapterDir),
      release: "local",
    };
  }
  const source = options.source ?? githubReleaseSource();
  if (!options.offline) {
    let newest: ReleaseInfo | undefined;
    try {
      newest = await source.newest(MODEL_TAG_PREFIX);
    } catch (error) {
      log(
        `could not read the release list (${message(error)}); using the cache`,
      );
    }
    if (newest) {
      const cached = await readCache(options.cacheDir, newest.tag);
      if (cached) {
        log(`${newest.tag}: from the cache`);
        return cached;
      }
      try {
        const downloaded = await downloadRelease(
          options.cacheDir,
          newest,
          source,
        );
        log(`${newest.tag}: downloaded`);
        return downloaded;
      } catch (error) {
        log(`could not download ${newest.tag}: ${message(error)}`);
      }
    }
  }
  const cached = await newestCachedRelease(options.cacheDir);
  if (cached) {
    log(`${cached.release}: newest release in the cache`);
    return cached;
  }
  const fallback =
    options.fallbackPath ??
    join(process.cwd(), "packages/web/src/scorer-model.json");
  if (existsSync(fallback)) {
    log("no release and nothing cached; using the checkout's pack");
    return { ...readModelFiles(fallback, undefined), release: "local" };
  }
  throw new Error(
    "MODEL_NOT_FOUND: no model-* release, nothing in the cache, and no " +
      "packages/web/src/scorer-model.json -- pass --model <path>",
  );
}

export async function modelStatus(options: {
  cacheDir: string;
  source?: ReleaseSource;
  offline?: boolean;
}): Promise<{ published: string | null; cached: string | null }> {
  let published: string | null = null;
  if (!options.offline) {
    try {
      published =
        (
          await (options.source ?? githubReleaseSource()).newest(
            MODEL_TAG_PREFIX,
          )
        )?.tag ?? null;
    } catch {
      // Offline or rate-limited.
    }
  }
  const cached = (await newestCachedRelease(options.cacheDir))?.release ?? null;
  return { published, cached };
}

function githubReleaseSource(
  repository = process.env.GITHUB_REPOSITORY ?? "daavoo/open-optcg",
): ReleaseSource {
  return releaseSourceOf(new Github(repository));
}

export function releaseSourceOf(github: ReleaseClient): ReleaseSource {
  return {
    async newest(prefix) {
      const release = await github.newest(prefix);
      return release
        ? {
            tag: release.tag,
            assets: release.assets.map((asset) => ({
              name: asset.name,
              url: asset.url,
            })),
          }
        : undefined;
    },
    download: (url) => github.download(url),
  };
}

async function downloadRelease(
  cacheDir: string,
  release: ReleaseInfo,
  source: ReleaseSource,
): Promise<ModelLocation> {
  const pack = release.assets.find((asset) => asset.name === PACK_ASSET);
  if (!pack)
    throw new Error(`MODEL_NOT_FOUND: ${release.tag} has no ${PACK_ASSET}`);
  const directory = join(cacheDir, release.tag);
  await mkdir(directory, { recursive: true });
  const adapters = release.assets.filter((asset) =>
    ADAPTER_ASSET.test(asset.name),
  );
  // Write the pack last so an interrupted download leaves no pack file, which readCache rejects and re-downloads.
  for (const asset of adapters) {
    await writeFile(
      join(directory, asset.name),
      await source.download(asset.url),
    );
  }
  await writeFile(join(directory, PACK_ASSET), await source.download(pack.url));
  return {
    ...readModelFiles(join(directory, PACK_ASSET), directory),
    release: release.tag,
  };
}

async function readCache(
  cacheDir: string,
  tag: string,
): Promise<ModelLocation | undefined> {
  const directory = join(cacheDir, tag);
  const pack = join(directory, PACK_ASSET);
  if (!existsSync(pack)) return undefined;
  try {
    return { ...readModelFiles(pack, directory), release: tag };
  } catch {
    return undefined;
  }
}

async function newestCachedRelease(
  cacheDir: string,
): Promise<ModelLocation | undefined> {
  if (!existsSync(cacheDir)) return undefined;
  const tags = (await readdir(cacheDir, { withFileTypes: true }))
    .filter(
      (entry) => entry.isDirectory() && entry.name.startsWith(MODEL_TAG_PREFIX),
    )
    .map((entry) => entry.name)
    .sort((left, right) => runNumber(right) - runNumber(left));
  for (const tag of tags) {
    const cached = await readCache(cacheDir, tag);
    if (cached) return cached;
  }
  return undefined;
}

function runNumber(tag: string): number {
  const match = /^model-v?(\d+)/.exec(tag);
  return match ? Number(match[1]) : -1;
}

export function readModelFiles(
  modelPath: string,
  adapterDir: string | undefined,
): { pack: CompactPack; adapters: CompactAdapter[] } {
  const pack = JSON.parse(readFileSync(modelPath, "utf8")) as unknown;
  if (!isCompactPack(pack)) {
    throw new Error(
      `${modelPath} is not a compact pack; the bridge plays the compact one`,
    );
  }
  const compact = pack;
  const adapters = adapterDir
    ? readdirSync(adapterDir)
        .filter((file) => file.endsWith(".json"))
        .map(
          (file) =>
            JSON.parse(
              readFileSync(join(adapterDir, file), "utf8"),
            ) as CompactAdapter,
        )
        .filter((adapter) => adapter.base === compact.source)
    : [];
  return { pack: compact, adapters };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
