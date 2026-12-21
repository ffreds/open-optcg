import type { Page } from "@playwright/test";

export async function showBuild(
  page: Page,
  seat: "p1" | "p2",
  leader: string,
  deckId: string,
): Promise<void> {
  const picker = page.locator(`#${seat}-deck-picker`);
  await picker
    .locator(`[data-builds-deck="${seat}"][data-leader="${leader}"]`)
    .click();
  await picker
    .locator(`#${seat}-deck-builds [data-build-option="${deckId}"]`)
    .click();
}

export async function editBuild(
  page: Page,
  seat: "p1" | "p2",
  leader: string,
): Promise<void> {
  await page.locator(`[data-open-picker="${seat}"]`).click();
  await page
    .locator(
      `#${seat}-deck-picker [data-builds-deck="${seat}"][data-leader="${leader}"]`,
    )
    .click();
  await page.locator(`#${seat}-deck-builds [data-edit-build]`).click();
}
