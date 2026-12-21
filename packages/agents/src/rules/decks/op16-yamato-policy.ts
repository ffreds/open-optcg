import type { GameObservation } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  optionCard,
  type PolicyDecision,
} from "../generic-policy.js";
import { heuristics, never, prefer, WEIGHT } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const SWAP_YAMATO = "OP16-098";
const EIGHT_COST_YAMATOS = new Set(["OP16-096", "OP16-097"]);

const OPENERS = new Set(["OP16-091", "OP16-092", "OP16-082", "OP16-098"]);

export function createOp16YamatoMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op16-yamato-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) => OPENERS.has(card.cardNumber)),
    keepBecause:
      "Keep a digger or OP16-098 Yamato: every payoff in the deck plays a card back out of the trash.",
    mulliganBecause:
      "Mulligan a hand with no digger and no OP16-098: the trash stays empty and the Leader's [Rush] has nothing to reach.",
  });
}

export function createOp16YamatoSwapModule(): PolicyModule {
  return heuristics("op16-yamato-swap", [
    never(
      "Attack with OP16-098 before trashing it for an 8-cost Yamato.",
    ).activate(
      (action, t) =>
        action.sourceCardNumber === SWAP_YAMATO &&
        t.couldAttack(action.sourceInstanceId),
    ),
  ]);
}

const eightCostInTrash = (observation: GameObservation): boolean =>
  observation.self.trash.some((card) =>
    EIGHT_COST_YAMATOS.has(card.cardNumber),
  );

export function createOp16YamatoSetupModule(): PolicyModule {
  return heuristics("op16-yamato-setup", [
    prefer("Trash an 8-cost Yamato for OP16-098 to swap into.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== SWAP_YAMATO) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "hand") return false;
        return EIGHT_COST_YAMATOS.has(option.card.cardNumber) &&
          !eightCostInTrash(t.observation)
          ? 1
          : false;
      }),
  ]);
}

export function createOp16YamatoHoldEightModule(): PolicyModule {
  return heuristics("op16-yamato-hold-eight", [
    never(
      "Do not cast an 8-cost Yamato from hand while OP16-098 can play one out of the trash with [Rush].",
    ).play(
      (card, t) =>
        EIGHT_COST_YAMATOS.has(card.cardNumber) &&
        (t.observation.self.board.some(
          (body) => body.cardNumber === SWAP_YAMATO,
        ) ||
          t.observation.self.hand.some(
            (held) => held.cardNumber === SWAP_YAMATO,
          )),
    ),
  ]);
}

const KINEMON = "OP16-082";
const SMALL_MOMONOSUKE = "OP16-084";
const REVIVERS = new Set(["OP16-085", "OP16-099"]);
const RECOVER_YAMATO = "OP16-097";
const DIGGERS = new Set(["OP16-091", "OP16-082"]);

const holds = (observation: GameObservation, cardNumber: string): boolean =>
  observation.self.hand.some((card) => card.cardNumber === cardNumber);

export function createOp16YamatoReviveModule(): PolicyModule {
  return heuristics("op16-yamato-revive", [
    prefer("Play OP16-098 back out of the trash, else the biggest attacker.")
      .by(WEIGHT.deck)
      .effect((action) => {
        if (!REVIVERS.has(action.sourceCardNumber)) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "trash") return false;
        if (option.card.cardNumber === SWAP_YAMATO) return 20;
        return 1 + (option.card.power ?? 0) / 1000;
      }),
  ]);
}

export function createOp16YamatoRecoverModule(): PolicyModule {
  return heuristics("op16-yamato-recover", [
    prefer("Recover OP16-098, else OP16-084, else Kin'emon.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (action.sourceCardNumber !== RECOVER_YAMATO) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "trash") return false;
        const cardNumber = option.card.cardNumber;
        if (cardNumber === SWAP_YAMATO && !holds(t.observation, SWAP_YAMATO)) {
          return 10;
        }
        if (cardNumber === SMALL_MOMONOSUKE) return 6;
        if (cardNumber === KINEMON) return 5;
        return 1 + (option.card.power ?? 0) / 10000;
      }),
  ]);
}

export function createOp16YamatoDigModule(): PolicyModule {
  return heuristics("op16-yamato-dig", [
    prefer("Dig for OP16-098 and leave the 8-cost Yamatos to be trashed.")
      .by(WEIGHT.deck)
      .effect((action, t) => {
        if (!DIGGERS.has(action.sourceCardNumber)) return false;
        if (action.effectKind !== "mechanic-choice") return false;
        const option = optionCard(action);
        if (option?.owner !== "self" || option.zone !== "deck") return false;
        const cardNumber = option.card.cardNumber;
        if (cardNumber === SWAP_YAMATO) {
          return holds(t.observation, SWAP_YAMATO) ? 3 : 10;
        }
        if (EIGHT_COST_YAMATOS.has(cardNumber)) return 1;
        return 2;
      }),
  ]);
}

export function createOp16YamatoCounterPolicy(): PolicyModule {
  return {
    id: "op16-yamato-counter",
    decide: ({ observation }): PolicyDecision | undefined =>
      observation.phase === "counter"
        ? chooseGenericCounter(observation, observation.legalActions, {
            protectedCards: new Set([SWAP_YAMATO]),
          })
        : undefined,
  };
}
