import {
  type CompactAdapter,
  type CompactPack,
} from "@one-piece-sim/agents/scorer";

declare const __SCORER_PACK__: CompactPack | null;
declare const __SCORER_ADAPTERS__: CompactAdapter[];
declare const __SCORER_PACK_BY_MESSAGE__: boolean;

export interface LearnedModel {
  pack: CompactPack;
  adapters: CompactAdapter[];
}

export interface LearnedModelMessage {
  learnedModel: string | null;
}

let settle: {
  resolve: (model: LearnedModel) => void;
  reject: (error: Error) => void;
} | null = null;
const arriving = new Promise<LearnedModel>((resolve, reject) => {
  settle = { resolve, reject };
});
// Suppress unhandled-rejection noise when a download fails on a page that never awaits learnedModel().
arriving.catch(() => undefined);

export function learnedModel(): Promise<LearnedModel> {
  if (__SCORER_PACK__) {
    return Promise.resolve({
      pack: __SCORER_PACK__,
      adapters: __SCORER_ADAPTERS__,
    });
  }
  if (!__SCORER_PACK_BY_MESSAGE__) {
    return Promise.reject(new Error("SCORER_PACK_MISSING"));
  }
  return arriving;
}

export function isLearnedModelMessage(
  data: unknown,
): data is LearnedModelMessage {
  return typeof data === "object" && data !== null && "learnedModel" in data;
}

export function receiveLearnedModel(message: LearnedModelMessage): void {
  const pending = settle;
  if (!pending) return;
  settle = null;
  if (message.learnedModel === null) {
    pending.reject(
      new Error("The learned model could not be downloaded; reload to retry."),
    );
    return;
  }
  pending.resolve(JSON.parse(message.learnedModel) as LearnedModel);
}
