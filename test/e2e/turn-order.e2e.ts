import { expect, test } from "./fixtures.js";
import type { Page } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

async function startRolled(page: Page, seed: string): Promise<void> {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await page.locator("#open-matchup-config").click();
  await page.locator("#seed").fill(seed);
  await expect(page.locator("#starting-player")).toHaveValue("random");
  await page.locator("#matchup-config [data-close-dialog]").last().click();
  await page.getByRole("button", { name: "Start match", exact: true }).click();
}

async function acknowledgeOpponentsMulligan(page: Page): Promise<void> {
  await expect(page.getByText("Opponent action")).toBeVisible();
  await page.getByRole("button", { name: "OK", exact: true }).click();
}

test("winning the roll asks first or second before the mulligan", async ({
  page,
}) => {
  await startRolled(page, "turn-order-a");
  const dialog = page.locator("#turn-order");
  await expect(dialog).toContainText("You won the roll");
  await expect(page.locator(".dismissable-choice-modal")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Go second" }).click();
  await expect(dialog).toHaveCount(0);
  await acknowledgeOpponentsMulligan(page);
  await page.getByRole("button", { name: /Keep these cards/ }).click();
  await expect(page.locator(".game-shell")).toHaveClass(/phase-main/);
});

test("an opponent that wins the roll says which seat it took, and goes there", async ({
  page,
}) => {
  await startRolled(page, "turn-order-b");
  const dialog = page.locator("#turn-order");
  await expect(dialog).toContainText("Your opponent won the roll");
  const said = await dialog.innerText();
  expect(said).toMatch(/They chose to go (first|second)\./);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveCount(0);
  if (said.includes("They chose to go second")) {
    await page.getByRole("button", { name: /Keep these cards/ }).click();
    const notice = page.locator(".opponent-action-modal");
    if (await notice.isVisible())
      await notice.getByRole("button", { name: "OK", exact: true }).click();
  } else {
    await acknowledgeOpponentsMulligan(page);
    await page.getByRole("button", { name: /Keep these cards/ }).click();
  }
  await expect(page.locator(".game-shell")).toHaveClass(/phase-main/);
});
