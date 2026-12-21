import { homedir } from "node:os";
import { join } from "node:path";

export function appSupportDir(): string {
  const home = homedir();
  switch (process.platform) {
    case "darwin":
      return join(home, "Library", "Application Support", "open-optcg");
    case "win32":
      return join(
        process.env.APPDATA ?? join(home, "AppData", "Roaming"),
        "open-optcg",
      );
    default:
      return join(
        process.env.XDG_DATA_HOME ?? join(home, ".local", "share"),
        "open-optcg",
      );
  }
}

export function modelCacheDir(): string {
  return join(appSupportDir(), "models");
}

export function launcherStatePath(): string {
  return join(appSupportDir(), "bridge.json");
}

export function gamesDir(): string {
  return join(appSupportDir(), "games");
}
