import type {
  CardZoneName,
  PlayerId,
  PublicEvent,
} from "@one-piece-sim/protocol";
import type { CardInstance, GameState } from "./model.js";
import { faceUpLifeBanksToDeck } from "./static-abilities.js";

export function bankDamagedLifeCard(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  db?: Parameters<typeof faceUpLifeBanksToDeck>[2],
): PublicEvent[] {
  const toDeck =
    card.faceUp === true && faceUpLifeBanksToDeck(state, playerId, db);
  const landed = { instanceId: card.instanceId, cardNumber: card.cardNumber };
  if (toDeck) {
    state.players[playerId].deck.push(landed);
  } else {
    state.players[playerId].hand.push(landed);
  }
  return [
    {
      type: "card-moved",
      playerId,
      cardInstanceId: card.instanceId,
      cardNumber: card.cardNumber,
      from: "life",
      to: toDeck ? "deck" : "hand",
      position: toDeck ? "bottom" : "top",
      ...(card.faceUp !== true && !toDeck
        ? { identityVisibleTo: playerId }
        : {}),
    },
  ];
}

export type LifePosition = "top" | "bottom";

function lifePositionOf(index: number): LifePosition {
  return index === 0 ? "top" : "bottom";
}

export function addToLife(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
  options: {
    from: CardZoneName;
    position?: LifePosition;
    faceUp?: boolean;
    sourceCardNumber?: string;
  },
): PublicEvent[] {
  const { from, position = "top", faceUp = false, sourceCardNumber } = options;
  // Omit faceUp when false rather than storing faceUp: false so face-down cards match setup instances and preserve state hashes.
  const entry: CardInstance = {
    instanceId: card.instanceId,
    cardNumber: card.cardNumber,
    ...(faceUp ? { faceUp: true } : {}),
  };
  const life = state.players[playerId].life;
  if (position === "top") life.unshift(entry);
  else life.push(entry);
  return [
    {
      type: "card-moved",
      playerId,
      // Face-down Life placements are hidden even from the owner, so only face-up placements expose instanceId and cardNumber.
      cardInstanceId: faceUp ? entry.instanceId : null,
      cardNumber: faceUp ? entry.cardNumber : null,
      from,
      to: "life",
      position,
      faceUp,
      ...(sourceCardNumber ? { sourceCardNumber } : {}),
    },
  ];
}

export function takeFromLife(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  options: { to: CardZoneName; sourceCardNumber?: string },
): { card: CardInstance; events: PublicEvent[] } | null {
  const life = state.players[playerId].life;
  const index = life.findIndex((card) => card.instanceId === instanceId);
  if (index < 0) return null;
  const position = lifePositionOf(index);
  const [card] = life.splice(index, 1);
  if (!card) return null;
  return {
    card,
    events: [
      {
        type: "card-moved",
        playerId,
        cardInstanceId: card.instanceId,
        cardNumber: card.cardNumber,
        from: "life",
        to: options.to,
        position,
        ...(options.sourceCardNumber
          ? { sourceCardNumber: options.sourceCardNumber }
          : {}),
        ...(card.faceUp !== true && options.to === "hand"
          ? { identityVisibleTo: playerId }
          : {}),
      },
    ],
  };
}

export function takeLifeAt(
  state: GameState,
  playerId: PlayerId,
  position: LifePosition,
  options: { to: CardZoneName; sourceCardNumber?: string },
): { card: CardInstance; events: PublicEvent[] } | null {
  const life = state.players[playerId].life;
  const card = position === "top" ? life[0] : life.at(-1);
  if (!card) return null;
  return takeFromLife(state, playerId, card.instanceId, options);
}

export function dealDamage(
  state: GameState,
  playerId: PlayerId,
  banish = false,
): PublicEvent[] {
  if (state.pendingTrigger) {
    throw new Error("PENDING_TRIGGER_ALREADY_OPEN");
  }
  const player = state.players[playerId];
  const damaged = player.life.shift();
  if (!damaged) {
    const winner: PlayerId = playerId === "p1" ? "p2" : "p1";
    state.phase = "finished";
    state.winner = winner;
    state.resultReason = "life";
    return [{ type: "game-ended", winner, reason: "life" }];
  }
  if (banish) {
    player.trash.push(damaged);
    return [
      { type: "damage-taken", playerId, lifeRemaining: player.life.length },
      {
        type: "card-moved",
        playerId,
        cardInstanceId: damaged.instanceId,
        cardNumber: damaged.cardNumber,
        from: "life",
        to: "trash",
      },
    ];
  }
  state.pendingTrigger = { playerId, card: damaged, fromEffect: true };
  return [
    { type: "damage-taken", playerId, lifeRemaining: player.life.length },
  ];
}

export function flipLife(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  faceUp: boolean,
  sourceCardNumber?: string,
): PublicEvent[] {
  const life = state.players[playerId].life;
  const index = life.findIndex((card) => card.instanceId === instanceId);
  const card = life[index];
  if (!card || (card.faceUp === true) === faceUp) return [];
  card.faceUp = faceUp;
  return [
    {
      type: "life-flipped",
      playerId,
      cardInstanceId: card.instanceId,
      cardNumber: faceUp ? card.cardNumber : null,
      faceUp,
      position: lifePositionOf(index),
      ...(sourceCardNumber ? { sourceCardNumber } : {}),
    },
  ];
}
