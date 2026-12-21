import { expect, test } from "./fixtures.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

test("a Leader's activation reports what it did to the player who clicked it", async ({
  page,
}) => {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();

  const savedMatch = {
    version: 1,
    config: {
      p1Deck: "(Green/Blue) Monkey.D.Luffy - Official Feature Deck",
      p2Deck: "(Red) Monkey.D.Luffy - Starter Deck 31",
      p1Controller: "human",
      p2Controller: "rules",
      seed: "shot-0",
      startingPlayer: "random",
      seedMode: "matchup",
    },
    actions: [
      "r0:mulligan:keep",
      "r1:mulligan:mulligan",
      "r2:pass",
      "r3:play:1:p2-card-13",
      "r4:pass",
      "r5:play:5:p1-card-10",
    ],
    initialEvents: [],
    checkpoints: [],
  };

  await page.evaluate(() => {
    (window as unknown as { __freezeAi?: boolean }).__freezeAi = true;
  });
  await page.locator("#trace-input").setInputFiles({
    name: "leader-activation-trace.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(savedMatch)),
  });
  await page.locator("#trace-pilot").click();

  await expect(page.locator(".opponent-action-modal")).toHaveCount(0);

  await page
    .locator(".mat-leader")
    .last()
    .locator(".game-card")
    .first()
    .click();
  await page.getByRole("button", { name: /Activate: Main/ }).click();

  const notice = page.locator(".opponent-action-modal");
  await expect(notice).toContainText("Ability resolved");
  await expect(notice).toContainText("Set 2 DON!! active");
  await expect(notice.locator(".opponent-action-single")).toHaveCount(1);
  await expect(
    notice.locator(".opponent-action-single .single-action"),
  ).toHaveCount(1);
  await page.screenshot({
    path: "test-results/leader-activation-notice.png",
    fullPage: false,
  });
});
