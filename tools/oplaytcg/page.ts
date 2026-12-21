/**
 * OPlayTCG's web client, driven from Playwright: the signed-in browser that
 * fetches each match's signed ticket and holds its socket, with the socket
 * tapped so an `OplaySession` reads every frame and sends its intents.
 *
 * The match runs on OPlayTCG's server either way. The page is kept because
 * the ticket is issued to the signed-in page, and because in assist mode a
 * person is playing in it.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "@playwright/test";

export const ORIGIN = "https://oplaytcg.com";

/**
 * Wraps `WebSocket` before the client loads, so the match socket it opens is
 * one whose frames reach `__ooFrame` and which `__ooSend` can write to. Its
 * settings are preset for a bot: the AI moves at once and animations are the
 * shortest the client has, so a game is not paced for a person watching.
 */
const PAGE_HOOK = `(() => {
  try {
    const key = "opcg-sim-settings";
    const settings = JSON.parse(localStorage.getItem(key) || "{}");
    if (window.__ooFast) {
      localStorage.setItem(key, JSON.stringify({ ...settings, v: 2, cpuSpeed: "instant", animationTier: "competitive", confirmMode: "fast" }));
    }
  } catch {}
  const Native = window.WebSocket;
  class Tapped extends Native {
    constructor(url, protocols) {
      super(url, protocols);
      if (String(url).includes("coliseum.oplaytcg.com/cpu")) {
        window.__ooSocket = this;
        window.__ooFrame("open", String(url).split("?")[0]);
        this.addEventListener("message", (event) => {
          if (typeof event.data === "string") window.__ooFrame("in", event.data);
        });
        this.addEventListener("close", () => window.__ooFrame("close", ""));
      }
    }
    send(data) {
      if (this === window.__ooSocket && typeof data === "string") window.__ooFrame("out", data);
      return super.send(data);
    }
  }
  window.WebSocket = Tapped;
  window.__ooSend = (frame) => {
    const socket = window.__ooSocket;
    if (!socket || socket.readyState !== 1) return false;
    socket.send(frame);
    return true;
  };
})();`;

export type FrameListener = (
  direction: "open" | "in" | "out" | "close",
  data: string,
) => void;

export interface OplayBrowser {
  context: BrowserContext;
  page: Page;
  /** Replaces the listener the tapped socket reports to. */
  listen(listener: FrameListener): void;
  send(frame: string): Promise<void>;
  close(): Promise<void>;
}

export async function openBrowser(options: {
  profileDir: string;
  headless: boolean;
  /** Preset the client's AI speed and animations for unattended games. */
  fast: boolean;
}): Promise<OplayBrowser> {
  mkdirSync(options.profileDir, { recursive: true });
  const context = await chromium.launchPersistentContext(options.profileDir, {
    headless: options.headless,
    viewport: { width: 1440, height: 900 },
  });
  let listener: FrameListener = () => {};
  await context.exposeBinding(
    "__ooFrame",
    (_source, direction: string, data: string) => {
      listener(direction as Parameters<FrameListener>[0], data);
    },
  );
  await context.addInitScript(
    `window.__ooFast = ${options.fast ? "true" : "false"};\n${PAGE_HOOK}`,
  );
  const page = context.pages()[0] ?? (await context.newPage());
  // The game page asks before it is left mid-game; leaving is what the
  // runner means to do.
  page.on("dialog", (dialog) => {
    void dialog.accept();
  });
  return {
    context,
    page,
    listen(next) {
      listener = next;
    },
    async send(frame) {
      const sent = await page.evaluate(
        (value) =>
          (window as unknown as { __ooSend: (f: string) => boolean }).__ooSend(
            value,
          ),
        frame,
      );
      if (!sent) throw new Error("the match socket is not open");
    },
    close: () => context.close(),
  };
}

/**
 * Whether the profile is signed in to OPlayTCG. The page is loaded first:
 * the site sits behind Cloudflare, which answers a request from a page that
 * has not passed its check with a 403.
 */
export async function signedIn(page: Page): Promise<boolean> {
  if (!page.url().startsWith(ORIGIN)) {
    await page.goto(`${ORIGIN}/play`, { waitUntil: "load" });
  }
  const session = await page.evaluate(async () => {
    const response = await fetch("/api/auth/get-session");
    return response.ok ? ((await response.json()) as unknown) : null;
  });
  return Boolean(
    session && typeof session === "object" && "session" in session,
  );
}

export interface CpuDeck {
  id: string;
  leader: string;
  name: string;
}

/** The decks OPlayTCG's AI plays, as its CPU setup page lists them. */
export async function cpuDecks(page: Page): Promise<CpuDeck[]> {
  const html = await page.evaluate(async (origin) => {
    const response = await fetch(`${origin}/play?cpu=1&level=normal`);
    return response.text();
  }, ORIGIN);
  // The list sits in the page's serialized props, escaped once per level of
  // embedding; unescaping the quotes is enough to read it as JSON.
  const flat = html.replace(/\\+"/g, '"');
  const match = /"cpuDecks":(\[[^\]]*\])/.exec(flat);
  if (!match) throw new Error("the CPU setup page lists no decks");
  return JSON.parse(match[1]!) as CpuDeck[];
}

/**
 * Goes to `url`, once more if the first navigation is aborted: leaving a
 * finished game's page can cancel the next navigation while it unloads.
 */
export async function visit(page: Page, url: string): Promise<void> {
  try {
    await page.goto(url);
  } catch (error) {
    if (!String(error).includes("ERR_ABORTED")) throw error;
    await page.waitForTimeout(1500);
    await page.goto(url);
  }
}

/**
 * The list OPlayTCG's AI plays for `cpuDeck`, read from the signed ticket its
 * match page carries: the page has to name a deck of ours to issue one, and
 * fetching it does not start a match (the socket opens only in the page).
 */
export async function cpuDeckList(
  page: Page,
  ourDeckId: string,
  cpuDeck: string,
): Promise<{ leader: string; deck: string[] }> {
  const html = await page.evaluate(
    async (url) => (await fetch(url)).text(),
    matchUrl({ deckId: ourDeckId, cpuDeck, level: "normal" }),
  );
  const flat = html.replace(/\\+"/g, '"');
  const match =
    /"cpuDeckId":"([^"]+)","leader":"([^"]+)","deck":(\[[^\]]*\])/.exec(flat);
  if (match?.[1] !== cpuDeck) {
    throw new Error(`the match page for ${cpuDeck} carries no deck list`);
  }
  return { leader: match[2]!, deck: JSON.parse(match[3]!) as string[] };
}

export function matchUrl(options: {
  deckId: string;
  cpuDeck: string;
  level: string;
}): string {
  const query = new URLSearchParams({
    cpu: "1",
    deck: options.deckId,
    cpudeck: options.cpuDeck,
    level: options.level,
    clock: "off",
  });
  return `${ORIGIN}/play?${query.toString()}`;
}

/**
 * The OPlayTCG deck id holding `lines` (`4xOP12-071`, Leader first), saving
 * the list to the account through the deck builder's import the first time.
 *
 * Kept in `decks.json` in the profile by list, so a deck is imported once per
 * account. The deck builder is driven through its Spanish locale, whose
 * labels this matches; the account's own language setting is not touched.
 */
export async function ensureDeck(
  page: Page,
  profileDir: string,
  name: string,
  lines: readonly string[],
): Promise<string> {
  const cachePath = join(profileDir, "decks.json");
  const cache: Record<string, string> = existsSync(cachePath)
    ? (JSON.parse(readFileSync(cachePath, "utf8")) as Record<string, string>)
    : {};
  const key = lines.join(",");
  const cached = cache[key];
  if (cached) return cached;
  await visit(page, `${ORIGIN}/es/deck-builder`);
  await page
    .getByRole("button", { name: /^(Rechazar|Reject)$/i })
    .click({ timeout: 3000 })
    .catch(() => {});
  await page
    .getByText(/Importar\s*\/\s*Exportar|Import\s*\/\s*Export/i)
    .click();
  await page.locator("textarea").last().fill(lines.join("\n"));
  await page.getByText(/^(Cargar mazo|Load deck)$/i).click();
  const title = page.locator(
    'input[placeholder="Mazo sin título"], input[placeholder="Untitled deck"]',
  );
  await title.fill(
    name
      .replace(/[^A-Za-z0-9 ]/g, " ")
      .slice(0, 40)
      .trim(),
  );
  await title.press("Tab");
  await page.getByText(/^(Guardar mazo|Save deck)$/i).click();
  await page.waitForURL(/[?&]deck=\d+/, { timeout: 15000 });
  const id = new URL(page.url()).searchParams.get("deck");
  if (!id) throw new Error(`saving ${name} gave no deck id`);
  cache[key] = id;
  writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
  return id;
}

/**
 * Signs the profile in with the session a browser HAR export carries: its
 * `better-auth` cookies, given the expiry the session itself reports, since a
 * HAR records them as session cookies that would not outlive the browser.
 *
 * For a person whose sign-in provider refuses an automated browser; the HAR
 * holds their session token, so it is read and never copied anywhere else.
 */
export async function importHarSession(
  context: BrowserContext,
  harPath: string,
): Promise<void> {
  const har = JSON.parse(readFileSync(harPath, "utf8")) as {
    log: {
      entries: {
        request: { url: string; cookies?: { name: string; value: string }[] };
        response: { content: { text?: string } };
      }[];
    };
  };
  const cookies = new Map<string, string>();
  let expires = Date.now() / 1000 + 24 * 3600;
  for (const entry of har.log.entries) {
    if (!entry.request.url.startsWith(`${ORIGIN}/`)) continue;
    for (const cookie of entry.request.cookies ?? []) {
      if (cookie.name.includes("better-auth")) {
        cookies.set(cookie.name, cookie.value);
      }
    }
    if (entry.request.url.includes("/api/auth/get-session")) {
      try {
        const body = JSON.parse(entry.response.content.text ?? "") as {
          session?: { expiresAt?: string };
        };
        if (body.session?.expiresAt) {
          expires = Date.parse(body.session.expiresAt) / 1000;
        }
      } catch {
        // A response the HAR did not keep leaves the one-day default.
      }
    }
  }
  if (cookies.size === 0) {
    throw new Error(`${harPath} carries no OPlayTCG session cookie`);
  }
  await context.addCookies(
    [...cookies].map(([name, value]) => ({
      name,
      value,
      domain: "oplaytcg.com",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax" as const,
      expires,
    })),
  );
}
