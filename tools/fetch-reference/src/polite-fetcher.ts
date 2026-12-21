const MAX_ATTEMPTS = 6;
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;
const MAX_RETRY_AFTER_MS = 5 * 60_000;
// Includes 403 because Bandai's WAF returns 403 when rate-limiting.
const THROTTLED = new Set([403, 408, 425, 429, 500, 502, 503, 504]);

const sleep = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, Math.max(0, ms)));

const jitter = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 1000;

class PermanentError extends Error {}

export interface PoliteFetcherOptions {
  start?: number;
  max?: number;
  headers?: Record<string, string>;
}

export class PoliteFetcher {
  readonly max: number;
  private limit: number;
  private active = 0;
  private successesAtLimit = 0;
  private pausedUntil = 0;
  private readonly waiting: (() => void)[] = [];
  private readonly headers: Record<string, string>;

  constructor({ start = 4, max = 8, headers = {} }: PoliteFetcherOptions = {}) {
    this.limit = Math.min(start, max);
    this.max = max;
    this.headers = headers;
  }

  get concurrency(): number {
    return this.limit;
  }

  private async acquire(): Promise<void> {
    for (;;) {
      const pause = this.pausedUntil - Date.now();
      if (pause > 0) await sleep(pause);
      else if (this.active < this.limit) {
        this.active += 1;
        return;
      } else await new Promise<void>((wake) => this.waiting.push(wake));
    }
  }

  private release(): void {
    this.active -= 1;
    this.wake();
  }

  private wake(): void {
    const free = Math.max(1, this.limit - this.active);
    for (const wake of this.waiting.splice(0, free)) wake();
  }

  private succeeded(): void {
    this.successesAtLimit += 1;
    if (this.successesAtLimit >= this.limit * 2 && this.limit < this.max) {
      this.limit += 1;
      this.successesAtLimit = 0;
      this.wake();
    }
  }

  private pushedBack(pauseMs: number): void {
    this.limit = Math.max(1, Math.floor(this.limit / 2));
    this.successesAtLimit = 0;
    this.pausedUntil = Math.max(this.pausedUntil, Date.now() + pauseMs);
  }

  async get(
    url: string,
    expectedType: "text/html" | "image/",
  ): Promise<Uint8Array> {
    let lastError: Error = new Error(url);
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const backoff =
        Math.min(MAX_BACKOFF_MS, 1000 * 2 ** (attempt - 1)) + jitter();
      let pause = backoff;
      await this.acquire();
      try {
        const response = await fetch(url, {
          headers: this.headers,
          redirect: "follow",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (response.ok) {
          const type = response.headers.get("content-type") ?? "";
          if (!type.startsWith(expectedType)) {
            await response.body?.cancel();
            throw new PermanentError(`unexpected content type ${type || "?"}`);
          }
          const body = new Uint8Array(await response.arrayBuffer());
          this.succeeded();
          return body;
        }
        await response.body?.cancel();
        if (!THROTTLED.has(response.status)) {
          throw new PermanentError(`${response.status} ${response.statusText}`);
        }
        const retryAfter = retryAfterMs(response.headers.get("retry-after"));
        if (retryAfter !== null && retryAfter > MAX_RETRY_AFTER_MS) {
          throw new PermanentError(
            `${response.status}: the site asked to wait ${Math.round(retryAfter / 60_000)} minutes; try again later`,
          );
        }
        pause = Math.max(backoff, retryAfter ?? 0);
        lastError = new Error(`${response.status} ${response.statusText}`);
      } catch (error) {
        if (error instanceof PermanentError) throw error;
        lastError = error instanceof Error ? error : new Error(String(error));
      } finally {
        this.release();
      }
      this.pushedBack(pause);
      if (attempt < MAX_ATTEMPTS) await sleep(pause);
    }
    throw lastError;
  }

  async text(url: string): Promise<string> {
    return new TextDecoder().decode(await this.get(url, "text/html"));
  }
}

function retryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

export async function forEachConcurrently<T>(
  items: readonly T[],
  width: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, items.length) }, async () => {
      while (next < items.length) await worker(items[next++]!);
    }),
  );
}
