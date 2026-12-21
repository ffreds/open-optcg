// Do not WeakMap-cache offers by GameState identity: legacy tests mutate GameState fields in place, making identity caches return stale offers.
export { blockActions } from "./block.js";
export { counterActions } from "./counter.js";
export { mainActions } from "./main/index.js";
export { mulliganActions } from "./mulligan.js";
export { pendingEffectActions } from "./pending-effect.js";
export { triggerActions } from "./trigger.js";
