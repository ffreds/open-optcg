import type { LegalAction } from "@one-piece-sim/protocol";
import { type Heuristic, prefer } from "../heuristics.js";

const DRAW_GATE = 7;

const BOARD_LIMIT = 5;

const GECKO_MORIA = "OP14-104";
const ZEUS = "OP11-106";

function isMoriaMode(action: LegalAction, mode: string): boolean {
  return (
    action.type === "resolve-effect" &&
    action.sourceCardNumber === GECKO_MORIA &&
    action.option.kind === "mode" &&
    action.option.mode === mode
  );
}

export const OP16_NAMI_RULES: readonly Heuristic[] = [
  prefer("Keep a Blocker in the way while Life is the binding constraint.")
    .as("blocker-first")
    .when((t) => t.selfLife <= 3 || t.opponentArchetype === "aggro")
    .by(30)
    .play((card) => card.facts.keywords.includes("Blocker")),

  prefer("Deploy removal while the opponent has a target for it.")
    .as("removal-on-target")
    .when((t) => t.observation.opponent.board.length > 0)
    .by(20)
    .play((card) => card.cardNumber === ZEUS),

  prefer("Develop the largest body the DON!! can pay for.")
    .as("develop-largest")
    .play((card) => card.facts.power / 1000),

  prefer("Spend down to the Leader's draw gate rather than hold a dead hand.")
    .as("spend-to-gate")
    .when((t) => t.hand.length > DRAW_GATE)
    .by(12)
    .play(() => true),

  prefer("Bank Gecko Moria's target in Life when the board cannot hold it.")
    .as("moria-life-mode")
    .when((t) => t.observation.self.board.length >= BOARD_LIMIT)
    .by(30)
    .action((action) => isMoriaMode(action, "life")),
];
