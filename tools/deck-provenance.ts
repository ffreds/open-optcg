import {
  communityDeckCardRows,
  deckCardRows,
  formatDeckCardRows,
  validateDeckCardRows,
} from "@one-piece-sim/decks";

const checkOnly = process.argv.includes("--check");
const errors = validateDeckCardRows();

if (!checkOnly) {
  process.stdout.write(
    `${JSON.stringify(
      {
        schemaVersion: 2,
        rows: formatDeckCardRows,
        communityRows: communityDeckCardRows,
        errors,
      },
      null,
      2,
    )}\n`,
  );
} else if (errors.length === 0) {
  process.stdout.write(
    `Deck provenance valid: ${deckCardRows.length} identities\n`,
  );
} else {
  process.stderr.write(`${errors.join("\n")}\n`);
  process.exitCode = 1;
}
