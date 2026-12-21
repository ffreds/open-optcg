import { expect, test } from "./fixtures.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

test("two people at one screen take the board in turns", async ({ page }) => {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await page.locator('[data-seat-pilot="p2"][data-pilot="you"]').click();
  await page.locator("#open-matchup-config").click();
  await page.locator("#seed").fill("two-seats-e2e");
  await page.locator("#starting-player").selectOption("p1");
  await page.locator("#matchup-config [data-close-dialog]").last().click();
  await page.getByRole("button", { name: "Start match", exact: true }).click();

  const choice = page.locator(".dismissable-choice-modal");
  await expect(choice).toBeVisible();
  await page.getByRole("button", { name: /Keep these cards/ }).click();
  await expect(choice).toBeVisible();
  await page.getByRole("button", { name: /Keep these cards/ }).click();
  await expect(page.locator(".game-shell")).toHaveClass(/phase-main/);

  const turn = page.locator(".turn-status");
  await expect(turn).toContainText("Your turn");
  await expect(page.locator(".revealed-hand")).toHaveCount(0);
  await expect(
    page.locator(".opponent-hand-zone .physical-card-back").first(),
  ).toBeVisible();
  const firstSeatLeader = await page
    .locator(".self-board .mat-leader")
    .textContent();
  const colours = async (): Promise<[string, string]> =>
    page.evaluate(() => [
      document.documentElement.dataset.theme ?? "",
      document.documentElement.dataset.oppTheme ?? "",
    ]);
  const [firstSelf, firstOpponent] = await colours();
  expect(firstSelf).not.toBe(firstOpponent);

  await page.getByRole("button", { name: "End turn" }).click();
  await expect(page.locator(".self-board .mat-leader")).not.toHaveText(
    firstSeatLeader ?? "",
  );
  await expect(turn).toContainText("Your turn");
  await expect(page.locator(".revealed-hand")).toHaveCount(0);
  await expect.poll(colours).toEqual([firstOpponent, firstSelf]);
});
