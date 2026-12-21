import { expect, test, type Page } from "./fixtures.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function watchOnAPhone(page: Page): Promise<void> {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await page.locator('[data-seat-pilot="p1"][data-pilot="ai"]').tap();
  await page.locator("#open-matchup-config").tap();
  await page.locator("#seed").fill("phone-e2e");
  await page.locator("#starting-player").selectOption("p1");
  await page.locator("#matchup-config [data-close-dialog]").last().tap();
  await page.getByRole("button", { name: "AI vs AI", exact: true }).tap();
  await page.locator("#agents-watch").tap();
  await expect(page.locator(".simulate-bar")).toBeVisible();
}

test("the strip stops and starts the agents from a finger", async ({
  page,
}) => {
  await watchOnAPhone(page);

  const play = page.locator("#simulate-play");
  await expect(play).toBeVisible();
  await expect(play).toHaveAttribute("aria-pressed", "true");

  await play.tap();
  await expect(play).toHaveAttribute("aria-pressed", "false");
  const position = page.locator(".simulate-bar .replay-position");
  const applied = async (): Promise<number> =>
    Number((await position.textContent())?.replace(/\D/g, "") ?? "0");
  const held = await applied();
  await page.waitForTimeout(1500);
  expect(await applied()).toBe(held);

  await play.tap();
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await expect.poll(applied, { timeout: 15000 }).toBeGreaterThan(held);
});

test("the strip's other controls answer a finger once each", async ({
  page,
}) => {
  await watchOnAPhone(page);
  await page.locator("#simulate-play").tap();

  const pace = page.locator("#simulate-pace");
  await expect(pace).toHaveText("1x");
  await pace.tap();
  await expect(pace).toHaveText("2x");

  const ownLeader = page.locator(".self-board .mat-leader");
  const before = await ownLeader.textContent();
  await page.locator("#simulate-swap").tap();
  await expect(ownLeader).not.toHaveText(before ?? "");
});

test("their hand is face up, and a phone can open it", async ({ page }) => {
  await watchOnAPhone(page);
  await page.locator("#simulate-play").tap();

  await expect(page.locator(".opponent-hand-fan")).toBeHidden();
  const theirs = page.locator("#opponent-hand-toggle");
  await expect(theirs).toBeVisible();
  await theirs.tap();

  const sheet = page.locator(".hand-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Their hand");
  await expect(sheet.locator(".hand-sheet-entry").first()).toBeVisible();
  await expect(sheet.locator(".hand-sheet-actions")).toHaveCount(0);
  await sheet.locator(".card-detail-close").tap();
  await expect(page.locator(".hand-sheet")).toHaveCount(0);

  // The near seat's hand is not a sheet on a phone: it peeks up from the
  // bottom edge instead of sitting behind a button.
  await expect(page.locator("#hand-toggle")).toBeHidden();
  await expect(page.locator(".phone-hand .self-hand-zone")).toBeAttached();
});
