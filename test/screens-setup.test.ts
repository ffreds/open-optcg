import { describe, expect, it } from "vitest";
import { deckManifests } from "@one-piece-sim/decks";
import {
  render,
  type SeatPilot,
  type SetupContext,
} from "../packages/web/src/screens/setup.js";

function stubContext(overrides: Partial<SetupContext> = {}): SetupContext {
  return {
    savedDecks: {},
    setupDecks: {
      p1: "(Red) Monkey.D.Luffy - Starter Deck 31",
      p2: "(Yellow) Eustass Kid - Starter Deck 36",
    },
    persistSetupDecks: () => {},
    seatPilots: { p1: "you", p2: "ai" },
    refreshLobby: () => {},
    scorerAvailable: () => false,
    randomSeed: () => "match-fixed-seed",
    applyTheme: () => {},
    beginMatch: () => {},
    bindTraceImport: () => {},
    simulateMatchup: () => {},
    editDeck: () => {},
    deleteDeck: () => {},
    startTournament: () => {},
    ...overrides,
  };
}

describe("setup screen render", () => {
  it("renders the lobby form, a picker per seat, and the matchup dialog", () => {
    const html = render(stubContext());
    expect(html).toContain('id="setup-form"');
    expect(html).toContain('id="p1-deck"');
    expect(html).toContain('id="p2-deck"');
    expect(html).toContain('data-open-picker="p1"');
    expect(html).toContain('data-open-picker="p2"');
    expect(html).toContain('id="p1-deck-picker"');
    expect(html).toContain('id="p2-deck-picker"');
    expect(html).toContain('id="matchup-config"');
    expect(html).toContain('id="open-matchup-config"');
    expect(html).toContain("match-fixed-seed");
    expect(html).not.toContain("deck-select-control");
    expect(html).toContain('id="start-tournament"');
  });

  it("prints the versus mark between the Leaders and the board's own hub", () => {
    const html = render(stubContext());
    const seam = html.indexOf('class="lobby-vs"');
    expect(seam).toBeGreaterThan(html.indexOf('data-seat="p1"'));
    expect(seam).toBeLessThan(html.indexOf('data-seat="p2"'));
    expect(html).toContain('class="lobby-hub board-hub"');
    expect(html.indexOf('class="hub-face hub-configure"')).toBeLessThan(
      html.indexOf('class="hub-face hub-play"'),
    );
    expect(html.indexOf('class="hub-face hub-play"')).toBeLessThan(
      html.indexOf("hub-load hub-trace"),
    );
    expect(html).not.toContain("hub-analytics");
    expect(html).not.toContain('id="open-analytics"');
    expect(html).toContain(
      '<span class="hub-command"><button class="hub-face hub-play" title="Start match" aria-label="Start match" type="submit">Play</button></span>',
    );
    expect(html).not.toContain("pilot-callout");
    expect(html).not.toContain("built-in heuristics");
    expect(html).not.toContain("deck-columns-divider");
  });

  it("prints what the landing page hands it above the decks", () => {
    const html = render(
      stubContext({
        landing: {
          render: () => ({ above: '<p class="above-marker"></p>' }),
          bind: () => {},
        },
      }),
    );
    expect(html.indexOf("above-marker")).toBeLessThan(
      html.indexOf('id="setup-form"'),
    );
    expect(render(stubContext())).not.toContain("above-marker");
  });

  it("prints no topbar: the page is the brand", () => {
    const html = render(stubContext());
    expect(html).not.toContain("setup-topbar");
    expect(html).not.toContain("setup-wordmark");
    expect(html).not.toContain("brand-home");
    expect(html).not.toContain("home-button");
    expect(html).not.toContain('data-lucide="home"');
  });

  it("plays the opponent with the learned model, and offers no pilot choice", () => {
    const html = render(stubContext({ scorerAvailable: () => true }));
    expect(html).toContain(
      '<input type="hidden" id="p2-controller" value="scorer" />',
    );
    expect(html).not.toContain("data-controller");
    expect(html).not.toContain("Heuristics");
  });

  it("falls back to the rules agent, unoffered, in a build without the learned model", () => {
    const html = render(stubContext());
    expect(html).toContain(
      '<input type="hidden" id="p2-controller" value="rules" />',
    );
    expect(html).not.toContain("data-controller");
    expect(html).not.toContain("Heuristics");
  });

  it("puts the builder in your picker, first", () => {
    const html = render(stubContext());
    expect(html.match(/deck-tile-builder/g)).toHaveLength(2);
    expect(html).toContain('data-edit-deck="p1"');
    expect(html).toContain("Build and save your own deck");
    expect(html).not.toContain(
      'data-edit-deck="p1" data-deck-id="(Red) Monkey.D.Luffy - Starter Deck 31"',
    );
    expect(html).toContain('data-builds-deck="p1" data-leader="ST21-001"');
    const picker = html.slice(html.indexOf('id="p1-deck-picker"'));
    expect(picker.indexOf("deck-tile-builder")).toBeLessThan(
      picker.indexOf("data-pick-deck"),
    );
    expect(html).not.toContain("Matchup analytics");
  });

  it("lists a saved deck by name alongside the format decks", () => {
    const html = render(
      stubContext({
        savedDecks: {
          "CUSTOM-1": {
            name: "My Zoro deck",
            deck: deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!,
          },
        },
      }),
    );
    expect(html).toContain("My Zoro deck");
  });
});

describe("who plays each seat", () => {
  function withPilots(p1: SeatPilot, p2: SeatPilot): SetupContext {
    return stubContext({ seatPilots: { p1, p2 } });
  }

  it("makes each heading the choice, with one word in force", () => {
    const html = render(stubContext());
    expect(html).not.toContain("Player one");
    expect(html).not.toContain("Player two");
    expect(html).toContain('data-seat-pilot="p1"');
    expect(html).toContain('data-seat-pilot="p2"');
    expect(html).toContain(
      '<button class="seat-pilot-option picked" type="button" data-seat-pilot="p1" data-pilot="you"',
    );
    expect(html).toContain(
      '<button class="seat-pilot-option picked" type="button" data-seat-pilot="p2" data-pilot="ai"',
    );
  });

  it("hands both seats to agents, and asks what they are for", () => {
    const html = render(withPilots("ai", "ai"));
    expect(html).toContain(
      '<input type="hidden" id="p1-controller" value="rules" />',
    );
    expect(html).toContain('class="hub-face hub-play" title="AI vs AI"');
    expect(html).toContain('id="agents-choice"');
    expect(html).toContain('id="agents-watch"');
    expect(html).toContain('id="agents-simulate" data-games="100"');
    for (const games of [100, 250, 500]) {
      expect(html).toContain(`data-simulate-size="${games}"`);
    }
  });

  it("asks nothing when a person holds a seat", () => {
    expect(render(withPilots("you", "ai"))).not.toContain('id="agents-choice"');
    expect(render(withPilots("ai", "you"))).not.toContain('id="agents-choice"');
  });

  it("plays player one's agent seat with the learned model where the build has one", () => {
    const html = render(
      stubContext({
        seatPilots: { p1: "ai", p2: "ai" },
        scorerAvailable: () => true,
      }),
    );
    expect(html).toContain(
      '<input type="hidden" id="p1-controller" value="scorer" />',
    );
    expect(html).toContain(
      '<input type="hidden" id="p2-controller" value="scorer" />',
    );
  });

  it("offers Claude on every seat, played by the LLM agent as one watched match", () => {
    const html = render(withPilots("you", "claude"));
    expect(html).toContain('data-seat-pilot="p1" data-pilot="claude"');
    expect(html).toContain(
      '<button class="seat-pilot-option picked" type="button" data-seat-pilot="p2" data-pilot="claude"',
    );
    expect(html).toContain(
      '<input type="hidden" id="p2-controller" value="llm" />',
    );
    expect(html).toContain('class="hub-face hub-play" title="Start match"');
    expect(render(withPilots("claude", "claude"))).not.toContain(
      'id="agents-choice"',
    );
  });

  it("lets the second seat be yours too", () => {
    const html = render(withPilots("you", "you"));
    expect(html).toContain(
      '<input type="hidden" id="p2-controller" value="human" />',
    );
    expect(html).toContain('class="hub-face hub-play" title="Start match"');
  });
});
