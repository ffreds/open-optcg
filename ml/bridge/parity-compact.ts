import { readFileSync } from "node:fs";
import {
  loadCompact,
  type CompactAdapter,
  type CompactDecision,
  type CompactPack,
} from "../../packages/agents/src/scorer/index.js";

const [packPath, samplesPath, adapterPath] = process.argv.slice(2);
if (!packPath || !samplesPath)
  throw new Error(
    "usage: parity-compact.ts <pack.json> <parity.json> [adapter.json]",
  );
const model = loadCompact(
  JSON.parse(readFileSync(packPath, "utf8")) as CompactPack,
  adapterPath
    ? (JSON.parse(readFileSync(adapterPath, "utf8")) as CompactAdapter)
    : undefined,
);
const samples = JSON.parse(readFileSync(samplesPath, "utf8")) as {
  decision: CompactDecision;
  probs: number[];
  value: number;
}[];

const argmax = (xs: number[]) =>
  xs.reduce((best, x, i) => (x > xs[best]! ? i : best), 0);
let worstProb = 0;
let worstValue = 0;
let agree = 0;
const started = performance.now();
for (const sample of samples) {
  const { probs, value } = model.score(sample.decision);
  for (let k = 0; k < probs.length; k += 1)
    worstProb = Math.max(worstProb, Math.abs(probs[k]! - sample.probs[k]!));
  worstValue = Math.max(worstValue, Math.abs(value - sample.value));
  if (argmax(probs) === argmax(sample.probs)) agree += 1;
}
const perDecision = (performance.now() - started) / samples.length;
console.log(
  `${agree}/${samples.length} same top option; worst probability gap ${worstProb.toFixed(4)}, worst value gap ${worstValue.toFixed(4)}; ${perDecision.toFixed(1)} ms a decision`,
);
if (worstProb > 0.02 || worstValue > 0.02) process.exit(1);
