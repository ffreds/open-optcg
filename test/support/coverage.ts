import { printedClauses, type ClauseId } from "@one-piece-sim/cards";

export function covers(cardNumber: string, ...clauses: ClauseId[]): void {
  const printed = printedClauses(cardNumber);
  if (clauses.length === 0) {
    throw new Error(
      `covers("${cardNumber}") declares no clause; printed: ${printed.join(", ") || "(none)"}`,
    );
  }
  for (const clause of clauses) {
    if (!printed.includes(clause)) {
      throw new Error(
        `covers("${cardNumber}", "${clause}"): ${cardNumber} does not print that clause; printed: ${printed.join(", ") || "(none)"}`,
      );
    }
  }
}
