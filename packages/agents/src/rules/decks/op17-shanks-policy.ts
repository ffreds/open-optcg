import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { avoid, heuristics, never, prefer } from "../heuristics.js";
import { createMulliganModule } from "../mulligan.js";
import type { PolicyModule } from "../policy-module.js";

const SHANKS_LEADER = "OP17-020";
const REST_PAYOFF = "ST16-004";
const REST_FOUR_EVENT = "OP17-038";
const REST_ON_PLAY = ["OP17-029", "OP17-031", "OP17-027", "OP17-022"];
const SEARCHERS = ["OP17-032", "OP17-037"];
const CRONE_OLI = "OP17-021";

const restedOpponents = (
  observation: GameObservation,
): GameObservation["opponent"]["board"] =>
  observation.opponent.board.filter((card) => card.rested);

const hasCroneOli = (observation: GameObservation): boolean =>
  observation.self.board.some((card) => card.cardNumber === CRONE_OLI);

function isOwnHandOption(action: LegalAction, source: string): boolean {
  return (
    action.type === "resolve-effect" &&
    action.sourceCardNumber === source &&
    action.option.kind === "card" &&
    action.option.owner === "self" &&
    action.option.zone === "hand"
  );
}

function isLeaderCostBranch(action: LegalAction, mode: string): boolean {
  return (
    action.type === "resolve-effect" &&
    action.sourceCardNumber === SHANKS_LEADER &&
    action.option.kind === "mode" &&
    action.option.mode === mode
  );
}

export function createOp17ShanksRulesPolicy(): PolicyModule {
  return heuristics("op17-shanks", [
    never("Do not pay the Leader's cost with no rested Character to freeze.")
      .when((t) => restedOpponents(t.observation).length === 0)
      .activate((action) => action.sourceCardNumber === SHANKS_LEADER),

    never("Do not spend a card to freeze a body that is not worth denying.")
      .when(
        (t) =>
          t.don === 0 &&
          !restedOpponents(t.observation).some(
            (card) => card.cost >= 3 || card.blocker,
          ),
      )
      .activate((action) => action.sourceCardNumber === SHANKS_LEADER),

    prefer(
      "Take Rockstar's free DON!! and the 6000 Leader before anything else.",
    )
      .by(30)
      .activate((action) => action.sourceCardNumber === "OP17-034"),

    prefer("Pay the freeze with a DON!! that would otherwise go unspent.")
      .when((t) => t.don > 0)
      .by(20)
      .action((action) => isLeaderCostBranch(action, "don")),
    avoid("Do not spend a card on the freeze while a DON!! is spare.")
      .when((t) => t.don > 0)
      .by(20)
      .action((action) => isLeaderCostBranch(action, "hand")),

    prefer("Pay the freeze with the least useful card in hand.")
      .by(1)
      .action((action, t) => {
        if (!isOwnHandOption(action, SHANKS_LEADER)) return false;
        const card =
          action.type === "resolve-effect" && action.option.kind === "card"
            ? action.option.card
            : undefined;
        if (!card) return false;
        const held = t.hand.find(
          (candidate) => candidate.instanceId === card.instanceId,
        );
        return (
          12 -
          (card.cost ?? 0) -
          (card.counter ?? 0) / 1000 -
          (held && held.cost <= t.don ? 4 : 0)
        );
      }),

    never("Do not rest four of your own cards to rest one of theirs.").activate(
      (action) => action.sourceCardNumber === REST_FOUR_EVENT,
    ),

    never("One Crone Oli already taxes every removal; do not play a second.")
      .when((t) => hasCroneOli(t.observation))
      .play((card) => card.cardNumber === CRONE_OLI),

    never("Hold the K.O. until something is rested for it to shoot.")
      .when((t) => restedOpponents(t.observation).length === 0)
      .play((card) => card.cardNumber === REST_PAYOFF),
    prefer("Shoot the rested body while it is still down.")
      .when((t) => restedOpponents(t.observation).length > 0)
      .by(40)
      .play((card) => card.cardNumber === REST_PAYOFF),

    prefer(
      "Deploy a body that rests something while there is something to rest.",
    )
      .when((t) => t.observation.opponent.board.length > 0)
      .by(25)
      .play((card) => REST_ON_PLAY.includes(card.cardNumber)),

    prefer("Land a 1-cost searcher early; the deck digs for its engine.")
      .when((t) => t.turn <= 6)
      .by(15)
      .play((card) => SEARCHERS.includes(card.cardNumber)),

    prefer("Develop the largest body the DON!! can pay for.").play(
      (card) => card.facts.power / 1000,
    ),
  ]);
}

const SHANKS_SEARCHERS: ReadonlySet<string> = new Set(["OP17-032", "OP17-037"]);

export function createOp17ShanksMulliganModule(): PolicyModule {
  return createMulliganModule({
    id: "op17-shanks-mulligan",
    keep: (observation) =>
      observation.self.hand.some((card) =>
        SHANKS_SEARCHERS.has(card.cardNumber),
      ),
    keepBecause:
      "Keep a hand with an early searcher: this list is top-heavy and OP17-032 or OP17-037 is how it finds the half of the curve it is missing.",
    mulliganBecause:
      "Mulligan a hand with no searcher: seven of this deck's cheap cards are Events, and a hand of them plays nothing while waiting to draw its own threats.",
  });
}
