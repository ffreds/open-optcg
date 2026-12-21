import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Platform = "macos" | "windows" | "linux";

const BEPINEX_VERSION = "5.4.23.6";
const BEPINEX_TAG = `v${BEPINEX_VERSION}`;

export function platformOf(value: string = process.platform): Platform {
  if (value === "darwin") return "macos";
  if (value === "win32") return "windows";
  return "linux";
}

export function simMarker(platform: Platform): string {
  switch (platform) {
    case "macos":
      return "OPTCGSim.app";
    case "windows":
      return "OPTCGSim.exe";
    default:
      return "OPTCGSim.x86_64";
  }
}

export function runScript(platform: Platform): string | null {
  return platform === "windows" ? null : "run_bepinex.sh";
}

function simCandidates(platform: Platform = platformOf()): string[] {
  const home = homedir();
  switch (platform) {
    case "macos":
      return ["/Applications/OPTCGSim", join(home, "Applications", "OPTCGSim")];
    case "windows":
      return [
        join(process.env["ProgramFiles"] ?? "C:\\Program Files", "OPTCGSim"),
        join(
          process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
          "OPTCGSim",
        ),
        join(
          process.env["LOCALAPPDATA"] ?? join(home, "AppData", "Local"),
          "OPTCGSim",
        ),
      ];
    default:
      return [
        join(home, ".steam/steam/steamapps/common/OPTCGSim"),
        join(home, ".local/share/Steam/steamapps/common/OPTCGSim"),
        join(home, "OPTCGSim"),
      ];
  }
}

export function findSimDir(
  platform: Platform = platformOf(),
): string | undefined {
  return simCandidates(platform).find((folder) =>
    existsSync(join(folder, simMarker(platform))),
  );
}

export function isSimDir(
  folder: string,
  platform: Platform = platformOf(),
): boolean {
  return existsSync(join(folder, simMarker(platform)));
}

export function bepinexAsset(platform: Platform): string {
  switch (platform) {
    case "macos":
      return `BepInEx_macos_universal_${BEPINEX_VERSION}.zip`;
    case "windows":
      return `BepInEx_win_x64_${BEPINEX_VERSION}.zip`;
    default:
      return `BepInEx_linux_x64_${BEPINEX_VERSION}.zip`;
  }
}

export function bepinexUrl(platform: Platform): string {
  return `https://github.com/BepInEx/BepInEx/releases/download/${BEPINEX_TAG}/${bepinexAsset(platform)}`;
}

export function pluginAsset(platform: Platform): string {
  return `OpenOptcgBridge-${platform}.dll`;
}

export function binaryAsset(platform: Platform): string {
  return platform === "windows"
    ? "open-optcg-bridge-windows.exe"
    : `open-optcg-bridge-${platform}`;
}

export function appAsset(platform: Platform): string | null {
  return platform === "macos" ? "open-optcg-bridge-macos.app.zip" : null;
}

export function pluginPath(simDir: string): string {
  return join(simDir, "BepInEx", "plugins", "OpenOptcgBridge.dll");
}

// Must be an exact process name (not pgrep -f cmdline), which otherwise false-positives on shells mentioning OPTCGSim.app.
function simProcessName(platform: Platform = platformOf()): string {
  switch (platform) {
    case "macos":
      return "OPTCGSim";
    case "windows":
      return "OPTCGSim.exe";
    default:
      return "OPTCGSim.x86_64";
  }
}

export function simIsRunning(platform: Platform = platformOf()): boolean {
  try {
    if (platform === "windows") {
      const out = execFileSync(
        "tasklist",
        ["/FI", `IMAGENAME eq ${simProcessName(platform)}`, "/NH"],
        { encoding: "utf8" },
      );
      return out.includes(simProcessName(platform));
    }
    execFileSync("pgrep", ["-x", simProcessName(platform)], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

export async function waitForSimExit(
  platform: Platform = platformOf(),
): Promise<void> {
  while (simIsRunning(platform)) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

export async function waitForSimStart(
  platform: Platform = platformOf(),
  timeoutMs = 15000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (simIsRunning(platform)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

// Run via sh so a missing +x bit does not fail, and detach so launcher exit does not kill the sim.
export function launchSim(
  simDir: string,
  platform: Platform = platformOf(),
): void {
  const script = runScript(platform);
  const command = script
    ? join(simDir, script)
    : join(simDir, simMarker(platform));
  const child = script
    ? spawn("/bin/sh", [command], {
        cwd: simDir,
        detached: true,
        stdio: "ignore",
      })
    : spawn(command, [], { cwd: simDir, detached: true, stdio: "ignore" });
  child.unref();
}

export function hasBepInEx(folder: string): boolean {
  return existsSync(join(folder, "BepInEx", "core", "BepInEx.dll"));
}

export function bundledPluginPath(): string | undefined {
  if (process.platform !== "darwin") return undefined;
  if (!process.execPath.endsWith("/Contents/MacOS/open-optcg-bridge")) {
    return undefined;
  }
  const path = join(
    process.execPath,
    "..",
    "..",
    "Resources",
    "OpenOptcgBridge.dll",
  );
  return existsSync(path) ? path : undefined;
}
