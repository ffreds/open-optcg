import {
  cardAttributes,
  type CardDatabase,
  cards as defaultCardDatabase,
  hasCardAttribute,
  hasCardType,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import type { CardInstance, GameState, PlayerState } from "./model.js";
import { addDonFromDeck, fieldDonCount, returnDonToDeck } from "./don.js";
import { effectiveCost } from "./queries.js";
import {
  applyAfterRest,
  createEnelSearch,
  createPuddingSearch,
  createSupernovaSearch,
  drawCards,
  fieldStrawHatCount,
  isSlash,
  leaderInstanceId,
  type OnPlayResult,
  opponentOf,
  restEffect,
  searchBigMomTopThree,
  searchImpelDownTopThree,
  searchTopFive,
} from "./effects.js";

interface OnPlayHandlerContext {
  state: GameState;
  player: PlayerState;
  playerId: PlayerId;
  source: CardInstance;
  db: CardDatabase;
}

type OnPlayHandler = (context: OnPlayHandlerContext) => OnPlayResult;

/** Fresh each call: a caller is free to push onto the events it is handed. */
export const noOnPlay = (): OnPlayResult => ({ pending: null, events: [] });

const searchImpelDownOnPlay: OnPlayHandler = ({
  state,
  playerId,
  source,
  db,
}) => {
  return {
    pending: searchImpelDownTopThree(state, playerId, source, db),
    events: [],
  };
};

const ON_PLAY_HANDLERS = new Map<string, OnPlayHandler>([
  [
    "OP12-071",
    ({ state, playerId, source, db }) => {
      return {
        pending: createPuddingSearch(state, playerId, source, db),
        events: [],
      };
    },
  ],
  [
    "OP15-118",
    ({ state, playerId, source }) => {
      if (fieldDonCount(state, playerId) < 1)
        return { pending: null, events: [] };
      const events: PublicEvent[] = [];
      returnDonToDeck(state, playerId, 1, source, events);
      return { pending: createEnelSearch(state, playerId, source), events };
    },
  ],
  ["OP16-034", searchImpelDownOnPlay],
  ["OP16-026", searchImpelDownOnPlay],
  [
    "OP16-048",
    ({ state, player, playerId, source }) => {
      const events = hasCardType(player.leaderCardNumber, "Impel Down")
        ? drawCards(state, playerId, 1, source.cardNumber)
        : [];
      const eligibleInstanceIds = player.hand
        .filter((card) => card.cardNumber === "OP16-042")
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "free-play",
                playerId,
                sourceCardNumber: "OP16-048",
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events,
      };
    },
  ],
  [
    "OP16-045",
    ({ player, playerId, source, db }) => {
      // Bandai OP16-045#1: Crocodile itself counts as one of 'your Characters' and may pay.
      const eligibleInstanceIds = player.board
        .filter((card) => (db.require(card.cardNumber).cost ?? 0) >= 2)
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "return-own-for-free-play",
                playerId,
                sourceCardNumber: "OP16-045",
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "EB03-032",
    ({ state, player, playerId, source, db }) => {
      const eligibleInstanceIds = [
        ...(db.require(player.leaderCardNumber).name === "Charlotte Katakuri"
          ? [leaderInstanceId(playerId)]
          : []),
        ...player.board
          .filter(
            (card) => db.require(card.cardNumber).name === "Charlotte Katakuri",
          )
          .map((card) => card.instanceId),
      ];
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "st34-power-boost",
                playerId,
                sourceCardNumber: "EB03-032",
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
                amount: 2000,
                expiresAtTurn: state.turn,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "EB03-035",
    ({ state, playerId }) => {
      if (
        fieldDonCount(state, playerId) <=
        fieldDonCount(state, opponentOf(playerId))
      ) {
        addDonFromDeck(state, playerId, 1, "rested");
      }
      return { pending: null, events: [] };
    },
  ],
  [
    "ST34-002",
    ({ state, player, playerId, source }) => {
      const targetPlayerId = opponentOf(playerId);
      if (hasCardType(player.leaderCardNumber, "Big Mom Pirates")) {
        addDonFromDeck(state, playerId, 1, "rested");
      }
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => effectiveCost(state, targetPlayerId, card) <= 2)
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "ko-character",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST34-003",
    ({ state, playerId, source, db }) => {
      return {
        pending: searchBigMomTopThree(state, playerId, source, db),
        events: [],
      };
    },
  ],
  [
    "ST34-004",
    ({ state, player, playerId, source }) => {
      const targetPlayerId = opponentOf(playerId);
      return {
        pending:
          fieldDonCount(state, playerId) >= 4 && player.hand.length > 0
            ? {
                kind: "st34-discard",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds: player.hand.map((card) => card.instanceId),
                after: "linlin",
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST33-001",
    ({ player, playerId, source }) => {
      if (player.hand.length === 0) return noOnPlay();
      return {
        pending: {
          kind: "navy-discard",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds: player.hand.map((card) => card.instanceId),
          remaining: 1,
          optional: true,
          after: { kind: "draw", count: 1 },
        },
        events: [],
      };
    },
  ],
  [
    "ST33-003",
    ({ state, player, playerId, source }) => {
      if (player.hand.length === 0) return noOnPlay();
      const targetPlayerId = opponentOf(playerId);
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => effectiveCost(state, targetPlayerId, card) <= 2)
        .map((card) => card.instanceId);
      return {
        pending: {
          kind: "navy-discard",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds: player.hand.map((card) => card.instanceId),
          remaining: 1,
          optional: true,
          after: {
            kind: "bottom-deck",
            targetPlayerId,
            eligibleInstanceIds,
            remaining: 2,
          },
        },
        events: [],
      };
    },
  ],
  [
    "ST33-005",
    ({ player, playerId, source, db }) => {
      const eligibleInstanceIds = player.hand
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            definition.category === "character" &&
            definition.types.includes("Navy") &&
            definition.name !== "Monkey.D.Garp" &&
            (definition.power ?? 99_999) <= 8000
          );
        })
        .map((card) => card.instanceId);
      return {
        pending:
          hasCardType(player.leaderCardNumber, "Navy") &&
          eligibleInstanceIds.length > 0
            ? {
                kind: "free-play",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "OP12-043",
    ({ state, player, playerId, source }) => {
      if (player.hand.length === 0) return noOnPlay();
      const targetPlayerId = opponentOf(playerId);
      const eligibleInstanceIds = state.players[targetPlayerId].board.map(
        (card) => card.instanceId,
      );
      return {
        pending: {
          kind: "navy-discard",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds: player.hand.map((card) => card.instanceId),
          remaining: 1,
          optional: true,
          after: {
            kind: "prevent-attack",
            targetPlayerId,
            eligibleInstanceIds,
            expiresAtTurn: state.turn + 1,
            remaining: 1,
          },
        },
        events: [],
      };
    },
  ],
  [
    "OP12-047",
    ({ player, playerId, source }) => {
      if (player.hand.length === 0) return noOnPlay();
      return {
        pending: {
          kind: "navy-discard",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
          eligibleInstanceIds: player.hand.map((card) => card.instanceId),
          remaining: 1,
          optional: true,
          after: { kind: "none" },
        },
        events: [],
      };
    },
  ],
  [
    "OP10-103",
    ({ player, playerId, source }) => {
      return {
        pending:
          player.life.length > 0
            ? {
                kind: "bege-life-swap",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                stage: "take-life",
                eligibleInstanceIds: player.life.map((card) => card.instanceId),
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "OP10-111",
    ({ state, playerId, source, db }) => {
      return {
        pending: createSupernovaSearch(state, playerId, source, false, db),
        events: [],
      };
    },
  ],
  [
    "P-085",
    ({ state, player, playerId, source }) => {
      const targetPlayerId = opponentOf(playerId);
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => effectiveCost(state, targetPlayerId, card) <= 4)
        .map((card) => card.instanceId);
      return {
        pending:
          hasCardType(player.leaderCardNumber, "Supernovas") &&
          player.life.length <= state.players[targetPlayerId].life.length &&
          eligibleInstanceIds.length > 0
            ? {
                kind: "move-character-to-life",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST36-004",
    ({ player, playerId, source, db }) => {
      const eligibleInstanceIds = player.hand
        .filter((card) =>
          db.require(card.cardNumber).types.includes("Supernovas"),
        )
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "discard-supernova-draw-two",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "OP01-016",
    ({ state, playerId, source, db }) => {
      return {
        pending: searchTopFive(state, playerId, source, "Nami", db),
        events: [],
      };
    },
  ],
  [
    "ST31-001",
    ({ state, player, playerId, source, db }) => {
      const events = drawCards(state, playerId, 1, source.cardNumber);
      const eligibleInstanceIds = player.hand
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            definition.category === "character" &&
            definition.name !== "Sanji" &&
            definition.types.includes("Straw Hat Crew") &&
            definition.cost !== null &&
            definition.cost <= 5
          );
        })
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "free-play",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events,
      };
    },
  ],
  [
    "ST31-002",
    ({ state, player, playerId, source, db }) => {
      const events = drawCards(state, playerId, 1, source.cardNumber);
      const eligibleInstanceIds = player.hand
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            definition.category !== "event" &&
            definition.types.includes("Straw Hat Crew") &&
            definition.cost === 1
          );
        })
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "free-play",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events,
      };
    },
  ],
  [
    "ST31-004",
    ({ state, playerId, source, db }) => {
      const remaining = fieldStrawHatCount(state, playerId, db);
      const targetPlayerId = playerId === "p1" ? "p2" : "p1";
      return {
        pending:
          remaining > 0 && state.players[targetPlayerId].board.length > 0
            ? {
                kind: "reduce-power",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                amount: -1000,
                expiresAtTurn: state.turn,
                remaining,
                applyAllAtOnce: true,
                resumePhase: "main",
                resumePlayerId: playerId,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "P-101",
    ({ player, playerId, source }) => {
      return {
        pending:
          player.restedDon.length > 0
            ? {
                kind: "give-rested-don",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds: [leaderInstanceId(playerId)],
                maxCount: 1,
                resumePhase: "main",
                resumePlayerId: playerId,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST32-001",
    ({ player, playerId, source, db }) => {
      return {
        pending:
          isSlash(player.leaderCardNumber, db) &&
          (player.activeDon.length > 0 || !player.leaderRested)
            ? {
                kind: "kinemon-cost",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST32-002",
    ({ state, playerId, source, db }) => {
      const events = drawCards(state, playerId, 1, source.cardNumber);
      const targetPlayerId = opponentOf(playerId);
      // Checks printed base cost intentionally, not effectiveCost; cost-raising auras must not lift a target out of this lock.
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => (db.require(card.cardNumber).cost ?? 0) <= 6)
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "prevent-rest",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
                expiresAtTurn: state.turn + 1,
              }
            : null,
        events,
      };
    },
  ],
  [
    "ST32-003",
    ({ player, playerId, source, db }) => {
      if (!isSlash(player.leaderCardNumber, db))
        return { pending: null, events: [] };
      const eligibleInstanceIds = player.hand
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            definition.category === "character" &&
            definition.cost !== null &&
            definition.cost <= 5 &&
            (definition.name === "Perona" ||
              cardAttributes(definition).includes("Slash"))
          );
        })
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "free-play",
                playerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST32-004",
    ({ state, playerId, source }) => {
      return {
        pending: restEffect(state, playerId, source, 2, 2),
        events: [],
      };
    },
  ],
  [
    "ST32-005",
    ({ state, player, playerId, source, db }) => {
      if (!hasCardAttribute(player.leaderCardNumber, "Slash")) {
        return { pending: null, events: [] };
      }
      const targetPlayerId = playerId === "p1" ? "p2" : "p1";
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => {
          const definition = db.require(card.cardNumber);
          return (
            !card.rested &&
            (card.cannotRestUntilTurn ?? -1) < state.turn &&
            (definition.cost ?? 0) <= 2
          );
        })
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length === 0
            ? null
            : {
                kind: "rest-character",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              },
        events: [],
      };
    },
  ],
  [
    "OP12-031",
    ({ state, playerId, source }) => {
      const pending = restEffect(
        state,
        playerId,
        source,
        6,
        1,
        "give-three-don-to-leader",
        "base",
      );
      return {
        pending,
        events: pending
          ? []
          : applyAfterRest(state, playerId, "give-three-don-to-leader"),
      };
    },
  ],
  [
    "ST24-005",
    ({ state, playerId, source }) => {
      const pending = restEffect(
        state,
        playerId,
        source,
        5,
        1,
        "schedule-active-don",
      );
      return {
        pending,
        events: pending
          ? []
          : applyAfterRest(state, playerId, "schedule-active-don"),
      };
    },
  ],
  [
    "OP15-036",
    ({ state, playerId, source }) => {
      const targetPlayerId = opponentOf(playerId);
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter(
          (card) =>
            card.rested && effectiveCost(state, targetPlayerId, card) <= 4,
        )
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "ko-character",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST35-001",
    ({ state, playerId, source, db }) => {
      const targetPlayerId = playerId === "p1" ? "p2" : "p1";
      const eligibleInstanceIds = state.players[targetPlayerId].board
        .filter((card) => (db.require(card.cardNumber).power ?? 0) <= 2000)
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length === 0
            ? null
            : {
                kind: "ko-character",
                playerId,
                targetPlayerId,
                sourceCardNumber: source.cardNumber,
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds,
              },
        events: [],
      };
    },
  ],
  [
    "P-105",
    ({ player, playerId, source }) => {
      const eligibleInstanceIds = [player.life[0], player.life.at(-1)]
        .filter((card): card is CardInstance => Boolean(card))
        .map((card) => card.instanceId);
      return {
        pending:
          eligibleInstanceIds.length > 0
            ? {
                kind: "p105-life-cost",
                playerId,
                sourceCardNumber: "P-105",
                sourceInstanceId: source.instanceId,
                eligibleInstanceIds: [...new Set(eligibleInstanceIds)],
              }
            : null,
        events: [],
      };
    },
  ],
  [
    "ST36-002",
    ({ state, player, playerId, source }) => {
      if (
        state.turnPlayerId !== playerId ||
        !hasCardType(player.leaderCardNumber, "Kid Pirates") ||
        player.deck.length === 0
      ) {
        return noOnPlay();
      }
      return {
        pending: {
          kind: "add-top-deck-to-life",
          playerId,
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
        },
        events: [],
      };
    },
  ],
]);

export const onPlayHandlerCards = (): string[] => [...ON_PLAY_HANDLERS.keys()];

export const hasOnPlayHandler = (cardNumber: string): boolean =>
  ON_PLAY_HANDLERS.has(cardNumber);

export function runOnPlayHandler(
  state: GameState,
  playerId: PlayerId,
  source: CardInstance,
  db: CardDatabase = defaultCardDatabase,
): OnPlayResult {
  const handler = ON_PLAY_HANDLERS.get(source.cardNumber);
  if (!handler) return noOnPlay();
  return handler({
    state,
    player: state.players[playerId],
    playerId,
    source,
    db,
  });
}
