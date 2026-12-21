import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  type GithubRelease,
  type ReleaseClient,
} from "../tools/table-bridge/github.js";
import {
  installedState,
  installSim,
  silenceAutoBatch,
} from "../tools/optcgsim/launcher/install.js";
import { startLauncher } from "../tools/optcgsim/launcher/launcher.js";
import {
  appAsset,
  bepinexAsset,
  binaryAsset,
  findSimDir,
  isSimDir,
  pluginAsset,
  simMarker,
} from "../tools/optcgsim/launcher/platform.js";
import { verifyRelease } from "../tools/optcgsim/launcher/verify.js";

const PLUGIN = new TextEncoder().encode("PLUGIN-BYTES");

function bepinexZip(): Uint8Array {
  const encoder = new TextEncoder();
  return zipSync({
    "BepInEx/core/BepInEx.dll": encoder.encode("BEPINEX"),
    "run_bepinex.sh": encoder.encode(
      '#!/bin/sh\n# BepInEx\n\nexecutable_name=""\n\n./doorstop\n',
    ),
  });
}

interface Fake extends ReleaseClient {
  downloads: string[];
}

function fakeClient(releases?: GithubRelease[]): Fake {
  const published: GithubRelease[] = releases ?? [
    {
      tag: "bridge-v1",
      name: "Bridge v1",
      body: "",
      draft: false,
      prerelease: false,
      assets: [
        { name: pluginAsset("macos"), url: "plugin-url", size: PLUGIN.length },
        { name: pluginAsset("windows"), url: "plugin-win-url", size: 1 },
      ],
    },
  ];
  const client: Fake = {
    downloads: [],
    async releases() {
      return published;
    },
    async newest(prefix) {
      return published.find((release) => release.tag.startsWith(prefix));
    },
    async release(tag) {
      return published.find((release) => release.tag === tag);
    },
    async download(url) {
      client.downloads.push(url);
      if (url === "plugin-url") return PLUGIN;
      if (url.includes("BepInEx")) return bepinexZip();
      throw new Error(`unexpected download ${url}`);
    },
  };
  return client;
}

function simFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), "optcgsim-sim-"));
  mkdirSync(join(folder, "OPTCGSim.app"), { recursive: true });
  return folder;
}

describe("installSim", () => {
  it("installs BepInEx, the plugin and the run script's executable name", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const client = fakeClient();

    const result = await installSim({
      simDir,
      platform: "macos",
      github: client,
      statePath,
    });

    expect(result.bridge).toBe("bridge-v1");
    expect(result.bepinexInstalled).toBe(true);
    expect(result.pluginInstalled).toBe(true);
    expect(existsSync(join(simDir, "BepInEx", "core", "BepInEx.dll"))).toBe(
      true,
    );
    const plugin = join(simDir, "BepInEx", "plugins", "OpenOptcgBridge.dll");
    expect(new Uint8Array(readFileSync(plugin))).toEqual(PLUGIN);
    const script = readFileSync(join(simDir, "run_bepinex.sh"), "utf8");
    expect(script).toContain('executable_name="OPTCGSim.app"');
    expect(script).toContain("./doorstop");
    expect(installedState(statePath)).toMatchObject({
      simDir,
      bridge: "bridge-v1",
    });
  });

  it("keeps an existing BepInEx install", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const client = fakeClient();
    await installSim({ simDir, platform: "macos", github: client, statePath });
    const before = client.downloads.length;

    const result = await installSim({
      simDir,
      platform: "macos",
      github: client,
      statePath,
    });

    expect(result.bepinexInstalled).toBe(false);
    expect(result.pluginInstalled).toBe(true);
    expect(client.downloads.length).toBe(before + 1);
    expect(client.downloads.at(-1)).toBe("plugin-url");
  });

  it("writes nothing on a dry run", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );

    const result = await installSim({
      simDir,
      platform: "macos",
      github: fakeClient(),
      statePath,
      dryRun: true,
    });

    expect(result.bridge).toBe("bridge-v1");
    expect(result.bepinexInstalled).toBe(false);
    expect(result.pluginInstalled).toBe(false);
    expect(existsSync(join(simDir, "BepInEx"))).toBe(false);
    expect(existsSync(statePath)).toBe(false);
  });

  it("installs a local DLL with no release at all", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const dll = join(
      mkdtempSync(join(tmpdir(), "optcgsim-dll-")),
      "OpenOptcgBridge.dll",
    );
    writeFileSync(dll, "LOCAL");

    const result = await installSim({
      simDir,
      platform: "macos",
      pluginDll: dll,
      statePath,
      github: fakeClient(),
    });

    expect(result.bridge).toBe("local");
    const plugin = join(simDir, "BepInEx", "plugins", "OpenOptcgBridge.dll");
    expect(readFileSync(plugin, "utf8")).toBe("LOCAL");
  });

  it("installs the plugin it ships with when there is no release", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const bundled = join(
      mkdtempSync(join(tmpdir(), "optcgsim-bundled-")),
      "OpenOptcgBridge.dll",
    );
    writeFileSync(bundled, "BUNDLED");

    const result = await installSim({
      simDir,
      platform: "macos",
      bundledPlugin: bundled,
      statePath,
      github: fakeClient([]),
    });

    expect(result.bridge).toBe("bundled");
    const plugin = join(simDir, "BepInEx", "plugins", "OpenOptcgBridge.dll");
    expect(readFileSync(plugin, "utf8")).toBe("BUNDLED");
  });

  it("prefers the release's plugin over the bundled one", async () => {
    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const bundled = join(
      mkdtempSync(join(tmpdir(), "optcgsim-bundled-")),
      "OpenOptcgBridge.dll",
    );
    writeFileSync(bundled, "BUNDLED");

    const result = await installSim({
      simDir,
      platform: "macos",
      bundledPlugin: bundled,
      statePath,
      github: fakeClient(),
    });

    expect(result.bridge).toBe("bridge-v1");
    const plugin = join(simDir, "BepInEx", "plugins", "OpenOptcgBridge.dll");
    expect(new Uint8Array(readFileSync(plugin))).toEqual(PLUGIN);
  });

  it("refuses a folder that is not a sim install", async () => {
    const folder = mkdtempSync(join(tmpdir(), "optcgsim-empty-"));

    await expect(
      installSim({ simDir: folder, platform: "macos", github: fakeClient() }),
    ).rejects.toThrow(/NOT_A_SIM_FOLDER/);
  });
});

describe("verifyRelease", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  const sha = (text: string) =>
    createHash("sha256").update(bytes(text)).digest("hex");

  function releaseWith(
    manifest: unknown,
    files: Record<string, string>,
  ): { github: ReleaseClient; release: GithubRelease } {
    const contents: Record<string, string> = {
      "bridge-manifest.json": JSON.stringify(manifest),
      ...files,
    };
    const assets = Object.keys(contents).map((name) => ({
      name,
      url: `asset:${name}`,
      size: contents[name]!.length,
    }));
    return {
      github: {
        async releases() {
          return [];
        },
        async newest() {
          return undefined;
        },
        async release() {
          return undefined;
        },
        async download(url) {
          return bytes(contents[url.replace(/^asset:/, "")]!);
        },
      },
      release: {
        tag: "bridge-v1",
        name: "Bridge v1",
        body: "",
        draft: false,
        prerelease: false,
        assets,
      },
    };
  }

  const manifest = (plugin: string, pluginSha: string) => ({
    tag: "bridge-v1",
    builtAt: "2026-11-21T00:00:00.000Z",
    model: "model-v12",
    launcher: { asset: "launcher.mjs", sha256: sha("LAUNCHER") },
    plugin: { macos: { asset: plugin, sha256: pluginSha } },
    binary: {
      macos: { asset: binaryAsset("macos"), sha256: sha("BINARY") },
    },
    app: { macos: { asset: appAsset("macos")!, sha256: sha("APPZIP") } },
  });
  const files = {
    "launcher.mjs": "LAUNCHER",
    "OpenOptcgBridge-macos.dll": "PLUGIN",
    "open-optcg-bridge-macos": "BINARY",
    "open-optcg-bridge-macos.app.zip": "APPZIP",
  };
  const without = (
    record: Record<string, string>,
    key: string,
  ): Record<string, string> =>
    Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

  it("accepts a release whose assets match its manifest", async () => {
    const { github, release } = releaseWith(
      manifest(pluginAsset("macos"), sha("PLUGIN")),
      files,
    );

    const result = await verifyRelease(github, release);

    expect(result.ok).toBe(true);
    expect(result.manifest?.model).toBe("model-v12");
  });

  it("catches a plugin that was never uploaded", async () => {
    const { github, release } = releaseWith(
      manifest(pluginAsset("macos"), sha("PLUGIN")),
      without(files, "OpenOptcgBridge-macos.dll"),
    );

    const result = await verifyRelease(github, release);

    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain(
      "missing asset OpenOptcgBridge-macos.dll",
    );
  });

  it("catches a launcher binary that was never uploaded", async () => {
    const { github, release } = releaseWith(
      manifest(pluginAsset("macos"), sha("PLUGIN")),
      without(files, "open-optcg-bridge-macos"),
    );

    const result = await verifyRelease(github, release);

    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain(
      "missing asset open-optcg-bridge-macos",
    );
  });

  it("catches a macOS app that was never uploaded", async () => {
    const { github, release } = releaseWith(
      manifest(pluginAsset("macos"), sha("PLUGIN")),
      without(files, "open-optcg-bridge-macos.app.zip"),
    );

    const result = await verifyRelease(github, release);

    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain(
      "missing asset open-optcg-bridge-macos.app.zip",
    );
  });

  it("catches an asset that does not hash to the manifest", async () => {
    const { github, release } = releaseWith(
      manifest(pluginAsset("macos"), sha("OTHER")),
      files,
    );

    const result = await verifyRelease(github, release);

    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toMatch(/sha256/);
  });

  it("catches a release with no manifest at all", async () => {
    const { github, release } = releaseWith({}, { "launcher.mjs": "LAUNCHER" });
    const withoutManifest: GithubRelease = {
      ...release,
      assets: release.assets.filter(
        (asset) => asset.name !== "bridge-manifest.json",
      ),
    };

    const result = await verifyRelease(github, withoutManifest);

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(["no bridge-manifest.json"]);
  });
});

describe("startLauncher", () => {
  it("reuses a bridge already listening on the port instead of failing", async () => {
    const existing = createServer((request, response) => {
      if (request.url !== "/health") {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({ ok: true, model: "m", release: "model-v1" }),
      );
    });
    await new Promise<void>((resolve) =>
      existing.listen(0, "127.0.0.1", resolve),
    );
    const bridgePort = (existing.address() as AddressInfo).port;

    const simDir = simFolder();
    const statePath = join(
      mkdtempSync(join(tmpdir(), "optcgsim-state-")),
      "bridge.json",
    );
    const launched: string[] = [];
    const launcher = await startLauncher({
      simDir,
      platform: "macos",
      bridgePort,
      port: 0,
      statePath,
      cacheDir: mkdtempSync(join(tmpdir(), "optcgsim-models-")),
      github: fakeClient([]),
      launchSim: (directory) => launched.push(directory),
    });

    try {
      const played = (await json(`${launcher.url}/api/play`, "POST")) as {
        bridge: { url: string };
      };
      expect(played.bridge.url).toBe(`http://127.0.0.1:${bridgePort}`);
      expect(launched).toEqual([simDir]);

      const status = (await json(`${launcher.url}/api/status`)) as {
        bridgeRunning: boolean;
        bridgeOwned: boolean;
      };
      expect(status.bridgeRunning).toBe(true);
      expect(status.bridgeOwned).toBe(false);

      expect(await json(`${launcher.url}/api/stop`, "POST")).toEqual({
        stopped: false,
        external: true,
      });
    } finally {
      await launcher.close();
      await new Promise<void>((resolve) =>
        existing.close(() => {
          resolve();
        }),
      );
    }
  });
});

async function json(url: string, method: "GET" | "POST" = "GET") {
  const response = await fetch(url, method === "POST" ? { method } : undefined);
  return (await response.json()) as unknown;
}

describe("silenceAutoBatch", () => {
  it("turns the batch off without touching the rest of the config", () => {
    const simDir = simFolder();
    const config = join(simDir, "BepInEx", "config");
    mkdirSync(config, { recursive: true });
    const path = join(config, "dev.open-optcg.optcgsim-bridge.cfg");
    writeFileSync(
      path,
      "[AiVsAi]\nGames = 24\nStepDelay = 0.15\n\n[Bridge]\nSeat = 1\n",
    );

    expect(silenceAutoBatch(simDir, () => {})).toBe(true);

    const text = readFileSync(path, "utf8");
    expect(text).toContain("Games = 0");
    expect(text).toContain("StepDelay = 0.15");
    expect(text).toContain("Seat = 1");
    expect(silenceAutoBatch(simDir, () => {})).toBe(false);
  });

  it("does nothing before the plugin has created its config", () => {
    expect(silenceAutoBatch(simFolder(), () => {})).toBe(false);
  });
});

describe("platform", () => {
  it("names the BepInEx asset the README pins", () => {
    expect(bepinexAsset("macos")).toBe("BepInEx_macos_universal_5.4.23.6.zip");
    expect(bepinexAsset("windows")).toBe("BepInEx_win_x64_5.4.23.6.zip");
    expect(bepinexAsset("linux")).toBe("BepInEx_linux_x64_5.4.23.6.zip");
  });

  it("looks for the platform's own executable", () => {
    expect(simMarker("macos")).toBe("OPTCGSim.app");
    expect(simMarker("windows")).toBe("OPTCGSim.exe");
    expect(isSimDir(simFolder(), "macos")).toBe(true);
  });

  it("finds a sim in the first default folder that has one", () => {
    const found = findSimDir("macos");
    if (found !== undefined) expect(isSimDir(found, "macos")).toBe(true);
  });
});
