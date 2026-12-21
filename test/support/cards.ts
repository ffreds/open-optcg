import type { BoardCard, CardInstance } from "@one-piece-sim/engine-core";

export function character(
  instanceId: string,
  cardNumber: string,
  overrides: Partial<Omit<BoardCard, "instanceId" | "cardNumber">> = {},
): BoardCard {
  return {
    instanceId,
    cardNumber,
    rested: false,
    playedTurn: 1,
    attachedDon: [],
    powerModifiers: [],
    ...overrides,
  };
}

export function instance(
  instanceId: string,
  cardNumber: string,
  overrides: Partial<Omit<CardInstance, "instanceId" | "cardNumber">> = {},
): CardInstance {
  return { instanceId, cardNumber, ...overrides };
}

export function copies(
  count: number,
  cardNumber: string,
  prefix = cardNumber.toLowerCase(),
): CardInstance[] {
  return Array.from({ length: count }, (_, index) =>
    instance(`${prefix}-${index + 1}`, cardNumber),
  );
}
