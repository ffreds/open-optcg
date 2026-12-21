import type { CompactDecision } from "./compact.js";
import type { CompactGpu } from "./compact-gpu.js";
import type { CompactModel, CompactScore } from "./compact-model.js";

interface Pending {
  decision: CompactDecision;
  resolve(score: CompactScore): void;
  reject(error: unknown): void;
}

export class CompactBatcher {
  readonly model: CompactModel;
  #gpu: CompactGpu | null;
  #queue: Pending[] = [];
  #scheduled = false;

  constructor(model: CompactModel, gpu: CompactGpu | null) {
    this.model = model;
    this.#gpu = gpu;
  }

  get onGpu(): boolean {
    return this.#gpu !== null;
  }

  score(decision: CompactDecision): Promise<CompactScore> {
    return new Promise((resolve, reject) => {
      this.#queue.push({ decision, resolve, reject });
      if (this.#scheduled) return;
      this.#scheduled = true;
      setTimeout(() => {
        void this.#flush();
      }, 0);
    });
  }

  async #flush(): Promise<void> {
    const batch = this.#queue;
    this.#queue = [];
    this.#scheduled = false;
    try {
      const scores = await this.#scoreAll(batch.map((p) => p.decision));
      batch.forEach((p, i) => {
        p.resolve(scores[i]!);
      });
    } catch (error) {
      for (const p of batch) p.reject(error);
    }
  }

  async #scoreAll(decisions: CompactDecision[]): Promise<CompactScore[]> {
    const gpu = this.#gpu;
    if (gpu) {
      try {
        return await this.model.scoreMany(decisions, (stage) => gpu.run(stage));
      } catch (error) {
        console.warn(
          "Learned model: the GPU failed, scoring on the CPU",
          error,
        );
        this.#gpu = null;
      }
    }
    return decisions.map((decision) => this.model.score(decision));
  }
}
