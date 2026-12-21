import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { cardFacts, cardRegistry } from "@one-piece-sim/cards";

const out = process.argv[2] ?? "ml/data/cards.json";
const table: Record<string, unknown> = {};
for (const cardNumber of [...cardRegistry.keys()].sort()) {
  const facts = cardFacts(cardNumber);
  table[cardNumber] = {
    name: facts.name,
    category: facts.category,
    cost: facts.cost,
    power: facts.power,
    counter: facts.counter,
    colors: facts.colors,
    types: facts.types,
    attribute: facts.attribute,
    keywords: facts.keywords,
    donRequirement: facts.donRequirement,
    hasTrigger: facts.hasTrigger,
  };
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(table)}\n`);
process.stderr.write(`${Object.keys(table).length} cards -> ${out}\n`);
