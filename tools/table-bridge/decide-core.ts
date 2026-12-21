import {
  applyAction,
  observe,
  type GameState,
} from "@one-piece-sim/engine-core";
import { cards } from "@one-piece-sim/cards";
import type {
  GameObservation,
  LegalAction,
  Phase,
  PlayerId,
} from "@one-piece-sim/protocol";
import {
  adapterFor,
  compactDecision,
  CompactModel,
  CompactScorerAgent,
  loadCompact,
  type CompactAdapter,
  type CompactPack,
} from "@one-piece-sim/agents/scorer";
import type { ModelLocation } from "./model-types.js";
import {
  chooseWithCliffLookahead,
  isCliffDecision,
} from "./cliff-lookahead.js";
import { engineCardNumber, importPosition, other } from "./position.js";
import type { SimMove, SimStep, TableSnapshot } from "./snapshot.js";

import {
  placeRevealedOnDeck,
  reconstructCardEffect,
  reconstructOpponentAttackReaction,
  type EffectStep,
  type InEffect,
  type LastPaidCost,
  type Replay,
} from "./decide-reconstruct.js";
import { decideByValue, pickCardsToSpendByValue } from "./decide-value.js";
interface LoadedSeatModel {
  compact: CompactModel;
  agent: CompactScorerAgent;
}

export interface Decision {
  move: SimMove;
  summary: string;
  value?: number;
  offered: string[];
}

export class DeciderCore {
  readonly #pack: CompactPack;
  readonly #adapters: CompactAdapter[];
  readonly #release: string;
  readonly #models = new Map<string, LoadedSeatModel>();
  #replay: Replay | undefined;
  #inEffect: InEffect | undefined;
  #rememberedTarget: string | undefined;
  #lastPaidCost: LastPaidCost | undefined;
  readonly #refused = new Set<string>();

  constructor(model: ModelLocation) {
    this.#pack = model.pack;
    this.#adapters = model.adapters;
    this.#release = model.release;
  }

  get source(): string {
    return this.#pack.source;
  }

  get release(): string {
    return this.#release;
  }

  async choose(
    observation: GameObservation,
    deck: { leader: string; cards: Record<string, number> },
  ): Promise<{ action: LegalAction; value?: number }> {
    const seat = this.#seat(deck);
    const action = await seat.chooseAction(observation);
    return {
      action,
      ...(seat.lastValue === undefined ? {} : { value: seat.lastValue }),
    };
  }

  async decide(snapshot: TableSnapshot): Promise<Decision> {
    if (snapshot.step.kind === "effect") {
      return this.#decideEffect(snapshot, snapshot.step);
    }
    if (snapshot.step.kind === "trigger") {
      return this.#decideTrigger(snapshot, snapshot.step);
    }
    const { state, simIds, ownDeck } = importPosition(snapshot);
    if (snapshot.refused && this.#replay) {
      this.#refused.add(this.#replay.action.summary);
    } else {
      this.#refused.clear();
    }
    const seen = observe(state, snapshot.seat);
    const withheld = new Set(snapshot.withheld ?? []);
    const grounded = new Set(
      [snapshot.players[snapshot.seat]]
        .flatMap((side) => [side.leader, ...side.characters])
        .filter((card) => card.cannotAttack)
        .map((card) => card.id),
    );
    const legal = snapshot.legal;
    const playableHand = legal?.playableHand
      ? new Set(legal.playableHand)
      : undefined;
    const blockers = legal?.blockers ? new Set(legal.blockers) : undefined;
    const counters = legal?.counters ? new Set(legal.counters) : undefined;
    const ownHand = snapshot.players[snapshot.seat].hand;
    const handIds = new Set(
      Array.isArray(ownHand) ? ownHand.map((card) => card.id) : [],
    );

    let filteredActions = seen.legalActions.filter((action) => {
      if (this.#refused.has(action.summary) || withheld.has(action.summary)) {
        return false;
      }
      if (action.type === "attack") {
        const attacker = simIds.get(action.attackerInstanceId) ?? "";
        const target = simIds.get(action.targetInstanceId) ?? "";
        if (grounded.has(attacker)) return false;
        if (legal?.attacks) {
          const targets = legal.attacks[attacker];
          if (!targets || !targets.includes(target)) return false;
        }
      } else if (action.type === "play-card") {
        const cardId = simIds.get(action.cardInstanceId) ?? "";
        if (playableHand && !playableHand.has(cardId)) return false;
      } else if (action.type === "activate-main") {
        const sourceId = simIds.get(action.sourceInstanceId) ?? "";
        if (handIds.has(sourceId)) {
          if (playableHand && !playableHand.has(sourceId)) return false;
        } else if (legal?.activations) {
          if ((legal.activations[sourceId]?.length ?? 0) === 0) return false;
        }
      } else if (action.type === "block") {
        const blockerId = simIds.get(action.blockerInstanceId) ?? "";
        if (blockers && !blockers.has(blockerId)) return false;
      } else if (
        action.type === "counter" ||
        action.type === "activate-counter-event"
      ) {
        const rawId =
          action.type === "counter"
            ? action.cardInstanceId
            : action.eventInstanceId;
        const cardId = simIds.get(rawId) ?? "";
        if (counters && !counters.has(cardId)) return false;
      }
      return true;
    });

    if (
      snapshot.step.kind === "block" &&
      snapshot.players[snapshot.seat].life === 0 &&
      snapshot.step.target === snapshot.players[snapshot.seat].leader.id &&
      Array.isArray(ownHand) &&
      (seen.activeBattle?.counterShortfall ?? 0) > 0 &&
      filteredActions.some((a) => a.type === "block")
    ) {
      const activeDon = snapshot.players[snapshot.seat].don.active;
      let maxHandCounter = 0;
      let uncertainCounterEvent = false;
      for (const handCard of ownHand) {
        let def;
        try {
          def = cards.get(engineCardNumber(handCard.cardNumber));
        } catch {
          uncertainCounterEvent = true;
          break;
        }
        if (!def) {
          uncertainCounterEvent = true;
          break;
        }
        if ((def.counter ?? 0) > 0) maxHandCounter += def.counter!;
        if (def.rules.hasCounterEvent && activeDon >= (def.cost ?? 0)) {
          uncertainCounterEvent = true;
          break;
        }
      }
      if (
        !uncertainCounterEvent &&
        maxHandCounter < seen.activeBattle!.counterShortfall
      ) {
        filteredActions = filteredActions.filter((a) => a.type !== "pass");
      }
    }

    const observation: GameObservation = {
      ...seen,
      legalActions: filteredActions,
    };
    if (observation.legalActions.length === 0) {
      return {
        move: { kind: "defer", reason: "the engine offers no action here" },
        summary: "",
        offered: [],
      };
    }
    const leader = snapshot.players[snapshot.seat].leader.cardNumber;
    const deck = { leader, cards: ownDeck };
    const { action, value: chosenValue } = await this.#chooseWithCliff(
      state,
      snapshot.seat,
      deck,
      observation,
    );
    this.#replay = {
      state: structuredClone(state),
      action,
      simIds,
      seat: snapshot.seat,
      snapshotTurn: snapshot.turn,
      deck,
    };
    this.#inEffect = undefined;
    this.#rememberedTarget =
      action.type === "activate-main" && action.targetInstanceId
        ? simIds.get(action.targetInstanceId)
        : action.type === "activate-counter-event" &&
            snapshot.step.kind === "counter"
          ? snapshot.step.target
          : undefined;

    let move = simMove(action, simIds, state.phase);
    if (
      move.kind === "play" &&
      action.type === "play-card" &&
      snapshot.players[snapshot.seat].characters.length >= 5
    ) {
      const category = cards.get(
        state.players[snapshot.seat].hand.find(
          (c) => c.instanceId === action.cardInstanceId,
        )?.cardNumber ?? "",
      )?.category;
      if (category === "character") {
        const replace = await this.#resolveInlineReplace(
          state,
          action,
          simIds,
          snapshot.seat,
          snapshot.turn,
          deck,
          legal?.replaceTargets?.[move.card],
        );
        if (replace) move = { ...move, replace };
      }
    } else if (
      move.kind === "activate" &&
      action.type === "activate-main" &&
      !handIds.has(move.card)
    ) {
      const slot = legal?.activations?.[move.card]?.[0];
      if (slot) {
        let costCards: string[] | undefined;
        if (slot.costCount && slot.costCount > 0) {
          costCards = await this.#resolveInlineActivationCost(
            state,
            action,
            simIds,
            snapshot.seat,
            snapshot.turn,
            deck,
            slot.costCount,
            slot.costCandidates,
          );
        }
        move = {
          ...move,
          abilityIndex: slot.index,
          ...(costCards ? { costCards } : {}),
        };
      }
    }

    return {
      move,
      summary: action.summary,
      ...(chosenValue === undefined ? {} : { value: chosenValue }),
      offered: observation.legalActions.map((offered) => offered.summary),
    };
  }

  async #decideTrigger(
    snapshot: TableSnapshot,
    step: Extract<SimStep, { kind: "trigger" }>,
  ): Promise<Decision> {
    if (!step.card) {
      return {
        move: { kind: "trigger", activate: true },
        summary: "took the [Trigger]",
        offered: [],
      };
    }
    const { state, simIds, ownDeck } = importPosition(snapshot);
    const seen = observe(state, snapshot.seat);
    const triggerOffers = seen.legalActions.filter(
      (action) => action.type === "resolve-trigger",
    );
    if (triggerOffers.length === 0) {
      return {
        move: { kind: "trigger", activate: true },
        summary: "took the [Trigger]",
        offered: [],
      };
    }
    const leader = snapshot.players[snapshot.seat].leader.cardNumber;
    const deck = { leader, cards: ownDeck };
    const seat = this.#seat(deck);
    const action = await seat.chooseAction({
      ...seen,
      legalActions: triggerOffers,
    });
    const activate = !(
      action.type === "resolve-trigger" && action.optionId === "skip"
    );
    this.#replay = undefined;
    this.#inEffect = undefined;
    this.#rememberedTarget = undefined;
    if (activate) {
      if (action.type === "resolve-trigger" && action.targetInstanceId) {
        this.#rememberedTarget = simIds.get(action.targetInstanceId);
      }
      try {
        const next = applyAction(structuredClone(state), {
          ...action,
          revision: state.revision,
        }).state;
        this.#inEffect = {
          state: next,
          simIds,
          seat: snapshot.seat,
          snapshotTurn: snapshot.turn,
          deck,
        };
      } catch {
        this.#inEffect = undefined;
      }
    }
    return {
      move: { kind: "trigger", activate },
      summary: action.summary,
      ...(seat.lastValue === undefined ? {} : { value: seat.lastValue }),
      offered: triggerOffers.map((entry) => entry.summary),
    };
  }

  async #resolveInlineReplace(
    baseState: GameState,
    playAction: LegalAction,
    simIds: Map<string, string>,
    seatId: PlayerId,
    snapshotTurn: number,
    deck: Replay["deck"],
    allowedSimIds?: string[],
  ): Promise<string | undefined> {
    try {
      const next = applyAction(structuredClone(baseState), {
        ...playAction,
        revision: baseState.revision,
      }).state;
      const obs = observe(next, seatId);
      const allowed = allowedSimIds ? new Set(allowedSimIds) : undefined;
      const cardOffers = obs.legalActions.filter(
        (candidate) =>
          candidate.type === "resolve-effect" &&
          candidate.option.kind === "card" &&
          (!allowed ||
            allowed.has(simIds.get(candidate.option.card.instanceId) ?? "")),
      );
      if (cardOffers.length === 0) return allowedSimIds?.[0];
      const chosen = await this.#seat(deck).chooseAction({
        ...obs,
        legalActions: cardOffers,
      });
      if (chosen.type !== "resolve-effect" || chosen.option.kind !== "card") {
        return allowedSimIds?.[0];
      }
      const afterReplace = applyAction(next, {
        ...chosen,
        revision: next.revision,
      }).state;
      this.#inEffect = {
        state: afterReplace,
        simIds,
        seat: seatId,
        snapshotTurn,
        deck,
      };
      return simIds.get(chosen.option.card.instanceId);
    } catch {
      return allowedSimIds?.[0];
    }
  }

  async #resolveInlineActivationCost(
    baseState: GameState,
    activateAction: LegalAction,
    simIds: Map<string, string>,
    seatId: PlayerId,
    snapshotTurn: number,
    deck: Replay["deck"],
    count: number,
    candidates?: string[],
  ): Promise<string[] | undefined> {
    const allowed = candidates ? new Set(candidates) : undefined;
    try {
      let current = applyAction(structuredClone(baseState), {
        ...activateAction,
        revision: baseState.revision,
      }).state;
      const picked: string[] = [];
      for (let i = 0; i < count + 3 && picked.length < count; i++) {
        const obs = observe(current, seatId);
        const resolveOffers = obs.legalActions.filter(
          (a) => a.type === "resolve-effect",
        );
        if (resolveOffers.length === 0) break;
        const filtered = resolveOffers.filter((a) => {
          if (a.option.kind === "skip") return false;
          if (a.option.kind === "card") {
            const id = simIds.get(a.option.card.instanceId) ?? "";
            return (!allowed || allowed.has(id)) && !picked.includes(id);
          }
          return a.option.kind === "confirm" && a.option.choice !== "done";
        });
        const usable = filtered.length > 0 ? filtered : resolveOffers;
        const chosen = await this.#seat(deck).chooseAction({
          ...obs,
          legalActions: usable,
        });
        current = applyAction(current, {
          ...chosen,
          revision: current.revision,
        }).state;
        if (chosen.type === "resolve-effect" && chosen.option.kind === "card") {
          const id = simIds.get(chosen.option.card.instanceId);
          if (id && (!allowed || allowed.has(id)) && !picked.includes(id)) {
            picked.push(id);
          }
        }
      }
      if (picked.length === count) {
        this.#inEffect = {
          state: current,
          simIds,
          seat: seatId,
          snapshotTurn,
          deck,
        };
        return picked;
      }
    } catch {
      // Fall through to value-head selection.
    }
    const pool =
      candidates ??
      (Array.isArray(baseState.players[seatId].hand)
        ? baseState.players[seatId].hand
            .map((c) => simIds.get(c.instanceId))
            .filter((id): id is string => Boolean(id))
        : []);
    if (pool.length < count) return undefined;
    return this.#pickCardsToSpendByValue(
      baseState,
      simIds,
      seatId,
      deck,
      pool,
      count,
    );
  }

  async #decideEffect(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): Promise<Decision> {
    const decision = await this.#decideEffectInner(snapshot, step);
    if (
      step.prompt === "cost" &&
      step.source &&
      decision.move.kind === "choose" &&
      decision.move.cards.length > 0
    ) {
      this.#lastPaidCost = {
        turn: snapshot.turn,
        source: step.source,
        cards: decision.move.cards,
      };
    } else if (step.prompt === "target") {
      this.#lastPaidCost = undefined;
    }
    return decision;
  }

  async #decideEffectInner(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): Promise<Decision> {
    if (step.prompt === "don-count" && step.sourceCard === "OP15-058") {
      return {
        move: { kind: "choose", cards: [], count: step.remaining },
        summary: `Add ${step.remaining} DON!!`,
        offered: [],
      };
    }
    if (
      step.candidates.length === 0 &&
      (step.min ?? 0) === 0 &&
      (step.prompt === "target" || step.prompt === "search")
    ) {
      return {
        move: { kind: "choose", cards: [], decline: true },
        summary: "no legal targets",
        offered: [],
      };
    }
    // Target the defending card directly for already-paid battle buffs; reconstructOpponentAttackReaction would re-ask the optional cost.
    if (
      (step.prompt === "target" || step.prompt === undefined) &&
      step.battle &&
      snapshot.turnPlayer !== snapshot.seat &&
      step.verbs &&
      step.verbs.length > 0 &&
      step.verbs.every((v) => v.kind === "power" && (v.amount ?? 0) > 0) &&
      step.candidates.includes(step.battle.target)
    ) {
      this.#rememberedTarget = undefined;
      return {
        move: { kind: "choose", cards: [step.battle.target] },
        summary: `Target ${step.battle.target}`,
        offered: step.candidates,
      };
    }
    if (
      this.#rememberedTarget &&
      step.candidates.includes(this.#rememberedTarget)
    ) {
      const target = this.#rememberedTarget;
      this.#rememberedTarget = undefined;
      return {
        move: { kind: "choose", cards: [target] },
        summary: `Target ${target}`,
        offered: step.candidates,
      };
    }

    let context = this.#effectContext(snapshot, step);
    if (context) {
      const pickedCards: string[] = [];
      const summaries: string[] = [];
      let lastOffered: string[] = [];
      const targetMax = Math.max(1, step.remaining);
      const minNeeded = step.min ?? 0;

      for (let depth = 0; depth < 12; depth++) {
        const pendingChoiceKind = (
          context.state.pendingEffect as
            { choice?: { kind?: string } } | undefined
        )?.choice?.kind;
        if (
          pendingChoiceKind === "order-reactions" &&
          step.prompt !== "order"
        ) {
          this.#inEffect = undefined;
          context = undefined;
          break;
        }
        const observation = observe(context.state, context.seat);
        const allOffered = observation.legalActions;
        if (
          !allOffered.some(
            (action) =>
              action.type === "resolve-effect" ||
              action.type === "resolve-trigger",
          )
        ) {
          if (pickedCards.length > 0) {
            this.#inEffect = context;
            return {
              move: { kind: "choose", cards: pickedCards },
              summary: summaries.join("; "),
              offered: lastOffered,
            };
          }
          break;
        }
        // Keep inEffect intact across OPlayTCG's empty cost frame when the engine already auto-paid DON!! -N and moved to the next prompt.
        if (
          step.prompt === "cost" &&
          step.candidates.length === 0 &&
          (step.min ?? 0) === 0 &&
          !allOffered.some(
            (a) =>
              a.type === "resolve-effect" &&
              a.option.kind === "confirm" &&
              a.option.choice !== "done",
          )
        ) {
          this.#inEffect = context;
          return {
            move: { kind: "choose", cards: [] },
            summary: "Pay activation cost",
            offered: ["pay"],
          };
        }

        const snapshotZoneOf = (
          simId: string,
        ): "hand" | "board" | undefined => {
          for (const side of [snapshot.players.p1, snapshot.players.p2]) {
            if (
              Array.isArray(side.hand) &&
              side.hand.some((c) => c.id === simId)
            )
              return "hand";
            if (
              side.leader.id === simId ||
              side.characters.some((c) => c.id === simId) ||
              side.stage?.id === simId
            )
              return "board";
          }
          return undefined;
        };
        const engineZoneOf = (
          engineState: GameState,
          engineId: string,
        ): "hand" | "board" | undefined => {
          for (const side of [engineState.players.p1, engineState.players.p2]) {
            if (side.hand.some((c) => c.instanceId === engineId)) return "hand";
            if (
              side.board.some((c) => c.instanceId === engineId) ||
              side.stage?.instanceId === engineId
            )
              return "board";
          }
          return undefined;
        };
        const matchesCandidateZone = (
          engineState: GameState,
          engineId: string,
          simId: string,
        ): boolean => {
          const snapZone = snapshotZoneOf(simId);
          const engZone = engineZoneOf(engineState, engineId);
          return !snapZone || !engZone || snapZone === engZone;
        };

        const cardOptions = allOffered.filter(
          (a) => a.type === "resolve-effect" && a.option.kind === "card",
        );
        const matchingCards = cardOptions.filter((a) => {
          if (a.type !== "resolve-effect" || a.option.kind !== "card")
            return false;
          const simId = context!.simIds.get(a.option.card.instanceId) ?? "";
          return (
            step.candidates.includes(simId) &&
            !pickedCards.includes(simId) &&
            matchesCandidateZone(
              context!.state,
              a.option.card.instanceId,
              simId,
            )
          );
        });
        if (
          cardOptions.length > 0 &&
          matchingCards.length === 0 &&
          (step.candidates.length > 0 || step.prompt === "search")
        ) {
          this.#inEffect = undefined;
          context = undefined;
          break;
        }
        const baseFiltered =
          matchingCards.length > 0
            ? allOffered.filter((a) => {
                if (a.type !== "resolve-effect") return true;
                if (a.option.kind === "card") {
                  const id =
                    context!.simIds.get(a.option.card.instanceId) ?? "";
                  return (
                    step.candidates.includes(id) &&
                    !pickedCards.includes(id) &&
                    matchesCandidateZone(
                      context!.state,
                      a.option.card.instanceId,
                      id,
                    )
                  );
                }
                if (
                  (a.option.kind === "skip" ||
                    (a.option.kind === "confirm" &&
                      a.option.choice === "done")) &&
                  step.optional === false &&
                  pickedCards.length < minNeeded
                ) {
                  return false;
                }
                return true;
              })
            : allOffered;

        // Do not offer skip on a reaction or paid-cost target whose opt-in already committed, while keeping unpaid own-turn clauses optional.
        const hasApplyConfirm =
          (snapshot.turnPlayer !== snapshot.seat ||
            Boolean(this.#lastPaidCost)) &&
          step.prompt === "target" &&
          step.candidates.length > 0 &&
          pickedCards.length === 0 &&
          cardOptions.length === 0 &&
          baseFiltered.some(
            (a) =>
              a.type === "resolve-effect" &&
              a.option.kind === "confirm" &&
              a.option.choice !== "done",
          );
        const filtered = hasApplyConfirm
          ? baseFiltered.filter(
              (a) => !(a.type === "resolve-effect" && a.option.kind === "skip"),
            )
          : baseFiltered;

        lastOffered = filtered.map((entry) => entry.summary);
        const { action } = await this.#chooseWithCliff(
          context.state,
          context.seat,
          context.deck,
          {
            ...observation,
            legalActions: filtered,
          },
        );
        const next: GameState = applyAction(context.state, {
          ...action,
          revision: context.state.revision,
        }).state;
        const advance = (): void => {
          this.#inEffect = { ...context!, state: next };
        };
        const finish = (move: SimMove, summary = action.summary): Decision => ({
          move,
          summary,
          offered: lastOffered,
        });

        if (action.type !== "resolve-effect") {
          advance();
          return finish(
            pickedCards.length > 0
              ? { kind: "choose", cards: pickedCards }
              : { kind: "choose", cards: [] },
          );
        }
        const option = action.option;
        switch (option.kind) {
          case "card": {
            const id = context.simIds.get(option.card.instanceId);
            if (!id || !step.candidates.includes(id)) {
              if (pickedCards.length > 0) {
                this.#inEffect = context;
                return finish(
                  { kind: "choose", cards: pickedCards },
                  summaries.join("; "),
                );
              }
              context = undefined;
              break;
            }
            pickedCards.push(id);
            summaries.push(action.summary);
            context = { ...context, state: next };
            if (pickedCards.length >= targetMax) {
              this.#inEffect = context;
              return finish(
                { kind: "choose", cards: pickedCards },
                summaries.join("; "),
              );
            }
            const nextObs = observe(next, context.seat);
            const hasMoreInCandidates = nextObs.legalActions.some(
              (a) =>
                a.type === "resolve-effect" &&
                ((a.option.kind === "card" &&
                  step.candidates.includes(
                    context!.simIds.get(a.option.card.instanceId) ?? "",
                  ) &&
                  !pickedCards.includes(
                    context!.simIds.get(a.option.card.instanceId) ?? "",
                  )) ||
                  (a.option.kind === "confirm" && a.option.choice === "done")),
            );
            if (!hasMoreInCandidates) {
              this.#inEffect = context;
              return finish(
                { kind: "choose", cards: pickedCards },
                summaries.join("; "),
              );
            }
            continue;
          }
          case "skip":
            advance();
            if (pickedCards.length > 0) {
              return finish(
                { kind: "choose", cards: pickedCards },
                summaries.join("; "),
              );
            }
            return finish({ kind: "choose", cards: [], decline: true });
          case "confirm":
            if (pickedCards.length > 0 && option.choice === "done") {
              advance();
              return finish(
                { kind: "choose", cards: pickedCards },
                summaries.join("; "),
              );
            }
            if (step.prompt === "cost" && step.candidates.length === 0) {
              advance();
              return finish({ kind: "choose", cards: [] });
            }
            if (option.choice !== "done") {
              if (
                pickedCards.length === 0 &&
                step.prompt === "target" &&
                step.candidates.length === 1
              ) {
                const nextOffers = observe(next, context.seat).legalActions;
                const willAskCandidate = nextOffers.some(
                  (a) =>
                    a.type === "resolve-effect" &&
                    a.option.kind === "card" &&
                    step.candidates.includes(
                      context!.simIds.get(a.option.card.instanceId) ?? "",
                    ),
                );
                if (!willAskCandidate) {
                  advance();
                  return finish({
                    kind: "choose",
                    cards: [step.candidates[0]!],
                  });
                }
              }
              context = { ...context, state: next };
              continue;
            }
            advance();
            return finish({ kind: "choose", cards: pickedCards });
          case "don-return": {
            if (step.prompt === "don-return") {
              advance();
              const host = option.card
                ? context.simIds.get(option.card.instanceId)
                : undefined;
              return finish({
                kind: "choose",
                cards: host ? [host] : [],
                donPool: option.pool,
              });
            }
            context = { ...context, state: next };
            continue;
          }
          case "don-return-count":
            advance();
            return finish({
              kind: "choose",
              cards: [],
              count: option.count,
            });
          case "mode": {
            if (step.prompt === "position") {
              const position = /\bbottom\b/i.test(action.summary)
                ? "bottom"
                : "top";
              advance();
              return finish({ kind: "choose", cards: [], position });
            }
            if (step.prompt !== "mode" && step.candidates.length > 0) {
              context = { ...context, state: next };
              continue;
            }
            const modeActions = allOffered.filter(
              (a) => a.type === "resolve-effect" && a.option.kind === "mode",
            );
            const modeIndex = Math.max(
              0,
              modeActions.findIndex((a) => a.actionId === action.actionId),
            );
            advance();
            return finish({ kind: "choose", cards: [], modeIndex });
          }
          case "cost":
            advance();
            return finish({ kind: "choose", cards: [], guess: option.cost });
          case "position":
            advance();
            return finish({
              kind: "choose",
              cards: [],
              position: option.position,
            });
          case "order": {
            if (step.prompt === "search") {
              advance();
              return finish({
                kind: "choose",
                cards: pickedCards,
                ...(pickedCards.length === 0 ? { decline: true } : {}),
              });
            }
            const ordered = option.cards
              .map((ref) => context!.simIds.get(ref.instanceId))
              .filter(
                (id): id is string =>
                  Boolean(id) &&
                  (step.candidates.length === 0 ||
                    step.candidates.includes(id!)),
              );
            advance();
            return finish({ kind: "choose", cards: ordered });
          }
          case "resource":
          case "face-down":
            advance();
            return finish({ kind: "choose", cards: [] });
        }
        if (!context) break;
      }
    }

    if (
      step.prompt === "cost" &&
      step.candidates.length === 0 &&
      (step.min ?? 0) === 0 &&
      this.#replay &&
      this.#replay.seat === snapshot.seat &&
      this.#replay.snapshotTurn === snapshot.turn
    ) {
      this.#replay = undefined;
      return {
        move: { kind: "choose", cards: [] },
        summary: "Pay activation cost",
        offered: ["pay"],
      };
    }

    const byValue = await this.#decideByValue(snapshot, step);
    if (byValue) return byValue;
    return this.#guess(snapshot, step, "fallback heuristic");
  }

  #effectContext(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): InEffect | undefined {
    const pending = (state: GameState, seat: PlayerId): boolean =>
      observe(state, seat).legalActions.some(
        (action) =>
          action.type === "resolve-effect" || action.type === "resolve-trigger",
      );
    let wantedSource: string | undefined;
    if (step.sourceCard) {
      try {
        wantedSource = engineCardNumber(step.sourceCard);
      } catch {
        wantedSource = undefined;
      }
    }
    if (this.#inEffect && pending(this.#inEffect.state, this.#inEffect.seat)) {
      const state = this.#inEffect.state;
      const pendingSource =
        state.pendingEffect?.sourceCardNumber ??
        state.pendingTrigger?.card.cardNumber;
      const sameTurn = this.#inEffect.snapshotTurn === snapshot.turn;
      const sameSource =
        !wantedSource || !pendingSource || pendingSource === wantedSource;
      const simIds = this.#inEffect.simIds;
      const delegatedContinuation =
        !sameSource &&
        step.candidates.length > 0 &&
        observe(state, this.#inEffect.seat).legalActions.some(
          (a) =>
            a.type === "resolve-effect" &&
            a.option.kind === "card" &&
            step.candidates.includes(
              simIds.get(a.option.card.instanceId) ?? "",
            ),
        );
      if (sameTurn && (sameSource || delegatedContinuation)) {
        if (step.revealed.length > 0) {
          this.#placeRevealedOnDeck(
            state,
            this.#inEffect.seat,
            this.#inEffect.simIds,
            step.revealed,
          );
        }
        return this.#inEffect;
      }
      this.#inEffect = undefined;
    }
    const replay = this.#replay;
    if (replay && replay.seat === snapshot.seat) {
      const state = structuredClone(replay.state);
      const simIds = new Map(replay.simIds);
      if (
        step.revealed.length > 0 &&
        !this.#placeRevealedOnDeck(state, replay.seat, simIds, step.revealed)
      ) {
        return undefined;
      }
      try {
        const next = applyAction(state, {
          ...replay.action,
          revision: state.revision,
        }).state;
        const nextSource =
          next.pendingEffect?.sourceCardNumber ??
          next.pendingTrigger?.card.cardNumber;
        const sameTurn = replay.snapshotTurn === snapshot.turn;
        const sameSource =
          !wantedSource || !nextSource || nextSource === wantedSource;
        if (pending(next, replay.seat) && sameTurn && sameSource) {
          this.#replay = undefined;
          return {
            state: next,
            simIds,
            seat: replay.seat,
            snapshotTurn: replay.snapshotTurn,
            deck: replay.deck,
          };
        }
      } catch {
        // Fall through to battle-reaction reconstruction or value evaluation.
      }
    }
    if (step.battle && snapshot.turnPlayer !== snapshot.seat) {
      return this.#reconstructOpponentAttackReaction(snapshot, step);
    }
    if (!step.battle && step.source && step.sourceCard) {
      return this.#reconstructCardEffect(snapshot, step);
    }
    return undefined;
  }

  #placeRevealedOnDeck(
    state: GameState,
    seat: PlayerId,
    simIds: Map<string, string>,
    revealedList: readonly { id: string; cardNumber: string }[],
  ): boolean {
    return placeRevealedOnDeck(state, seat, simIds, revealedList);
  }

  #reconstructOpponentAttackReaction(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): InEffect | undefined {
    return reconstructOpponentAttackReaction(
      snapshot,
      step,
      this.#lastPaidCost,
    );
  }

  #reconstructCardEffect(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): InEffect | undefined {
    return reconstructCardEffect(snapshot, step);
  }

  async #decideByValue(
    snapshot: TableSnapshot,
    step: EffectStep,
  ): Promise<Decision | undefined> {
    return decideByValue(snapshot, step, (states, seat, deck, source) =>
      this.#scoreStates(states, seat, deck, source),
    );
  }

  async #pickCardsToSpendByValue(
    baseState: GameState,
    simIds: ReadonlyMap<string, string>,
    seat: PlayerId,
    deck: Replay["deck"],
    candidates: readonly string[],
    count: number,
  ): Promise<string[]> {
    return pickCardsToSpendByValue(
      (states, s, d, src) => this.#scoreStates(states, s, d, src),
      baseState,
      simIds,
      seat,
      deck,
      candidates,
      count,
    );
  }

  async #scoreStates(
    states: readonly GameState[],
    seat: PlayerId,
    deck: Replay["deck"],
    sourceCardNumber: string,
  ): Promise<number[]> {
    const loaded = this.#loadedModel(deck);
    const fallbackOffer: LegalAction = {
      actionId: "eval:done",
      type: "resolve-effect",
      optionId: "skip",
      effectKind: "mechanic-choice",
      sourceCardNumber,
      option: { kind: "skip" },
      summary: "Done",
    };
    const decisions = states.map((candidate) => {
      const copy = structuredClone(candidate);
      copy.pendingEffect = null;
      copy.pendingTrigger = null;
      if (copy.turnPlayerId === seat) {
        copy.phase = "main";
        copy.activePlayer = seat;
        copy.activeAttack = null;
      }
      const obs = observe(copy, seat);
      const offered =
        obs.legalActions.length > 0 ? obs.legalActions : [fallbackOffer];
      return compactDecision(obs, offered, loaded.compact.rows, {
        ownDeck: deck.cards,
      });
    });
    const scores = await loaded.compact.scoreMany(decisions, (stage) =>
      loaded.compact.runOnCpu(stage),
    );
    return scores.map((score) => score.value);
  }

  #guess(snapshot: TableSnapshot, step: EffectStep, why: string): Decision {
    const opponent = other(snapshot.seat);
    const theirs = snapshot.players[opponent].characters
      .filter((card) => step.candidates.includes(card.id))
      .sort((a, b) => (b.power ?? 0) - (a.power ?? 0));
    const revealed = step.revealed.find((card) =>
      step.candidates.includes(card.id),
    );
    const pick = theirs[0]?.id ?? revealed?.id ?? step.candidates[0];
    return {
      move: { kind: "choose", cards: pick ? [pick] : [] },
      summary: `guessed (${why})`,
      offered: [],
    };
  }

  #loadedModel(deck: {
    leader: string;
    cards: Record<string, number>;
  }): LoadedSeatModel {
    const adapter = adapterFor(this.#adapters, deck);
    const key = adapter?.deck.id ?? "";
    let loaded = this.#models.get(key);
    if (!loaded) {
      const compact = loadCompact(this.#pack, adapter);
      loaded = { compact, agent: new CompactScorerAgent(compact) };
      this.#models.set(key, loaded);
    }
    return loaded;
  }

  #seat(deck: {
    leader: string;
    cards: Record<string, number>;
  }): CompactScorerAgent {
    return this.#loadedModel(deck).agent.withDeck(deck.cards);
  }

  async #chooseWithCliff(
    state: GameState,
    viewer: PlayerId,
    deck: { leader: string; cards: Record<string, number> },
    observation: GameObservation,
  ): Promise<{ action: LegalAction; value?: number }> {
    const seat = this.#seat(deck);
    const baseAction = await seat.chooseAction(observation);
    if (!isCliffDecision(observation)) {
      return {
        action: baseAction,
        ...(seat.lastValue === undefined ? {} : { value: seat.lastValue }),
      };
    }
    const pilotModel = this.#loadedModel(deck).compact;
    const oppModel = this.#loadedModel({ leader: "", cards: {} }).compact;
    const picked = await chooseWithCliffLookahead(
      state,
      viewer,
      observation,
      pilotModel,
      oppModel,
      deck.cards,
    );
    return {
      action: picked.action,
      ...(picked.value === undefined ? {} : { value: picked.value }),
    };
  }
}

export function simMove(
  action: LegalAction,
  simIds: ReadonlyMap<string, string>,
  phase: Phase,
): SimMove {
  const sim = (instanceId: string): string => {
    const id = simIds.get(instanceId);
    if (!id) throw new Error(`no sim card for ${instanceId}`);
    return id;
  };
  switch (action.type) {
    case "mulligan-decision":
      return { kind: action.decision };
    case "play-card":
      return { kind: "play", card: sim(action.cardInstanceId) };
    case "attach-don":
      return { kind: "attach-don", target: sim(action.targetInstanceId) };
    case "attack":
      return {
        kind: "attack",
        attacker: sim(action.attackerInstanceId),
        target: sim(action.targetInstanceId),
      };
    case "block":
      return { kind: "block", blocker: sim(action.blockerInstanceId) };
    case "counter":
      return {
        kind: "counter",
        card: sim(action.cardInstanceId),
        ...(action.targetInstanceId
          ? { target: sim(action.targetInstanceId) }
          : {}),
      };
    case "activate-counter-event":
      return { kind: "counter", card: sim(action.eventInstanceId) };
    case "activate-main":
      return {
        kind: "activate",
        card: sim(action.sourceInstanceId),
        ...(action.targetInstanceId
          ? { target: sim(action.targetInstanceId) }
          : {}),
      };
    case "pass":
      if (phase === "block") return { kind: "no-block" };
      if (phase === "counter") return { kind: "no-counter" };
      if (phase === "main") return { kind: "end-turn" };
      return { kind: "defer", reason: action.summary };
    default:
      return { kind: "defer", reason: action.summary };
  }
}
