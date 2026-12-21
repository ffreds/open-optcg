import { cards, hasCardName, type CardDatabase } from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import { fieldDonCount } from "./don.js";
import type { BoardCard, GameState } from "./model.js";
import { isRemovalImmune, leaderEffectsNegated } from "./static-abilities.js";

export function knockOut(
  state: GameState,
  ownerId: PlayerId,
  instanceId: string,
  sourceCardNumber: string,
): { card: BoardCard; events: PublicEvent[] } | undefined {
  const player = state.players[ownerId];
  const index = player.board.findIndex(
    (card) => card.instanceId === instanceId,
  );
  if (index < 0) return undefined;
  const [card] = player.board.splice(index, 1);
  if (!card) return undefined;
  player.restedDon.push(...(card.attachedDon ?? []));
  player.trash.push({
    instanceId: card.instanceId,
    cardNumber: card.cardNumber,
  });
  state.characterKoedOnTurn = {
    ...state.characterKoedOnTurn,
    [ownerId]: state.turn,
  };
  return {
    card,
    events: [
      {
        type: "character-ko",
        playerId: ownerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        sourceCardNumber,
      },
    ],
  };
}

export interface ReplacementOption {
  optionId: string;
  summary: string;
  mandatory?: true;
}

export const replacementKey = (
  state: GameState,
  playerId: PlayerId,
  ownerId: string,
): string => `${state.turn}:${playerId}:${ownerId}:replacement`;

export function rosinanteLifeProtectionAvailable(
  state: GameState,
  targetPlayerId: PlayerId,
  target: BoardCard,
): boolean {
  const player = state.players[targetPlayerId];
  return (
    player.leaderCardNumber === "OP12-061" &&
    !leaderEffectsNegated(state, targetPlayerId) &&
    hasCardName(target.cardNumber, "Trafalgar Law") &&
    player.life.length > 0 &&
    !state.oncePerTurn.includes(
      replacementKey(state, targetPlayerId, "OP12-061"),
    )
  );
}

export function applyRosinanteLifeProtection(
  state: GameState,
  targetPlayerId: PlayerId,
): PublicEvent[] {
  const player = state.players[targetPlayerId];
  const [life] = player.life.splice(0, 1);
  if (!life) return [];
  player.hand.push({
    instanceId: life.instanceId,
    cardNumber: life.cardNumber,
  });
  state.oncePerTurn.push(replacementKey(state, targetPlayerId, "OP12-061"));
  return [
    {
      type: "card-moved",
      playerId: targetPlayerId,
      cardInstanceId: life.instanceId,
      cardNumber: life.cardNumber,
      identityVisibleTo: targetPlayerId,
      from: "life",
      to: "hand",
      position: "top",
      sourceCardNumber: "OP12-061",
    },
  ];
}

export function replacementOptionsFor(
  state: GameState,
  sourcePlayerId: PlayerId,
  targetPlayerId: PlayerId,
  target: BoardCard,
  optionPrefix: string,
  db: CardDatabase = cards,
): ReplacementOption[] {
  const byOpponent = sourcePlayerId !== targetPlayerId;
  if (!byOpponent) return [];
  if (isRemovalImmune(state, targetPlayerId, target, sourcePlayerId)) return [];
  const board = state.players[targetPlayerId].board;
  const definition = db.require(target.cardNumber);
  const targetName = definition.name;
  const options: ReplacementOption[] = [];

  if (rosinanteLifeProtectionAvailable(state, targetPlayerId, target)) {
    options.push({
      optionId: `rosinante:${optionPrefix}`,
      summary: `Add the top Life card to your hand instead of K.O. ${targetName}`,
    });
  }

  if (
    definition.types.includes("Donquixote Pirates") &&
    fieldDonCount(state, targetPlayerId) >= 1
  ) {
    options.push(
      ...board
        .filter(
          (card) =>
            card.cardNumber === "OP14-061" &&
            !state.oncePerTurn.includes(
              replacementKey(state, targetPlayerId, card.instanceId),
            ),
        )
        .map((vergo) => ({
          optionId: `vergo:${optionPrefix}:${vergo.instanceId}`,
          summary: `Return 1 DON!! with Vergo instead of K.O. ${targetName}`,
        })),
    );
  }

  if (state.players[targetPlayerId].hand.length >= 2) {
    options.push(
      ...board
        .filter((card) => card.cardNumber === "OP17-045")
        .map((kyo) => ({
          optionId: `handtrash045:${optionPrefix}:${kyo.instanceId}`,
          summary: `Trash 2 cards from your hand instead of K.O. ${targetName}`,
        })),
    );
  }

  return options;
}
