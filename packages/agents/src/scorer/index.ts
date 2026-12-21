export {
  adapterFor,
  isCompactPack,
  loadCompact,
  type CompactAdapter,
  type CompactPack,
} from "./pack.js";
export { CompactScorerAgent } from "./compact-agent.js";
export { CompactBatcher } from "./compact-batch.js";
export { CompactGpu } from "./compact-gpu.js";
export { CompactModel } from "./compact-model.js";
export { compactDecision, type CompactDecision } from "./compact.js";

export { requestGpuDevice } from "./gpu.js";
export {
  isDebuffForADecidedBattle,
  isDoomedAttack,
  isLethalCounterPass,
  isNoOpActivation,
  isSpentLeaderOverride,
  isWastedCounter,
  prunedActions,
} from "./dominance.js";
