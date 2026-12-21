/**
 * The learned model at OPlayTCG's table: `pnpm oplaytcg:play`.
 *
 *   pnpm oplaytcg:login [--har file]    sign in once; the profile keeps it
 *   pnpm oplaytcg:play [options]        play OPlayTCG's AI, or assist a person
 *
 *   --levels normal,hard,expert   the AI's difficulties to play (default all)
 *   --rounds R                    full rounds across every selected deck at every
 *                                 level (interleaved round -> deck -> level)
 *   --games N                     games per level when --rounds is omitted (default 2)
 *   --decks id,id|adapters        our lists: catalog deck ids, or every deck
 *                                 the model release has an adapter for (default);
 *                                 with --mirror, `--decks adapters` restricts to
 *                                 AI decks whose Leader has a trained adapter
 *   --cpu-decks id,id|all         OPlayTCG's AI decks (default all)
 *   --mirror                      play each AI deck's own list against it, so
 *                                 the result is the pilots' and not the decks'
 *   --turn-order first|second|balance|policy
 *                                 how to answer won coin tosses (default `balance`
 *                                 in --mirror, `first` otherwise). `policy` takes
 *                                 the Leader's measured seat (`turnOrderChoice`)
 *   --assist                      a person plays; the model's pick is shown
 *   --out dir                     where games are written (analysis/oplaytcg)
 *   --model path [--adapters dir] a pinned pack instead of the newest release
 *   --offline                     the cached release, no network
 *   --profile dir                 the browser profile (one per OPlayTCG account)
 *
 * Every game is written to `<out>/<run>/<n>-<level>-<deck>.jsonl` (its ticket,
 * frames and decisions) and summarised incrementally in `<out>/<run>/results.jsonl`
 * and `<out>/<run>/summary.json`.
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cards as cardDb } from "@one-piece-sim/cards";
import { deckManifests } from "@one-piece-sim/decks";
import { adapterFor } from "@one-piece-sim/agents/scorer";
import { turnOrderChoice } from "@one-piece-sim/agents/local";
import { Decider } from "../table-bridge/decide.js";
import { resolveModel } from "../table-bridge/model-source.js";
import { appSupportDir, modelCacheDir } from "../table-bridge/paths.js";
import { unknownCards } from "../table-bridge/position.js";
import {
  cpuDeckList,
  cpuDecks,
  ensureDeck,
  importHarSession,
  matchUrl,
  openBrowser,
  ORIGIN,
  signedIn,
  visit,
  type OplayBrowser,
} from "./page.js";
import { OplaySession, type MatchResult } from "./session.js";

const args = process.argv.slice(2);
const command = args[0] === "login" ? "login" : "play";
const flag = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const has = (name: string): boolean => args.includes(`--${name}`);

const profileDir = flag("profile") ?? join(appSupportDir(), "oplaytcg-profile");
const assist = has("assist");
const log = (line: string): void => {
  console.log(line);
};

/** No state for this long while a game is on is a game that stopped moving. */
const STALL_MS = 120_000;

if (command === "login") {
  const browser = await openBrowser({
    profileDir,
    headless: false,
    fast: false,
  });
  const har = flag("har");
  if (har) await importHarSession(browser.context, har);
  await browser.page.goto(`${ORIGIN}/play`);
  log("Sign in to OPlayTCG in the window; it closes once you are signed in.");
  while (!(await signedIn(browser.page).catch(() => false))) {
    await browser.page.waitForTimeout(3000);
  }
  log(`signed in; the profile is ${profileDir}`);
  await browser.close();
  process.exit(0);
}

const model = await resolveModel({
  ...(flag("model") ? { modelPath: flag("model")! } : {}),
  ...(flag("adapters") ? { adapterDir: flag("adapters")! } : {}),
  cacheDir: modelCacheDir(),
  offline: has("offline"),
  fallbackPath: join(process.cwd(), "packages/web/src/scorer-model.json"),
  log: (line) => {
    log(`model: ${line}`);
  },
});
const decider = new Decider(model);
const activateIndex = new Map<string, number>();
log(
  `model ${decider.source} (${decider.release}), ${model.adapters.length} deck adapters`,
);

interface OurDeck {
  id: string;
  name?: string;
  leader: string;
  cards: Record<string, number>;
  adapted?: boolean;
}

function ourDecks(): OurDeck[] {
  const wanted = flag("decks") ?? "adapters";
  if (wanted === "adapters") {
    return model.adapters.map((adapter) => ({
      ...adapter.deck,
      adapted: true,
    }));
  }
  return wanted.split(",").map((id) => {
    const manifest = deckManifests[id];
    if (!manifest) throw new Error(`no catalog deck ${id}`);
    const deck = { id, leader: manifest.leader, cards: manifest.cards };
    return {
      ...deck,
      adapted: Boolean(adapterFor(model.adapters, deck)),
    };
  });
}

const browser = await openBrowser({
  profileDir,
  // Always a window: Cloudflare, in front of the site, refuses a headless one.
  headless: false,
  fast: !assist,
});
if (!(await signedIn(browser.page))) {
  log("not signed in: run `pnpm oplaytcg:login` first");
  await browser.close();
  process.exit(1);
}

if (assist) {
  await runAssist(browser);
} else {
  await runGames(browser);
}
await browser.close();

interface ResultRow extends MatchResult {
  level: string;
  ours: string;
  theirs: string;
  leader: string;
  adapted: boolean;
}

function wilson95(wins: number, n: number): [number, number] | null {
  if (n === 0) return null;
  const z = 1.959963984540054;
  const p = wins / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  const round = (x: number) => Math.round(x * 1000) / 1000;
  return [round(Math.max(0, center - half)), round(Math.min(1, center + half))];
}

function summarizeGroup(rows: readonly ResultRow[]) {
  const decided = rows.filter((r) => r.winner !== null);
  const won = decided.filter((r) => r.winner === r.seat).length;
  const firstRows = decided.filter((r) => r.wentFirst === true);
  const secondRows = decided.filter((r) => r.wentFirst === false);
  const firstWon = firstRows.filter((r) => r.winner === r.seat).length;
  const secondWon = secondRows.filter((r) => r.winner === r.seat).length;
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const winRate = decided.length > 0 ? round(won / decided.length) : null;
  const firstRate =
    firstRows.length > 0 ? round(firstWon / firstRows.length) : null;
  const secondRate =
    secondRows.length > 0 ? round(secondWon / secondRows.length) : null;
  const balancedWinRate =
    firstRate !== null && secondRate !== null
      ? round(0.5 * (firstRate + secondRate))
      : winRate;

  const dealCosts = rows.flatMap((r) =>
    (r.initialHand ?? r.openingHand ?? [])
      .map((code) => cardDb.get(code)?.cost)
      .filter((c): c is number => typeof c === "number"),
  );
  const cheapCards = dealCosts.filter((c) => c <= 3).length;

  return {
    games: rows.length,
    decided: decided.length,
    won,
    winRate,
    wilson95: wilson95(won, decided.length),
    balancedWinRate,
    first: {
      games: firstRows.length,
      won: firstWon,
      winRate: firstRate,
    },
    second: {
      games: secondRows.length,
      won: secondWon,
      winRate: secondRate,
    },
    avgTurns:
      decided.length > 0
        ? round(decided.reduce((sum, r) => sum + r.turns, 0) / decided.length)
        : null,
    decisions: rows.reduce((sum, r) => sum + r.decisions, 0),
    evaluated: rows.reduce((sum, r) => sum + (r.evaluated ?? 0), 0),
    guesses: rows.reduce((sum, r) => sum + (r.guesses ?? 0), 0),
    fallbacks: rows.reduce((sum, r) => sum + r.fallbacks, 0),
    rejects: rows.reduce((sum, r) => sum + r.rejects, 0),
    deal: {
      cards: dealCosts.length,
      avgCost:
        dealCosts.length > 0
          ? round(dealCosts.reduce((sum, c) => sum + c, 0) / dealCosts.length)
          : null,
      cheapShare:
        dealCosts.length > 0 ? round(cheapCards / dealCosts.length) : null,
    },
  };
}

function buildSummary(
  levels: readonly string[],
  results: readonly ResultRow[],
) {
  const byLevel = levels.map((level) => ({
    level,
    ...summarizeGroup(results.filter((r) => r.level === level)),
    adaptedOnly: summarizeGroup(
      results.filter((r) => r.level === level && r.adapted),
    ),
    baseOnly: summarizeGroup(
      results.filter((r) => r.level === level && !r.adapted),
    ),
  }));
  const deckIds = [...new Set(results.map((r) => r.ours))];
  const byDeck = deckIds.map((deckId) => {
    const deckRows = results.filter((r) => r.ours === deckId);
    const sample = deckRows[0]!;
    return {
      deck: deckId,
      leader: sample.leader,
      adapted: sample.adapted,
      overall: summarizeGroup(deckRows),
      levels: Object.fromEntries(
        levels.map((lvl) => [
          lvl,
          summarizeGroup(deckRows.filter((r) => r.level === lvl)),
        ]),
      ),
    };
  });
  return {
    model: {
      source: decider.source,
      release: decider.release,
      adapters: model.adapters.length,
    },
    overall: summarizeGroup(results),
    byLevel,
    byDeck,
  };
}

async function runGames(browser: OplayBrowser): Promise<void> {
  const levels = (flag("levels") ?? "normal,hard,expert").split(",");
  const roundsFlag = flag("rounds");
  const gamesPerLevel = Number(flag("games") ?? "2");
  const available = await cpuDecks(browser.page);
  const wantedCpu = flag("cpu-decks") ?? "all";
  const cpu =
    wantedCpu === "all"
      ? available
      : available.filter((deck) => wantedCpu.split(",").includes(deck.id));
  const mirror = has("mirror");
  const onlyAdaptedMirrors = mirror && flag("decks") === "adapters";
  const turnOrderMode = flag("turn-order") ?? (mirror ? "balance" : "first");

  const ours = (
    mirror ? await mirrorDecks(browser, cpu, onlyAdaptedMirrors) : ourDecks()
  ).filter((deck) => {
    const missing = unknownCards([deck.leader, ...Object.keys(deck.cards)]);
    if (missing.length > 0) log(`skipping ${deck.id}: ${missing.join(", ")}`);
    return missing.length === 0;
  });
  if (ours.length === 0 || cpu.length === 0) {
    throw new Error("no deck pairing to play");
  }

  const run = new Date().toISOString().replace(/[:.]/g, "-");
  const out = join(flag("out") ?? "analysis/oplaytcg", run);
  mkdirSync(out, { recursive: true });

  // Build an interleaved schedule so all levels advance in lockstep over the
  // exact same deck sequence and `summary.json` is comparable at any prefix.
  const schedule: { level: string; deckSlot: number }[] = [];
  if (roundsFlag !== undefined) {
    const rounds = Number(roundsFlag);
    for (let r = 0; r < rounds; r++) {
      for (let d = 0; d < ours.length; d++) {
        for (const level of levels) {
          schedule.push({ level, deckSlot: d });
        }
      }
    }
  } else {
    for (let g = 0; g < gamesPerLevel; g++) {
      const deckSlot = g % ours.length;
      for (const level of levels) {
        schedule.push({ level, deckSlot });
      }
    }
  }

  log(
    `${schedule.length} games (${levels.join(", ")}; turn-order=${turnOrderMode}), written to ${out}`,
  );
  const unsupported = new Set<string>();
  const results: ResultRow[] = [];
  const turnCounts = new Map<string, { first: number; second: number }>();

  let index = 0;
  for (let s = 0; s < schedule.length; s++) {
    const { level, deckSlot } = schedule[s]!;
    const playable = cpu.filter((deck) => !unsupported.has(deck.id));
    if (playable.length === 0) {
      throw new Error("every CPU deck has cards the engine lacks");
    }
    const mine = ours[deckSlot % ours.length]!;
    const others = playable.filter((deck) => deck.leader !== mine.leader);
    const pool = others.length > 0 ? others : playable;
    const theirs = mirror
      ? playable.find((deck) => deck.id === mine.id)
      : pool[deckSlot % pool.length];
    if (!theirs) continue;

    index++;
    const deckId = await ensureDeck(
      browser.page,
      profileDir,
      `oo ${mine.leader}`,
      deckLines(mine),
    );
    const cellKey = `${level}:${mine.id}:${theirs.id}`;
    const cell = turnCounts.get(cellKey) ?? { first: 0, second: 0 };
    const chooseGoFirst = (): boolean => {
      if (turnOrderMode === "second") return false;
      if (turnOrderMode === "balance") return cell.first <= cell.second;
      if (turnOrderMode === "policy")
        return turnOrderChoice(mine.leader) === "first";
      return true;
    };

    log(
      `game ${index}/${schedule.length}: ${level}, our ${mine.id}${mine.adapted ? " [adapter]" : " [base]"} vs their ${theirs.name} (${theirs.id})`,
    );
    const file = join(
      out,
      `${String(index).padStart(3, "0")}-${level}-${theirs.id}.jsonl`,
    );
    let result = await playOne(
      browser,
      file,
      matchUrl({ deckId, cpuDeck: theirs.id, level }),
      chooseGoFirst,
    );
    for (
      let wait = 0;
      wait < 10 && result.reason.startsWith("rejected:");
      wait++
    ) {
      log(`  ${result.reason}; trying again in a minute`);
      await browser.page.waitForTimeout(60_000);
      result = await playOne(
        browser,
        file,
        matchUrl({ deckId, cpuDeck: theirs.id, level }),
        chooseGoFirst,
      );
    }
    if (result.unknown) {
      unsupported.add(theirs.id);
      log(
        `  their ${theirs.id} has cards the engine lacks (${result.unknown.join(", ")}); not counted, skipped from now on`,
      );
      continue;
    }

    if (result.wentFirst === true) cell.first++;
    else if (result.wentFirst === false) cell.second++;
    turnCounts.set(cellKey, cell);

    const row: ResultRow = {
      ...result,
      level,
      ours: mine.id,
      theirs: theirs.id,
      leader: mine.leader,
      adapted: Boolean(mine.adapted),
    };
    results.push(row);
    appendFileSync(join(out, "results.jsonl"), `${JSON.stringify(row)}\n`);
    writeFileSync(
      join(out, "summary.json"),
      `${JSON.stringify(buildSummary(levels, results), null, 2)}\n`,
    );

    const outcome =
      result.winner === null
        ? `no result (${result.reason})`
        : result.winner === result.seat
          ? "won"
          : "lost";
    const orderTag =
      result.wentFirst === undefined
        ? ""
        : result.wentFirst
          ? " (1st)"
          : " (2nd)";
    log(
      `  ${outcome}${orderTag} in ${result.turns} turns; ${result.decisions} decisions (${result.evaluated ?? 0} val, ${result.guesses ?? 0} guess), ${result.fallbacks} fallbacks, ${result.rejects} refused`,
    );
  }

  const finalSummary = buildSummary(levels, results);
  writeFileSync(
    join(out, "summary.json"),
    `${JSON.stringify(finalSummary, null, 2)}\n`,
  );
  log(
    "\nlevel     games  decided  won   rate  balRate  1st(W/G)  2nd(W/G)  refused  fallbacks",
  );
  for (const row of finalSummary.byLevel) {
    const rate =
      row.winRate === null ? "   -" : `${(row.winRate * 100).toFixed(1)}%`;
    const bal =
      row.balancedWinRate === null
        ? "      -"
        : `${(row.balancedWinRate * 100).toFixed(1)}%`;
    const fStr = `${row.first.won}/${row.first.games}`;
    const sStr = `${row.second.won}/${row.second.games}`;
    log(
      `${row.level.padEnd(9)} ${String(row.games).padStart(5)} ${String(row.decided).padStart(8)} ${String(row.won).padStart(4)} ${rate.padStart(6)} ${bal.padStart(8)} ${fStr.padStart(9)} ${sStr.padStart(9)} ${String(row.rejects).padStart(8)} ${String(row.fallbacks).padStart(10)}`,
    );
  }
}

async function mirrorDecks(
  browser: OplayBrowser,
  cpu: readonly { id: string; name: string }[],
  onlyAdapted: boolean,
): Promise<OurDeck[]> {
  const fallback =
    model.adapters[0]?.deck ??
    Object.entries(deckManifests).map(([id, m]) => ({
      id,
      leader: m.leader,
      cards: m.cards,
    }))[0];
  if (!fallback) throw new Error("no deck of ours to open the CPU setup with");
  const anyDeck = await ensureDeck(
    browser.page,
    profileDir,
    `oo ${fallback.leader}`,
    deckLines(fallback),
  );
  const decks: OurDeck[] = [];
  for (const entry of cpu) {
    const list = await cpuDeckList(browser.page, anyDeck, entry.id);
    const cards: Record<string, number> = {};
    for (const card of list.deck) cards[card] = (cards[card] ?? 0) + 1;
    const adapter = adapterFor(model.adapters, { leader: list.leader, cards });
    if (onlyAdapted && !adapter) continue;
    const deck: OurDeck = {
      id: entry.id,
      name: entry.name,
      leader: list.leader,
      cards,
      adapted: Boolean(adapter),
    };
    const missing = unknownCards([deck.leader, ...list.deck]);
    if (missing.length > 0) {
      log(
        `mirror ${entry.name} (${entry.id}): not playable, ${missing.join(", ")}`,
      );
      continue;
    }
    log(
      `mirror ${entry.name} (${entry.id}): ${adapter ? `adapter ${adapter.deck.id}` : "base model, no adapter for this Leader"}`,
    );
    decks.push(deck);
  }
  return decks;
}

function deckLines(deck: {
  leader: string;
  cards: Record<string, number>;
}): string[] {
  return [
    `1x${deck.leader}`,
    ...Object.entries(deck.cards).map(([card, copies]) => `${copies}x${card}`),
  ];
}

async function playOne(
  browser: OplayBrowser,
  file: string,
  url: string,
  chooseGoFirst: () => boolean,
): Promise<MatchResult> {
  const session = new OplaySession({
    decider,
    mode: "auto",
    activateIndex,
    chooseGoFirst,
    send: (frame) => browser.send(frame),
    unknownCards,
    onLog: (entry) => {
      appendFileSync(file, `${JSON.stringify(entry)}\n`);
    },
    log: (line) => {
      log(`  ${line}`);
    },
  });
  browser.listen((direction, data) => {
    if (direction === "out") session.sent(data);
    if (direction === "in") session.received(data);
  });
  await visit(browser.page, url);
  let lastSeq = -1;
  let lastMove = Date.now();
  let conceded = false;
  for (;;) {
    const result = await Promise.race([
      session.done,
      new Promise<undefined>((resolve) => setTimeout(resolve, 5000)),
    ]);
    if (result) return result;
    if (session.seq !== lastSeq) {
      lastSeq = session.seq;
      lastMove = Date.now();
      continue;
    }
    if (Date.now() - lastMove < STALL_MS) continue;
    if (!conceded) {
      conceded = true;
      lastMove = Date.now();
      await session.concede("the game stopped moving").catch(() => {});
      continue;
    }
    return {
      matchId: session.matchId,
      seat: 0,
      winner: null,
      reason: "stalled",
      turns: 0,
      decisions: 0,
      fallbacks: 0,
      rejects: 0,
    };
  }
}

async function runAssist(browser: OplayBrowser): Promise<void> {
  const page = browser.page;
  const show = async (line: string): Promise<void> => {
    await page
      .evaluate((text) => {
        let banner = document.getElementById("open-optcg-assist");
        if (!banner) {
          banner = document.createElement("div");
          banner.id = "open-optcg-assist";
          banner.style.cssText =
            "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
            "background:#111827;color:#f9fafb;font:600 14px system-ui;padding:8px 14px;" +
            "border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.3);pointer-events:none";
          document.body.appendChild(banner);
        }
        banner.textContent = `open-optcg: ${text}`;
      }, line)
      .catch(() => {});
  };
  let session: OplaySession | undefined;
  browser.listen((direction, data) => {
    if (direction === "open") {
      session = new OplaySession({
        decider,
        mode: "assist",
        send: () => {},
        unknownCards,
        onSuggestion: (line) => {
          void show(line);
        },
      });
      return;
    }
    if (direction === "out") session?.sent(data);
    if (direction === "in") session?.received(data);
  });
  await page.goto(`${ORIGIN}/play`);
  log("Assisting: start a game in the window; close it to stop.");
  await new Promise<void>((resolve) => {
    browser.context.on("close", () => {
      resolve();
    });
  });
}
