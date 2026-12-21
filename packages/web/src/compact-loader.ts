import {
  CompactBatcher,
  CompactGpu,
  CompactScorerAgent,
  loadCompact,
  type requestGpuDevice,
  type CompactAdapter,
  type CompactPack,
} from "@one-piece-sim/agents/scorer";

export function createCompactScorerAgent(
  pack: CompactPack,
  adapter: CompactAdapter | undefined,
  device: Awaited<ReturnType<typeof requestGpuDevice>> | undefined,
): CompactScorerAgent {
  if (adapter) {
    console.info(`Learned model: the ${adapter.deck.id} deck adapter`);
  }
  const model = loadCompact(pack, adapter);
  return new CompactScorerAgent(
    device ? new CompactBatcher(model, new CompactGpu(device, model)) : model,
  );
}
