/**
 * The judge's command: reads games against the official rules and card text and
 * lists every illegal move or sequence it finds.
 *
 *   pnpm judge report.jsonl              judge a saved match or problem report
 *   pnpm judge --games 100 --seed night  judge fresh games between the rules agents
 *   pnpm judge report.jsonl --transcript write out the game for a person or an
 *                                        agent to read beside the card text
 *   pnpm judge --card OP14-001           one card's official record
 *
 * Options: --cards FILE (official card records), --from N and --to N (the
 * decisions a transcript covers), --force (judge a file made by another engine
 * version), --all (also list what is harmless but unlike a real table).
 *
 * Exits 1 when an illegal move or an engine refusal was found.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { acceptsSimulator } from "@one-piece-sim/agents/local";
import { SELECTABLE_DECK_IDS } from "@one-piece-sim/decks";
import { createRulesAgent } from "../packages/cli/src/agent-factory.js";
import type { MatchConfig } from "../packages/web/src/controller.js";
import type { Ruling } from "./judge/judge.js";
import { officiate, officiateFile } from "./judge/officiate.js";
import { loadCardReference } from "./judge/official-cards.js";
import { cardSheet, transcript } from "./judge/transcript.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    games: { type: "string" },
    seed: { type: "string", default: "judge" },
    cards: { type: "string" },
    card: { type: "string", multiple: true },
    transcript: { type: "boolean", default: false },
    from: { type: "string", default: "0" },
    to: { type: "string" },
    force: { type: "boolean", default: false },
    all: { type: "boolean", default: false },
  },
});

const reference = loadCardReference(values.cards);
let illegal = 0;

function report(title: string, rulings: readonly Ruling[]): void {
  const first = new Map<string, Ruling & { times: number }>();
  for (const ruling of rulings) {
    const seen = first.get(ruling.key);
    if (seen) seen.times += 1;
    else first.set(ruling.key, { ...ruling, times: 1 });
  }
  const shown = [...first.values()].filter(
    (ruling) => ruling.severity === "illegal" || values.all,
  );
  illegal += shown.filter((ruling) => ruling.severity === "illegal").length;
  const quiet = first.size - shown.length;
  console.log(
    `${title}: ${shown.length ? "" : "no illegal moves"}${quiet ? ` (${quiet} harmless difference${quiet === 1 ? "" : "s"}, --all lists them)` : ""}`,
  );
  for (const ruling of shown)
    console.log(
      `  ${ruling.severity.toUpperCase()} turn ${ruling.turn}, decision ${ruling.decision}, ${ruling.stage} [${ruling.rule}] ${ruling.detail}${ruling.times > 1 ? ` (${ruling.times} times)` : ""}`,
    );
}

if (values.card) {
  for (const id of values.card)
    console.log(`${cardSheet(reference.get(id))}\n`);
} else {
  console.log(`Card reference: ${reference.source}`);
  if (!reference.hasText)
    console.log(
      "No printed text: only the game rules are checked. `pnpm assets:download --text-only` fetches it.",
    );
}

for (const file of positionals) {
  const game = await officiateFile(
    readFileSync(file, "utf8"),
    reference,
    values.force,
  );
  if (values.transcript)
    console.log(
      transcript(
        game.records,
        reference,
        Number(values.from),
        values.to === undefined ? undefined : Number(values.to),
      ),
    );
  report(file, game.judge.rulings);
  if (game.stopped) {
    illegal += 1;
    console.log(`  STOPPED ${game.stopped}`);
  }
}

if (values.games) {
  const decks = [...SELECTABLE_DECK_IDS];
  for (let game = 0; game < Number(values.games); game += 1) {
    const p1Deck = decks[(game * 7) % decks.length]!;
    const p2Deck = decks[(game * 13 + 5) % decks.length]!;
    const agents = {
      p1: createRulesAgent(p1Deck),
      p2: createRulesAgent(p2Deck),
    };
    const config: MatchConfig = {
      p1Deck,
      p2Deck,
      p1Controller: "rules",
      p2Controller: "rules",
      seed: `${values.seed}-${game}`,
      startingPlayer: "random",
    };
    const result = await officiate(
      config,
      reference,
      (observation, service) => {
        const seat = observation.activePlayer;
        const agent = agents[seat];
        if (acceptsSimulator(agent))
          agent.useSimulator(service.simulatorFor(observation.gameId, seat));
        return agent.chooseAction(observation);
      },
    );
    report(`Game ${game}, ${p1Deck} v ${p2Deck}`, result.judge.rulings);
    if (result.stopped) {
      illegal += 1;
      console.log(`  STOPPED ${result.stopped}`);
    }
  }
}

process.exitCode = illegal ? 1 : 0;
