import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "compact-browser-check.e2e.ts",
  reporter: "line",
  use: { ...devices["Desktop Chrome"], screenshot: "only-on-failure" },
});
