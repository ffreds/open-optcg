import {
  type CardDatabase,
  cards as defaultCardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { BoardCard, GameState } from "./model.js";
import type { ReplacementProgram } from "./mechanics/types.js";
import { restLocked } from "./board.js";
import { fieldDonCount } from "./don.js";
import {
  type CardSelector,
  type CardZone,
  type MechanicEffect,
  OWN_CARDS_ZONES,
  type PlayerRef,
} from "./mechanic-dsl.js";
import { conditionMatches, selectCards } from "./mechanic-conditions.js";
import { effectsNegated } from "./static-abilities.js";

// Injected at startup by mechanics/index.ts to break a circular import through every set module.
export let replacementRegistry: ReadonlyMap<string, ReplacementProgram> =
  new Map();

export function registerReplacementPrograms(
  registry: ReadonlyMap<string, ReplacementProgram>,
): void {
  replacementRegistry = registry;
}

export interface EligibleReplacement {
  protector: BoardCard;
  entry: ReplacementProgram;
}

export type RemovalCause = "effect" | "battle";

export function eligibleReplacements(
  state: GameState,
  sourcePlayerId: PlayerId,
  targetPlayerId: PlayerId,
  target: BoardCard,
  db: CardDatabase = defaultCardDatabase,
  cause: RemovalCause = "effect",
  removalKind: "ko" | "off-field" = "ko",
): EligibleReplacement[] {
  const byOpponent = sourcePlayerId !== targetPlayerId;
  const eligible: EligibleReplacement[] = [];
  const protectors: readonly BoardCard[] = [
    {
      instanceId: `${targetPlayerId}-leader`,
      cardNumber: state.players[targetPlayerId].leaderCardNumber,
    } as BoardCard,
    ...state.players[targetPlayerId].board,
    ...(state.players[targetPlayerId].installedReplacements ?? [])
      .filter(
        (entry) =>
          entry.expiresAtTurn >= state.turn &&
          (entry.protects?.includes(target.instanceId) ?? true),
      )
      .map(
        (entry) =>
          ({
            instanceId: `${targetPlayerId}-installed-${entry.cardNumber}`,
            cardNumber: entry.cardNumber,
          }) as BoardCard,
      ),
  ];
  for (const protector of protectors) {
    const entry = replacementRegistry.get(protector.cardNumber);
    if (!entry) continue;
    if (effectsNegated(state, protector.instanceId)) continue;
    const anyKo = entry.alsoAnyKo === true && removalKind === "ko";
    if (
      !anyKo &&
      entry.opponentEffectOnly &&
      (!byOpponent || cause === "battle")
    ) {
      continue;
    }
    if (entry.opponentOnly && !byOpponent) continue;
    if (removalKind === "off-field" && entry.removal !== "off-field") continue;
    if (entry.battleOnly && cause !== "battle") continue;
    if (entry.effectOnly && cause === "battle") continue;
    if (
      entry.oncePerTurn &&
      state.oncePerTurn.includes(
        `${state.turn}:${targetPlayerId}:${protector.instanceId}:replacement`,
      )
    ) {
      continue;
    }
    if (entry.protects === undefined) {
      if (protector.instanceId !== target.instanceId) continue;
    } else if (
      !selectCards(
        state,
        { sourcePlayerId: targetPlayerId, source: target },
        { ...entry.protects, player: "self", zone: "board" },
        {},
        db,
      ).some((card) => card.instanceId === target.instanceId)
    ) {
      continue;
    } else if (
      entry.excludesSelf &&
      protector.instanceId === target.instanceId
    ) {
      continue;
    }
    if (entry.opponentTurnOnly && state.turnPlayerId === targetPlayerId) {
      continue;
    }
    if (
      entry.requires !== undefined &&
      !conditionMatches(
        state,
        { sourcePlayerId: targetPlayerId, source: target },
        entry.requires,
        {},
        db,
      )
    ) {
      continue;
    }
    if (entry.cost.kind === "trash-from-hand") {
      const payable = selectCards(
        state,
        { sourcePlayerId: targetPlayerId, source: protector },
        { ...(entry.cost.match ?? {}), player: "self", zone: "hand" },
        {},
        db,
      ).length;
      if (payable < entry.cost.count) continue;
    }
    if (entry.cost.kind === "rest-own-cards") {
      const payable = selectCards(
        state,
        { sourcePlayerId: targetPlayerId, source: protector },
        restOwnCardsSelector(entry.cost),
        {},
        db,
      ).length;
      if (payable < entry.cost.count) continue;
    }
    if (
      entry.cost.kind === "bury-from-trash" &&
      state.players[targetPlayerId].trash.length < entry.cost.count
    ) {
      continue;
    }
    if (entry.cost.kind === "rest-opponent-characters") {
      const payable = selectCards(
        state,
        { sourcePlayerId: targetPlayerId, source: protector },
        {
          player: "opponent",
          zone: "board",
          category: "character",
          rested: false,
          canRest: true,
        },
        {},
        db,
      ).length;
      if (payable < entry.cost.count) continue;
    }
    if (entry.cost.kind === "bottom-deck-own-character") {
      const payable = selectCards(
        state,
        { sourcePlayerId: targetPlayerId, source: protector },
        {
          ...(entry.cost.match ?? {}),
          player: "self",
          zone: "board",
          category: "character",
        },
        {},
        db,
      ).length;
      if (payable < entry.cost.count) continue;
    }
    if (
      (entry.cost.kind === "life-to-hand" ||
        entry.cost.kind === "trash-life") &&
      state.players[targetPlayerId].life.length < entry.cost.count
    ) {
      continue;
    }
    if (
      entry.leaderAttachedDon !== undefined &&
      state.players[targetPlayerId].leaderAttachedDon.length <
        entry.leaderAttachedDon
    ) {
      continue;
    }
    // Per ST29-008 Q&A 1, only the top Life card can turn face-up; a face-up top card blocks payment even with face-down cards below.
    const topLife = state.players[targetPlayerId].life[0];
    if (
      entry.cost.kind === "turn-life-face-up" &&
      (topLife === undefined || topLife.faceUp === true)
    ) {
      continue;
    }
    const cannotRest = protector.rested || restLocked(state, protector);
    if (
      (entry.cost.kind === "trash-from-hand" ||
        entry.cost.kind === "return-don") &&
      entry.cost.restsSelf
    ) {
      if (cannotRest) continue;
    }
    if (entry.cost.kind === "rest-self" && cannotRest) continue;
    if (
      entry.cost.kind === "rest-don" &&
      state.players[targetPlayerId].activeDon.length < entry.cost.count
    ) {
      continue;
    }
    if (
      entry.cost.kind === "return-don" &&
      fieldDonCount(state, targetPlayerId) < entry.cost.count
    ) {
      continue;
    }
    eligible.push({ protector, entry });
  }
  return eligible;
}

// Bandai Q&A: one payment covers all simultaneously removed targets (redirect=1); compute before paying cost.
export function replacementCoveredTargets(
  state: GameState,
  sourcePlayerId: PlayerId,
  protectedPlayerId: PlayerId,
  { protector, entry }: EligibleReplacement,
  candidates: readonly string[],
  db: CardDatabase,
  removalKind: "ko" | "off-field",
): string[] {
  if (entry.redirect !== undefined) return [];
  return candidates.filter((instanceId) => {
    const card = state.players[protectedPlayerId].board.find(
      (candidate) => candidate.instanceId === instanceId,
    );
    return (
      card !== undefined &&
      eligibleReplacements(
        state,
        sourcePlayerId,
        protectedPlayerId,
        card,
        db,
        "effect",
        removalKind,
      ).some((other) => other.protector.instanceId === protector.instanceId)
    );
  });
}

export function boardCardNames(
  state: GameState,
  playerId: PlayerId,
  instanceIds: readonly string[],
  db: CardDatabase,
): string {
  return instanceIds
    .flatMap((instanceId) => {
      const card = state.players[playerId].board.find(
        (candidate) => candidate.instanceId === instanceId,
      );
      return card ? [db.require(card.cardNumber).name] : [];
    })
    .join(", ");
}

function restOwnCardsSelector(cost: {
  kind: "rest-own-cards";
  count: number;
  match?: Omit<CardSelector, "player" | "zone">;
  zones?: readonly CardZone[];
  includeLeader?: boolean;
}): CardSelector {
  // OP14-029 ruling: unqualified "your cards" includes active DON!!; naming a category, zone, or Leader excludes them.
  const anyCard =
    cost.match === undefined &&
    cost.zones === undefined &&
    cost.includeLeader === undefined;
  return {
    ...(cost.match ?? {}),
    player: "self",
    zone: cost.zones ?? (cost.match === undefined ? OWN_CARDS_ZONES : "board"),
    includeLeader: cost.includeLeader ?? cost.match === undefined,
    rested: false,
    ...(anyCard ? { includeActiveDon: true as const } : {}),
  };
}

export function replacementCostEffect(
  eligible: EligibleReplacement,
  protectedPlayerIsSource: boolean,
  bind: string,
): MechanicEffect {
  if (eligible.entry.cost.kind === "ko-self") {
    return { kind: "knock-out", binding: bind, skipReplacements: true };
  }
  if (eligible.entry.cost.kind === "trash-self-and-draw") {
    const drawCount = eligible.entry.cost.draw;
    return {
      kind: "sequence",
      effects: [
        {
          kind: "move",
          binding: bind,
          to: {
            player: protectedPlayerIsSource ? "self" : "opponent",
            zone: "trash",
          },
          skipReplacements: true,
        },
        {
          kind: "draw",
          player: protectedPlayerIsSource ? "self" : "opponent",
          count: drawCount,
        },
      ],
    };
  }
  if (eligible.entry.cost.kind === "rest-self") {
    return { kind: "rest", binding: bind };
  }
  if (eligible.entry.cost.kind === "return-self-to-hand") {
    return {
      kind: "move",
      binding: bind,
      to: { player: "owner", zone: "hand" },
      skipReplacements: true,
    };
  }
  if (eligible.entry.cost.kind === "bottom-deck-self") {
    return {
      kind: "move",
      binding: bind,
      to: { player: "owner", zone: "deck", position: "bottom" },
      skipReplacements: true,
    };
  }
  if (eligible.entry.cost.kind === "trash-self") {
    return {
      kind: "move",
      binding: bind,
      to: {
        player: protectedPlayerIsSource ? "self" : "opponent",
        zone: "trash",
      },
      skipReplacements: true,
    };
  }
  const player: PlayerRef = protectedPlayerIsSource ? "self" : "opponent";
  const cost = eligible.entry.cost;
  if (cost.kind === "power-penalty") {
    return {
      kind: "modify-power",
      binding: `${bind}-threatened`,
      amount: cost.amount,
      expiresAfterTurns: 0,
    };
  }
  if (cost.kind === "trash-life") {
    return {
      kind: "select",
      selector: { player, zone: "life", position: "top" },
      bind: `${bind}-cost`,
      count: cost.count,
      effect: {
        kind: "move",
        binding: `${bind}-cost`,
        to: { player, zone: "trash" },
      },
    };
  }
  if (cost.kind === "self-power-penalty") {
    return {
      kind: "modify-power",
      binding: bind,
      amount: cost.amount,
      expiresAfterTurns: 0,
    };
  }
  if (cost.kind === "leader-power-penalty") {
    return {
      kind: "select",
      selector: { player, zone: [], includeLeader: true },
      bind: `${bind}-cost`,
      count: "all",
      effect: {
        kind: "modify-power",
        binding: `${bind}-cost`,
        amount: cost.amount,
        expiresAfterTurns: 0,
      },
    };
  }
  if (cost.kind === "rest-own-cards") {
    return {
      kind: "choose",
      selector: { ...restOwnCardsSelector(cost), player },
      bind: `${bind}-cost`,
      min: cost.count,
      max: cost.count,
      ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
      effect: { kind: "rest", binding: `${bind}-cost` },
    };
  }
  if (cost.kind === "life-to-hand") {
    return {
      kind: "select",
      selector: { player, zone: "life", position: "top" },
      bind: `${bind}-cost`,
      count: cost.count,
      effect: {
        kind: "move",
        binding: `${bind}-cost`,
        to: { player, zone: "hand" },
      },
    };
  }
  if (cost.kind === "rest-don") {
    return { kind: "rest-don", player, count: cost.count };
  }
  if (cost.kind === "rest-opponent-characters") {
    const remover: PlayerRef = player === "self" ? "opponent" : "self";
    return {
      kind: "choose",
      selector: {
        player: remover,
        zone: "board",
        category: "character",
        rested: false,
        canRest: true,
      },
      bind: `${bind}-cost`,
      min: cost.count,
      max: cost.count,
      ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
      effect: { kind: "rest", binding: `${bind}-cost` },
    };
  }
  if (cost.kind === "bottom-deck-own-character") {
    return {
      kind: "choose",
      selector: {
        ...(cost.match ?? {}),
        player,
        zone: "board",
        category: "character",
      },
      bind: `${bind}-cost`,
      min: cost.count,
      max: cost.count,
      ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
      // Cost move is not an opponent effect, preventing OP15-052 Leo from offering itself for its own cost in a loop.
      effect: {
        kind: "move",
        binding: `${bind}-cost`,
        to: { player: "owner", zone: "deck", position: "bottom" },
        skipReplacements: true,
      },
    };
  }
  if (eligible.entry.redirect === "own-life-face-down") {
    return {
      kind: "move",
      binding: `${bind}-threatened`,
      to: { player: "owner", zone: "life", position: "top" },
      skipReplacements: true,
    };
  }
  if (cost.kind === "none") {
    return { kind: "sequence", effects: [] };
  }
  if (cost.kind === "return-don") {
    // No choose prompt: mechanic-choice would suspend inside a suspended battle; offerDonReturnChoice runs post-action.
    const returnDon: MechanicEffect = {
      kind: "return-don",
      player,
      count: cost.count,
    };
    return cost.restsSelf
      ? {
          kind: "sequence",
          effects: [{ kind: "rest", binding: bind }, returnDon],
        }
      : returnDon;
  }
  if (cost.kind === "bury-from-trash") {
    return {
      kind: "choose",
      selector: { player, zone: "trash" },
      bind: `${bind}-cost`,
      min: cost.count,
      max: cost.count,
      ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
      effect: {
        kind: "move",
        binding: `${bind}-cost`,
        to: { player, zone: "deck", position: "bottom" },
      },
    };
  }
  if (cost.kind === "turn-life-face-up") {
    return {
      kind: "choose",
      selector: { player, zone: "life", position: "top", faceUp: false },
      bind: `${bind}-cost`,
      min: 1,
      max: 1,
      ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
      effect: { kind: "update", binding: `${bind}-cost`, faceUp: true },
    };
  }
  const trashFromHand: MechanicEffect = {
    kind: "choose",
    selector: { ...(cost.match ?? {}), player, zone: "hand" },
    bind: `${bind}-cost`,
    min: cost.count,
    max: cost.count,
    ...(player === "opponent" ? { chooser: "opponent" as const } : {}),
    effect: {
      kind: "move",
      binding: `${bind}-cost`,
      to: { player, zone: "trash" },
      sourceBinding: bind,
    },
  };
  return cost.restsSelf
    ? {
        kind: "sequence",
        effects: [{ kind: "rest", binding: bind }, trashFromHand],
      }
    : trashFromHand;
}
