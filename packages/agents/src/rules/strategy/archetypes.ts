import { donThresholdRule } from "../format-heuristics.js";
import {
  mustAct,
  never,
  prefer,
  WEIGHT,
  type Heuristic,
} from "../heuristics.js";
import { opponentLeaderId, selfLeaderId, type Tactics } from "../tactics.js";
import type { AttackAction } from "../generic-policy.js";
import type { CardFacts } from "@one-piece-sim/protocol";
import {
  registerStrategyProfile,
  type StrategyParams,
  type StrategyProfile,
} from "./profile.js";

function pressesTheClock(attack: AttackAction, t: Tactics): boolean {
  if (attack.targetInstanceId === opponentLeaderId(t.observation)) return true;
  const target = t.observation.opponent.board.find(
    (card) => card.instanceId === attack.targetInstanceId,
  );
  return target?.blocker === true;
}

// Must stay the exact inverse of threat-removal's gate so unmeasured aggro press rules defer to it.
function threatRemovalHasJurisdiction(t: Tactics): boolean {
  return t.observation.opponent.board.some(
    (card) => card.rested && (card.blocker || card.cost >= 4),
  );
}

function counterDemandOfCurrentBattle(t: Tactics): number | undefined {
  const battle = t.observation.activeBattle;
  if (!battle?.targetInstanceId.endsWith("-leader")) return undefined;
  return battle.attackPower - battle.targetPower - battle.counterPower + 1;
}

const RUSH_KEYWORDS = ["Rush", "Rush: Character"] as const;

function hasRush(keywords: readonly string[]): boolean {
  return RUSH_KEYWORDS.some((keyword) => keywords.includes(keyword));
}

// Observation reports printed cost only; intentionally sums all costBoosts optimistically, ignoring conditions.

function onFieldCost(facts: CardFacts | undefined): number {
  if (!facts) return 0;
  let bonus = 0;
  for (const boost of facts.rules.costBoosts) bonus += boost;
  return facts.cost + bonus;
}

const KID_RESTAND_MIN_COST = 3;
const KID_RESTAND_MAX_COST = 8;

function withinRestandBand(cost: number | undefined): boolean {
  return (
    cost !== undefined &&
    cost >= KID_RESTAND_MIN_COST &&
    cost <= KID_RESTAND_MAX_COST
  );
}

function aggroRules(params: StrategyParams): readonly Heuristic[] {
  return [
    prefer(
      "Press the Leader while ahead on the clock: Life is the win condition, the board is not.",
    )
      .by(WEIGHT.archetype)
      .as("press-leader")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.race.role === "beatdown" &&
          !threatRemovalHasJurisdiction(t),
      )
      .attack(pressesTheClock),

    never(
      "Absorb this Leader hit: a racing deck spends Life to buy cards, not cards to buy Life.",
    )
      .as("counter-budget")
      .when((t) => {
        const required = counterDemandOfCurrentBattle(t);
        if (required === undefined) return false;
        if (t.selfLife <= 0) return false;
        if (t.selfLife <= params.lifeFloor) return false;
        if (t.race.mustStabilise) return false;
        return t.counterCardsNeeded(required) > params.leaderCounterBudget;
      })
      .counter(() => true),

    prefer(
      "Build board width before body quality: two attackers that already out-power the Leader are two hits per turn, one bigger body is one.",
    )
      .by(WEIGHT.archetype)
      .as("board-width")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.observation.self.board.length < params.targetBoardWidth &&
          t.affordablePlays.length >= 2,
      )
      .play((card, t) => {
        const threatens = (power: number): boolean =>
          power >= t.opponentLeaderPower;
        if (!threatens(card.facts.power)) return false;
        const remaining = t.don - card.cost;
        return t.affordablePlays.some((action) => {
          const other = t.playedCard(action);
          return (
            other !== undefined &&
            other.instanceId !== card.instanceId &&
            other.cost <= remaining &&
            threatens(other.facts.power)
          );
        });
      }),

    donThresholdRule(WEIGHT.archetype, "don-threshold"),

    mustAct(
      "Keep attacking: an unused winning attack while ahead on the clock is a turn given back.",
    )
      .as("keep-attacking")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.race.role === "beatdown" &&
          !t.race.mustStabilise,
      )
      .insteadOfPass((t) => t.viableAttacks.length > 0),

    mustAct("The race is lost: block this hit rather than absorb it.")
      .as("stabilise")
      .when((t) => t.race.mustStabilise && t.leaderUnderAttack)
      .insteadOfPass((t) =>
        t.actions.some((action) => action.type === "block"),
      ),
  ];
}

const aggro: StrategyProfile = {
  id: "aggro",
  summary:
    "Win the race. Spend Life to buy cards, spend cards to buy hits, and press until the clock is lost.",
  pattern: "aggro",
  params: {
    leaderCounterBudget: 1,
    lifeFloor: 2,
    targetCloseTurn: 6,
    targetBoardWidth: 3,
  },
  leaders: [
    "OP06-022",
    "OP14-040",
    "OP12-001",
    "OP09-001",
    "OP18-001",
    "ST37-001",
  ],
  rules: aggroRules,
};

function redAggroRules(params: StrategyParams): readonly Heuristic[] {
  return [
    prefer(
      "Prefer a [Rush] body: it attacks the turn it lands, which is the only way to buy a turn off the clock.",
    )
      .by(WEIGHT.subArchetype)
      .as("prefer-rush")
      .when((t) => t.observation.phase === "main")
      .play((card) => hasRush(card.facts.keywords)),

    prefer(
      "Red aggro presses Life whenever the race is not already lost: the deck has no other win condition.",
    )
      .by(WEIGHT.subArchetype)
      .as("press-unless-lost")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          !t.race.mustStabilise &&
          !threatRemovalHasJurisdiction(t),
      )
      .attack(pressesTheClock),

    never(
      "Inside kill range a body played now never attacks; spend the turn on damage instead.",
    )
      .as("no-late-development")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.maxLeaderHits > 0 &&
          t.opponentLife <= t.maxLeaderHits &&
          t.turn >= params.targetCloseTurn - 2,
      )
      .play(
        (card) =>
          !hasRush(card.facts.keywords) &&
          !card.facts.rules.clauses.includes("[On Play]"),
      ),
  ];
}

const redAggro: StrategyProfile = {
  id: "red-aggro",
  extends: "aggro",
  summary:
    "Aggro with [Rush]. Press Life from turn two and close by turn five; the board is a means, never the plan.",
  pattern: "aggro",
  params: { targetCloseTurn: 5, targetBoardWidth: 4 },
  rules: redAggroRules,
};

const redAggroLuffySt31: StrategyProfile = {
  id: "red-aggro-luffy-st31",
  extends: "red-aggro",
  summary:
    "ST31 Straw Hat red aggro: search chains and rested-DON!! gifts feeding an earlier clock.",
  pattern: "aggro",
  leaders: ["ST21-001"],
};

// Taking ST32-001's restand forbids attacking <=7-cost Characters for the turn; seeing one still legal proves it is unspent.
const ZORO_RESTAND_RESTRICTED_COST = 7;

function zoroRestandAvailable(t: Tactics): boolean {
  const leaderId = selfLeaderId(t.observation);
  if (t.needsDonForAbility(leaderId)) return false;
  const opponentLeader = opponentLeaderId(t.observation);
  return t.observation.legalActions.some(
    (action) =>
      action.type === "attack" &&
      action.attackerInstanceId === leaderId &&
      action.targetInstanceId !== opponentLeader &&
      (t.observation.opponent.board.find(
        (card) => card.instanceId === action.targetInstanceId,
      )?.cost ?? Number.POSITIVE_INFINITY) <= ZORO_RESTAND_RESTRICTED_COST,
  );
}

// Engine records leader-battled-character on declaration before power comparison, so any Character target triggers the restand.
function earnsZoroRestand(action: AttackAction, t: Tactics): boolean {
  return (
    action.attackerInstanceId === selfLeaderId(t.observation) &&
    action.targetInstanceId !== opponentLeaderId(t.observation)
  );
}

function redAggroZoroSt32Rules(params: StrategyParams): readonly Heuristic[] {
  return [
    never(
      "This Leader's closing turn holds a restand, so no development inside the kill range at all.",
    )
      .as("no-development-in-kill-range")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.maxLeaderHits > 0 &&
          t.opponentLife <= t.maxLeaderHits &&
          t.turn >= params.targetCloseTurn - 2,
      )
      .play((card) => !hasRush(card.facts.keywords)),

    prefer(
      "Battle a Character with the Leader while the restand is unspent: the extra attack it earns is a hit on the clock, not a detour off it.",
    )
      .by(WEIGHT.deck)
      .as("earn-the-restand")
      .when((t) => t.observation.phase === "main" && zoroRestandAvailable(t))
      .attack(earnsZoroRestand),
  ];
}

const redAggroZoroSt32: StrategyProfile = {
  id: "red-aggro-zoro-st32",
  extends: "red-aggro",
  summary:
    "ST32 red aggro: a Leader that restands off a Character battle, so closing turns beat development outright.",
  pattern: "aggro",
  leaders: ["OP12-020"],
  rules: redAggroZoroSt32Rules,
};

function midrangeRules(params: StrategyParams): readonly Heuristic[] {
  return [
    // + 1 prevents contribute() from treating 0-cost Characters as an abstention.
    prefer(
      "Play on curve: spend the turn's DON!! on the biggest body the board still wants, because a midrange deck's win condition is the board.",
    )
      .by(WEIGHT.archetype)
      .as("play-on-curve")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.opponentArchetype !== "control" &&
          t.turn <= params.targetCloseTurn &&
          t.observation.self.board.length < params.targetBoardWidth,
      )
      .play((card) => card.cost + 1),

    never(
      "Curve out before powering up: while the board is still being built, another body beats +1000 power.",
    )
      .as("develop-before-power")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.turn <= params.targetCloseTurn &&
          t.observation.self.board.length < params.targetBoardWidth &&
          t.affordablePlays.length > 0,
      )
      .attachDon(
        (action, t) => !t.canCompleteDonAbility(action.targetInstanceId),
      ),

    prefer("The board is built: convert it into Life while ahead on the clock.")
      .by(WEIGHT.archetype)
      .as("convert-the-board")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.observation.self.board.length >= params.targetBoardWidth &&
          t.race.role === "beatdown" &&
          !threatRemovalHasJurisdiction(t),
      )
      .attack(pressesTheClock),
  ];
}

const aggroUnenrolled: StrategyProfile = {
  id: "aggro-unenrolled",
  summary:
    "Aggro decks with a hand-written deck policy of their own: pattern declared, archetype rules deliberately not inherited.",
  pattern: "aggro",
  leaders: ["OP16-001", "ST30-001", "OP15-058", "OP15-039"],
};

const midrange: StrategyProfile = {
  id: "midrange",
  summary:
    "Develop a board, make it too big for aggro to get through, then convert it in the mid-game.",
  pattern: "midrange",
  leaders: [
    "OP17-079",
    "EB04-001",
    "OP15-022",
    "EB03-001",
    "OP14-001",
    "OP14-041",
    "OP16-079",
    "OP14-079",
    "OP14-080",
    "OP12-081",
    "EB02-010",
    "OP11-022",
    "OP06-042",
    "EB05-010",
    "OP12-061",
    "OP11-001",
    "OP13-002",
    "OP12-041",
    "OP11-021",
    "OP09-042",
    "OP13-003",
    "OP09-062",
    "OP05-060",
    "OP09-061",
    "ST22-001",
    "ST29-001",
    "OP13-001",
    "OP15-098",
    "OP18-022",
    "OP18-041",
    "OP18-060",
    "ST38-001",
  ],
  params: {
    targetBoardWidth: 4,
    targetCloseTurn: 7,
  },
  rules: midrangeRules,
};

function controlRules(params: StrategyParams): readonly Heuristic[] {
  return [
    mustAct(
      "Life is not a resource for a deck that wins late: block this hit rather than absorb it.",
    )
      .as("preserve-life")
      .when(
        (t) =>
          t.selfLife <= params.lifeFloor &&
          t.leaderUnderAttack &&
          t.battleHitLands,
      )
      .insteadOfPass((t) =>
        t.actions.some((action) => action.type === "block"),
      ),
  ];
}

const control: StrategyProfile = {
  id: "control",
  summary:
    "Answer the board, win on cards. Life is spent buying answers, not tempo.",
  pattern: "control",
  params: {
    lifeFloor: 3,
    targetCloseTurn: 9,
  },
  leaders: [
    "OP08-058",
    "OP10-042",
    "OP07-097",
    "OP17-020",
    "OP17-039",
    "OP14-060",
    "OP17-001",
    "OP16-060",
    "OP17-099",
    "OP05-098",
    "OP18-021",
    "OP18-079",
  ],
  rules: controlRules,
};

function controlKuzanSt33Rules(): readonly Heuristic[] {
  return [
    prefer(
      "Stop the attacker rather than trade with it: this deck's answers take a body off the clock without taking it off the field.",
    )
      .by(WEIGHT.deck)
      .as("stop-the-attacker")
      .when(
        (t) => t.observation.phase === "main" && t.race.opponentHitsPerTurn > 1,
      )
      .play((card) => card.facts.rules.mentionsCannotAttack),
  ];
}

const controlKuzanSt33: StrategyProfile = {
  id: "control-kuzan-st33",
  extends: "control",
  summary:
    "ST33 blue Navy control: answers that deny attacks rather than K.O., and a Leader that turns its own discards into draws.",
  pattern: "control",
  leaders: ["OP12-040"],
  rules: controlKuzanSt33Rules,
};

function controlKatakuriSt34Rules(
  params: StrategyParams,
): readonly Heuristic[] {
  return [
    prefer(
      "Buy the DON!! refund early: this Leader pays a DON!! to defend every turn, and a refund bought now pays for every turn after it.",
    )
      .by(WEIGHT.deck)
      .as("ramp-first")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.turn <= params.targetCloseTurn - 2,
      )
      .play((card) => card.facts.rules.addsDonFromDonDeck),
  ];
}

const controlKatakuriSt34: StrategyProfile = {
  id: "control-katakuri-st34",
  extends: "control",
  summary:
    "ST34 purple Big Mom control: a Leader that spends DON!! to defend, and the ramp package that pays it back.",
  pattern: "control",
  leaders: ["OP11-062"],
  rules: controlKatakuriSt34Rules,
};

const AURA_COST = 8;
const SABO_LIFE_PENALTY = 4;

function midrangeSaboSt35Rules(): readonly Heuristic[] {
  return [
    prefer(
      "Land a cost-8 body first: the Leader's aura gives the whole team +1000, and nothing else in the deck switches it on.",
    )
      .by(WEIGHT.deck)
      .as("enable-the-aura")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          !t.observation.self.board.some(
            (card) => onFieldCost(t.facts(card.cardNumber)) >= AURA_COST,
          ),
      )
      .play((card) => onFieldCost(card.facts) >= AURA_COST),

    prefer(
      "Then put one DON!! on the Leader: with the aura's condition met that DON!! is +1000 for the whole board, not for one body.",
    )
      .by(WEIGHT.deck)
      .as("switch-on-the-aura")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          t.observation.self.board.some(
            (card) => onFieldCost(t.facts(card.cardNumber)) >= AURA_COST,
          ),
      )
      .attachDon(
        (action, t) =>
          action.targetInstanceId === selfLeaderId(t.observation) &&
          t.canCompleteDonAbility(action.targetInstanceId),
      ),

    // Coupled with don-reservation's canCompleteDonAbility exemption; removing that exemption causes this veto to fall through to attack.
    never(
      "Switch the live aura on before the turn's last bodies: with a cost-8 Character out this DON!! is +1000 on everything you have, not 1000 on one attack.",
    )
      .as("aura-before-bodies")
      .when((t) => {
        const observation = t.observation;
        if (observation.phase !== "main") return false;
        if (observation.turnPlayer !== observation.viewer) return false;
        const leaderId = selfLeaderId(observation);
        if (!t.canCompleteDonAbility(leaderId)) return false;
        if (
          !observation.self.board.some((card) => card.currentCost >= AURA_COST)
        )
          return false;
        return observation.legalActions.some(
          (action) =>
            action.type === "attach-don" &&
            action.targetInstanceId === leaderId,
        );
      })
      .play((card, t) => card.cost <= t.observation.self.board.length + 1),

    never(
      "Above three Life this Leader is paying 1000 power for the buffer: take the hit rather than spend a card on it.",
    )
      .as("spend-life-to-four")
      .when((t) => {
        const required = counterDemandOfCurrentBattle(t);
        if (required === undefined) return false;
        if (t.selfLife < SABO_LIFE_PENALTY) return false;
        if (t.race.mustStabilise) return false;
        return t.counterCardsNeeded(required) > 0;
      })
      .counter(() => true),
  ];
}

const midrangeSaboSt35: StrategyProfile = {
  id: "midrange-sabo-st35",
  extends: "midrange",
  summary:
    "ST35 red/black Revolutionary Army: reach a cost-8 body, switch on the team-wide aura, and stop paying for Life above three.",
  pattern: "midrange",
  leaders: ["OP13-004"],
  rules: midrangeSaboSt35Rules,
};

function midrangeKidSt36Rules(params: StrategyParams): readonly Heuristic[] {
  return [
    prefer(
      "Keep a cost 3-8 {Supernovas} body on the field: it is the only thing the Leader's end-of-turn restand can make a Blocker out of.",
    )
      .by(WEIGHT.deck)
      .as("keep-a-restand-target")
      .when(
        (t) =>
          t.observation.phase === "main" &&
          !t.observation.self.board.some((card) =>
            withinRestandBand(t.facts(card.cardNumber)?.cost),
          ),
      )
      .play(
        (card) =>
          card.facts.types.includes("Supernovas") &&
          withinRestandBand(card.facts.cost),
      ),

    never(
      "This deck's interaction needs Life parity: a hit taken while ahead on Life switches it on, so absorb rather than pay for it.",
    )
      .as("life-parity")
      .when((t) => {
        const required = counterDemandOfCurrentBattle(t);
        if (required === undefined) return false;
        if (t.selfLife <= t.opponentLife) return false;
        if (t.selfLife <= params.lifeFloor) return false;
        if (t.race.mustStabilise) return false;
        return t.counterCardsNeeded(required) > 0;
      })
      .counter(() => true),
  ];
}

const midrangeKidSt36: StrategyProfile = {
  id: "midrange-kid-st36",
  extends: "midrange",
  summary:
    "ST36 yellow Supernovas: keep the Leader's restand a legal target, and let Life fall to parity because that is what the deck reads.",
  pattern: "midrange",
  leaders: ["OP10-099"],
  rules: midrangeKidSt36Rules,
};

const midrangeUnenrolled: StrategyProfile = {
  id: "midrange-unenrolled",
  summary:
    "Midrange decks with a hand-written deck policy of their own: pattern declared, archetype rules deliberately not inherited.",
  pattern: "midrange",
  leaders: ["OP16-022", "SEALED-LUFFY", "OP13-079"],
};

const controlUnenrolled: StrategyProfile = {
  id: "control-unenrolled",
  summary:
    "Control decks with a hand-written deck policy of their own: pattern declared, archetype rules deliberately not inherited.",
  pattern: "control",
  leaders: [
    "OP11-041",
    "OP16-080",
    "OP17-058",
    "OP09-081",
    "OP15-001",
    "OP15-002",
  ],
};

export const BUILT_IN_STRATEGY_PROFILES: readonly StrategyProfile[] = [
  aggro,
  redAggro,
  redAggroLuffySt31,
  redAggroZoroSt32,
  aggroUnenrolled,
  midrange,
  midrangeSaboSt35,
  midrangeKidSt36,
  midrangeUnenrolled,
  control,
  controlKuzanSt33,
  controlKatakuriSt34,
  controlUnenrolled,
];

for (const profile of BUILT_IN_STRATEGY_PROFILES) {
  registerStrategyProfile(profile);
}
