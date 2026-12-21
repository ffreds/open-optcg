import { createServer, type Server } from "node:http";
import { join } from "node:path";
import {
  deckManifests,
  deckShelf,
  SELECTABLE_DECK_IDS,
} from "@one-piece-sim/decks";
import { Decider, type Decision } from "../table-bridge/decide.js";
import { resolveModel } from "../table-bridge/model-source.js";
import { modelCacheDir, gamesDir } from "../table-bridge/paths.js";
import { unknownCards } from "../table-bridge/position.js";
import { Recorder, type RecordStatus } from "../table-bridge/recorder.js";
import {
  SNAPSHOT_VERSION,
  type TableSnapshot,
} from "../table-bridge/snapshot.js";

export interface BridgeOptions {
  port?: number;
  modelPath?: string;
  adapterDir?: string;
  recordDir?: string;
  blind?: "p1" | "p2";
  offline?: boolean;
  cacheDir?: string;
  log?: (line: string) => void;
}

export interface BridgeInfo {
  port: number;
  url: string;
  model: string;
  release: string;
}

export interface Bridge {
  info: BridgeInfo;
  close(): Promise<void>;
}

// Resolve the model before listening so a listening bridge never stalls the plugin or hides startup errors from the launcher.
export async function startBridge(
  options: BridgeOptions = {},
): Promise<Bridge> {
  const log = options.log ?? ((): void => {});
  const port = options.port ?? 7788;
  const model = await resolveModel({
    ...(options.modelPath ? { modelPath: options.modelPath } : {}),
    ...(options.adapterDir ? { adapterDir: options.adapterDir } : {}),
    cacheDir: options.cacheDir ?? modelCacheDir(),
    offline: options.offline ?? false,
    ...(options.modelPath ? {} : { fallbackPath: checkoutPack() }),
    log: (line) => {
      log(`model: ${line}`);
    },
  });
  const decider = new Decider(model);
  const recorder = new Recorder(
    options.recordDir ?? gamesDir(),
    decider,
    undefined,
    options.blind,
  );

  const server = createServer((request, response) => {
    const reply = (status: number, body: unknown): void => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.method === "GET" && request.url === "/health") {
      reply(200, { ok: true, model: decider.source, release: decider.release });
      return;
    }
    if (request.method === "GET" && request.url === "/decks") {
      reply(200, { decks: simDecks() });
      return;
    }
    if (
      request.method !== "POST" ||
      (request.url !== "/decide" &&
        request.url !== "/observe" &&
        request.url !== "/check" &&
        request.url !== "/finish")
    ) {
      reply(404, {
        error: "POST /decide, /observe, /check or /finish, or GET /health",
      });
      return;
    }
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      let body: { version?: unknown };
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          version?: unknown;
        };
      } catch {
        reply(400, { error: "the body is not JSON" });
        return;
      }
      if (request.url === "/check") {
        const decks = (body as { decks?: Record<string, unknown> }).decks ?? {};
        const missing = (seat: string): string[] => {
          const list = decks[seat];
          return Array.isArray(list) ? unknownCards(list.map(String)) : [];
        };
        reply(200, { missing: { p1: missing("p1"), p2: missing("p2") } });
        return;
      }
      if (request.url === "/finish") {
        const { game, winner, abandoned } = body as {
          game?: unknown;
          winner?: unknown;
          abandoned?: unknown;
        };
        const standing = recorder.finish(
          String(game),
          winner === "p1" || winner === "p2" ? winner : null,
          typeof abandoned === "string" ? abandoned : undefined,
        );
        if (standing) {
          log(
            `game over: ${standing.why} (${standing.actions} actions, ${standing.file})`,
          );
        }
        reply(200, standing ?? { error: "no recorded game by that name" });
        return;
      }
      if (body.version !== SNAPSHOT_VERSION) {
        reply(400, {
          error: `snapshot version ${String(body.version)}, this bridge reads ${SNAPSHOT_VERSION}`,
        });
        return;
      }
      const snapshot = body as TableSnapshot;
      if (request.url === "/observe") {
        reply(200, snapshot.record ? recorder.observe(snapshot) : {});
        return;
      }
      const deciding: Promise<Decision & { record?: RecordStatus }> =
        snapshot.record ? recorder.decide(snapshot) : decider.decide(snapshot);
      deciding.then(
        (decision) => {
          log(
            `turn ${snapshot.turn} ${snapshot.seat} ${snapshot.step.kind}: ${decision.summary.slice(0, 100)}${decision.record?.status === "diverged" ? ` [not recorded: ${decision.record.why ?? ""}]` : ""}`,
          );
          reply(200, decision);
        },
        (error: unknown) => {
          const message =
            error instanceof Error ? error.message : String(error);
          log(`turn ${snapshot.turn} ${snapshot.step.kind}: ${message}`);
          // Return HTTP 200 with move.kind='defer' on rejected positions so the plugin hands control to the player instead of aborting.
          reply(200, {
            move: { kind: "defer", reason: message },
            summary: "",
            offered: [],
          });
        },
      );
    });
  });

  await listen(server, port);
  const info: BridgeInfo = {
    port,
    url: `http://127.0.0.1:${port}`,
    model: decider.source,
    release: decider.release,
  };
  log(`listening on ${info.url} with ${info.model} (${info.release})`);
  return {
    info,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            `BRIDGE_PORT_IN_USE: ${port} is taken -- another bridge is running, or pass --port`,
          ),
        );
        return;
      }
      reject(error);
    });
    server.listen(port, "127.0.0.1", () => {
      resolve();
    });
  });
}

function checkoutPack(): string {
  return join(process.cwd(), "packages/web/src/scorer-model.json");
}

export async function bridgeHealth(
  port: number,
): Promise<{ model: string; release: string } | undefined> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return undefined;
    const body = (await response.json()) as {
      ok?: unknown;
      model?: unknown;
      release?: unknown;
    };
    if (body.ok !== true) return undefined;
    return {
      model: typeof body.model === "string" ? body.model : "?",
      release: typeof body.release === "string" ? body.release : "?",
    };
  } catch {
    return undefined;
  }
}

export interface EnsuredBridge {
  bridge: Bridge;
  owned: boolean;
}

export async function ensureBridge(options: {
  port: number;
  cacheDir: string;
  log?: (line: string) => void;
}): Promise<EnsuredBridge> {
  const log = options.log ?? ((): void => {});
  const existing = await bridgeHealth(options.port);
  if (existing) {
    log(
      `port ${options.port} already serves a bridge (${existing.release}); using it`,
    );
    return {
      owned: false,
      bridge: {
        info: {
          port: options.port,
          url: `http://127.0.0.1:${options.port}`,
          model: existing.model,
          release: existing.release,
        },
        close: async () => {},
      },
    };
  }
  const bridge = await startBridge({
    port: options.port,
    cacheDir: options.cacheDir,
    log,
  });
  return { bridge, owned: true };
}

function simDecks(): { name: string; lines: string[] }[] {
  const lists = SELECTABLE_DECK_IDS.flatMap((id) => {
    const manifest = deckManifests[id];
    return manifest ? [{ id, manifest }] : [];
  });
  const names = simDeckNames(lists.map(({ id }) => id));
  return lists.map(({ id, manifest }) => ({
    name: names.get(id)!,
    lines: [
      `1x${manifest.leader}`,
      ...Object.entries(manifest.cards).map(
        ([card, copies]) => `${copies}x${card}`,
      ),
    ],
  }));
}

const SHELF_TAG: Record<ReturnType<typeof deckShelf>, string> = {
  starter: "Starter",
  official: "Feature",
  tournament: "Event",
};
const COLOUR_TAG: Record<string, string> = {
  Red: "R",
  Green: "G",
  Blue: "B",
  Purple: "P",
  Black: "Bk",
  Yellow: "Y",
};

// OPTCGSim's deck screen wraps file names longer than ~26 characters onto the next row.
export function simDeckNames(ids: readonly string[]): Map<string, string> {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();
  for (const id of ids) {
    const match = /^\(([^)]+)\) (.+?) - /.exec(id);
    const leaderName = match?.[2] ?? id;
    const short = leaderName.includes("&")
      ? leaderName
      : (leaderName
          .split(/[ ."]+/)
          .filter(Boolean)
          .pop() ?? leaderName);
    const colours = (match?.[1] ?? "")
      .split("/")
      .map((colour) => COLOUR_TAG[colour] ?? colour)
      .join("-");
    const base = `${short} ${colours} ${SHELF_TAG[deckShelf(id)]}`.replace(
      /[^A-Za-z0-9 &'-]/g,
      "-",
    );
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    names.set(id, count === 1 ? base : `${base} ${count}`);
  }
  return names;
}
