export interface UnimplementedClause {
  cardNumber: string;
  clause: string;
  reason: string;
}

export const UNIMPLEMENTED_CLAUSES: readonly UnimplementedClause[] = [];

export function unimplementedClauses(cardNumber: string): readonly string[] {
  return UNIMPLEMENTED_CLAUSES.filter(
    (entry) => entry.cardNumber === cardNumber,
  ).map((entry) => entry.clause);
}
