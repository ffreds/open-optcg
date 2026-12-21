import { DeciderCore } from "./decide-core.js";
import { readModelFiles, type ModelLocation } from "./model-source.js";

export type { Decision } from "./decide-core.js";
export { simMove } from "./decide-core.js";

export class Decider extends DeciderCore {
  constructor(modelPath: string, adapterDir?: string);
  constructor(model: ModelLocation);
  constructor(first: string | ModelLocation, adapterDir?: string) {
    super(
      typeof first === "string"
        ? { ...readModelFiles(first, adapterDir), release: "local" }
        : first,
    );
  }
}
