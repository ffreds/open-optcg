import { expect, test } from "./fixtures.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

test("a decision modal says which clause it is resolving, and what each card choice does", async ({
  page,
}) => {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();

  const savedMatch = {
    version: 1,
    config: {
      p1Deck: "(Red/Blue) Lucy - Official Feature Deck",
      p2Deck: "(Red) Monkey.D.Luffy - Starter Deck 31",
      p1Controller: "human",
      p2Controller: "rules",
      seed: "shot-0",
      startingPlayer: "random",
      seedMode: "matchup",
    },
    actions: [
      "r0:mulligan:mulligan",
      "r1:mulligan:keep",
      "r2:activate:mechanic-event:p2-card-47",
      "r3:effect:skip",
      "r4:pass",
      "r5:play:3:p1-card-50",
      "r6:play:0:p1-card-3",
      "r7:effect:p1-card-25",
      "r8:effect:order:0,1",
      "r9:pass",
      "r10:play:0:p2-card-25",
      "r11:attack:p2-leader:p1-leader",
    ],
    initialEvents: [],
    checkpoints: [],
  };

  await page.evaluate(() => {
    (window as unknown as { __freezeAi?: boolean }).__freezeAi = true;
  });
  await page.locator("#trace-input").setInputFiles({
    name: "lucy-pitch.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(savedMatch)),
  });
  await page.locator("#trace-pilot").click();

  const modal = page.locator(".decision-modal");
  await expect(modal.locator("h2")).toHaveText("Resolve Lucy's card effect");
  await expect(modal.locator(".effect-clause")).toHaveText(
    "[On Your Opponent's Attack]",
  );

  // Assert on > b directly because the nested card face adds its own description to the button's accessible name.
  const pitches = modal.locator(".effect-card-choice");
  await expect(pitches.locator("> b")).toHaveText([
    "Trash",
    "Trash",
    "Trash",
    "Trash",
  ]);

  await modal.locator(".choice-inspect").first().click();
  const detail = page.locator(".card-detail-dialog");
  await expect(detail).toBeVisible();
  await expect(detail.locator(".card-detail-heading")).toContainText(
    "OP15-021",
  );
  await detail.locator(".card-detail-close").click();

  await pitches.first().click();
  await expect(pitches).toHaveCount(3);
});
