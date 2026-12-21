import { expect } from "vitest";
import { GameService } from "@one-piece-sim/engine-core";
import { SELECTABLE_DECK_IDS, resolveDeck } from "@one-piece-sim/decks";
import { createRulesAgent } from "../../packages/cli/src/agent-factory.js";

export const EFFECT_OPTION_SHARDS = 12;

export function effectOptionPairs(): [string, string][] {
  const pairs: [string, string][] = [];
  for (const left of SELECTABLE_DECK_IDS) {
    for (const right of SELECTABLE_DECK_IDS) {
      if (left !== right) pairs.push([left, right]);
    }
  }
  return pairs;
}

export function effectOptionShard(index: number): [string, string][] {
  return effectOptionPairs().filter(
    (_, position) => position % EFFECT_OPTION_SHARDS === index,
  );
}

export async function sweepEffectOptions(index: number): Promise<void> {
  const kinds = new Map<string, number>();
  const unresolved: string[] = [];

  for (const [left, right] of effectOptionShard(index)) {
    const service = new GameService();
    let observation = service.create({
      p1: resolveDeck(left),
      p2: resolveDeck(right),
      seed: `effect-options-${left}-${right}`,
      startingPlayer: "random",
    });
    const agents = {
      p1: createRulesAgent(left),
      p2: createRulesAgent(right),
    } as const;
    let actions = 0;
    while (observation.phase !== "finished" && actions < 800) {
      for (const action of observation.legalActions) {
        if (action.type !== "resolve-effect") continue;
        kinds.set(action.option.kind, (kinds.get(action.option.kind) ?? 0) + 1);
        if (action.option.kind === "other") {
          unresolved.push(`${action.effectKind}::${action.optionId}`);
        }
      }
      const chosen =
        await agents[observation.activePlayer].chooseAction(observation);
      observation = service.act(
        observation.gameId,
        observation.revision,
        chosen.actionId,
      );
      actions += 1;
    }
    // Yield macrotask between pairs: microtask-only awaits starve Vitest's reporter RPC and cause Timeout calling onTaskUpdate.
    await new Promise((resolve) => setImmediate(resolve));
  }

  const total = [...kinds.values()].reduce((sum, count) => sum + count, 0);
  expect(total).toBeGreaterThan(100);
  expect([...new Set(unresolved)]).toEqual([]);
  expect(kinds.get("card") ?? 0).toBeGreaterThan(0);
}
