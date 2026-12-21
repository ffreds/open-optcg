import {
  type ActiveAttack,
  applyAction,
  assertGameStateInvariants,
  createGame,
  currentPower,
  getLegalActions,
  type BoardCard,
  type CardInstance,
  type GameState,
} from "@one-piece-sim/engine-core";
import type {
  LegalAction,
  PlayerId,
  PublicEvent,
  TimeLimit,
} from "@one-piece-sim/protocol";
import { resolveDeck } from "@one-piece-sim/decks";

export type FabricatedAttack = Omit<ActiveAttack, "battleAttackBonus"> & {
  attackPower: number;
};

// Call after turnPlayerId and board are set; [Your Turn] static layers read them when computing attack power.
export function fabricatedAttack(
  state: GameState,
  attack: FabricatedAttack,
): ActiveAttack {
  const { attackPower, ...battle } = attack;
  const attackerIsLeader =
    attack.attackerInstanceId === `${attack.attackerPlayerId}-leader`;
  const onField =
    attackerIsLeader ||
    state.players[attack.attackerPlayerId].board.some(
      (card) => card.instanceId === attack.attackerInstanceId,
    );
  const boardPower = onField
    ? currentPower(
        state,
        attack.attackerPlayerId,
        attack.attackerInstanceId,
        true,
      )
    : 0;
  return { ...battle, battleAttackBonus: attackPower - boardPower };
}

export function scenario(): Scenario {
  return new Scenario();
}

export type ActionMatcher =
  | ((action: LegalAction) => boolean)
  | (Partial<Record<string, unknown>> & {
      type?: LegalAction["type"];
      summary?: string;
      cardNumber?: string;
    });

type Setup = (state: GameState) => void;

class Scenario {
  #p1Deck = "(Red) Monkey.D.Luffy - Starter Deck 31";
  #p2Deck = "(Green) Roronoa Zoro - Starter Deck 32";
  #seed = "scenario";
  #gameId?: string;
  #startingPlayer?: PlayerId;
  #timeLimit?: TimeLimit;
  #keepHands = false;
  #turn?: { turn: number; active?: PlayerId };
  #setups: Setup[] = [];
  #invariantOptions: { exactDonCount?: boolean; uniqueIdentities?: boolean } =
    {};

  decks(p1Deck: string, p2Deck: string): this {
    this.#p1Deck = p1Deck;
    this.#p2Deck = p2Deck;
    return this;
  }

  seed(seed: string): this {
    this.#seed = seed;
    return this;
  }

  gameId(gameId: string): this {
    this.#gameId = gameId;
    return this;
  }

  startingPlayer(player: PlayerId): this {
    this.#startingPlayer = player;
    return this;
  }

  timeLimit(turns: number): this {
    this.#timeLimit = { turns };
    return this;
  }

  keepBothHands(): this {
    this.#keepHands = true;
    return this;
  }

  atTurn(turn: number, options: { active?: PlayerId } = {}): this {
    this.#keepHands = true;
    this.#turn = { turn, ...options };
    return this;
  }

  withLeader(player: PlayerId, cardNumber: string): this {
    return this.#setup((state) => {
      state.players[player].leaderCardNumber = cardNumber;
    });
  }

  withRestedLeader(player: PlayerId): this {
    return this.#setup((state) => {
      state.players[player].leaderRested = true;
    });
  }

  withBoard(player: PlayerId, board: BoardCard[]): this {
    return this.#setup((state) => {
      state.players[player].board = board;
    });
  }

  withStage(
    player: PlayerId,
    stage: (CardInstance & { rested?: boolean }) | null,
  ): this {
    return this.#setup((state) => {
      state.players[player].stage =
        stage === null ? null : { rested: false, ...stage };
    });
  }

  withHand(player: PlayerId, hand: CardInstance[]): this {
    return this.#setup((state) => {
      state.players[player].hand = hand;
    });
  }

  withTrash(player: PlayerId, trash: CardInstance[]): this {
    return this.#setup((state) => {
      state.players[player].trash = trash;
    });
  }

  withDeckTop(player: PlayerId, cards: CardInstance[]): this {
    return this.#setup((state) => {
      state.players[player].deck.unshift(...cards);
    });
  }

  withDraw(player: PlayerId, count: number): this {
    return this.#setup((state) => {
      const target = state.players[player];
      target.hand.push(...target.deck.splice(0, count));
    });
  }

  withLife(player: PlayerId, life: number | CardInstance[]): this {
    return this.#setup((state) => {
      const target = state.players[player];
      target.life =
        typeof life === "number"
          ? target.deck.splice(0, life).reverse()
          : [...life];
    });
  }

  withDon(
    player: PlayerId,
    counts: { active?: number; rested?: number; leaderAttached?: number },
  ): this {
    return this.#setup((state) => {
      const target = state.players[player];
      const take = (count: number): string[] => {
        const taken = target.donDeck.splice(0, count);
        if (taken.length < count) {
          taken.push(...target.activeDon.splice(0, count - taken.length));
        }
        if (taken.length < count) {
          throw new Error(`${player} has no DON!! left to place`);
        }
        return taken;
      };
      if (counts.active !== undefined) {
        target.activeDon.push(...take(counts.active));
      }
      if (counts.rested !== undefined) {
        target.restedDon.push(...take(counts.rested));
      }
      if (counts.leaderAttached !== undefined) {
        target.leaderAttachedDon.push(...take(counts.leaderAttached));
      }
    });
  }

  withDonDeck(player: PlayerId, count: number): this {
    return this.#setup((state) => {
      const target = state.players[player];
      // Guard count === 0 because Array.prototype.splice(-0) removes the entire array.
      const taken = count === 0 ? [] : target.activeDon.splice(-count);
      if (taken.length < count) {
        taken.push(...target.restedDon.splice(-(count - taken.length)));
      }
      if (taken.length < count) {
        throw new Error(`${player} has no DON!! left to return`);
      }
      target.donDeck.push(...taken);
    });
  }

  withGivenDon(player: PlayerId, instanceId: string, count: number): this {
    return this.#setup((state) => {
      const target = state.players[player];
      const moved = target.activeDon.splice(0, count);
      if (moved.length < count) {
        moved.push(...target.donDeck.splice(0, count - moved.length));
      }
      if (moved.length < count) {
        throw new Error(`${player} has no DON!! left to give`);
      }
      if (instanceId === `${player}-leader`) {
        target.leaderAttachedDon.push(...moved);
        return;
      }
      const card = target.board.find(
        (candidate) => candidate.instanceId === instanceId,
      );
      if (!card) throw new Error(`${player} has no board card ${instanceId}`);
      card.attachedDon = [...(card.attachedDon ?? []), ...moved];
    });
  }

  bareTable(): this {
    return this.#setup((state) => {
      state.pendingEffect = null;
      state.activeAttack = null;
      state.pendingTrigger = null;
      state.oncePerTurn = [];
      // Empty decks would lose at once under CR 9-2-1-2; withDeckOutRule() turns the check back on.
      state.deckOutCheckSuspended = true;
      for (const playerId of ["p1", "p2"] as const) {
        const target = state.players[playerId];
        const don = [
          ...target.donDeck,
          ...target.activeDon,
          ...target.restedDon,
          ...target.leaderAttachedDon,
        ];
        Object.assign(target, {
          hand: [],
          deck: [],
          board: [],
          stage: null,
          trash: [],
          life: [],
          donDeck: [],
          activeDon: don,
          restedDon: [],
          leaderAttachedDon: [],
          leaderPowerModifiers: [],
          leaderRested: false,
        });
      }
    });
  }

  /** Restores the immediate deck-out loss that bareTable() suspends. */
  withDeckOutRule(): this {
    return this.#setup((state) => {
      delete state.deckOutCheckSuspended;
    });
  }

  withActiveAttack(
    attack: FabricatedAttack,
    phase: "block" | "counter" = "block",
  ): this {
    return this.#setup((state) => {
      state.phase = phase;
      state.activePlayer = attack.defenderPlayerId;
      state.turnPlayerId = attack.attackerPlayerId;
      // Seat first, then the battle: `fabricatedAttack` measures the attacker.
      state.activeAttack = fabricatedAttack(state, attack);
    });
  }

  withNegated(instanceId: string): this {
    return this.#setup((state) => {
      state.negatedEffects = [
        ...(state.negatedEffects ?? []),
        { instanceId, expiresAtTurn: state.turn },
      ];
    });
  }

  withState(setup: Setup): this {
    return this.#setup(setup);
  }

  allowPartialState(
    options: { exactDonCount?: boolean; uniqueIdentities?: boolean } = {
      exactDonCount: false,
    },
  ): this {
    this.#invariantOptions = options;
    return this;
  }

  build(): Game {
    let state = createGame({
      gameId: this.#gameId ?? this.#seed,
      p1: resolveDeck(this.#p1Deck),
      p2: resolveDeck(this.#p2Deck),
      seed: this.#seed,
      ...(this.#startingPlayer ? { startingPlayer: this.#startingPlayer } : {}),
      ...(this.#timeLimit ? { timeLimit: this.#timeLimit } : {}),
    });

    if (this.#keepHands) {
      for (let index = 0; index < 2; index += 1) {
        state = submit(
          state,
          requireAction(state, {
            type: "mulligan-decision",
            decision: "keep",
          }),
        );
      }
    }

    if (this.#turn) {
      const { turn, active } = this.#turn;
      let guard = 0;
      while (
        state.turn < turn ||
        (active !== undefined && state.activePlayer !== active)
      ) {
        if (state.phase === "finished") {
          throw new Error(`game finished before turn ${turn}`);
        }
        if (guard > 40) throw new Error(`could not reach turn ${turn}`);
        guard += 1;
        state = submit(state, requireAction(state, { type: "pass" }));
      }
    }

    for (const setup of this.#setups) setup(state);
    assertGameStateInvariants(state, this.#invariantOptions);
    return new Game(state);
  }

  #setup(setup: Setup): this {
    this.#setups.push(setup);
    return this;
  }
}

export class Game {
  #state: GameState;
  #events: readonly PublicEvent[] = [];

  constructor(state: GameState) {
    this.#state = state;
  }

  get state(): GameState {
    return this.#state;
  }

  get events(): readonly PublicEvent[] {
    return this.#events;
  }

  get player(): PlayerId {
    return this.#state.activePlayer;
  }

  legalActions(player: PlayerId = this.#state.activePlayer): LegalAction[] {
    return getLegalActions(this.#state, player);
  }

  action(matcher: ActionMatcher): LegalAction {
    return requireAction(this.#state, matcher);
  }

  submit(action: LegalAction): GameState {
    const applied = applyAction(this.#state, {
      ...action,
      revision: this.#state.revision,
    });
    this.#state = applied.state;
    this.#events = applied.events;
    return this.#state;
  }

  play(matcher: ActionMatcher): GameState {
    return this.submit(this.action(matcher));
  }

  pass(): GameState {
    return this.play({ type: "pass" });
  }

  summaries(player: PlayerId = this.#state.activePlayer): string[] {
    return this.legalActions(player).map((action) => action.summary);
  }
}

export function setTurnPlayer(state: GameState, playerId: PlayerId): void {
  state.activePlayer = playerId;
  state.turnPlayerId = playerId;
}

export function submit(state: GameState, action: LegalAction): GameState {
  return applyAction(state, { ...action, revision: state.revision }).state;
}

export function requireAction(
  state: GameState,
  matcher: ActionMatcher,
  player: PlayerId = state.activePlayer,
): LegalAction {
  const actions = getLegalActions(state, player);
  const predicate =
    typeof matcher === "function"
      ? matcher
      : toPredicate(state, player, matcher);
  const found = actions.find(predicate);
  if (found) return found;
  throw new Error(
    `no legal action matches ${describe(matcher)}; ${player} was offered: ${
      actions.map((action) => action.summary).join(" | ") || "nothing"
    }`,
  );
}

function toPredicate(
  state: GameState,
  player: PlayerId,
  matcher: Exclude<ActionMatcher, (action: LegalAction) => boolean>,
): (action: LegalAction) => boolean {
  const { cardNumber, summary, ...fields } = matcher;
  const handIds =
    cardNumber === undefined
      ? undefined
      : new Set(
          state.players[player].hand
            .filter((card) => card.cardNumber === cardNumber)
            .map((card) => card.instanceId),
        );
  return (action) => {
    const candidate = action as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(fields)) {
      if (candidate[key] !== value) return false;
    }
    if (summary !== undefined && !action.summary.includes(summary))
      return false;
    if (handIds !== undefined) {
      const instanceId = candidate["cardInstanceId"];
      const named =
        candidate["sourceCardNumber"] === cardNumber ||
        candidate["optionCardNumber"] === cardNumber;
      if (
        !named &&
        !(typeof instanceId === "string" && handIds.has(instanceId))
      ) {
        return false;
      }
    }
    return true;
  };
}

function describe(matcher: ActionMatcher): string {
  return typeof matcher === "function"
    ? "the predicate"
    : JSON.stringify(matcher);
}
