import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Keep dist-tsc, ml/*, worktrees, and .scratch ignored here; typed-lint skips .git/info/exclude and OOMs, fails, or resolves stale .d.ts.
  {
    ignores: [
      "dist/**",
      "dist-tsc/**",
      "packages/*/dist/**",
      "node_modules/**",
      "ml/.venv/**",
      "ml/checkpoints/**",
      "ml/data/**",
      ".claude/worktrees/**",
      "worktrees/**",
      ".scratch/**",
    ],
  },
  eslint.configs.recommended,
  {
    files: ["**/*.ts"],
    extends: [...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use the serialized engine RNG.",
        },
      ],
    },
  },
  ...layerZones({
    protocol: [],
    cards: ["protocol"],
    decks: ["cards", "protocol"],
    "engine-core": ["cards", "protocol"],
    agents: ["cards", "decks", "engine-core", "protocol"],
  }),
);

function layerZones(allowed) {
  const packages = [
    "agents",
    "cards",
    "cli",
    "decks",
    "engine-core",
    "protocol",
    "web",
  ];
  return Object.entries(allowed).map(([name, allows]) => ({
    files: [`packages/${name}/src/**/*.ts`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: packages
            .filter((other) => other !== name && !allows.includes(other))
            .map((other) => ({
              group: [`@one-piece-sim/${other}`, `@one-piece-sim/${other}/*`],
              message: `${name} sits below ${other} in the layering; see the note in eslint.config.js.`,
            })),
        },
      ],
    },
  }));
}
