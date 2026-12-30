/**
 * An independent judge for a game in progress.
 *
 * The engine only ever offers moves it believes are legal, so replaying a game
 * through the engine can never show the engine being wrong. The judge watches
 * the table instead -- where every card and DON!! was before a decision, where
 * it is after -- and rules on the difference with its own reading of Bandai's
 * Comprehensive Rules and of the printed cards. It never asks the engine
 * whether something was allowed.
 *
 * Two kinds of ruling come out:
 *  - "illegal": the rules or the card say this cannot happen.
 *  - "check": the numbers do not add up from what the judge can count, and a
 *    card on the table has text that may explain it. A person or the judge
 *    agent reads that card and decides.
 */
import {
  currentPower,
  effectiveCost,
  type CardInstance,
  type GameState,
} from "@one-piece-sim/engine-core";
import type {
  LegalAction,
  PlayerId,
  PublicEvent,
} from "@one-piece-sim/protocol";
import {
  activationCost,
  clausesTagged,
  fullText,
  hasPrintedKeyword,
  leadingTags,
  mostCardsDrawn,
  textAllows,
  type Candidate,
  type Verb,
} from "./card-text.js";
import type { CardReference, OfficialCard } from "./official-cards.js";

export interface Ruling {
  severity: "illegal" | "check";
  /** The Comprehensive Rules section, or "card text". */
  rule: string;
  /** Stable across games, so the same fault is counted once. */
  key: string;
  cardNumber?: string;
  detail: string;
  turn: number;
  /** Index of the decision in the game, from 0. */
  decision: number;
  /** "offered" when the move was only on offer and nobody made it. */
  stage: "setup" | "offered" | "played" | "missing";
}

export interface DecisionRecord {
  before: GameState;
  action: LegalAction;
  /** Everything the engine put on offer at that decision. */
  offered: readonly LegalAction[];
  after: GameState;
  events: readonly PublicEvent[];
}

const SEATS = ["p1", "p2"] as const;
const other = (seat: PlayerId): PlayerId => (seat === "p1" ? "p2" : "p1");
const leaderId = (seat: PlayerId): string => `${seat}-leader`;

type Zone =
  | "deck"
  | "hand"
  | "life"
  | "board"
  | "stage"
  | "trash"
  /** Revealed or mid-[Trigger]: the card is in no area for now. */
  | "aside";
interface Place {
  seat: PlayerId;
  zone: Zone;
  cardNumber: string;
}

function places(state: GameState): Map<string, Place> {
  const found = new Map<string, Place>();
  for (const seat of SEATS) {
    const player = state.players[seat];
    const put = (zone: Zone, held: readonly CardInstance[]) => {
      for (const card of held)
        found.set(card.instanceId, { seat, zone, cardNumber: card.cardNumber });
    };
    put("deck", player.deck);
    put("hand", player.hand);
    put("life", player.life);
    put("board", player.board);
    put("stage", player.stage ? [player.stage] : []);
    put("trash", player.trash);
  }
  return found;
}

function donOf(state: GameState, seat: PlayerId) {
  const player = state.players[seat];
  const given = [
    ...player.leaderAttachedDon,
    ...player.board.flatMap((card) => card.attachedDon ?? []),
  ];
  return {
    deck: player.donDeck.length,
    active: player.activeDon,
    rested: player.restedDon,
    given,
    field: player.activeDon.length + player.restedDon.length + given.length,
  };
}

/** Which words on a card make a move from one area to another its doing. */
function moveWords(from: Zone, to: Zone): RegExp | null {
  if (to === "aside") return /look at|reveal|damage|Life/i;
  if (from === "aside") return null;
  if (to === "board" || to === "stage")
    return /\bplay\b|\bto the field\b|Characters? card/i;
  if (from === "life" || to === "life") return /Life|damage/i;
  if (from === "trash") return /trash/i;
  if (from === "deck" && to === "hand") return /draw|hand/i;
  if (to === "deck") return /deck/i;
  if (to === "trash") return /trash|\bKO\b/i;
  return /return|hand/i;
}

export class Judge {
  readonly #cards: CardReference;
  readonly rulings: Ruling[] = [];
  /** How often each card's timed text came up, and how often it did anything. */
  readonly timings = new Map<string, { seen: number; acted: number }>();
  #decision = -1;
  #turn = 0;
  #uses = new Map<string, number>();
  #blocksThisBattle = 0;

  constructor(cards: CardReference) {
    this.#cards = cards;
  }

  #rule(
    severity: Ruling["severity"],
    stage: Ruling["stage"],
    rule: string,
    fault: string,
    detail: string,
    cardNumber?: string,
  ): void {
    const key = `${rule}|${fault}|${cardNumber ?? ""}`;
    this.rulings.push({
      severity,
      stage,
      rule,
      key,
      ...(cardNumber ? { cardNumber } : {}),
      detail,
      turn: this.#turn,
      decision: this.#decision,
    });
  }

  #name(cardNumber: string): string {
    return `${this.#cards.get(cardNumber).name} [${cardNumber}]`;
  }

  #text(cardNumber: string): string {
    return fullText(this.#cards.get(cardNumber));
  }

  /** Every card face up on the field, whose text can be shaping the game. */
  #fieldTexts(state: GameState): { cardNumber: string; text: string }[] {
    return SEATS.flatMap((seat) => {
      const player = state.players[seat];
      return [
        player.leaderCardNumber,
        ...player.board.map((card) => card.cardNumber),
        ...(player.stage ? [player.stage.cardNumber] : []),
      ];
    }).map((cardNumber) => ({ cardNumber, text: this.#text(cardNumber) }));
  }

  #explained(texts: readonly { text: string }[], words: RegExp): boolean {
    return !this.#cards.hasText || texts.some(({ text }) => words.test(text));
  }

  /** The table before the first decision: decks and opening hands (CR 5). */
  start(state: GameState): void {
    this.#turn = state.turn;
    for (const seat of SEATS) {
      const player = state.players[seat];
      const leader = this.#cards.get(player.leaderCardNumber);
      const deck = [...player.deck, ...player.hand, ...player.life];
      if (deck.length + (player.stage ? 1 : 0) !== 50)
        this.#rule(
          "illegal",
          "setup",
          "5-1-2",
          "deck size",
          `${seat}'s deck holds ${deck.length} cards; it must hold 50`,
        );
      const copies = new Map<string, number>();
      for (const card of deck)
        copies.set(card.cardNumber, (copies.get(card.cardNumber) ?? 0) + 1);
      for (const [cardNumber, count] of copies) {
        const card = this.#cards.get(cardNumber);
        if (count > 4 && !/any number of/i.test(card.effect))
          this.#rule(
            "illegal",
            "setup",
            "5-1-2-3",
            "copies",
            `${seat} runs ${count} copies of ${this.#name(cardNumber)}; the most is 4`,
            cardNumber,
          );
        if (!card.colors.some((color) => leader.colors.includes(color)))
          this.#rule(
            "illegal",
            "setup",
            "5-1-2-2",
            "colour",
            `${this.#name(cardNumber)} shares no colour with ${leader.name}`,
            cardNumber,
          );
      }
      if (player.hand.length !== 5)
        this.#rule(
          "illegal",
          "setup",
          "5-2-1-6",
          "opening hand",
          `${seat} opened on ${player.hand.length} cards instead of 5`,
        );
    }
  }

  watch(record: DecisionRecord): void {
    this.#decision += 1;
    const { before } = record;
    if (before.turn !== this.#turn) {
      this.#turn = before.turn;
      this.#uses.clear();
    }
    this.#offers(record);
    this.#missing(record);
    this.#transition(record);
  }

  // ---------------------------------------------------------------- on offer

  #offers({ before, offered, action }: DecisionRecord): void {
    for (const offer of offered) {
      const stage = offer.actionId === action.actionId ? "played" : "offered";
      this.#offer(before, offer, stage);
    }
  }

  #offer(state: GameState, offer: LegalAction, stage: "offered" | "played") {
    const turnPlayer = state.turnPlayerId;
    const defender = other(turnPlayer);
    const seat = state.activePlayer;
    const player = state.players[seat];
    const mainOnly = (what: string, cardNumber?: string): boolean => {
      if (
        state.phase === "main" &&
        seat === turnPlayer &&
        !state.activeAttack &&
        !state.pendingEffect
      )
        return true;
      this.#rule(
        "illegal",
        stage,
        "6-5-2",
        `${what} outside the main phase`,
        `${seat} could ${what} while it was not their Main Phase`,
        cardNumber,
      );
      return false;
    };
    switch (offer.type) {
      case "attack":
        if (mainOnly("attack"))
          this.#attackOffer(state, turnPlayer, offer, stage);
        return;
      case "play-card": {
        const card = player.hand.find(
          (held) => held.instanceId === offer.cardInstanceId,
        );
        if (!card) {
          this.#rule(
            "illegal",
            stage,
            "6-5-3-1",
            "play from outside the hand",
            `${offer.summary}: the card is not in ${seat}'s hand`,
          );
          return;
        }
        if (!mainOnly("play a card", card.cardNumber)) return;
        const official = this.#cards.get(card.cardNumber);
        if (!["character", "stage"].includes(official.category))
          this.#rule(
            "illegal",
            stage,
            "6-5-3-1",
            "played as a Character",
            `${this.#name(card.cardNumber)} is a ${official.category}`,
            card.cardNumber,
          );
        this.#affordable(state, seat, card.cardNumber, stage);
        return;
      }
      case "attach-don":
        if (!mainOnly("give DON!!")) return;
        if (player.activeDon.length === 0)
          this.#rule(
            "illegal",
            stage,
            "6-5-5-1",
            "no active DON!! to give",
            `${seat} had no active DON!! to give`,
          );
        if (
          offer.targetInstanceId !== leaderId(seat) &&
          !player.board.some((c) => c.instanceId === offer.targetInstanceId)
        )
          this.#rule(
            "illegal",
            stage,
            "6-5-5-1",
            "DON!! to a card that is not theirs",
            `${offer.targetInstanceId} is not ${seat}'s Leader or Character`,
          );
        return;
      case "activate-main":
        if (mainOnly("activate an effect", offer.sourceCardNumber))
          this.#activateOffer(state, seat, offer, stage);
        return;
      case "block": {
        const attack = state.activeAttack;
        const id = offer.blockerInstanceId;
        const card = player.board.find((c) => c.instanceId === id);
        const cardNumber =
          card?.cardNumber ??
          (id === leaderId(seat) ? player.leaderCardNumber : undefined);
        if (!attack || seat !== defender || !cardNumber) {
          this.#rule(
            "illegal",
            stage,
            "7-1-2-1",
            "block by the wrong side",
            `${offer.summary}: only the player being attacked can block`,
          );
          return;
        }
        if (card ? card.rested : player.leaderRested)
          this.#rule(
            "illegal",
            stage,
            "10-1-4-1",
            "rested blocker",
            `${this.#name(cardNumber)} is rested and cannot block`,
            cardNumber,
          );
        if (this.#blocksThisBattle > 0)
          this.#rule(
            "illegal",
            stage,
            "7-1-2-1",
            "second block",
            "a second [Blocker] in the same battle",
            cardNumber,
          );
        if (
          !hasPrintedKeyword(this.#cards.get(cardNumber), "Blocker") &&
          !this.#mayGain(state, seat, cardNumber, "Blocker")
        )
          this.#rule(
            "illegal",
            stage,
            "10-1-4-1",
            "no [Blocker]",
            `${this.#name(cardNumber)} has no [Blocker], and nothing on the table gives it one`,
            cardNumber,
          );
        const attackerCard = this.#fieldCard(state, attack.attackerInstanceId);
        if (
          attackerCard &&
          hasPrintedKeyword(this.#cards.get(attackerCard), "Unblockable") &&
          !this.#negated(state, attack.attackerInstanceId)
        )
          this.#rule(
            "illegal",
            stage,
            "10-1-7-1",
            "blocked an [Unblockable] attack",
            `${this.#name(attackerCard)} cannot be blocked`,
            attackerCard,
          );
        return;
      }
      case "counter": {
        const card = player.hand.find(
          (held) => held.instanceId === offer.cardInstanceId,
        );
        if (state.phase !== "counter" || seat !== defender || !card) {
          this.#rule(
            "illegal",
            stage,
            "7-1-3-1",
            "counter at the wrong time",
            `${offer.summary}: not ${seat}'s Counter Step, or not in hand`,
          );
          return;
        }
        const official = this.#cards.get(card.cardNumber);
        const value = offer.counterPower ?? 0;
        const texts = [
          ...this.#fieldTexts(state),
          { cardNumber: card.cardNumber, text: this.#text(card.cardNumber) },
        ];
        const granted = texts
          .filter(({ text }) => /counter/i.test(text))
          .flatMap(({ text }) =>
            [...text.matchAll(/\+(\d+)/g)].map((match) => Number(match[1])),
          );
        const printed = official.counter ?? 0;
        if (
          value !== printed &&
          !granted.some((more) => value === more || value === printed + more)
        )
          this.#mismatch(
            stage,
            "2-10",
            "counter value",
            `${this.#name(card.cardNumber)} countered for ${value}; its printed Counter is ${printed}`,
            texts,
            /counter/i,
            card.cardNumber,
          );
        return;
      }
      case "activate-counter-event": {
        const official = this.#cards.get(offer.sourceCardNumber);
        if (state.phase !== "counter" || seat !== defender)
          this.#rule(
            "illegal",
            stage,
            "10-2-4-1",
            "[Counter] at the wrong time",
            `${offer.summary}: it is not ${seat}'s Counter Step`,
            offer.sourceCardNumber,
          );
        if (this.#cards.hasText && !/\[Counter\]/.test(official.effect))
          this.#rule(
            "illegal",
            stage,
            "10-2-4-1",
            "no [Counter]",
            `${this.#name(offer.sourceCardNumber)} has no [Counter] effect`,
            offer.sourceCardNumber,
          );
        this.#affordable(state, seat, offer.sourceCardNumber, stage);
        return;
      }
      case "resolve-trigger": {
        if (offer.optionId === "skip") return;
        const official = this.#cards.get(offer.sourceCardNumber);
        if (this.#cards.hasText && !official.trigger)
          this.#rule(
            "illegal",
            stage,
            "10-1-5-1",
            "no [Trigger]",
            `${this.#name(offer.sourceCardNumber)} has no [Trigger]`,
            offer.sourceCardNumber,
          );
        return;
      }
      default:
        return;
    }
  }

  #fieldCard(state: GameState, id: string): string | undefined {
    for (const seat of SEATS) {
      const player = state.players[seat];
      if (id === leaderId(seat)) return player.leaderCardNumber;
      const card = player.board.find((held) => held.instanceId === id);
      if (card) return card.cardNumber;
      if (player.stage?.instanceId === id) return player.stage.cardNumber;
    }
    return undefined;
  }

  /** Could anything have given this card the keyword? */
  #mayGain(
    state: GameState,
    seat: PlayerId,
    cardNumber: string,
    keyword: string,
  ): boolean {
    if (!this.#cards.hasText) return true;
    const words = new RegExp(`\\[${keyword}\\]`);
    const granted = state.events.some(
      (event) =>
        event.type === "keyword-granted" &&
        event.keyword === keyword &&
        event.expiresAtTurn >= state.turn &&
        event.targetCardNumber === cardNumber,
    );
    const player = state.players[seat];
    const own = [
      cardNumber,
      player.leaderCardNumber,
      ...player.board.map((card) => card.cardNumber),
      ...(player.stage ? [player.stage.cardNumber] : []),
    ];
    return granted || own.some((number) => words.test(this.#text(number)));
  }

  /** Its effects are switched off for now, printed keywords included. */
  #negated(state: GameState, id: string): boolean {
    return state.events.some(
      (event) =>
        event.type === "effect-negated" &&
        event.targetInstanceId === id &&
        event.expiresAtTurn >= state.turn,
    );
  }

  #affordable(
    state: GameState,
    seat: PlayerId,
    cardNumber: string,
    stage: "offered" | "played",
  ): void {
    const cost = this.#cards.get(cardNumber).cost ?? 0;
    const active = state.players[seat].activeDon.length;
    if (cost <= active) return;
    this.#mismatch(
      stage,
      "2-7-2",
      "cost not payable",
      `${this.#name(cardNumber)} costs ${cost}, and ${seat} has ${active} active DON!!`,
      [...this.#fieldTexts(state), { text: this.#text(cardNumber) }],
      /cost/,
      cardNumber,
      true,
    );
  }

  /**
   * Something does not match the printed value. With text on the table that
   * could explain it this is a card to read; with none it is a fault.
   */
  #mismatch(
    stage: Ruling["stage"],
    rule: string,
    fault: string,
    detail: string,
    texts: readonly { cardNumber?: string; text: string }[],
    words: RegExp,
    cardNumber?: string,
    quietWhenExplained = false,
  ): void {
    if (!this.#cards.hasText) return;
    const sources = texts.filter(({ text }) => words.test(text));
    if (sources.length === 0) {
      this.#rule("illegal", stage, rule, fault, detail, cardNumber);
    } else if (!quietWhenExplained) {
      const named = sources.flatMap((source) =>
        source.cardNumber ? [this.#name(source.cardNumber)] : [],
      );
      this.#rule(
        "check",
        stage,
        rule,
        fault,
        `${detail}. Possible reason: ${[...new Set(named)].join(", ") || "the card itself"}`,
        cardNumber,
      );
    }
  }

  #attackOffer(
    state: GameState,
    seat: PlayerId,
    offer: Extract<LegalAction, { type: "attack" }>,
    stage: "offered" | "played",
  ): void {
    const player = state.players[seat];
    const defender = state.players[other(seat)];
    const isLeader = offer.attackerInstanceId === leaderId(seat);
    const body = player.board.find(
      (card) => card.instanceId === offer.attackerInstanceId,
    );
    const cardNumber = isLeader ? player.leaderCardNumber : body?.cardNumber;
    if (!cardNumber) {
      this.#rule(
        "illegal",
        stage,
        "7-1-1-1",
        "attacker is not theirs",
        `${offer.summary}: the attacker is not on ${seat}'s field`,
      );
      return;
    }
    if (isLeader ? player.leaderRested : body!.rested)
      this.#rule(
        "illegal",
        stage,
        "7-1-1-1",
        "rested attacker",
        `${this.#name(cardNumber)} is rested and cannot attack`,
        cardNumber,
      );
    if (state.turn <= 2)
      this.#rule(
        "illegal",
        stage,
        "6-5-6-1",
        "attack on a first turn",
        `${seat} could attack on turn ${state.turn}; neither player can battle on their first turn`,
        cardNumber,
      );
    const atLeader = offer.targetInstanceId === leaderId(other(seat));
    const target = defender.board.find(
      (card) => card.instanceId === offer.targetInstanceId,
    );
    if (!atLeader && !target) {
      this.#rule(
        "illegal",
        stage,
        "7-1-1-2",
        "bad target",
        `${offer.summary}: not the opponent's Leader or Character`,
        cardNumber,
      );
      return;
    }
    if (body && body.playedTurn === state.turn) {
      const card = this.#cards.get(cardNumber);
      const rush =
        hasPrintedKeyword(card, "Rush") ||
        this.#mayGain(state, seat, cardNumber, "Rush") ||
        /can attack on the turn/.test(this.#text(cardNumber));
      const rushCharacter =
        !atLeader &&
        (this.#explained(
          this.#fieldTexts(state),
          /attack Characters on the turn/,
        ) ||
          hasPrintedKeyword(card, "Rush: Character") ||
          this.#mayGain(state, seat, cardNumber, "Rush: Character"));
      if (this.#cards.hasText && !rush && !rushCharacter)
        this.#rule(
          "illegal",
          stage,
          "3-7-4",
          "attacked the turn it was played",
          `${this.#name(cardNumber)} was played this turn and has no [Rush]${atLeader ? " that reaches a Leader" : ""}`,
          cardNumber,
        );
    }
    if (target && !target.rested)
      this.#mismatch(
        stage,
        "7-1-1-2",
        "active Character attacked",
        `${this.#name(target.cardNumber)} was active when ${this.#name(cardNumber)} could attack it`,
        [
          { cardNumber, text: this.#text(cardNumber) },
          ...this.#fieldTexts(state),
          ...state.players[seat].trash.map((card) => ({
            text: this.#text(card.cardNumber),
          })),
        ],
        /active Characters?/,
        cardNumber,
        true,
      );
  }

  #activateOffer(
    state: GameState,
    seat: PlayerId,
    offer: Extract<LegalAction, { type: "activate-main" }>,
    stage: "offered" | "played",
  ): void {
    if (!this.#cards.hasText) return;
    const player = state.players[seat];
    const card = this.#cards.get(offer.sourceCardNumber);
    const label = this.#name(offer.sourceCardNumber);
    if (card.category === "event") {
      if (!/\[Main\]/.test(card.effect))
        this.#rule(
          "illegal",
          stage,
          "10-2-3-1",
          "no [Main]",
          `${label} has no [Main] effect`,
          card.id,
        );
      this.#affordable(state, seat, card.id, stage);
      return;
    }
    const clauses = clausesTagged(card, "Activate: Main");
    if (clauses.length === 0) {
      this.#rule(
        "illegal",
        stage,
        "6-5-4-1",
        "no [Activate: Main]",
        `${label} has no [Activate: Main] effect`,
        card.id,
      );
      return;
    }
    if (clauses.length > 1) return;
    const clause = clauses[0]!;
    const uses = this.#uses.get(`${offer.sourceInstanceId}|main`) ?? 0;
    if (/\[Once Per Turn\]/.test(clause) && uses > 0)
      this.#rule(
        "illegal",
        stage,
        "10-2-13-1",
        "second use in a turn",
        `${label} was offered again after its [Once Per Turn] effect was used`,
        card.id,
      );
    const given = /\[DON!! x(\d+)\]/.exec(clause);
    const body = player.board.find(
      (held) => held.instanceId === offer.sourceInstanceId,
    );
    const attached = body
      ? (body.attachedDon ?? []).length
      : player.leaderAttachedDon.length;
    if (given && attached < Number(given[1]))
      this.#rule(
        "illegal",
        stage,
        "8-3-2-3",
        "[DON!! xN] not met",
        `${label} needs ${given[1]} DON!! given to it and has ${attached}`,
        card.id,
      );
    const cost = activationCost(clause);
    const rested =
      body?.rested ??
      (player.stage?.instanceId === offer.sourceInstanceId
        ? player.stage.rested
        : player.leaderRested);
    const unpaid = [
      cost.restsSelf && rested ? "it is already rested" : "",
      cost.donMinus > donOf(state, seat).field
        ? `it returns ${cost.donMinus} DON!! and ${seat} has ${donOf(state, seat).field}`
        : "",
      cost.donRested > player.activeDon.length
        ? `it rests ${cost.donRested} DON!! and ${seat} has ${player.activeDon.length} active`
        : "",
      cost.trashesFromHand > player.hand.length
        ? `it trashes ${cost.trashesFromHand} from hand and ${seat} holds ${player.hand.length}`
        : "",
    ].filter(Boolean);
    if (unpaid.length > 0)
      this.#rule(
        "illegal",
        stage,
        "8-3-1-3",
        "activation cost not payable",
        `${label} could be activated although ${unpaid.join(" and ")}`,
        card.id,
      );
  }

  // ----------------------------------------------- legal moves nobody offered

  #missing({ before: state, offered }: DecisionRecord): void {
    if (!this.#cards.hasText || state.pendingEffect || state.pendingTrigger)
      return;
    const seat = state.activePlayer;
    const player = state.players[seat];
    const texts = this.#fieldTexts(state);
    const restricted = (word: RegExp) =>
      texts.some(({ text }) => word.test(text)) ||
      state.events.some(
        (event) =>
          (event.type === "player-restricted" &&
            event.playerId === seat &&
            event.untilTurn >= state.turn) ||
          ((event.type === "attack-prevented" ||
            event.type === "rest-prevented") &&
            event.expiresAtTurn >= state.turn),
      );
    const report = (rule: string, fault: string, what: string, id?: string) => {
      this.#rule("illegal", "missing", rule, fault, what, id);
    };
    if (
      state.phase === "main" &&
      seat === state.turnPlayerId &&
      !state.activeAttack
    ) {
      const played = new Set(
        offered.flatMap((offer) =>
          offer.type === "play-card"
            ? [offer.cardInstanceId]
            : offer.type === "activate-main"
              ? [offer.sourceInstanceId]
              : [],
        ),
      );
      for (const card of player.hand) {
        const official = this.#cards.get(card.cardNumber);
        if ((official.cost ?? 0) > player.activeDon.length) continue;
        if (played.has(card.instanceId)) continue;
        if (official.category === "event") {
          const main = clausesTagged(official, "Main")[0];
          if (!main) continue;
          const cost = activationCost(main);
          if (
            /DON!! x\d/.test(main) ||
            cost.donMinus > donOf(state, seat).field ||
            cost.donRested + (official.cost ?? 0) > player.activeDon.length ||
            main.includes(":")
          )
            continue;
          if (/\b[Ii]f\b/.test(main)) {
            this.#rule(
              "check",
              "missing",
              "8-3-3",
              "[Main] Event withheld while its condition is unmet",
              `${this.#name(card.cardNumber)} was not offered; the rules let ${seat} activate it for no effect`,
            );
            continue;
          }
          report(
            "6-5-3-1",
            "affordable [Main] Event not offered",
            `${seat} could pay for ${this.#name(card.cardNumber)} but was not offered it`,
            card.cardNumber,
          );
        } else if (!restricted(/cannot play|cannot be played|cost/)) {
          report(
            "6-5-3-1",
            "affordable card not offered",
            `${seat} could pay for ${this.#name(card.cardNumber)} but was not offered it`,
            card.cardNumber,
          );
        }
      }
      if (state.turn > 2 && !restricted(/cannot attack|cannot be rested/)) {
        const pairs = new Set(
          offered.flatMap((offer) =>
            offer.type === "attack"
              ? [`${offer.attackerInstanceId}>${offer.targetInstanceId}`]
              : [],
          ),
        );
        const attackers = [
          ...(player.leaderRested
            ? []
            : [{ id: leaderId(seat), number: player.leaderCardNumber }]),
          ...player.board
            .filter(
              (card) =>
                !card.rested &&
                (card.playedTurn !== state.turn ||
                  (hasPrintedKeyword(
                    this.#cards.get(card.cardNumber),
                    "Rush",
                  ) &&
                    !this.#negated(state, card.instanceId))),
            )
            .map((card) => ({
              id: card.instanceId,
              number: card.cardNumber,
            })),
        ];
        const foe = state.players[other(seat)];
        const targets = [
          leaderId(other(seat)),
          ...foe.board
            .filter((card) => card.rested)
            .map((card) => card.instanceId),
        ];
        for (const attacker of attackers)
          for (const target of targets)
            if (!pairs.has(`${attacker.id}>${target}`))
              report(
                "7-1",
                "legal attack not offered",
                `${this.#name(attacker.number)} was active and could attack ${target}, but was not offered it`,
                attacker.number,
              );
      }
      return;
    }
    const attack = state.activeAttack;
    if (!attack || seat !== attack.defenderPlayerId) return;
    if (state.phase === "block") {
      const attacker = this.#fieldCard(state, attack.attackerInstanceId);
      if (
        !attacker ||
        state.events.some(
          (event) =>
            event.type === "keyword-granted" &&
            event.keyword === "Unblockable" &&
            event.targetInstanceId === attack.attackerInstanceId &&
            event.expiresAtTurn >= state.turn,
        ) ||
        /Unblockable|\[Blocker\]/.test(this.#text(attacker)) ||
        restricted(/cannot (?:activate|be blocked|be rested)|Unblockable/)
      )
        return;
      const blockers = new Set(
        offered.flatMap((offer) =>
          offer.type === "block" ? [offer.blockerInstanceId] : [],
        ),
      );
      for (const card of player.board)
        if (
          !card.rested &&
          card.instanceId !== attack.targetInstanceId &&
          hasPrintedKeyword(this.#cards.get(card.cardNumber), "Blocker") &&
          !blockers.has(card.instanceId) &&
          !this.#negated(state, card.instanceId)
        )
          this.#rule(
            "check",
            "missing",
            "7-1-2-1",
            "blocker not offered",
            `${this.#name(card.cardNumber)} was active with [Blocker] but was not offered as a blocker against ${this.#name(attacker)}`,
            card.cardNumber,
          );
    }
    if (state.phase === "counter") {
      const counters = new Set(
        offered.flatMap((offer) =>
          offer.type === "counter" && offer.targetInstanceId === undefined
            ? [offer.cardInstanceId]
            : [],
        ),
      );
      const missing = player.hand.filter(
        (card) =>
          (this.#cards.get(card.cardNumber).counter ?? 0) > 0 &&
          !counters.has(card.instanceId),
      );
      if (missing.length > 0)
        this.#rule(
          "check",
          "missing",
          "7-1-3-1-1",
          "counter not offered once the attack is stopped",
          `${seat} held Counter cards but could not add them to the card being attacked`,
        );
    }
  }

  // ------------------------------------------------------------ what happened

  #transition(record: DecisionRecord): void {
    const { before, after, action, events } = record;
    this.#counts(record);
    this.#zoneMoves(record);
    if (after.turn !== before.turn) this.#newTurn(record);
    if (before.phase === "mulligan") this.#mulligan(record);
    switch (action.type) {
      case "play-card":
        this.#payment(record, action.cardInstanceId);
        break;
      case "activate-counter-event":
        this.#payment(record, action.eventInstanceId);
        break;
      case "activate-main": {
        const event = before.players[before.activePlayer].hand.some(
          (card) => card.instanceId === action.sourceInstanceId,
        );
        if (event) this.#payment(record, action.sourceInstanceId);
        else {
          const key = `${action.sourceInstanceId}|main`;
          this.#uses.set(key, (this.#uses.get(key) ?? 0) + 1);
        }
        break;
      }
      case "attack":
        this.#blocksThisBattle = 0;
        break;
      case "block":
        this.#blocksThisBattle += 1;
        break;
      default:
        break;
    }
    // A card that leaves and comes back is a new card (CR 3-1-6).
    const now = places(after);
    for (const key of this.#uses.keys()) {
      const id = key.split("|")[0]!;
      const zone = now.get(id)?.zone;
      if (!id.endsWith("-leader") && zone !== "board" && zone !== "stage")
        this.#uses.delete(key);
    }
    for (const event of events) this.#event(record, event);
    this.#defeat(record);
    this.#timing(record);
  }

  #counts({ before, after }: DecisionRecord): void {
    for (const seat of SEATS) {
      const player = after.players[seat];
      if (player.board.length > 5)
        this.#rule(
          "illegal",
          "played",
          "3-7-6",
          "more than 5 Characters",
          `${seat} has ${player.board.length} Characters`,
        );
      const held = donOf(after, seat);
      const text = this.#text(player.leaderCardNumber);
      const size = Number(/DON!! deck consists of (\d+)/.exec(text)?.[1] ?? 10);
      if (this.#cards.hasText && held.deck + held.field !== size)
        this.#rule(
          "illegal",
          "played",
          "5-1-2",
          "DON!! count",
          `${seat} has ${held.deck + held.field} DON!! in all; the deck holds ${size}`,
          player.leaderCardNumber,
        );
      const was = donOf(before, seat);
      if (
        after.turn === 1 &&
        before.phase !== "mulligan" &&
        after.turnPlayerId !== seat &&
        was.field > 0
      )
        this.#rule(
          "illegal",
          "played",
          "6-4-1",
          "DON!! before their first turn",
          `${seat} already has ${was.field} DON!! on turn 1, before having a turn`,
        );
    }
  }

  #mulligan({ before, after }: DecisionRecord): void {
    if (after.phase === "mulligan") return;
    const first = after.players[after.turnPlayerId];
    if (after.turn === 1 && first.hand.length !== 5)
      this.#rule(
        "illegal",
        "setup",
        "6-3-1",
        "first turn draw",
        `the player going first starts turn 1 with ${first.hand.length} cards; they do not draw`,
      );
    if (after.turn === 1 && donOf(after, after.turnPlayerId).field !== 1)
      this.#rule(
        "illegal",
        "setup",
        "6-4-1",
        "first turn DON!!",
        `the player going first has ${donOf(after, after.turnPlayerId).field} DON!! on turn 1 instead of 1`,
      );
    for (const seat of SEATS) {
      const player = after.players[seat];
      const leader = this.#cards.get(player.leaderCardNumber);
      if (leader.life !== null && player.life.length !== leader.life)
        this.#rule(
          "illegal",
          "setup",
          "5-2-1-7",
          "starting Life",
          `${seat} starts on ${player.life.length} Life; ${leader.name} has ${leader.life}`,
          leader.id,
        );
      const deckBefore = before.players[seat].deck;
      const dealt = player.life.map((card) => card.instanceId);
      const top = deckBefore
        .slice(0, dealt.length)
        .map((card) => card.instanceId);
      if (
        dealt.length > 1 &&
        [...dealt].sort().join() === [...top].sort().join() &&
        dealt.join() !== [...top].reverse().join()
      )
        this.#rule(
          "illegal",
          "setup",
          "2-9-2-1",
          "Life order",
          `${seat}'s Life was not dealt with the top card of the deck at the bottom`,
        );
    }
  }

  /** Refresh, Draw and DON!! Phases (CR 6-2 to 6-4). */
  #newTurn({ before, after, events }: DecisionRecord): void {
    if (
      after.phase === "finished" ||
      after.pendingEffect ||
      after.startOfTurnSuspended
    )
      return;
    const seat = after.turnPlayerId;
    const was = before.players[seat];
    const now = after.players[seat];
    const leaderText = this.#text(now.leaderCardNumber);
    const donToLeader = /DON!! Phase/.test(leaderText);
    if (!donToLeader && donOf(after, seat).given.length > 0)
      this.#rule(
        "illegal",
        "played",
        "6-2-3",
        "given DON!! not returned",
        `${seat} began the turn with DON!! still given to a card`,
      );
    const quiet = !events.some(
      (event) => "sourceCardNumber" in event && event.sourceCardNumber,
    );
    const stuck = [
      ...(now.leaderRested ? [now.leaderCardNumber] : []),
      ...now.board.filter((card) => card.rested).map((card) => card.cardNumber),
      ...(now.stage?.rested ? [now.stage.cardNumber] : []),
    ];
    const held = before.events.some(
      (event) =>
        event.type === "refresh-prevented" && event.expiresAtTurn >= after.turn,
    );
    for (const cardNumber of stuck)
      if (!held)
        this.#mismatch(
          "played",
          "6-2-4",
          "stayed rested",
          `${this.#name(cardNumber)} was still rested after ${seat}'s Refresh Phase`,
          this.#fieldTexts(after),
          /not become active|remain rested/,
          cardNumber,
          true,
        );
    if (!quiet) return;
    if (now.hand.length !== was.hand.length + 1)
      this.#rule(
        "illegal",
        "played",
        "6-3-1",
        "turn draw",
        `${seat} went from ${was.hand.length} to ${now.hand.length} cards in hand at the start of the turn`,
      );
    const expected = Math.min(2, donOf(before, seat).deck);
    const gained = donOf(after, seat).field - donOf(before, seat).field;
    if (gained !== expected)
      this.#rule(
        "illegal",
        "played",
        "6-4-1",
        "DON!! Phase",
        `${seat} gained ${gained} DON!! instead of ${expected}`,
      );
    if (
      now.restedDon.length > 0 &&
      !was.donHeldFromRefresh &&
      !was.donRestedAtNextMain
    )
      this.#rule(
        "illegal",
        "played",
        "6-2-4",
        "rested DON!!",
        `${seat} began the turn with ${now.restedDon.length} DON!! still rested`,
      );
  }

  #payment({ before, after, events }: DecisionRecord, id: string): void {
    const seat = before.activePlayer;
    const card = before.players[seat].hand.find((c) => c.instanceId === id);
    if (!card || !this.#cards.hasText) return;
    const official = this.#cards.get(card.cardNumber);
    const cost = official.cost ?? 0;
    const active = new Set(before.players[seat].activeDon);
    const paid = after.players[seat].restedDon.filter((don) =>
      active.has(don),
    ).length;
    if (paid === cost) return;
    const touched = events.some((event) => event.type.startsWith("don-"));
    const ownText = this.#text(card.cardNumber);
    if (touched || /DON!!/.test(ownText)) return;
    const reductions = [...this.#fieldTexts(before), { text: ownText }].flatMap(
      ({ text }) =>
        [...text.matchAll(/([-+]\d+) cost|reduced by (\d+)/g)].map((match) =>
          Math.abs(Number(match[1] ?? match[2])),
        ),
    );
    if (paid < cost && reductions.includes(cost - paid)) return;
    this.#mismatch(
      "played",
      "2-7-2",
      "cost paid",
      `${seat} paid ${paid} DON!! for ${this.#name(card.cardNumber)}, which costs ${cost}`,
      [
        ...this.#fieldTexts(before),
        { cardNumber: card.cardNumber, text: ownText },
      ],
      /cost[^.]*(?:reduce|-\d|\+\d)|(?:reduce|pay|costs?)[^.]*less|cost .*\breduced|-\d+ cost/i,
      card.cardNumber,
    );
  }

  /** The cards whose effects can be behind what this decision changed. */
  #actors({ before, action, events }: DecisionRecord) {
    const numbers = new Set<string>();
    if ("sourceCardNumber" in action && action.sourceCardNumber)
      numbers.add(action.sourceCardNumber);
    for (const pending of [before.pendingEffect])
      if (pending) numbers.add(pending.sourceCardNumber);
    for (const queued of [
      ...(before.pendingContinuations ?? []),
      ...(before.pendingDamageReactions ?? []),
    ])
      numbers.add(queued.context.source.cardNumber);
    if (before.pendingTrigger)
      numbers.add(before.pendingTrigger.card.cardNumber);
    if (action.type === "play-card") {
      const card = before.players[before.activePlayer].hand.find(
        (held) => held.instanceId === action.cardInstanceId,
      );
      if (card) numbers.add(card.cardNumber);
    }
    if (action.type === "attack") {
      const attacker = this.#fieldCard(before, action.attackerInstanceId);
      if (attacker) numbers.add(attacker);
    }
    if (action.type === "block") {
      const blocker = this.#fieldCard(before, action.blockerInstanceId);
      if (blocker) numbers.add(blocker);
    }
    for (const event of events) {
      if ("sourceCardNumber" in event && event.sourceCardNumber)
        numbers.add(event.sourceCardNumber);
      if (
        (event.type === "card-played" ||
          event.type === "stage-played" ||
          event.type === "character-ko") &&
        event.cardNumber
      )
        numbers.add(event.cardNumber);
    }
    return [...numbers].map((cardNumber) => ({
      cardNumber,
      text: this.#text(cardNumber),
    }));
  }

  #zoneMoves(record: DecisionRecord): void {
    const { before, after, action, events } = record;
    if (before.phase === "mulligan" || !this.#cards.hasText) return;
    const was = places(before);
    const now = places(after);
    const damage = events.filter((e) => e.type === "damage-taken").length;
    const battleKo = new Set(
      events.flatMap((event) =>
        event.type === "battle-resolved" && event.outcome === "character-ko"
          ? [event.targetInstanceId]
          : [],
      ),
    );
    const overLimit = new Set(
      events.flatMap((event) =>
        event.type === "character-trashed" ? [event.cardInstanceId] : [],
      ),
    );
    let drawn = after.turn !== before.turn ? 1 : 0;
    const damaged: Record<PlayerId, number> = { p1: 0, p2: 0 };
    const actors = this.#actors(record);
    // "Cannot attack unless you trash": the toll is asked for by an older effect.
    const attackerId =
      action.type === "attack"
        ? action.attackerInstanceId
        : before.activeAttack?.attackerInstanceId;
    const taxed = before.events.some(
      (event) =>
        event.type === "attack-prevented" &&
        event.targetInstanceId === attackerId &&
        event.expiresAtTurn >= before.turn &&
        /can attack unless/.test(this.#text(event.sourceCardNumber)),
    );
    // Being played onto a full field: it waits while its owner trashes one.
    const makingRoom = new Set(
      after.pendingEffect?.kind === "character-area-replacement"
        ? [after.pendingEffect.card.instanceId]
        : [],
    );
    const activated = new Set(
      events.flatMap((event) =>
        event.type === "event-activated" ? [event.cardNumber] : [],
      ),
    );
    for (const id of new Set([...was.keys(), ...now.keys()])) {
      const from = was.get(id);
      const to = now.get(id);
      const a = from?.zone ?? "aside";
      const b = to?.zone ?? (makingRoom.has(id) ? "board" : "aside");
      const seat = (to ?? from)!.seat;
      const cardNumber = (to ?? from)!.cardNumber;
      if (from && to && from.seat !== to.seat)
        this.#rule(
          "illegal",
          "played",
          "4-2-1-1",
          "card changed owner",
          `${this.#name(cardNumber)} moved from ${from.seat} to ${to.seat}`,
          cardNumber,
        );
      if (a === b) continue;
      if (
        (action.type === "play-card" && id === action.cardInstanceId) ||
        (action.type === "counter" && id === action.cardInstanceId) ||
        (action.type === "activate-counter-event" &&
          id === action.eventInstanceId) ||
        (action.type === "activate-main" && id === action.sourceInstanceId) ||
        battleKo.has(id) ||
        (a === "hand" && b === "trash" && activated.has(cardNumber)) ||
        overLimit.has(id) ||
        (a === "stage" &&
          b === "trash" &&
          after.players[seat].stage !== null &&
          after.players[seat].stage.instanceId !== id)
      )
        continue;
      if (a === "life" && (b === "hand" || b === "aside" || b === "trash")) {
        damaged[seat] += 1;
        if (damaged[seat] <= damage) {
          if (
            b === "trash" &&
            !this.#explained(this.#fieldTexts(before), /Banish|Life/) &&
            !this.#explained(
              before.players[before.turnPlayerId].trash.map((card) => ({
                text: this.#text(card.cardNumber),
              })),
              /\[Banish\]/,
            )
          )
            this.#rule(
              "illegal",
              "played",
              "4-6-2-1",
              "Life trashed without [Banish]",
              `${seat}'s Life card went to the trash`,
            );
          continue;
        }
      }
      if (before.pendingTrigger?.card.instanceId === id) continue;
      if (
        a === "trash" &&
        /this (?:card|Character card)/.test(this.#text(cardNumber)) &&
        actors.some((actor) => actor.cardNumber === cardNumber)
      )
        continue;
      if (a === "deck" && b === "hand" && drawn > 0) {
        drawn -= 1;
        continue;
      }
      if (a === "hand" && b === "trash" && taxed) continue;
      const words = moveWords(a, b);
      if (!words || this.#explained(actors, words)) continue;
      const wide = this.#fieldTexts(before).filter(({ text }) =>
        words.test(text),
      );
      this.#mismatch(
        "played",
        "3-1",
        `moved ${a} to ${b} without a cause`,
        `${this.#name(cardNumber)} (${seat}) went from ${a} to ${b}, and none of the cards acting (${actors.map((actor) => this.#name(actor.cardNumber)).join(", ") || "none"}) says so`,
        wide,
        words,
        cardNumber,
      );
    }
  }

  #candidate(
    { before, events }: DecisionRecord,
    id: string,
    cardNumber: string,
    user: PlayerId,
  ): Candidate {
    const card = this.#cards.get(cardNumber);
    const costs = [card.cost ?? 0];
    const powers = [card.power ?? 0];
    let own = true;
    for (const seat of SEATS) {
      // A Stage is chosen as a card on the field too, and belongs to its seat
      // the same way (OP13-098 K.O.s the opponent's Stage).
      if (before.players[seat].stage?.instanceId === id) own = seat === user;
      const body = before.players[seat].board.find((c) => c.instanceId === id);
      if (!body) continue;
      own = seat === user;
      costs.push(effectiveCost(before, seat, body));
      const power = currentPower(
        before,
        seat,
        id,
        before.turnPlayerId === seat,
      );
      const base = body.basePowerOverrides?.map((setter) => setter.value) ?? [];
      const change = events.reduce(
        (sum, event) =>
          event.type === "power-changed" && event.targetInstanceId === id
            ? sum + event.amount
            : sum,
        0,
      );
      powers.push(power, power + change, ...base);
    }
    return { card, costs, powers, own };
  }

  #event(record: DecisionRecord, event: PublicEvent): void {
    const { before } = record;
    if (!this.#cards.hasText) {
      if (event.type === "battle-resolved") this.#battle(record, event);
      return;
    }
    const allowed = (
      verb: Verb,
      id: string,
      cardNumber: string,
      source: string,
      user: PlayerId,
    ) => {
      const answer = textAllows(
        this.#text(source),
        verb,
        this.#candidate(record, id, cardNumber, user),
      );
      if (answer === true || answer === undefined) return;
      this.#rule(
        "illegal",
        "played",
        "card text",
        `${verb} on a card it cannot choose`,
        `${this.#name(source)} was used on ${this.#name(cardNumber)}, but ${answer}`,
        source,
      );
    };
    const text = (number: string | undefined) =>
      number ? this.#text(number) : "";
    switch (event.type) {
      case "battle-resolved":
        this.#battle(record, event);
        return;
      case "character-ko": {
        const inBattle = record.events.some(
          (e) =>
            e.type === "battle-resolved" &&
            e.targetInstanceId === event.cardInstanceId,
        );
        if (!inBattle)
          allowed(
            "ko",
            event.cardInstanceId,
            event.cardNumber,
            event.sourceCardNumber,
            this.#userOf(record, event.sourceCardNumber),
          );
        return;
      }
      case "character-rested":
        allowed(
          "rest",
          event.cardInstanceId,
          event.cardNumber,
          event.sourceCardNumber,
          this.#userOf(record, event.sourceCardNumber),
        );
        return;
      case "card-moved": {
        if (!event.cardInstanceId || !event.cardNumber) return;
        if (!event.sourceCardNumber || event.from !== "board") return;
        const verb =
          event.to === "hand"
            ? "to-hand"
            : event.to === "deck"
              ? "to-deck"
              : undefined;
        if (verb)
          allowed(
            verb,
            event.cardInstanceId,
            event.cardNumber,
            event.sourceCardNumber,
            this.#userOf(record, event.sourceCardNumber),
          );
        return;
      }
      case "card-played": {
        if (
          record.action.type === "play-card" &&
          record.action.cardInstanceId === event.cardInstanceId
        )
          return;
        const source =
          before.pendingEffect?.sourceCardNumber ??
          ("sourceCardNumber" in record.action
            ? record.action.sourceCardNumber
            : undefined);
        if (source && source !== event.cardNumber)
          allowed(
            "play",
            event.cardInstanceId,
            event.cardNumber,
            source,
            event.playerId,
          );
        return;
      }
      case "cards-drawn": {
        if (!event.sourceCardNumber) return;
        const most = mostCardsDrawn(text(event.sourceCardNumber));
        const watcher = this.#fieldTexts(before).some(({ text: words }) =>
          /\b[Ww]hen\b[^.]*,[^.]*\bdraw\b/.test(words),
        );
        if (most !== undefined && event.count > most && !watcher)
          this.#rule(
            "illegal",
            "played",
            "card text",
            "drew too many",
            `${this.#name(event.sourceCardNumber)} drew ${event.count}; its text draws at most ${most}`,
            event.sourceCardNumber,
          );
        return;
      }
      case "don-added": {
        const words = text(event.sourceCardNumber);
        const most = [
          ...words.matchAll(/up to (\d+) (?:additional )?DON!!/g),
          ...words.matchAll(/add (\d+) (?:additional )?DON!!/g),
        ].reduce((sum, match) => sum + Number(match[1]), 0);
        if (event.count > most)
          this.#rule(
            "illegal",
            "played",
            "card text",
            "added too many DON!!",
            `${this.#name(event.sourceCardNumber)} added ${event.count} DON!!; its text adds at most ${most}`,
            event.sourceCardNumber,
          );
        return;
      }
      case "power-changed": {
        if (!event.sourceCardNumber) return;
        const words = text(event.sourceCardNumber);
        const size = Math.abs(event.amount);
        const sign = event.amount < 0 ? "-" : "\\+";
        const amounts = [
          ...words.matchAll(new RegExp(`${sign}(\\d+)`, "g")),
        ].map((match) => Number(match[1]));
        const scaled =
          /for (?:each|every)|per \d|equal|power to 0|base power|Counter/i.test(
            words,
          );
        if (!amounts.includes(size) && !scaled)
          this.#rule(
            "illegal",
            "played",
            "card text",
            "wrong power change",
            `${this.#name(event.sourceCardNumber)} changed power by ${event.amount}, which its text does not say`,
            event.sourceCardNumber,
          );
        return;
      }
      case "keyword-granted":
        if (
          !text(event.sourceCardNumber).includes(`[${event.keyword}]`) &&
          !(
            event.keyword === "Rush: Character" &&
            /attack Characters on the turn/.test(text(event.sourceCardNumber))
          ) &&
          !(
            event.keyword === "Unblockable" &&
            /cannot activate/.test(text(event.sourceCardNumber))
          )
        )
          this.#rule(
            "illegal",
            "played",
            "card text",
            "gave a keyword it does not have",
            `${this.#name(event.sourceCardNumber)} gave [${event.keyword}]`,
            event.sourceCardNumber,
          );
        return;
      case "attack-prevented":
        if (
          !/cannot attack|can attack unless/.test(text(event.sourceCardNumber))
        )
          this.#rule(
            "illegal",
            "played",
            "card text",
            "stopped an attack without the text",
            `${this.#name(event.sourceCardNumber)} stopped ${this.#name(event.targetCardNumber)} from attacking`,
            event.sourceCardNumber,
          );
        return;
      default:
        return;
    }
  }

  /** Whose effect it is: the side that has the source in play or in use. */
  #userOf({ before, action }: DecisionRecord, source: string): PlayerId {
    const pending = before.pendingEffect;
    // A choice in the middle of a card's chain, made by whoever it asks
    // (Marco OP16-014 asks its owner which card the opponent's Fire Fist
    // K.O.s): the effect is still the chain's, and its user is the player the
    // chain runs for, not the one choosing.
    const runsFor =
      pending?.kind === "mechanic-choice"
        ? (
            pending.choice as {
              execution?: { context?: { sourcePlayerId?: PlayerId } };
            }
          ).execution?.context?.sourcePlayerId
        : undefined;
    if (pending?.sourceCardNumber === source) {
      if (runsFor) return runsFor;
      if (pending.sourceInstanceId.startsWith("p1")) return "p1";
      if (pending.sourceInstanceId.startsWith("p2")) return "p2";
      return pending.playerId;
    }
    if (action.type === "play-card" || action.type === "activate-main") {
      const id =
        action.type === "play-card"
          ? action.cardInstanceId
          : action.sourceInstanceId;
      const user = before.players[before.activePlayer];
      if (
        [...user.hand, ...user.board].some(
          (card) => card.instanceId === id && card.cardNumber === source,
        )
      )
        return before.activePlayer;
    }
    if (pending?.kind === "mechanic-choice" && pending.activatedBy)
      return pending.activatedBy;
    if (runsFor) return runsFor;
    for (const seat of SEATS)
      if (
        before.players[seat].leaderCardNumber === source &&
        before.players[other(seat)].leaderCardNumber !== source
      )
        return seat;
    for (const seat of SEATS)
      if (
        before.players[seat].trash.at(-1)?.cardNumber === source ||
        ([...before.players[seat].board, ...before.players[seat].hand].some(
          (card) => card.cardNumber === source,
        ) &&
          !before.players[other(seat)].board.some(
            (card) => card.cardNumber === source,
          ))
      )
        return seat;
    return before.activePlayer;
  }

  /** The Damage Step, added up again from the table (CR 7-1-4). */
  #battle(
    { before, after, events }: DecisionRecord,
    event: Extract<PublicEvent, { type: "battle-resolved" }>,
  ): void {
    const wins = event.attackPower >= event.defensePower;
    const targetCard = this.#fieldCard(before, event.targetInstanceId);
    const survives =
      targetCard !== undefined &&
      /cannot be KO/.test(this.#text(targetCard)) &&
      event.outcome === "defended";
    if (wins !== (event.outcome !== "defended") && !survives)
      this.#mismatch(
        "played",
        "7-1-4-1",
        "wrong battle result",
        `${event.attackPower} attacked ${event.defensePower} and the result was "${event.outcome}"`,
        this.#fieldTexts(before),
        /cannot be KO|instead/,
      );
    const attack = before.activeAttack;
    if (!attack) return;
    const attacker = this.#tally(
      before,
      attack.attackerPlayerId,
      attack.attackerInstanceId,
    );
    const defender = this.#tally(
      before,
      attack.defenderPlayerId,
      event.targetInstanceId,
    );
    for (const [label, engine, mine, id, seat] of [
      [
        "attack",
        event.attackPower - attack.battleAttackBonus,
        attacker,
        attack.attackerInstanceId,
        attack.attackerPlayerId,
      ],
      [
        "defence",
        event.defensePower - attack.counterPower,
        defender,
        event.targetInstanceId,
        attack.defenderPlayerId,
      ],
    ] as const) {
      if (mine === undefined || engine === mine) continue;
      const cardNumber = this.#fieldCard(before, id)!;
      this.#continuousPower(before, seat, cardNumber, engine - mine, label);
    }
    const loser = after.players[attack.defenderPlayerId];
    const was = before.players[attack.defenderPlayerId];
    if (event.outcome === "damage" && was.life.length === 0)
      this.#rule(
        "illegal",
        "played",
        "7-1-4-1-1-1",
        "damage at 0 Life did not win",
        `${attack.defenderPlayerId} was hit at 0 Life and the game went on`,
      );
    const hits = events.filter((e) => e.type === "damage-taken").length;
    const attackerCard = this.#fieldCard(before, attack.attackerInstanceId);
    if (hits > 1 && attackerCard)
      if (
        !hasPrintedKeyword(this.#cards.get(attackerCard), "Double Attack") &&
        !this.#mayGain(
          before,
          attack.attackerPlayerId,
          attackerCard,
          "Double Attack",
        )
      )
        this.#rule(
          "illegal",
          "played",
          "10-1-2-1",
          "two damage without [Double Attack]",
          `${this.#name(attackerCard)} dealt ${hits} damage`,
          attackerCard,
        );
    if (
      event.outcome === "character-ko" &&
      loser.board.some((card) => card.instanceId === event.targetInstanceId)
    )
      this.#rule(
        "illegal",
        "played",
        "7-1-4-1-2",
        "K.O.'d Character still there",
        `${event.targetInstanceId} lost the battle and stayed on the field`,
      );
  }

  /** Printed or set base power, given DON!!, and every counted change. */
  #tally(state: GameState, seat: PlayerId, id: string): number | undefined {
    const player = state.players[seat];
    const body = player.board.find((card) => card.instanceId === id);
    const isLeader = id === leaderId(seat);
    if (!body && !isLeader) return undefined;
    const setters = (
      (isLeader ? player.leaderBasePowers : body!.basePowerOverrides) ?? []
    ).filter((setter) => setter.expiresAtTurn >= state.turn);
    const printed =
      this.#cards.get(isLeader ? player.leaderCardNumber : body!.cardNumber)
        .power ?? 0;
    const base =
      setters.length > 0
        ? Math.max(...setters.map((setter) => setter.value))
        : printed;
    const given = isLeader ? player.leaderAttachedDon : body!.attachedDon;
    const don = state.turnPlayerId === seat ? (given ?? []).length * 1000 : 0;
    const changes = (
      (isLeader ? player.leaderPowerModifiers : body!.powerModifiers) ?? []
    ).reduce((sum, change) => sum + change.amount, 0);
    return base + don + changes;
  }

  /** Power neither DON!! nor a one-off change accounts for: a standing effect. */
  #continuousPower(
    state: GameState,
    seat: PlayerId,
    cardNumber: string,
    extra: number,
    label: string,
  ): void {
    // Every standing change on the table, with its sign: a +2000 of one card
    // and a −1000 of another's aura add up to a +1000 neither explains alone
    // (OP13-068 under the opponent's OP09-004). Cards print the minus as
    // U+2212.
    const texts = this.#fieldTexts(state).map(({ text }) => text);
    if (texts.some((text) => /base power/.test(text))) return;
    const amounts = texts.flatMap((text) =>
      [...text.matchAll(/([+\-\u2212])(\d+) power/g)].map(
        (match) => (match[1] === "+" ? 1 : -1) * Number(match[2]),
      ),
    );
    if (reachable(amounts, extra)) return;
    this.#mismatch(
      "played",
      "2-6-3",
      `${label} power does not add up`,
      `${this.#name(cardNumber)} (${seat}) had ${extra > 0 ? "+" : ""}${extra} power that no DON!!, effect or card on the table accounts for`,
      [],
      /./,
      cardNumber,
    );
  }

  #defeat({ before, after, events }: DecisionRecord): void {
    const texts = [...this.#fieldTexts(before), ...this.#fieldTexts(after)];
    for (const seat of SEATS) {
      if (
        after.players[seat].deck.length === 0 &&
        after.phase !== "finished" &&
        after.phase !== "mulligan"
      )
        this.#mismatch(
          "played",
          "9-2-1-2",
          "played on with an empty deck",
          `${seat} has 0 cards in the deck and the game went on`,
          texts,
          /(?:0|no) cards in your deck|deck (?:is|has been|becomes) (?:reduced )?(?:to )?0|deck (?:becomes|is) 0/,
          undefined,
          true,
        );
    }
    const ended = events.find((event) => event.type === "game-ended");
    if (!ended) return;
    const loser = other(ended.winner);
    if (ended.reason === "life" && before.players[loser].life.length > 0) {
      const lifeNow = after.players[loser].life.length;
      if (lifeNow > 0 || before.players[loser].life.length > 1)
        this.#rule(
          "illegal",
          "played",
          "1-2-1-1-1",
          "lost with Life left",
          `${loser} lost to damage with ${before.players[loser].life.length} Life`,
        );
    }
    if (
      ended.reason === "deck-exhaustion" &&
      after.players[loser].deck.length > 0
    )
      this.#mismatch(
        "played",
        "1-2-1-1-2",
        "decked out with cards left",
        `${loser} lost by deck-out with ${after.players[loser].deck.length} cards in the deck`,
        texts,
        /deck/,
      );
  }

  /** Whether a card's timed text visibly did something when its moment came. */
  #timing({ before, after, events, action }: DecisionRecord): void {
    if (!this.#cards.hasText) return;
    const note = (cardNumber: string, tag: string) => {
      const clauses = clausesTagged(this.#cards.get(cardNumber), tag);
      if (clauses.length === 0) return;
      const key = `${cardNumber}|${tag}`;
      const entry = this.timings.get(key) ?? { seen: 0, acted: 0 };
      entry.seen += 1;
      const acted =
        after.pendingEffect !== null ||
        events.some(
          (event) =>
            "sourceCardNumber" in event &&
            event.sourceCardNumber === cardNumber &&
            event.type !== "character-ko",
        );
      if (acted) entry.acted += 1;
      this.timings.set(key, entry);
    };
    for (const event of events) {
      if (event.type === "card-played" || event.type === "stage-played")
        note(event.cardNumber, "On Play");
      if (event.type === "character-ko") note(event.cardNumber, "On KO");
    }
    if (action.type === "attack") {
      const attacker = this.#fieldCard(before, action.attackerInstanceId);
      if (attacker) note(attacker, "When Attacking");
    }
    if (action.type === "block") {
      const blocker = this.#fieldCard(before, action.blockerInstanceId);
      if (blocker) note(blocker, "On Block");
    }
  }
}

export { leadingTags, type OfficialCard };

/**
 * Whether some standing changes, each counted any number of times up to ten
 * ("for each" texts, and copies of a card on the table), add up to `target`.
 */
function reachable(amounts: readonly number[], target: number): boolean {
  let sums = new Set([0]);
  for (const amount of new Set(amounts)) {
    if (amount === 0) continue;
    const next = new Set(sums);
    for (const sum of sums)
      for (let times = 1; times <= 10; times += 1)
        next.add(sum + amount * times);
    sums = next;
    if (sums.has(target)) return true;
  }
  return sums.has(target);
}
