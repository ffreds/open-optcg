import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

test("the learned model plays both seats of a watched match", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await expect(page.locator("#p2-controller")).toHaveValue("scorer");
  await page.locator('[data-seat-pilot="p1"][data-pilot="ai"]').click();
  await page.locator("#open-matchup-config").click();
  await page.locator("#seed").fill("compact-browser-check");
  await page.locator("#matchup-config [data-close-dialog]").last().click();
  await page.screenshot({ path: info.outputPath("lobby.png") });
  await page.getByRole("button", { name: "Watch AI", exact: true }).click();
  await expect(page.locator(".simulate-bar")).toBeVisible();
  await page.waitForTimeout(30_000);
  await page.screenshot({ path: info.outputPath("mid-game.png") });
  await expect(page.locator(".hand-zone .game-card").first()).toBeVisible();
  expect(errors).toEqual([]);
});
