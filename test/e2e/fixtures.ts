import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";
export type { Browser, Page } from "@playwright/test";

/**
 * The suite was written against the opponent's moves arriving as a dialog
 * that waits for OK, which is the one mode where a test can stop on each
 * move; a player's browser starts in the quick log instead
 * (opponent-moves.ts). A test of the log sets the key back itself.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      try {
        if (!localStorage.getItem("open-optcg.opponent-moves"))
          localStorage.setItem("open-optcg.opponent-moves", "popup");
      } catch {
        // A page with no storage plays in the default mode.
      }
    });
    await use(page);
  },
});
