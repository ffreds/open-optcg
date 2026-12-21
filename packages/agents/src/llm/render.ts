import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { collectCardInstances, eventText } from "@one-piece-sim/engine-core";
import { attacksCharactersOnly } from "./attackers.js";
import type { FollowUpOffer } from "./follow-ups.js";

export interface RenderedRequest {
  content: string;
  actionIds: readonly string[];
}

export interface PreviousDecision {
  actionId: string;
  summary: string;
  reasoning?: string;
}

function briefCaveat(
  key: string,
  value: number,
  brief: Record<string, number>,
): string {
  if (key === "opponentAttackersNextTurn") {
    const blockers = brief.blockersYouHold ?? 0;
    const unanswered = value - blockers;
    return blockers > 0 && unanswered > 0
      ? ` (your ${blockers} active Blocker${blockers === 1 ? "" : "s"} answer${blockers === 1 ? "s" : ""} at most ${blockers} of them, so ${unanswered} reach your Leader or your rested Characters unless Counter cards, removal or resting them answers those instead)`
      : "";
  }
  return "";
}

function instanceLabels(observation: GameObservation): Map<string, string> {
  const labels = new Map<string, string>();
  labels.set(`${observation.viewer}-leader`, "leader");
  labels.set(
    `${observation.viewer === "p1" ? "p2" : "p1"}-leader`,
    "op-leader",
  );
  observation.self.hand.forEach((card, index) => {
    labels.set(card.instanceId, `hand-${index + 1}`);
  });
  observation.self.board.forEach((card, index) => {
    labels.set(card.instanceId, `board-${index + 1}`);
  });
  observation.opponent.board.forEach((card, index) => {
    labels.set(card.instanceId, `op-board-${index + 1}`);
  });
  if (observation.self.stage) {
    labels.set(observation.self.stage.instanceId, "stage");
  }
  if (observation.opponent.stage) {
    labels.set(observation.opponent.stage.instanceId, "op-stage");
  }
  return labels;
}

function relabel(text: string, labels: Map<string, string>): string {
  return text.replace(/p[12]-(?:card-\d+|leader)/g, (id) => {
    const known = labels.get(id);
    if (known) return known;
    const label = `gone-${[...labels.values()].filter((value) => value.startsWith("gone-")).length + 1}`;
    labels.set(id, label);
    return label;
  });
}

function actionCardLabels(
  action: LegalAction,
  labels: Map<string, string>,
): string {
  const parts: string[] = [];
  const named = (role: string, instanceId: string | undefined) => {
    const label = instanceId ? labels.get(instanceId) : undefined;
    if (label) parts.push(`${role} ${label}`);
  };
  switch (action.type) {
    case "attack":
      named("attacker", action.attackerInstanceId);
      named("target", action.targetInstanceId);
      break;
    case "attach-don":
      named("target", action.targetInstanceId);
      break;
    case "play-card":
    case "counter":
      named("card", action.cardInstanceId);
      break;
    case "block":
      named("blocker", action.blockerInstanceId);
      break;
    case "activate-counter-event":
      named("card", action.eventInstanceId);
      break;
    case "activate-main":
      named("source", action.sourceInstanceId);
      named("target", action.targetInstanceId);
      break;
    case "resolve-effect":
      if (action.option.kind === "card")
        named("card", action.option.card.instanceId);
      break;
    default:
      break;
  }
  return parts.length > 0 ? ` [${parts.join(", ")}]` : "";
}

function power(card: {
  currentPower?: number;
  attachedDon?: number;
  powerModifiers?: readonly { sourceCardNumber?: string; amount: number }[];
  staticPowerModifiers?: readonly {
    sourceCardNumber?: string;
    amount: number;
  }[];
}): string {
  const parts: string[] = [];
  if (card.attachedDon) parts.push(`${card.attachedDon} DON!! attached`);
  for (const modifier of [
    ...(card.staticPowerModifiers ?? []),
    ...(card.powerModifiers ?? []),
  ]) {
    const sign = modifier.amount >= 0 ? "+" : "";
    parts.push(`${sign}${modifier.amount} from ${modifier.sourceCardNumber}`);
  }
  const detail = parts.length > 0 ? ` (${parts.join("; ")})` : "";
  return `${card.currentPower ?? 0} power${detail}`;
}

function keywords(card: {
  effectiveKeywords?: readonly string[];
  conditionalKeywords?: readonly string[];
}): string {
  const inForce =
    card.effectiveKeywords && card.effectiveKeywords.length > 0
      ? card.effectiveKeywords.join(", ")
      : "none";
  const conditional = (card.conditionalKeywords ?? []).filter(
    (keyword) => !(card.effectiveKeywords ?? []).includes(keyword),
  );
  return conditional.length === 0
    ? inForce
    : `${inForce} (its own text can switch on ${conditional.map((keyword) => `[${keyword}]`).join(", ")} -- see the card)`;
}

function dormantLines(card: {
  dormantAbility?: { clause: string; reason: string };
}): string[] {
  return card.dormantAbility
    ? [
        `  - ${card.dormantAbility.clause} not available right now: ${card.dormantAbility.reason}`,
      ]
    : [];
}

function leaderLines(
  label: string,
  leader: GameObservation["self"]["leader"],
): string[] {
  return [
    `- ${label}: ${leader.cardNumber}`,
    `  - ${power(leader)}`,
    `  - ${leader.rested ? "rested" : "active"}`,
    `  - keywords: ${keywords(leader)}`,
    ...dormantLines(leader),
  ];
}

function attackAvailability(
  card: GameObservation["self"]["board"][number],
  turn: number,
): string[] {
  if (card.summoningSick === true) {
    const grantable = (card.conditionalKeywords ?? []).filter(
      (keyword) => keyword === "Rush" || keyword === "Rush: Character",
    );
    return [
      `  - cannot attack this turn: played turn ${card.playedTurn} and has no [Rush]` +
        (grantable.length > 0
          ? `, but its own text can switch on ${grantable.map((keyword) => `[${keyword}]`).join(" and ")} this turn -- meet that condition and it attacks`
          : ""),
    ];
  }
  if (attacksCharactersOnly(card, turn)) {
    return [
      `  - can attack Characters ONLY this turn: [Rush: Character] and played turn ${card.playedTurn}, so it cannot attack the opposing Leader until next turn`,
    ];
  }
  if (
    card.cannotAttackUntilTurn !== undefined &&
    card.cannotAttackUntilTurn >= turn
  ) {
    const source = card.cannotAttackSourceCardNumber;
    return [
      `  - cannot attack through turn ${card.cannotAttackUntilTurn}${source ? ` (from ${source})` : ""}`,
    ];
  }
  return [];
}

function boardLines(
  board: GameObservation["self"]["board"],
  prefix: string,
  turn: number,
): string[] {
  if (board.length === 0) return ["- (empty)"];
  return board.flatMap((card, index) => [
    `- ${prefix}${index + 1}: ${card.cardNumber}`,
    `  - ${power(card)}`,
    `  - current cost ${card.currentCost}`,
    `  - ${card.rested ? "rested" : "active"}`,
    `  - keywords: ${keywords(card)}`,
    `  - played turn ${card.playedTurn}`,
    ...attackAvailability(card, turn),
    ...dormantLines(card),
  ]);
}

function donNextTurn(
  side: {
    activeDon: number;
    restedDon: number;
    donDeckCount: number;
    donHeldFromRefresh?: number;
    leader: { attachedDon: number };
    board: readonly { attachedDon: number }[];
  },
  nextTurnNumber: number,
): { total: number; costArea: number; given: number; fromDeck: number } {
  const costArea =
    side.activeDon + side.restedDon - (side.donHeldFromRefresh ?? 0);
  const given =
    side.leader.attachedDon +
    side.board.reduce((total, card) => total + card.attachedDon, 0);
  const fromDeck = Math.min(side.donDeckCount, nextTurnNumber === 2 ? 1 : 2);
  return { total: costArea + given + fromDeck, costArea, given, fromDeck };
}

function donNextTurnLine(
  side: Parameters<typeof donNextTurn>[0],
  nextTurnNumber: number,
  possessive: "your" | "their",
): string {
  const { total, costArea, given, fromDeck } = donNextTurn(
    side,
    nextTurnNumber,
  );
  return `- DON!! next turn: ${total} (${costArea} in the cost area, ${given} given and returning at ${possessive} Refresh, ${fromDeck} added from the DON!! deck).`;
}

function trashLine(trash: readonly { cardNumber: string }[]): string {
  if (trash.length === 0) return "(empty)";
  const counts = new Map<string, number>();
  for (const card of trash) {
    counts.set(card.cardNumber, (counts.get(card.cardNumber) ?? 0) + 1);
  }
  return [...counts]
    .map(([cardNumber, count]) =>
      count > 1 ? `${cardNumber} x${count}` : cardNumber,
    )
    .join(", ");
}

function eventLine(
  event: GameObservation["publicEvents"][number],
  observation: GameObservation,
  labels: Map<string, string>,
  names: ReadonlyMap<string, string>,
): string {
  return `- ${relabel(eventText(event, observation.viewer, names), labels)}`;
}

function timeLimitLines(observation: GameObservation): string[] {
  const limit = observation.timeLimit;
  if (!limit?.called || limit.turnsLeft === null) return [];
  const left =
    limit.turnsLeft === 0
      ? "this is the last turn"
      : `${limit.turnsLeft} more turn${limit.turnsLeft === 1 ? "" : "s"} after this one`;
  return [
    `Time has been called: ${left}. When turn ${limit.finalTurn} ends, the player with more Life cards wins; if tied, more cards left in the deck; then more Characters; then whoever last took a Life card into hand.`,
  ];
}

function planLines(steps: readonly string[]): string[] {
  if (steps.length === 0) {
    return [
      "# YOUR PLAN FOR THIS TURN",
      "",
      "This is your FIRST action of this turn, so there is no plan yet. Think",
      "the whole turn through now and state it in `turnPlan`: the development",
      "and effects, the DON!! budget, every attack the turn can create and the",
      "order to declare them in. Then take the first step of it.",
      "",
    ];
  }
  return [
    "# YOUR PLAN FOR THIS TURN",
    "",
    "You stated this earlier in this turn, and these are the steps you had",
    "left. Read it back before you use it: continue it or revise it -- see",
    "the Planning Loop in your instructions -- and return the steps still",
    "outstanding in `turnPlan`. What you have already done this turn is in",
    "RECENT EVENTS above.",
    "",
    "A plan binds only the steps it names. This decision may not be one of",
    "them -- an effect that fired off a step, a cost a step asked for, a",
    "choice inside a step -- and where the plan is silent it is not an",
    "argument either way. Decide that on the board in front of you, and do",
    "not offer continuing the plan as the reason.",
    "",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
  ];
}

export function renderDecisionRequest(
  observation: GameObservation,
  recentPublicEvents: GameObservation["publicEvents"],
  previousDecision: PreviousDecision | undefined,
  unlistedCardFacts: Record<string, unknown>,
  followUps: readonly FollowUpOffer[],
  brief: Record<string, number>,
  answerShape: { thinkFirst: string; actionIds: string },
  turnPlan: readonly string[] | undefined,
  correction?: string,
): RenderedRequest {
  const labels = instanceLabels(observation);
  // Seed with Leaders (no event carries their numbers) and scan full publicEvents so windowed events resolve earlier cards.
  const instanceNames = collectCardInstances(
    [...observation.publicEvents],
    [
      [`${observation.viewer}-leader`, observation.self.leader.cardNumber],
      [
        `${observation.viewer === "p1" ? "p2" : "p1"}-leader`,
        observation.opponent.leader.cardNumber,
      ],
    ],
  );
  const { self, opponent } = observation;
  const yourTurn = observation.turnPlayer === observation.viewer;
  const out: string[] = [];

  if (correction) {
    out.push("# CORRECTION", "", relabel(correction, labels), "");
  }
  out.push(
    `Turn ${observation.turn}. It is ${yourTurn ? "YOUR TURN" : "the OPPONENT'S TURN"}.`,
    `Phase: ${observation.phase}.`,
    ...timeLimitLines(observation),
    "",
  );
  if (previousDecision) {
    out.push(
      `Your last action: ${relabel(previousDecision.summary, labels)}`,
      ...(previousDecision.reasoning
        ? [`Why you chose it: ${relabel(previousDecision.reasoning, labels)}`]
        : []),
      "",
    );
  }

  out.push(
    "# YOUR STATE",
    "",
    `- ${self.lifeCount} life ${self.lifeCount === 1 ? "card" : "cards"} left.`,
    `- ${self.deckCount} cards in deck.`,
    `- DON!!: ${self.activeDon} active, ${self.restedDon} rested, ${self.donDeckCount} left in the DON!! deck.`,
    donNextTurnLine(self, observation.turn + (yourTurn ? 2 : 1), "your"),
    "",
    "## YOUR LEADER",
    "",
    ...leaderLines("leader", self.leader),
    "",
    "## YOUR HAND",
    "",
    ...(self.hand.length > 0
      ? self.hand.map(
          (card, index) => `- hand-${index + 1}: ${card.cardNumber}`,
        )
      : ["- (empty)"]),
    "",
    "## YOUR BOARD",
    "",
    ...boardLines(self.board, "board-", observation.turn),
    `- stage: ${self.stage ? self.stage.cardNumber : "none"}`,
    ...(self.stage ? dormantLines(self.stage) : []),
    "",
    "## YOUR TRASH",
    "",
    `- ${trashLine(self.trash)}`,
    "",
    "# OPPONENT'S STATE",
    "",
    `- ${opponent.lifeCount} life ${opponent.lifeCount === 1 ? "card" : "cards"} left.`,
    `- ${opponent.deckCount} cards in deck.`,
    `- ${opponent.handCount} ${opponent.handCount === 1 ? "card" : "cards"} in hand.`,
    `- DON!!: ${opponent.activeDon} active, ${opponent.restedDon} rested, ${opponent.donDeckCount} left in the DON!! deck.`,
    donNextTurnLine(opponent, observation.turn + (yourTurn ? 1 : 2), "their"),
    "",
    "## OPPONENT'S LEADER",
    "",
    ...leaderLines("op-leader", opponent.leader),
    "",
    "## OPPONENT'S BOARD",
    "",
    ...boardLines(opponent.board, "op-board-", observation.turn),
    `- stage: ${opponent.stage ? opponent.stage.cardNumber : "none"}`,
    "",
    "## OPPONENT'S TRASH",
    "",
    `- ${trashLine(opponent.trash)}`,
    "",
  );

  const unlisted = Object.entries(unlistedCardFacts);
  if (unlisted.length > 0) {
    out.push(
      "# CARD TEXT NOT IN MATCH CONTEXT",
      "",
      "Every other card named above is described in the Match Context section",
      "of your instructions.",
      "",
      ...unlisted.map(
        ([cardNumber, facts]) => `- ${cardNumber}: ${JSON.stringify(facts)}`,
      ),
      "",
    );
  }

  const battle = observation.activeBattle;
  if (battle) {
    out.push(
      "# THE ATTACK IN FRONT OF YOU",
      "",
      `- attacker: ${relabel(battle.attackerInstanceId, labels)}, ${battle.attackPower} power`,
      `- target: ${relabel(battle.targetInstanceId, labels)}, ${battle.targetPower} power`,
      `- Counter power committed so far: ${battle.counterPower}`,
      `- counterShortfall: ${battle.counterShortfall} (the Counter power still needed to stop it; 0 means it is already stopped)`,
      `- if it lands it costs ${battle.lifeCost} Life`,
      "",
    );
  }

  out.push(
    "# RECENT EVENTS",
    "",
    "Everything that happened since your own previous turn began.",
    "",
    ...(recentPublicEvents.length > 0
      ? recentPublicEvents.map((event) =>
          eventLine(event, observation, labels, instanceNames),
        )
      : ["- (nothing)"]),
    "",
    "# SITUATION",
    "",
    ...Object.entries(brief).map(
      ([key, value]) => `- ${key}: ${value}${briefCaveat(key, value, brief)}`,
    ),
    "",
  );

  if (turnPlan) {
    out.push(...planLines(turnPlan).map((line) => relabel(line, labels)));
  }

  out.push(
    "# AVAILABLE ACTIONS",
    "",
    "Answer with the action id, e.g. `action-1`.",
    "",
  );

  const actionIds: string[] = [];
  const label = (
    action: LegalAction | { actionId: string; summary?: string },
  ) => {
    actionIds.push(action.actionId);
    return `action-${actionIds.length}`;
  };
  for (const action of observation.legalActions) {
    out.push(
      `- ${label(action)}: ${relabel(action.summary, labels)}${actionCardLabels(action, labels)}`,
    );
  }
  if (followUps.length > 0) {
    out.push(
      "",
      "## ACTIONS THAT CARRY THEIR OWN FOLLOW-UP CHOICES",
      "",
      "Name the action, then one option id per step, in step order.",
      "",
    );
    for (const offer of followUps) {
      const parent = observation.legalActions.find(
        (candidate) => candidate.actionId === offer.actionId,
      );
      out.push(
        `- ${label(offer)}: ${relabel(parent?.summary ?? offer.actionId, labels)}${
          parent ? actionCardLabels(parent, labels) : ""
        }`,
      );
      for (const step of offer.then) {
        out.push(`  - step ${step.step}: ${relabel(step.choose, labels)}`);
        for (const option of step.options) {
          out.push(
            `    - ${label(option)}: ${relabel(option.summary, labels)}`,
          );
        }
      }
    }
  }

  out.push(
    "",
    "# HOW TO ANSWER",
    "",
    `Think through ${answerShape.thinkFirst}.`,
    `Then reply with: ${answerShape.actionIds}`,
  );

  return { content: out.join("\n"), actionIds };
}
