import { cardRegistry } from "../../packages/cards/src/index.js";
import { TRAINING_DECK_IDS, trainingManifest } from "./decks.js";

const flag = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const leader = flag("leader");
if (!leader)
  throw new Error(
    "usage: candidates.ts --leader <card> [--deck <id>] [--cards a,b]",
  );
const own = flag("deck");
const only = flag("cards")?.split(",");
const colors = new Set<string>(cardRegistry.get(leader)?.colors ?? []);
const decksWith = new Map<string, string[]>();
for (const id of TRAINING_DECK_IDS) {
  if (id === own) continue;
  const manifest = trainingManifest(id);
  if (!manifest) continue;
  for (const card of Object.keys(manifest.cards))
    decksWith.set(card, [...(decksWith.get(card) ?? []), id]);
}
const rows: string[][] = [];
for (const [number, card] of cardRegistry) {
  const cardColors = card.colors ?? [];
  if (only ? !only.includes(number) : !cardColors.every((c) => colors.has(c)))
    continue;
  if (card.category === "leader") continue;
  const decks = decksWith.get(number) ?? [];
  if (!only && decks.length === 0) continue;
  rows.push([
    number,
    card.name,
    card.category,
    String(card.cost ?? "-"),
    String(card.power ?? "-"),
    String(card.counter ?? "-"),
    card.rules.keywords.join(" "),
    cardColors.join("/"),
    String(decks.length),
    decks
      .slice(0, 2)
      .map((d) => d.replace(/ - .*/, ""))
      .join(", "),
  ]);
}
rows.sort((a, b) => Number(b[8]) - Number(a[8]));
console.log(
  "| Card | Name | Type | Cost | Power | Counter | Keywords | Colours | Other training lists | e.g. |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.join(" | ")} |`);
