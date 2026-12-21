import { describe, expect, it } from "vitest";
import type { PublicEvent } from "@one-piece-sim/protocol";
import { collectCardInstances } from "@one-piece-sim/engine-core";
import {
  renderHistoryHeader,
  renderHistoryList,
  type HistoryModel,
  type HistoryStep,
} from "../packages/web/src/battle-history.js";
import type { LlmDebugRecord } from "../packages/web/src/battle-llm-debug.js";

function step(event: PublicEvent, actionCount: number): HistoryStep {
  return { event, actionCount };
}

function call(overrides: Partial<LlmDebugRecord> = {}): LlmDebugRecord {
  return {
    timestamp: "2026-01-01T00:00:00.000Z",
    turn: 1,
    player: "p2",
    ...overrides,
  };
}

function model(overrides: Partial<HistoryModel> = {}): HistoryModel {
  return {
    steps: [],
    records: [],
    viewer: "p1",
    ...overrides,
  };
}

const drew: PublicEvent = { type: "cards-drawn", playerId: "p2", count: 1 };
const ended: PublicEvent = {
  type: "turn-ended",
  playerId: "p2",
  nextPlayerId: "p1",
};

const played: PublicEvent = {
  type: "card-played",
  playerId: "p2",
  cardInstanceId: "p2-card-9",
  cardNumber: "OP17-080",
};
const revealed = (cardNumber: string): PublicEvent => ({
  type: "card-revealed",
  playerId: "p2",
  cardNumber,
  sourceCardNumber: "OP17-080",
});
const trashed = (cardNumber: string): PublicEvent => ({
  type: "card-moved",
  playerId: "p2",
  cardInstanceId: `p2-${cardNumber}`,
  cardNumber,
  from: "deck",
  to: "trash",
  sourceCardNumber: "OP17-080",
});

describe("match history", () => {
  it("numbers the entries in play order, and lists them newest first", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p1" }, 0),
          step(drew, 1),
        ],
      }),
    );
    expect(html.indexOf("drew")).toBeLessThan(html.indexOf("Setup complete"));
    expect(html).toContain('class="history-ordinal">1</span>');
    expect(html).toContain('class="history-ordinal">2</span>');
  });

  it("gives an entry a standing Reset, naming the point and its cost", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p1" }, 0),
          step(drew, 1),
          step(ended, 2),
        ],
      }),
    );
    expect(html).not.toContain('<button class="history-entry"');
    expect(html).toContain('data-history-discards="2"');
    expect(html).toContain('data-history-label="Opponent drew 1 card."');
  });

  it("puts one Reset on an action, not one on each of its entries", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p2" }, 0),
          step(ended, 1),
          step({ type: "cards-drawn", playerId: "p1", count: 1 }, 1),
          step({ type: "cards-drawn", playerId: "p1", count: 1 }, 2),
        ],
      }),
    );
    expect(html.split('data-history-action="1"')).toHaveLength(2);
    const reset = html.indexOf('data-history-action="1"');
    expect(html.lastIndexOf("ended the turn", reset)).toBeGreaterThan(
      html.lastIndexOf("You drew", reset),
    );
    expect(html).toContain('data-history-discards="1"');
  });

  it("offers no Reset on the newest action, which would discard nothing", () => {
    const html = renderHistoryList(
      model({ steps: [step(drew, 1), step(ended, 2)] }),
    );
    expect(html).toContain('data-history-action="1"');
    expect(html).not.toContain('data-history-action="2"');
    expect(html).not.toContain('data-history-discards="0"');
  });

  it("carries no `data-action`, which the board binds to performAction", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p1" }, 0),
          step(played, 4),
          step(revealed("OP17-041"), 4),
          step(drew, 5),
          step(ended, 6),
        ],
        records: [call({ actionCount: 4, actionId: "play-usopp" })],
      }),
    );
    expect(html).not.toContain("data-action=");
    expect(html).toContain('data-history-action="4"');
    expect(html).toContain('data-history-group="4"');
  });

  it("leaves the steps inside a fold as text, with no reset of their own", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step(played, 4),
          step(revealed("OP17-041"), 4),
          step(trashed("OP17-041"), 4),
          step(drew, 5),
        ],
      }),
    );
    const fold = html.slice(
      html.indexOf("<details"),
      html.indexOf("</details>"),
    );
    expect(fold).toContain("revealed Wang Zhi");
    expect(fold).not.toContain("history-reset");
    expect(fold).not.toContain("<button");
  });

  it("draws one action as one entry, with its steps folded under it", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step(played, 4),
          step(revealed("OP17-041"), 4),
          step(revealed("OP17-042"), 4),
          step(trashed("OP17-042"), 4),
        ],
      }),
    );
    expect(html.split('data-history-group="4"')).toHaveLength(2);
    expect(html).toContain("<summary>3 more steps</summary>");
    const headline = html.indexOf("played Usopp");
    expect(headline).toBeLessThan(html.indexOf("3 more steps"));
    expect(html.indexOf("revealed Wang Zhi")).toBeLessThan(
      html.indexOf("went from deck to the opponent&#39;s trash"),
    );
  });

  it("indents a row for the other seat, and for nothing else", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p2" }, 0),
          step(played, 4),
          step(revealed("OP17-041"), 4),
          step(trashed("OP17-041"), 5),
        ],
      }),
    );
    expect(html).not.toContain("continues");
    expect(html).toContain("(via Usopp [OP17-080])");
    expect(html).toContain('data-history-group="5"');
    expect(html).toContain('data-history-action="4"');
  });

  it("starts a section per turn, and says whose it is", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p2" }, 0),
          step(drew, 1),
          step(ended, 2),
          step({ type: "cards-drawn", playerId: "p1", count: 1 }, 2),
        ],
      }),
    );
    expect(html).toContain("<b>Setup</b>");
    expect(html).toContain("<b>Turn 1</b><span>Opponent</span>");
    expect(html).toContain("<b>Turn 2</b><span>You</span>");
    expect(html.split('data-history-group="2"')).toHaveLength(3);
    expect(html).not.toContain('data-history-action="2"');
    expect(html.indexOf("Turn 2")).toBeLessThan(html.indexOf("ended the turn"));
  });

  it("colours an entry by the seat that acted", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p1" }, 0),
          step(drew, 1),
          step(
            {
              type: "ability-triggered",
              playerId: "p2",
              sourceCardNumber: "OP17-119",
              sourceInstanceId: "p2-card-1",
            },
            2,
          ),
        ],
      }),
    );
    expect(html).toContain('class="history-band mine"');
    expect(html).toContain('class="history-group theirs"');
  });

  it("draws a battle as one entry, led by the attack that opened it", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step({ type: "setup-complete", activePlayer: "p2" }, 0),
          step(
            {
              type: "attack-declared",
              playerId: "p2",
              attackerInstanceId: "p2-leader",
              targetInstanceId: "p1-leader",
              power: 5000,
            },
            1,
          ),
          step(
            {
              type: "counter-used",
              playerId: "p1",
              cardNumber: "OP01-013",
              power: 1000,
            },
            2,
          ),
          step(
            {
              type: "battle-resolved",
              attackerPlayerId: "p2",
              defenderPlayerId: "p1",
              targetInstanceId: "p1-leader",
              attackPower: 5000,
              defensePower: 6000,
              outcome: "defended",
            },
            3,
          ),
          step(drew, 4),
        ],
      }),
    );
    expect(html).toContain("Opponent attacked your Leader");
    expect(html).toContain("<summary>2 more steps</summary>");
    const fold = html.slice(
      html.indexOf("<details"),
      html.indexOf("</details>"),
    );
    expect(fold).toContain("countered with");
    expect(fold).toContain("stopped");
    expect(html).toContain('data-history-action="1"');
    expect(html).not.toContain('data-history-action="2"');
    expect(html).not.toContain('data-history-action="3"');
  });

  it("gives the end of the game its own entry", () => {
    const html = renderHistoryList(
      model({
        steps: [
          step(
            {
              type: "battle-resolved",
              attackerPlayerId: "p1",
              defenderPlayerId: "p2",
              targetInstanceId: "p2-leader",
              attackPower: 5000,
              defensePower: 5000,
              outcome: "game-win",
            },
            7,
          ),
          step({ type: "game-ended", winner: "p1", reason: "life" }, 7),
        ],
      }),
    );
    expect(html).not.toContain("more step");
    expect(html.indexOf("won by life")).toBeLessThan(
      html.indexOf("dealt the final hit"),
    );
  });

  it("keeps an action a reset target, calls or no calls", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 3), step(ended, 4)],
        records: [call({ actionCount: 3, actionId: "pass" })],
      }),
    );
    expect(html).toContain('data-history-action="3"');
    expect(html).toContain("Reset the match to just after this");
  });

  it("puts a decision's calls under the step it produced", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1), step(ended, 2)],
        records: [call({ actionCount: 1, actionId: "draw-a-card" })],
      }),
    );
    const call1 = html.indexOf("draw-a-card");
    expect(html.indexOf("ended the turn")).toBeLessThan(html.indexOf("drew"));
    expect(html.indexOf("drew")).toBeLessThan(call1);
  });

  it("flushes a call block under the first step of its action, not every step", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1), step(ended, 1)],
        records: [call({ actionCount: 1, actionId: "pass-turn" })],
      }),
    );
    expect(html.split('class="history-calls"')).toHaveLength(2);
    expect(html.indexOf("drew")).toBeLessThan(html.indexOf("pass-turn"));
  });

  it("keeps a call's reasons behind one fold, and its move out of it", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [
          call({
            actionCount: 1,
            actionId: "draw-a-card",
            reasoning: "Need a second cheap play.",
            rawExchange: {
              request: { model: "test", input: [] },
              response: {
                output_text: JSON.stringify({
                  actionIds: ["draw-a-card"],
                  reasoning: "Draw, then curve out.",
                }),
              },
            },
          }),
        ],
      }),
    );
    expect(html).toContain("<summary>LLM reasoning</summary>");
    expect(html.indexOf("draw-a-card")).toBeLessThan(
      html.indexOf("LLM reasoning"),
    );
    expect(html.indexOf("LLM reasoning")).toBeLessThan(
      html.indexOf("Draw, then curve out."),
    );
    expect(html).toContain("Need a second cheap play.");
  });

  it("shows the turn plan above the reasoning, in one fold", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [
          call({
            actionCount: 1,
            actionId: "attack-leader",
            rawExchange: {
              request: { model: "test", input: [] },
              response: {
                output_text: JSON.stringify({
                  turnPlan: [
                    "attack op-leader with leader",
                    "attack op-leader with board-1",
                  ],
                  actionIds: ["attack-leader"],
                  reasoning: "Their 1000 Counter cannot stop either swing.",
                }),
              },
            },
          }),
        ],
      }),
    );
    expect(html).toContain("<summary>LLM plan and reasoning</summary>");
    expect(html).toContain("<li>attack op-leader with leader</li>");
    expect(html).toContain("<li>attack op-leader with board-1</li>");
    expect(html.indexOf("Turn plan")).toBeLessThan(
      html.indexOf("attack op-leader with leader"),
    );
    expect(html.indexOf("attack op-leader with board-1")).toBeLessThan(
      html.indexOf("Their 1000 Counter cannot stop either swing."),
    );
  });

  it("titles the fold for the reasoning alone when no plan was stated", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [
          call({
            actionCount: 1,
            actionId: "draw-a-card",
            rawExchange: {
              request: { model: "test", input: [] },
              response: {
                output_text: JSON.stringify({
                  turnPlan: [],
                  actionIds: ["draw-a-card"],
                  reasoning: "Nothing reaches.",
                }),
              },
            },
          }),
        ],
      }),
    );
    expect(html).toContain("<summary>LLM reasoning</summary>");
    expect(html).not.toContain("Turn plan");
  });

  it("names the action without labelling it, and says the words once", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [
          call({
            actionCount: 1,
            actionId: "draw-a-card",
            reasoning: "Draw, then curve out.",
            rawExchange: {
              request: { model: "test", input: [] },
              response: {
                output_text: JSON.stringify({
                  actionIds: ["draw-a-card"],
                  reasoning: "Draw, then curve out.",
                }),
              },
            },
          }),
        ],
      }),
    );
    expect(html).toContain("<code>draw-a-card</code>");
    expect(html).not.toContain("Model chose");
    expect(html).not.toContain("Provider summary");
    expect(html.split("Draw, then curve out.")).toHaveLength(2);
  });

  it("leaves the provider's reasoning unlabelled when it is the only one", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [
          call({
            actionCount: 1,
            actionId: "draw-a-card",
            reasoning: "Nothing else develops this turn.",
          }),
        ],
      }),
    );
    expect(html).toContain("Nothing else develops this turn.");
    expect(html).not.toContain("Provider summary");
  });

  it("gives a call with nothing to explain no fold at all", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [call({ actionCount: 1, actionId: "draw-a-card" })],
      }),
    );
    expect(html).toContain("draw-a-card");
    expect(html).not.toContain("LLM reasoning");
  });

  it("leads with a call whose action was never applied", () => {
    const html = renderHistoryList(
      model({
        steps: [step(drew, 1)],
        records: [call({ actionCount: 2, error: "timed out" })],
      }),
    );
    expect(html.indexOf("timed out")).toBeLessThan(html.indexOf("drew"));
    expect(html).toContain('class="history-calls failed"');
  });

  it("still shows a legacy trace's calls, saying they tie to no step", () => {
    const html = renderHistoryList(
      model({ steps: [step(drew, 1)], records: [call({ actionId: "old" })] }),
    );
    expect(html).toContain("could not tie to a step");
    expect(html).toContain("old");
  });

  it("names the cards a step only identified by instance", () => {
    const luffy: PublicEvent = {
      type: "card-played",
      playerId: "p2",
      cardInstanceId: "p2-card-4",
      cardNumber: "OP16-015",
    };
    const attacked: PublicEvent = {
      type: "attack-declared",
      playerId: "p2",
      attackerInstanceId: "p2-card-4",
      targetInstanceId: "p1-leader",
      power: 5000,
    };
    const html = renderHistoryList(
      model({
        steps: [step(luffy, 1), step(attacked, 2)],
        names: collectCardInstances(
          [luffy, attacked],
          [["p1-leader", "ST31-001"]],
        ),
      }),
    );
    expect(html).toContain("Monkey.D.Luffy");
    expect(html).toContain("your");
  });

  it("gives the modal its name and nothing else to read", () => {
    const html = renderHistoryHeader(
      model({ steps: [step(drew, 1)], records: [call({ actionCount: 1 })] }),
    );
    expect(html).toContain("<h2>Match history</h2>");
    expect(html).not.toContain("step");
    expect(html).not.toContain("entr");
    expect(html).not.toContain("model call");
  });

  it("warns once when the trace carries normalized payloads", () => {
    const html = renderHistoryHeader(
      model({
        records: [
          call({ actionCount: 1, payloadSource: "normalized" }),
          call({ actionCount: 2, payloadSource: "normalized" }),
        ],
      }),
    );
    expect(html.split("older trace")).toHaveLength(2);
  });

  it("says a match with no steps has none, rather than rendering nothing", () => {
    expect(renderHistoryList(model())).toContain("No events yet.");
  });
});
