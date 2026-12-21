import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  isOptionCardIn,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, preferAmong, WEIGHT } from "../heuristics.js";
import type { RulesPolicy } from "../policy-chain.js";
import type { PolicyModule } from "../policy-module.js";
import type { Tactics } from "../tactics.js";

const BROOK_LEADER = "OP15-022";
const DOCKING_SIX = "OP15-088";

const PLAY_MILL: ReadonlyMap<string, number> = new Map([
  ["OP15-081", 5],
  ["OP15-085", 3],
  ["OP15-082", 3],
]);
const LEADER_MILL = 4;
const DOCKING_SIX_MILL = 3;

const BROOK_DECK_RESERVE = 10;

function millOverdraws(t: Tactics, count: number): boolean {
  return t.observation.self.deckCount - count < BROOK_DECK_RESERVE;
}

function finishingTurn(t: Tactics): boolean {
  return t.observation.opponent.lifeCount === 0;
}

export function createOp15BrookDeckBudgetModule(): PolicyModule {
  return heuristics("op15-brook-deck-budget", [
    never(
      "Do not trash 4 with the Leader when it leaves the deck too thin to reach the winning turn.",
    )
      .by(WEIGHT.deck)
      .as("leader-overdraws")
      .when((t) => millOverdraws(t, LEADER_MILL) && !finishingTurn(t))
      .activate((action) => action.sourceCardNumber === BROOK_LEADER),
    never(
      "Do not play a Character whose own [On Play] trashes the deck below what the game still needs.",
    )
      .by(WEIGHT.deck)
      .as("body-overdraws")
      .play((card, t) => {
        const mill = PLAY_MILL.get(card.cardNumber);
        return mill !== undefined && millOverdraws(t, mill);
      }),
    never(
      "Do not pay Pirates Docking Six's 3-card trash when it leaves the deck too thin.",
    )
      .by(WEIGHT.deck)
      .as("docking-six-overdraws")
      .when((t) => millOverdraws(t, DOCKING_SIX_MILL))
      .effect(
        (action) =>
          action.sourceCardNumber === DOCKING_SIX &&
          action.option.kind === "confirm" &&
          action.option.choice === "apply",
      ),
  ]);
}

const LUFFY = "OP15-092";
const NAMI = "OP15-086";
const CHOPPER = "OP15-085";
const BROOK = "OP15-032";

const TRASH_CHOICE: ReadonlyMap<string, ReadonlyMap<string, number>> = new Map([
  [
    NAMI,
    new Map([
      [LUFFY, 9],
      [DOCKING_SIX, 8],
      ["OP15-087", 7],
      [BROOK, 6],
      ["OP15-089", 5],
      ["OP15-024", 4],
      [CHOPPER, 3],
      ["OP15-094", 2],
      ["EB02-017", 1],
    ]),
  ],
  [
    CHOPPER,
    new Map([
      [LUFFY, 9],
      [NAMI, 8],
      [DOCKING_SIX, 7],
      [BROOK, 6],
      ["OP15-087", 5],
      ["OP15-024", 4],
      ["OP15-089", 3],
      ["OP15-094", 2],
      ["EB02-017", 1],
    ]),
  ],
  [
    DOCKING_SIX,
    new Map([
      [CHOPPER, 4],
      ["OP15-094", 3],
      ["EB02-017", 2],
      ["OP15-081", 1],
    ]),
  ],
]);

export function createOp15BrookTrashChoiceModule(): PolicyModule {
  return heuristics("op15-brook-trash-choice", [
    preferAmong("Take the card from the trash this deck wants most.")
      .by(WEIGHT.deck)
      .effect((action) => {
        const table = TRASH_CHOICE.get(action.sourceCardNumber);
        if (!table || !isOptionCardIn(action, "self", "trash")) return false;
        const card = optionCard(action)!.card.cardNumber;
        return (table.get(card) ?? 0) + 1;
      }),
  ]);
}

const RESTAND_WORTH = 7000;

function restandTargets(t: Tactics): number {
  return t.observation.self.board.filter(
    (card) =>
      card.rested &&
      card.cardNumber !== BROOK &&
      card.currentPower >= RESTAND_WORTH,
  ).length;
}

export function createOp15BrookRestandModule(): PolicyModule {
  return heuristics("op15-brook-restand", [
    never(
      "Do not trash Brook to set a Character active unless one worth a second attack has already swung.",
    )
      .by(WEIGHT.deck)
      .as("no-restand-target")
      .when((t) => restandTargets(t) === 0)
      .activate((action) => action.sourceCardNumber === BROOK),
    preferAmong("Set the biggest rested attacker active.")
      .by(WEIGHT.deck)
      .as("restand-biggest")
      .effect((action) => {
        if (
          action.sourceCardNumber !== BROOK &&
          action.sourceCardNumber !== BROOK_LEADER
        )
          return false;
        if (!isOptionCardIn(action, "self", "board")) return false;
        const option = optionCard(action)!;
        return 1 + (option.currentPower ?? option.card.power ?? 0) / 1000;
      }),
  ]);
}

const BROOK_PROTECTED_FROM_COUNTER: ReadonlySet<string> = new Set([
  LUFFY,
  NAMI,
  DOCKING_SIX,
  "OP15-087",
]);

export function createOp15BrookCounterPolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== BROOK_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: BROOK_PROTECTED_FROM_COUNTER,
    });
  };
}
