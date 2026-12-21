import {
  adapterFor,
  CompactScorerAgent,
  loadCompact,
  type CompactAdapter,
  type CompactPack,
} from "@one-piece-sim/agents/scorer";
import type { Agent } from "@one-piece-sim/protocol";

export type { CompactAdapter, CompactPack };

export interface LearnedModel {
  readonly source: string;
  agentFor(deck: { leader: string; cards: Record<string, number> }): Agent;
}

type Source<T> = T | string | URL;

export async function loadModel(
  pack: Source<CompactPack>,
  options: { adapters?: readonly Source<CompactAdapter>[] } = {},
): Promise<LearnedModel> {
  const base = await read(pack);
  const adapters = await Promise.all((options.adapters ?? []).map(read));
  const models = new Map<CompactAdapter | undefined, CompactScorerAgent>();
  const modelFor = (adapter: CompactAdapter | undefined) => {
    let model = models.get(adapter);
    if (!model) {
      model = new CompactScorerAgent(loadCompact(base, adapter));
      models.set(adapter, model);
    }
    return model;
  };
  modelFor(undefined);
  return {
    source: base.source,
    agentFor(deck) {
      return modelFor(adapterFor(adapters, deck)).withDeck(deck.cards);
    },
  };
}

export async function fetchLatestModel(
  repository = "daavoo/open-optcg",
): Promise<LearnedModel & { readonly release: string }> {
  const releases = await read<
    {
      tag_name: string;
      draft: boolean;
      assets: { name: string; browser_download_url: string }[];
    }[]
  >(`https://api.github.com/repos/${repository}/releases?per_page=100`);
  const release = releases.find(
    (candidate) => !candidate.draft && candidate.tag_name.startsWith("model-"),
  );
  if (!release) throw new Error(`MODEL_NOT_FOUND: no model-* release`);
  const pack = release.assets.find(
    (asset) => asset.name === "scorer-model.json",
  );
  if (!pack) throw new Error(`MODEL_NOT_FOUND: ${release.tag_name}`);
  const adapters = release.assets
    .filter((asset) => /^scorer-adapter-.+\.json$/.test(asset.name))
    .map((asset) => asset.browser_download_url);
  const model = await loadModel(pack.browser_download_url, { adapters });
  return { ...model, release: release.tag_name };
}

async function read<T>(source: Source<T>): Promise<T> {
  if (typeof source !== "string" && !(source instanceof URL)) return source;
  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`MODEL_FETCH_FAILED: ${response.status} ${String(source)}`);
  }
  return (await response.json()) as T;
}
