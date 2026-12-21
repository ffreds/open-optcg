import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import {
  chooseGenericCounter,
  isOptionCardIn,
  isSearchResult,
  optionCard,
  type EffectAction,
  type PolicyDecision,
} from "../generic-policy.js";
import {
  avoid,
  never,
  prefer,
  preferAmong,
  WEIGHT,
  type Heuristic,
} from "../heuristics.js";
import type { RulesPolicy } from "../policy-chain.js";
import { CHARACTER_AREA_LIMIT, type Tactics } from "../tactics.js";

const SENGOKU_LEADER = "OP16-060";

const ADMIRALS = ["OP16-063", "OP16-065", "OP16-073"];

const ADMIRALS_FOR_THE_LEADER_TURN = 2;

function netActiveRampOffered(t: Tactics): boolean {
  return t.actions.some(isNetActiveRamp);
}

function isNetActiveRamp(action: LegalAction): boolean {
  if (action.type !== "activate-main") return false;
  if (action.cost?.returnsDon) return false;
  return (action.ramps?.active ?? 0) > (action.cost?.restsDon ?? 0);
}

function admiralNamesInHand(t: Tactics): number {
  return ADMIRALS.filter((cardNumber) =>
    t.hand.some((card) => card.cardNumber === cardNumber),
  ).length;
}

const MAMARAGAN = "OP15-078";
const MARINEFORD = "OP16-078";
const THREE_ADMIRALS = "OP16-076";

const DON_CAP = 10;

// Hardcoded because CardRules.addsDonFromDonDeck tracks DON!!-deck mentions, not field additions (false for OP16-066, true for OP16-073).
const ON_PLAY_FIELD_DON: ReadonlyMap<string, number> = new Map([
  ["OP16-063", 2],
  ["OP16-066", 2],
  ["OP16-075", 2],
  ["OP16-070", 1],
]);

function onPlayFieldDon(cardNumber: string): number {
  return ON_PLAY_FIELD_DON.get(cardNumber) ?? 0;
}

function bestRampAtDearestCost(t: Tactics): number {
  let best = 0;
  for (const action of t.affordablePlays) {
    const card = t.playedCard(action);
    if (card?.currentCost !== t.dearestAffordablePlay) continue;
    best = Math.max(best, onPlayFieldDon(card.cardNumber));
  }
  return best;
}

function rampStillPays(t: Tactics): boolean {
  return t.fieldDon < DON_CAP && t.observation.self.donDeckCount > 0;
}

const HAND_TRASH_CLAUSES: ReadonlySet<string> = new Set([
  "OP16-066",
  "OP16-067",
  "OP16-077",
  MARINEFORD,
]);

function isHandTrash(action: LegalAction): action is EffectAction {
  return (
    action.type === "resolve-effect" &&
    HAND_TRASH_CLAUSES.has(action.sourceCardNumber) &&
    action.destination?.zone === "trash" &&
    action.destination.player === "self" &&
    isOptionCardIn(action, "self", "hand")
  );
}

function isAdmiral(cardNumber: string): boolean {
  return ADMIRALS.includes(cardNumber);
}

function admiralsOnBoard(t: Tactics): number {
  return t.observation.self.board.filter((card) => isAdmiral(card.cardNumber))
    .length;
}

function searchValue(cardNumber: string, t: Tactics): number {
  if (isAdmiral(cardNumber)) {
    return t.copiesInHand(cardNumber) === 0 ? 100 : 30;
  }
  switch (cardNumber) {
    case "OP16-075":
    case "OP16-066":
      return t.fieldDon < DON_CAP ? 70 : 20;
    case "OP16-070":
      return t.fieldDon < DON_CAP ? 60 : 25;
    case "OP16-064":
      return 50;
    case "OP16-067":
    case "OP16-077":
      return 45;
    case MARINEFORD:
      return 40;
    case "OP16-062":
      return 35;
    case MAMARAGAN:
      return 30;
    case THREE_ADMIRALS:
      return admiralsOnBoard(t) > 0 ? 55 : 10;
    default:
      return 1;
  }
}

function leaderActivationReady(t: Tactics): boolean {
  return (
    t.activationOffered(SENGOKU_LEADER) &&
    admiralNamesInHand(t) >= ADMIRALS_FOR_THE_LEADER_TURN
  );
}

export const OP16_SENGOKU_RULES: readonly Heuristic[] = [
  never("Cash the Leader's eight DON!! before spending them on a body.")
    .as("admirals-before-bodies")
    .when(leaderActivationReady)
    .action(
      (action) => action.type === "play-card" || action.type === "attach-don",
    ),

  prefer("Take the Leader's activation ahead of the deck's other effects.")
    .as("leader-activation-first")
    .by(WEIGHT.deck)
    .when(leaderActivationReady)
    .activate((action) => action.sourceCardNumber === SENGOKU_LEADER),

  never("Take the net DON!! before spending DON!! on a body.")
    .as("net-ramp-first")
    .when(netActiveRampOffered)
    .play(() => true),

  prefer("Among activations, the ramp that pays for itself comes first.")
    .as("net-ramp-order")
    .by(WEIGHT.deck)
    .when((t) => !leaderActivationReady(t))
    .action(isNetActiveRamp),

  preferAmong("Search out the Admiral name the hand does not hold yet.")
    .as("search-for-missing-admiral")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (!isSearchResult(action)) {
        return false;
      }
      const card = optionCard(action)?.card;
      if (!card) return false;
      return searchValue(card.cardNumber, t);
    }),

  avoid("Do not pitch an Admiral name the hand holds only once.")
    .as("hand-costs-spare-the-admirals")
    .by(WEIGHT.deck)
    .effect((action, t) => {
      if (!isHandTrash(action)) return false;
      const cardNumber = optionCard(action)?.card.cardNumber ?? "";
      return isAdmiral(cardNumber) && t.copiesInHand(cardNumber) === 1;
    }),

  prefer("Pitch The Three Admirals!! while there is no Admiral to buff.")
    .as("hand-costs-pitch-the-blank-event")
    .by(WEIGHT.deck)
    .when((t) => admiralsOnBoard(t) === 0)
    .effect((action) => {
      if (!isHandTrash(action)) return false;
      return optionCard(action)?.card.cardNumber === THREE_ADMIRALS;
    }),

  never(
    "A DON!! off the field for one card is not this deck's trade below the cap.",
  )
    .as("mamaragan-main-below-cap")
    .when((t) => t.fieldDon < DON_CAP)
    .activate((action) => action.sourceCardNumber === MAMARAGAN),

  never("Marineford's draw costs the DON!! the Leader is counting.")
    .as("marineford-draw-below-cap")
    .when((t) => t.fieldDon < DON_CAP)
    .activate((action) => action.sourceCardNumber === MARINEFORD),

  never("Do not trash a bigger body off a full board to play a smaller one.")
    .as("no-downgrade-onto-a-full-board")
    .when((t) => t.observation.self.board.length >= CHARACTER_AREA_LIMIT)
    .play((card, t) => {
      const weakest = Math.min(
        ...t.observation.self.board.map((body) => body.currentPower),
      );
      return card.facts.power < weakest;
    }),

  // Must be a veto (never), not rankAmong: conflicting rankAmong rules with equal-cost-play keep both winners tied in hand order.
  never("Among bodies of equal cost, the one that adds no DON!! waits.")
    .as("equal-cost-ramp-first")
    .when(rampStillPays)
    .play((card, t) => {
      if (card.currentCost !== t.dearestAffordablePlay) return false;
      return onPlayFieldDon(card.cardNumber) < bestRampAtDearestCost(t);
    }),

  never("Kuzan's DON!! −1 is worth a DON!! only against a [Blocker].")
    .as("kuzan-silence-needs-a-blocker")
    .when((t) => t.opponentBlockers === 0)
    .activate((action) => action.sourceCardNumber === "OP16-063"),
];

const COUNTER_PROTECTED_CARDS: ReadonlySet<string> = new Set([
  "OP16-066",
  "OP16-075",
  ...ADMIRALS,
]);

const ADMIRAL_DEFENSE_POWER = 4000;

const EVENT_BEATS_COUNTER_CARDS = 2;

export function createOp16SengokuDefensePolicy(): RulesPolicy {
  return (observation: GameObservation): PolicyDecision | undefined => {
    if (observation.self.leader.cardNumber !== SENGOKU_LEADER) return undefined;
    if (observation.phase !== "counter") return undefined;
    return chooseGenericCounter(observation, observation.legalActions, {
      protectedCards: COUNTER_PROTECTED_CARDS,
      characterDefensePower: (cardNumber) =>
        isAdmiral(cardNumber) ? ADMIRAL_DEFENSE_POWER : 1_000,
      counterEventBeatsCards: EVENT_BEATS_COUNTER_CARDS,
    });
  };
}
