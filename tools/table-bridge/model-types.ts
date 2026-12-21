import type { CompactAdapter, CompactPack } from "@one-piece-sim/agents/scorer";

export interface ModelLocation {
  pack: CompactPack;
  adapters: CompactAdapter[];
  release: string;
}
