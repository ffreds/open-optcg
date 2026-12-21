declare const __LEARNED_MODEL__: { url: string; version: string } | null;

const CACHE_NAME = "open-optcg-learned-model";

let loading: Promise<string | null> | null = null;

export function learnedModelIsFetched(): boolean {
  return __LEARNED_MODEL__ !== null;
}

export function learnedModelText(): Promise<string | null> {
  loading ??= load();
  return loading;
}

async function load(): Promise<string | null> {
  const model = __LEARNED_MODEL__;
  if (!model) return null;
  const url = new URL(model.url, location.href);
  url.searchParams.set("v", model.version);
  const cache = await openCache();
  try {
    const kept = await cache?.match(url);
    if (kept) return await kept.text();
    const response = await fetch(url);
    if (!response.ok) return null;
    const text = await response.clone().text();
    if (cache) {
      await cache.put(url, response).catch(() => undefined);
      await dropOlderVersions(cache, url);
    }
    return text;
  } catch {
    return null;
  }
}

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function dropOlderVersions(cache: Cache, current: URL): Promise<void> {
  try {
    for (const request of await cache.keys()) {
      if (request.url !== current.href) await cache.delete(request);
    }
  } catch {
    // Old cache entries cost space, not correctness.
  }
}

export function sendLearnedModel(worker: Worker): void {
  if (!learnedModelIsFetched()) return;
  void learnedModelText().then((text) => {
    worker.postMessage({ learnedModel: text });
  });
}
