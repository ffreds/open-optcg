import { trainingManifest } from "./decks.js";

const [deckId] = process.argv.slice(2);
const manifest = deckId ? trainingManifest(deckId) : undefined;
if (!manifest) throw new Error(`unknown deck: ${deckId ?? "(none)"}`);
console.log(
  JSON.stringify({
    id: manifest.id,
    leader: manifest.leader,
    cards: manifest.cards,
  }),
);
