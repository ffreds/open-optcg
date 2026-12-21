import { expect, test, type Page } from "./fixtures.js";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const appUrl = pathToFileURL(
  resolve(process.cwd(), "dist/open-optcg.html"),
).href;

async function watchASimulation(page: Page): Promise<void> {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await page.locator('[data-seat-pilot="p1"][data-pilot="ai"]').click();
  await page.locator("#open-matchup-config").click();
  await page.locator("#seed").fill("simulate-e2e");
  await page.locator("#starting-player").selectOption("p1");
  await page.locator("#matchup-config [data-close-dialog]").last().click();
  await page.getByRole("button", { name: "AI vs AI", exact: true }).click();
  await page.locator("#agents-watch").click();
  await expect(page.locator(".simulate-bar")).toBeVisible();
  await page.locator("#simulate-play").click();
  await expect(page.locator("#simulate-play")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
}

async function playUntilTheHandsAreDealt(page: Page): Promise<void> {
  await page.locator("#simulate-play").click();
  await expect(page.locator(".hand-zone .game-card").first()).toBeVisible();
  await page.locator("#simulate-play").click();
  await expect(page.locator("#simulate-play")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
}

test("a seat's heading is the choice of who plays it, and says what that starts", async ({
  page,
}) => {
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();

  await expect(
    page.locator('.deck-column[data-seat="p1"] .seat-heading'),
  ).toHaveText("You/AI/Claude");
  await expect(
    page.getByRole("button", { name: "Start match", exact: true }),
  ).toBeVisible();

  const asAgent = page.locator('[data-seat-pilot="p1"][data-pilot="ai"]');
  await asAgent.click();
  await expect(asAgent).toHaveAttribute("aria-pressed", "true");
  await expect(asAgent).toHaveClass(/picked/);
  await expect(
    page.locator('[data-seat-pilot="p1"][data-pilot="you"]'),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("button", { name: "AI vs AI", exact: true }),
  ).toBeVisible();

  await page.locator('[data-seat-pilot="p1"][data-pilot="you"]').click();
  await expect(
    page.getByRole("button", { name: "Start match", exact: true }),
  ).toBeVisible();
});

test("a simulated match is watched from one side, with both hands up", async ({
  page,
}) => {
  await watchASimulation(page);
  await playUntilTheHandsAreDealt(page);

  await expect(page.locator(".revealed-hand .game-card").first()).toBeVisible();
  await expect(
    page.locator(".opponent-hand-zone .physical-card-back"),
  ).toHaveCount(0);
  await expect(page.locator(".dismissable-choice-modal")).toHaveCount(0);
  const notice = page.locator(".spectator-notice");
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("button")).toHaveCount(0);
  await expect
    .poll(() => notice.evaluate((panel) => getComputedStyle(panel).overflowY))
    .toBe("auto");
  const flags = async (): Promise<[string, string]> =>
    page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return [
        style.getPropertyValue("--flag").trim(),
        style.getPropertyValue("--opp-flag").trim(),
      ];
    });
  const [selfFlag, oppFlag] = await flags();
  expect(selfFlag).not.toBe(oppFlag);
  const edge = await notice.evaluate(
    (panel) => getComputedStyle(panel).borderTopColor,
  );
  const side = (await notice.getAttribute("class")) ?? "";
  const expected = await page.evaluate(
    (colour) => {
      const probe = document.createElement("span");
      probe.style.color = colour;
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    },
    side.includes("on-opponent") ? oppFlag : selfFlag,
  );
  expect(edge).toBe(expected);

  await page.locator(".self-board .mat-leader .game-card").click();
  await expect(page.locator(".card-detail-dialog")).toBeVisible();
  await page.locator(".card-detail-close").click();
  // Their hand peeks down from the top edge and comes down whole under the
  // pointer; the match keeps redrawing it while the agents play, so the card
  // is clicked directly rather than through a hover that never settles.
  await page
    .locator(".revealed-hand .game-card")
    .first()
    .evaluate((card) => {
      (card as HTMLElement).click();
    });
  await expect(page.locator(".card-detail-dialog")).toBeVisible();
  await page.locator(".card-detail-close").click();
  await expect(page.locator(".card-detail-dialog")).toHaveCount(0);

  const ownLeader = page.locator(".self-board .mat-leader");
  const theme = async (): Promise<string> =>
    page.evaluate(() => document.documentElement.dataset.theme ?? "");
  const before = await ownLeader.textContent();
  const beforeTheme = await theme();
  await page.locator("#simulate-swap").click();
  await expect(ownLeader).not.toHaveText(before ?? "");
  await expect.poll(theme).not.toBe(beforeTheme);
  await page.locator("#simulate-swap").click();
  await expect(ownLeader).toHaveText(before ?? "");
  await expect.poll(theme).toBe(beforeTheme);
});

test("the strip stops the agents and sets the beat they play at", async ({
  page,
}) => {
  await watchASimulation(page);
  const position = page.locator(".simulate-bar .replay-position");
  const applied = async (): Promise<number> =>
    Number((await position.textContent())?.replace(/\D/g, "") ?? "0");

  const held = await applied();
  await page.waitForTimeout(1500);
  expect(await applied()).toBe(held);

  await expect(page.locator("#simulate-pace")).toHaveText("1x");
  await page.locator("#simulate-pace").click();
  await expect(page.locator("#simulate-pace")).toHaveText("2x");
  await page.locator("#simulate-play").click();
  await expect.poll(applied, { timeout: 15000 }).toBeGreaterThan(held + 3);

  await page.locator("#simulate-play").click();
  await expect(page.locator("#simulate-play")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  const stopped = await applied();
  await page.waitForTimeout(1500);
  expect(await applied()).toBe(stopped);
});

test("a watcher can sit down in the game being watched", async ({ page }) => {
  await watchASimulation(page);
  await playUntilTheHandsAreDealt(page);
  const played = Number(
    (
      (await page.locator(".simulate-bar .replay-position").textContent()) ?? ""
    ).replace(/\D/g, ""),
  );
  expect(played).toBeGreaterThan(1);

  await page.locator("#simulate-takeover").click();

  await expect(page.locator(".simulate-bar")).toHaveCount(0);
  await expect(page.locator(".revealed-hand")).toHaveCount(0);
  await expect(page.locator(".spectator-notice")).toHaveCount(0);
  await expect(page.locator(".game-shell")).toBeVisible();

  await page.locator("#history-toggle").click();
  await expect
    .poll(() => page.locator(".history-entry").count())
    .toBeGreaterThanOrEqual(played);
});

test("a simulation plays itself to a finish, with nothing thrown over the board", async ({
  page,
}) => {
  test.setTimeout(240000);
  await page.goto(appUrl);
  await expect(page.locator("#setup-form")).toBeVisible();
  await page.locator('[data-seat-pilot="p1"][data-pilot="ai"]').click();
  await page.locator("#open-matchup-config").click();
  await page.locator("#seed").fill("match-f27275158584c9c5");
  await page.locator("#starting-player").selectOption("p1");
  await page.locator("#matchup-config [data-close-dialog]").last().click();
  await page.getByRole("button", { name: "AI vs AI", exact: true }).click();
  await page.locator("#agents-watch").click();
  await expect(page.locator(".simulate-bar")).toBeVisible();
  await page.locator("#simulate-pace").click();
  await expect(page.locator("#simulate-pace")).toHaveText("2x");

  await expect(page.locator(".spectator-notice")).toBeVisible();

  const result = page.locator(".command-surface .result");
  await expect(result).toBeVisible({ timeout: 200000 });
  await expect(result).toContainText("Match complete");
  await expect(page.locator(".opponent-action-modal")).toHaveCount(0);
  await expect(page.locator("#simulate-play")).toBeDisabled();

  await page.locator("#history-toggle").click();
  await expect(page.locator(".history-modal")).toContainText("Turn 1");
});
