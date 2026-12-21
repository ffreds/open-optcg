import { describe, expect, it } from "vitest";
import {
  createSearchValueModule,
  isSearchResult,
  policiesForDeck,
  policyContext,
  SEARCH_TABLES,
  tabledCards,
} from "@one-piece-sim/agents/local";
import { GameService, observe } from "@one-piece-sim/engine-core";
import { cards } from "@one-piece-sim/cards";
import {
  deckManifests,
  resolveDeck,
  SELECTABLE_DECK_IDS,
} from "@one-piece-sim/decks";
import { instance, scenario } from "./support/index.js";

const decksFor = (leader: string): string[] =>
  SELECTABLE_DECK_IDS.filter((id) => deckManifests[id]?.leader === leader);

describe("search tables", () => {
  it("registers one module per table, addressable on its own", () => {
    for (const table of SEARCH_TABLES) {
      const ids = policiesForDeck(table.leader).map((module) => module.id);
      expect(ids).toContain(`search:${table.slug}`);
    }
  });

  it("names only cards its deck actually plays", () => {
    for (const table of SEARCH_TABLES) {
      const decks = decksFor(table.leader);
      expect(decks, `no deck for leader ${table.leader}`).not.toEqual([]);
      const list = new Set(decks.flatMap((id) => resolveDeck(id).cards));
      const strangers = tabledCards(table.order).filter(
        (number) => !list.has(number),
      );
      expect(strangers, `${table.slug} names cards outside its deck`).toEqual(
        [],
      );
    }
  });

  it("ranks every card in the order exactly once", () => {
    for (const table of SEARCH_TABLES) {
      const named = tabledCards(table.order);
      expect(new Set(named).size, `${table.slug} repeats a card`).toBe(
        named.length,
      );
      expect(table.order.length).toBeGreaterThan(1);
    }
  });

  it("orders by position, best first", () => {
    const game = scenario()
      .decks(
        "(Red/Green) Luffy & Ace - Starter Deck 30",
        "(Purple) Charlotte Katakuri - Starter Deck 34",
      )
      .seed("search-values")
      .atTurn(9, { active: "p1" })
      .bareTable()
      .withHand("p1", [instance("searcher", "ST30-002")])
      .withDeckTop("p1", [
        instance("sunny", "ST30-013"),
        instance("rush", "ST30-012"),
        instance("blocker", "ST30-008"),
      ])
      .build();
    game.play({ type: "play-card", cardInstanceId: "searcher" });
    const observation = observe(game.state, "p1");
    const table = SEARCH_TABLES.find(
      (candidate) => candidate.slug === "st30-luffy-ace",
    )!;
    const module = createSearchValueModule(
      table.slug,
      new Map(
        table.order.flatMap((tier, index) =>
          (typeof tier === "string" ? [tier] : tier).map(
            (number): [string, number] => [number, table.order.length - index],
          ),
        ),
      ),
    );
    const context = policyContext(observation);
    const score = new Map<string, number>();
    for (const action of observation.legalActions) {
      if (action.type !== "resolve-effect") continue;
      if (action.option.kind !== "card") continue;
      const contribution = module.rankAmong?.(context, action);
      score.set(
        action.option.card.instanceId,
        typeof contribution === "number"
          ? contribution
          : (contribution?.score ?? 0),
      );
    }

    expect(score.get("rush")!).toBeGreaterThan(score.get("blocker")!);
    expect(score.get("blocker")!).toBeGreaterThan(score.get("sunny")!);
  });

  it("names every card its searches actually offer", async () => {
    const missing: string[] = [];
    for (const table of SEARCH_TABLES) {
      const named = new Set(tabledCards(table.order));
      const offered = new Set<string>();
      for (const deckId of decksFor(table.leader))
        for (let index = 0; index < 6; index += 1) {
          const service = new GameService();
          let observation = service.create({
            p1: resolveDeck(deckId),
            p2: resolveDeck(deckId),
            seed: `search-values-${table.slug}-${index}`,
            startingPlayer: "random",
          });
          let steps = 0;
          while (observation.phase !== "finished" && steps < 400) {
            for (const action of observation.legalActions) {
              if (action.type !== "resolve-effect") continue;
              if (!isSearchResult(action)) continue;
              if (action.option.kind !== "card") continue;
              offered.add(action.option.card.cardNumber);
            }
            const next = observation.legalActions[0]!;
            observation = service.act(
              observation.gameId,
              observation.revision,
              next.actionId,
            );
            steps += 1;
          }
        }
      for (const number of offered) {
        if (!named.has(number)) {
          missing.push(
            `${table.slug} does not rank ${number} ${cards.require(number).name}`,
          );
        }
      }
    }

    expect(missing).toEqual([]);
  }, 120_000);
});
