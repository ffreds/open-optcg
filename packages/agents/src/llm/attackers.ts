import type { GameObservation } from "@one-piece-sim/protocol";

type BoardCard = GameObservation["self"]["board"][number];

export function attacksCharactersOnly(card: BoardCard, turn: number): boolean {
  return (
    card.playedTurn === turn &&
    !card.effectiveKeywords.includes("Rush") &&
    card.effectiveKeywords.includes("Rush: Character")
  );
}
