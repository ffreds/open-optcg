import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import { withoutBasePowerSetters } from "./base-power.js";
import { getTriggerMechanicProgram } from "./card-mechanics.js";

import { bankDamagedLifeCard, dealDamage } from "./life.js";
import { faceUpLifeBanksToDeck } from "./static-abilities.js";

import type { CardInstance, GameState } from "./model.js";

import { leaderInstanceId } from "./board.js";

export function attachDon(
  state: GameState,
  playerId: PlayerId,
  targetInstanceId: string,
  don: string[],
): void {
  const player = state.players[playerId];
  if (targetInstanceId === leaderInstanceId(playerId)) {
    player.leaderAttachedDon.push(...don);
    return;
  }
  const target = player.board.find(
    (card) => card.instanceId === targetInstanceId,
  );
  if (!target) throw new Error(`MISSING_DON_TARGET: ${targetInstanceId}`);
  target.attachedDon ??= [];
  target.attachedDon.push(...don);
}

export function addPowerModifier(
  state: GameState,
  playerId: PlayerId,
  targetInstanceId: string,
  amount: number,
  expiresAtTurn: number,
  source?: CardInstance,
  battleScoped = false,
): void {
  const modifier = {
    amount,
    expiresAtTurn,
    ...(battleScoped ? { battleScoped: true as const } : {}),
    ...(source
      ? {
          sourceCardNumber: source.cardNumber,
          sourceInstanceId: source.instanceId,
        }
      : {}),
  };
  const player = state.players[playerId];
  if (targetInstanceId === leaderInstanceId(playerId)) {
    player.leaderPowerModifiers.push(modifier);
    return;
  }
  const target = player.board.find(
    (card) => card.instanceId === targetInstanceId,
  );
  if (!target) throw new Error(`MISSING_POWER_TARGET: ${targetInstanceId}`);
  target.powerModifiers ??= [];
  target.powerModifiers.push(modifier);
}

const BESPOKE_TRIGGERS = [
  "OP04-016",
  "OP13-021",
  "OP12-039",
  "EB04-028",
  "OP12-057",
  "ST36-002",
  "OP10-109",
  "OP12-113",
  "P-088",
  "OP13-116",
  "OP11-079",
  "OP11-081",
  "OP02-068",
  "OP11-061",
  "OP12-098",
];

export function opensTriggerWindow(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance,
): boolean {
  // Bandai ST13-003#1: face-up Life cards returned to deck bottom cannot activate [Trigger].
  if (card.faceUp === true && faceUpLifeBanksToDeck(state, playerId)) {
    return false;
  }
  return (
    BESPOKE_TRIGGERS.includes(card.cardNumber) ||
    getTriggerMechanicProgram(card.cardNumber) !== undefined
  );
}

export function settleDoubleAttackDamage(
  state: GameState,
  events: PublicEvent[],
): void {
  const owed = state.pendingBattleDamage;
  if (!owed) return;
  if (state.phase === "finished" || state.phase === "trigger") return;
  if (state.pendingTrigger || state.pendingEffect || state.activeAttack) return;
  // Bandai Q&A: each [Double Attack] damage checks a Life card, so if the first leaves 0 Life, the second does nothing and does not win.
  if (state.players[owed.playerId].life.length === 0) {
    delete state.pendingBattleDamage;
    return;
  }
  if (owed.remaining > 1) {
    state.pendingBattleDamage = {
      ...owed,
      remaining: owed.remaining - 1,
    };
  } else {
    delete state.pendingBattleDamage;
  }
  events.push(...dealDamage(state, owed.playerId, owed.banish === true));
}

export function settleEffectDamage(
  state: GameState,
  events: PublicEvent[],
): void {
  const trigger = state.pendingTrigger;
  if (!trigger?.fromEffect) return;
  // Do not open an effect-damage Trigger while another pendingEffect is unresolved, or resuming the effect will drop or misroute control.
  if (state.pendingEffect) return;
  const interrupted =
    state.phase === "block" || state.phase === "counter" ? state.phase : "main";
  if (
    state.phase !== "finished" &&
    opensTriggerWindow(state, trigger.playerId, trigger.card)
  ) {
    events.push({
      type: "card-revealed",
      playerId: trigger.playerId,
      cardNumber: trigger.card.cardNumber,
      sourceCardNumber: trigger.card.cardNumber,
      // Hidden info: only the damaged player may see the Life card while deciding, unless it was already face-up.
      ...(trigger.card.faceUp === true ? {} : { visibleTo: trigger.playerId }),
    });
    state.pendingTrigger = {
      playerId: trigger.playerId,
      card: trigger.card,
      resume: { phase: interrupted, playerId: state.activePlayer },
    };
    state.phase = "trigger";
    state.activePlayer = trigger.playerId;
    return;
  }
  state.pendingTrigger = null;
  events.push(...bankDamagedLifeCard(state, trigger.playerId, trigger.card));
}

export function resumeAfterTrigger(state: GameState): void {
  const resume = state.pendingTrigger?.resume;
  if (!resume) {
    resumeMainAfterBattle(state);
    return;
  }
  state.pendingTrigger = null;
  if (state.phase === "finished") return;
  state.phase = resume.phase;
  state.activePlayer = resume.playerId;
}

export function handOverPendingEffect(state: GameState): void {
  const pending = state.pendingEffect;
  if (!pending || pending.playerId === state.activePlayer) return;
  state.pendingEffectResume ??= {
    phase:
      state.phase === "block" || state.phase === "counter"
        ? state.phase
        : "main",
    playerId: state.activePlayer,
  };
  state.activePlayer = pending.playerId;
}

export function resumeMainAfterBattle(state: GameState): void {
  const attackerPlayerId = state.activeAttack?.attackerPlayerId;
  clearBattleScopedBasePower(state);
  state.activeAttack = null;
  // Preserve fromEffect pendingTrigger when battle ends; settleEffectDamage at end-of-action settles that parked Life card.
  if (!state.pendingTrigger?.fromEffect) state.pendingTrigger = null;
  if (state.phase !== "finished" && attackerPlayerId) {
    state.phase = "main";
    state.activePlayer = attackerPlayerId;
  }
}

// Runs after every action because battles can end mid-step; avoid mutating arrays without battle modifiers to preserve state hashes.
export function clearBattleScopedPower(state: GameState): void {
  if (state.activeAttack) return;
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    if (player.leaderPowerModifiers.some((modifier) => modifier.battleScoped)) {
      player.leaderPowerModifiers = player.leaderPowerModifiers.filter(
        (modifier) => !modifier.battleScoped,
      );
    }
    for (const card of player.board) {
      if (card.powerModifiers?.some((modifier) => modifier.battleScoped)) {
        card.powerModifiers = card.powerModifiers.filter(
          (modifier) => !modifier.battleScoped,
        );
      }
    }
  }
}

function clearBattleScopedBasePower(state: GameState): void {
  for (const playerId of ["p1", "p2"] as const) {
    const player = state.players[playerId];
    const leaderBasePowers = withoutBasePowerSetters(
      player.leaderBasePowers,
      (setter) => setter.battleScoped === true,
    );
    if (leaderBasePowers) player.leaderBasePowers = leaderBasePowers;
    else delete player.leaderBasePowers;
    for (const card of player.board) {
      const basePowerOverrides = withoutBasePowerSetters(
        card.basePowerOverrides,
        (setter) => setter.battleScoped === true,
      );
      if (basePowerOverrides) card.basePowerOverrides = basePowerOverrides;
      else delete card.basePowerOverrides;
    }
  }
}

// End of battle for ST02-010-style cards: after the battle and any On K.O. it raised have resolved.
export function settleStandAfterBattle(state: GameState): void {
  const stand = state.standAfterBattle;
  if (!stand || state.activeAttack || state.pendingEffect) return;
  delete state.standAfterBattle;
  if (state.phase === "finished") return;
  const card = state.players[stand.playerId].board.find(
    (candidate) => candidate.instanceId === stand.instanceId,
  );
  if (card) card.rested = false;
}
