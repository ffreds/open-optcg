import { describe, expect, it } from "vitest";
import {
  renderCardDetailDialog,
  type CardDetailState,
} from "../packages/web/src/dialogs.js";

describe("card detail popup", () => {
  const inPlay: CardDetailState = {
    cardDetailCard: "OP09-069",
    cardDetailInstance: "p2-card-13",
  };

  it("explains a Character's current power with the effect that changed it", () => {
    const html = renderCardDetailDialog(inPlay, {
      currentPower: 3_000,
      attachedDon: 0,
      attachedDonApplies: true,
      powerModifiers: [
        { amount: 1_000, expiresAtTurn: 9, sourceCardNumber: "OP12-073" },
      ],
      staticPowerModifiers: [],
    });
    expect(html).toContain("3k");
    expect(html).toContain("power-breakdown");
    expect(html).toContain("Printed power");
    expect(html).toContain("OP12-073");
    expect(html).toContain("through turn 9");
  });

  it("starts the breakdown from a base power an effect replaced", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP16-001", cardDetailInstance: "p2-leader" },
      {
        currentPower: 10_000,
        basePower: 8_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [{ sourceCardNumber: "OP16-003", amount: 2_000 }],
      },
    );
    expect(html).toContain("Power <b>10k</b>");
    expect(html).toContain("Base power");
    expect(html).toContain("set by an effect \u00b7 printed 5k");
    expect(html).toContain("<b>8k</b>");
    expect(html).not.toContain("<span>Printed power</span>");
  });

  it("shows the breakdown for a replaced base power with nothing else acting", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP16-001", cardDetailInstance: "p2-leader" },
      {
        currentPower: 8_000,
        basePower: 8_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
      },
    );
    expect(html).toContain("power-breakdown");
    expect(html).toContain("printed 5k");
  });

  it("says a keyword was granted, which no printed text on the card can", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP16-015", cardDetailInstance: "p2-card-17" },
      {
        currentPower: 6_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
        grantedKeywords: [{ keyword: "Rush", expiresAtTurn: 4 }],
      },
    );
    expect(html).toContain("[Rush] granted this turn");
    expect(html).toContain("Through turn 4");
    expect(html).toContain("attack on the turn it was played");
    expect(html).not.toContain("power-breakdown");
  });

  it("says a card may attack active Characters, which no keyword row can", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP11-001", cardDetailInstance: "p2-leader" },
      {
        currentPower: 5_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
        attacksActiveUntilTurn: 4,
      },
    );
    expect(html).toContain("Can attack active Characters this turn");
    expect(html).toContain("Through turn 4");
  });

  it("says a keyword came from another card, which neither text nor a grant can", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP16-001", cardDetailInstance: "p2-leader" },
      {
        currentPower: 7_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [{ sourceCardNumber: "OP16-003", amount: 2_000 }],
        effectiveKeywords: ["Double Attack"],
      },
    );
    expect(html).toContain("[Double Attack] from another card");
    expect(html).toContain("deal 2 damage");
  });

  it("does not badge a keyword the card prints itself", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "ST31-003", cardDetailInstance: "p1-card-3" },
      {
        currentPower: 4_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
        effectiveKeywords: ["Blocker"],
      },
    );
    expect(html).not.toContain("from another card");
  });

  it("says which of a card's own conditional keywords are in force", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP18-004", cardDetailInstance: "p1-card-3" },
      {
        currentPower: 6_000,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
        effectiveKeywords: ["Rush", "Banish"],
      },
    );
    expect(html).toContain("[Rush] active");
    expect(html).toContain("[Banish] active");
    expect(html).not.toContain("[Unblockable] active");
    expect(html).not.toContain("from another card");
  });

  it("lays a card out in the same three columns the in-game modal uses", () => {
    const html = renderCardDetailDialog(inPlay);
    expect(html).toContain('class="card-action-overview"');
    expect(html).toContain('class="card-action-stats"');
    expect(html).toContain('class="card-action-text rule-card"');
    expect(html).toContain(
      '<h2 class="card-detail-heading">Trafalgar Law · OP09-069</h2>',
    );
  });

  it("keeps the art column when there is no art to fill it", () => {
    const html = renderCardDetailDialog(inPlay);
    expect(html).toMatch(/class="card-detail-art (has-art|no-art)"/);
    expect(html).toContain("Trafalgar Law");
  });

  it("shows printed power alone for a card that is not in play", () => {
    const html = renderCardDetailDialog({
      cardDetailCard: "OP09-069",
      cardDetailInstance: null,
    });
    expect(html).toContain("2k");
    expect(html).not.toContain("power-breakdown");
  });

  it("does not bill attached DON!! that is not paying out this turn", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP13-004", cardDetailInstance: "p2-leader" },
      {
        currentPower: 6_000,
        attachedDon: 1,
        attachedDonApplies: false,
        powerModifiers: [],
        staticPowerModifiers: [{ amount: 1_000, sourceCardNumber: "OP13-004" }],
      },
    );
    expect(html).toContain("Attached DON!!");
    expect(html).toContain("pays out only on its controller&#39;s turn");
    expect(html).not.toContain("+1k</b></div><div");
    expect(html).toContain("6k");
  });

  it("shows the cost an effect moved, and what it moved from", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "OP15-088", cardDetailInstance: "p1-card-4" },
      {
        currentPower: 7_000,
        currentCost: 11,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
      },
    );
    expect(html).toContain("Cost <b>11</b>");
    expect(html).toContain("printed 5 \u00b7 +6 from effects");
    expect(html).toContain("raised");
  });

  it("prices a card in hand at what playing it costs, keeping its printed power", () => {
    const html = renderCardDetailDialog(
      { cardDetailCard: "ST33-004", cardDetailInstance: "p1-hand-2" },
      {
        currentPower: null,
        currentCost: 3,
        attachedDon: 0,
        attachedDonApplies: false,
        powerModifiers: [],
        staticPowerModifiers: [],
      },
    );
    expect(html).toContain("Cost <b>3</b>");
    expect(html).toContain("printed 6 \u00b7 \u22123 from effects");
    expect(html).toContain("lowered");
    expect(html).toContain("6k");
    expect(html).not.toContain("power-breakdown");
  });

  it("marks a cost an effect lowered, and leaves an unmoved cost unannotated", () => {
    const discounted = renderCardDetailDialog(
      { cardDetailCard: "OP09-069", cardDetailInstance: "p1-card-4" },
      {
        currentPower: 2_000,
        currentCost: 0,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
      },
    );
    expect(discounted).toContain("Cost <b>0</b>");
    expect(discounted).toContain("printed 1 \u00b7 \u22121 from effects");
    expect(discounted).toContain("lowered");

    const unmoved = renderCardDetailDialog(
      { cardDetailCard: "OP09-069", cardDetailInstance: "p1-card-4" },
      {
        currentPower: 2_000,
        currentCost: 1,
        attachedDon: 0,
        attachedDonApplies: true,
        powerModifiers: [],
        staticPowerModifiers: [],
      },
    );
    expect(unmoved).toContain("Cost <b>1</b>");
    expect(unmoved).not.toContain("from effects");
  });
});
