import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { unzipSync } from "fflate";
import {
  Github,
  type GithubRelease,
  type ReleaseClient,
} from "../../table-bridge/github.js";
import { launcherStatePath } from "../../table-bridge/paths.js";
import {
  bepinexAsset,
  bepinexUrl,
  simMarker,
  hasBepInEx,
  isSimDir,
  platformOf,
  pluginAsset,
  pluginPath,
  runScript,
  type Platform,
} from "./platform.js";

export const BRIDGE_TAG_PREFIX = "bridge-";

const CONFIG_NAME = "dev.open-optcg.optcgsim-bridge.cfg";

export interface InstallOptions {
  simDir: string;
  platform?: Platform;
  release?: string;
  pluginDll?: string;
  bundledPlugin?: string;
  github?: ReleaseClient;
  statePath?: string;
  log?: (line: string) => void;
  dryRun?: boolean;
}

export interface InstallResult {
  simDir: string;
  platform: Platform;
  bridge: string;
  bepinexInstalled: boolean;
  pluginInstalled: boolean;
  runScript: string | null;
}

export async function installSim(
  options: InstallOptions,
): Promise<InstallResult> {
  const log = options.log ?? ((): void => {});
  const platform = options.platform ?? platformOf();
  const simDir = options.simDir;
  if (!options.dryRun && !isSimDir(simDir, platform)) {
    throw new Error(
      `NOT_A_SIM_FOLDER: ${simDir} has no ${simMarker(platform)}`,
    );
  }

  const github = options.github ?? new Github("daavoo/open-optcg");
  let bridge = "local";
  let plugin: Uint8Array | undefined;
  if (options.pluginDll) {
    plugin = new Uint8Array(readFileSync(options.pluginDll));
  } else {
    const release = await findRelease(github, options.release);
    if (release) {
      bridge = release.tag;
      const asset = release.assets.find(
        (candidate) => candidate.name === pluginAsset(platform),
      );
      if (asset) plugin = await github.download(asset.url);
    }
    if (!plugin && options.bundledPlugin && existsSync(options.bundledPlugin)) {
      plugin = new Uint8Array(readFileSync(options.bundledPlugin));
      bridge = release ? `${release.tag} (bundled)` : "bundled";
    }
    if (!plugin) {
      throw new Error(
        `BRIDGE_NOT_FOUND: no ${BRIDGE_TAG_PREFIX}* release carries ` +
          `${pluginAsset(platform)}, and this launcher bundles none`,
      );
    }
  }

  const bepinexInstalled = await installBepInEx({
    simDir,
    platform,
    github,
    log,
    dryRun: options.dryRun ?? false,
  });
  const script = runScript(platform);
  if (script) {
    await setExecutableName({
      simDir,
      platform,
      script,
      log,
      dryRun: options.dryRun ?? false,
    });
  }
  const pluginInstalled = await installPlugin({
    simDir,
    plugin,
    log,
    dryRun: options.dryRun ?? false,
  });
  if (!options.dryRun) silenceAutoBatch(simDir, log);
  if (!options.dryRun) {
    const statePath = options.statePath ?? launcherStatePath();
    await mkdir(dirname(statePath), { recursive: true });
    await writeFile(
      statePath,
      `${JSON.stringify(
        {
          simDir,
          platform,
          bridge,
          plugin: pluginPath(simDir),
          installedAt: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
    );
  }
  return {
    simDir,
    platform,
    bridge,
    bepinexInstalled,
    pluginInstalled,
    runScript: script,
  };
}

async function findRelease(
  github: ReleaseClient,
  tag: string | undefined,
): Promise<GithubRelease | undefined> {
  try {
    return tag
      ? await github.release(tag)
      : await github.newest(BRIDGE_TAG_PREFIX);
  } catch {
    return undefined;
  }
}

async function installBepInEx(options: {
  simDir: string;
  platform: Platform;
  github: ReleaseClient;
  log: (line: string) => void;
  dryRun: boolean;
}): Promise<boolean> {
  const { simDir, platform, github, log, dryRun } = options;
  if (hasBepInEx(simDir)) {
    log(`BepInEx already in ${simDir}`);
    return false;
  }
  log(`BepInEx ${bepinexAsset(platform)} -> ${simDir}`);
  if (dryRun) return false;
  const bytes = await github.download(bepinexUrl(platform));
  const entries = unzipSync(bytes);
  for (const [name, contents] of Object.entries(entries)) {
    if (name.endsWith("/")) continue;
    const path = join(simDir, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents);
  }
  const script = runScript(platform);
  if (script) chmodSync(join(simDir, script), 0o755);
  return true;
}

async function setExecutableName(options: {
  simDir: string;
  platform: Platform;
  script: string;
  log: (line: string) => void;
  dryRun: boolean;
}): Promise<void> {
  const { simDir, platform, script, log, dryRun } = options;
  const path = join(simDir, script);
  if (!existsSync(path)) {
    log(`${script} is missing; BepInEx may not be installed`);
    return;
  }
  const text = readFileSync(path, "utf8");
  const wanted = simMarker(platform);
  const filled = text.replace(
    /^executable_name=.*$/m,
    `executable_name="${wanted}"`,
  );
  if (filled === text) return;
  log(`${script}: executable_name="${wanted}"`);
  if (dryRun) return;
  writeFileSync(path, filled);
  chmodSync(path, 0o755);
}

async function installPlugin(options: {
  simDir: string;
  plugin: Uint8Array;
  log: (line: string) => void;
  dryRun: boolean;
}): Promise<boolean> {
  const { simDir, plugin, log, dryRun } = options;
  const path = pluginPath(simDir);
  log(`plugin -> ${path}`);
  if (dryRun) return false;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, plugin);
  return true;
}

// BepInEx rewrites this config on sim exit, so this must run while the sim is closed to prevent [AiVsAi] Games from hijacking launch.
export function silenceAutoBatch(
  simDir: string,
  log: (line: string) => void,
): boolean {
  const path = join(simDir, "BepInEx", "config", CONFIG_NAME);
  if (!existsSync(path)) return false;
  const text = readFileSync(path, "utf8");
  const fixed = text.replace(
    /^(Games\s*=\s*)\d+\s*$/m,
    (_match, prefix: string) => `${prefix}0`,
  );
  if (fixed === text) return false;
  writeFileSync(path, fixed);
  log(`turned the AI vs AI batch off in ${path}`);
  return true;
}

export function installedState(path = launcherStatePath()):
  | {
      simDir: string;
      platform: Platform;
      bridge: string;
    }
  | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as {
      simDir: string;
      platform: Platform;
      bridge: string;
    };
  } catch {
    return undefined;
  }
}
