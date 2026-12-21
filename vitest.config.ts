import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      "dist-tsc/**",
      ".claude/worktrees/**",
      "worktrees/**",
    ],
    testTimeout: 30_000,
    setupFiles: ["test/support/printed-text-setup.ts"],
    // @mozilla-ai/otari@0.4.0 emits extensionless ESM imports Node rejects if externalized; deps.optimizer.ssr fails on workspace deps.
    server: { deps: { inline: ["@mozilla-ai/otari"] } },
  },
});
