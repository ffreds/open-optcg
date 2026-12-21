import {
  cardAttributes,
  cards as defaultCardDatabase,
  hasCardTypeIncluding,
  type CardDatabase,
} from "@one-piece-sim/cards";
import type { PlayerId, PublicEvent } from "@one-piece-sim/protocol";
import {
  dispatchMechanicInvocations,
  getLeaderWatcherProgram,
  getMechanicSignalInvocations,
  getOnOpponentAttackProgram,
  getWhenAttackingMechanicProgram,
  getCharacterBattleStand,
} from "./card-mechanics.js";
import { rosinanteLifeProtectionAvailable } from "./removal.js";
import { registeredReplacementOptions } from "./mechanics-replacements.js";
import {
  effectsNegated,
  leaderEffectsNegated,
  survivesBattleKo,
} from "./static-abilities.js";
import { fieldDonCount } from "./don.js";
import { bankDamagedLifeCard } from "./life.js";
import { damageReplacementProtectors } from "./damage-replacement.js";
import {
  battleParticipant,
  boardCardAttributes,
  conditionMatches,
  leaderBattledCharacterKey,
  programBattlePower,
  programRedirectSelectors,
  programUsesBattlePower,
  selectCards,
  type BattleParticipant,
  type MechanicProgram,
} from "./mechanics.js";
import { battleAttackPower, currentPower } from "./queries.js";
import { mechanicPendingEffect, createOnKoResult } from "./effects.js";
import type {
  ActiveAttack,
  CardInstance,
  GameState,
  PendingEffect,
} from "./model.js";
import {
  leaderInstanceId,
  hasKeyword,
  offerBuggyBlockerEffect,
  handHasCategory,
  restLocked,
} from "./board.js";

import { opensTriggerWindow, resumeMainAfterBattle } from "./pending.js";

export function pendingDefenseBoost(
  state: GameState,
  defenderPlayerId: PlayerId,
  targetInstanceId: string,
  attackerInstanceId?: string,
): { battle: number; turn: number } {
  const registry = onOpponentAttackBoost(
    state,
    defenderPlayerId,
    targetInstanceId,
    attackerInstanceId,
  );
  if (targetInstanceId !== leaderInstanceId(defenderPlayerId)) {
    return { battle: registry, turn: 0 };
  }
  return {
    battle:
      (katakuriLeaderEffectAvailable(state, defenderPlayerId) ? 1000 : 0) +
      registry,
    turn: namiLeaderDefenseAvailable(state, defenderPlayerId) ? 2000 : 0,
  };
}

function onOpponentAttackBoost(
  state: GameState,
  defenderPlayerId: PlayerId,
  targetInstanceId: string,
  attackerInstanceId?: string,
): number {
  const participant = prospectiveBattleTarget(
    state,
    defenderPlayerId,
    targetInstanceId,
  );
  if (!participant) return 0;
  const attacker =
    attackerInstanceId === undefined
      ? null
      : prospectiveBattleTarget(
          state,
          defenderPlayerId === "p1" ? "p2" : "p1",
          attackerInstanceId,
        );
  return onOpponentAttackSources(
    state,
    defenderPlayerId,
    participant,
    [],
    attacker,
  ).reduce(
    (total, entry) =>
      total +
      defensiveBattlePower(entry.program.program, participant, attacker),
    0,
  );
}

function defensiveBattlePower(
  program: MechanicProgram,
  target: BattleParticipant,
  attacker: BattleParticipant | null,
): number {
  return (
    programBattlePower(program, "self", target) -
    (attacker ? programBattlePower(program, "opponent", attacker) : 0)
  );
}

function prospectiveBattleTarget(
  state: GameState,
  defenderPlayerId: PlayerId,
  targetInstanceId: string,
): BattleParticipant | null {
  if (targetInstanceId === leaderInstanceId(defenderPlayerId)) {
    return {
      instanceId: targetInstanceId,
      cardNumber: state.players[defenderPlayerId].leaderCardNumber,
      isLeader: true,
    };
  }
  const card = state.players[defenderPlayerId].board.find(
    (candidate) => candidate.instanceId === targetInstanceId,
  );
  if (!card) return null;
  return {
    instanceId: targetInstanceId,
    cardNumber: card.cardNumber,
    isLeader: false,
  };
}

export function endBattleIfTargetLeftField(state: GameState): void {
  const attack = state.activeAttack;
  if (!attack || state.pendingEffect || state.pendingTrigger) return;
  // Bandai OP13-053 Q&A 1: attacker leaving field (e.g. trashed as [When Attacking] cost) also ends the battle with no Block/Counter step.
  const attackerOnField =
    attack.attackerInstanceId === leaderInstanceId(attack.attackerPlayerId) ||
    state.players[attack.attackerPlayerId].board.some(
      (card) => card.instanceId === attack.attackerInstanceId,
    );
  const targetOnField =
    attack.targetInstanceId === leaderInstanceId(attack.defenderPlayerId) ||
    state.players[attack.defenderPlayerId].board.some(
      (card) => card.instanceId === attack.targetInstanceId,
    );
  if (!attackerOnField || !targetOnField) resumeMainAfterBattle(state);
}

function namiLeaderDefenseAvailable(
  state: GameState,
  defenderPlayerId: PlayerId,
): boolean {
  const defender = state.players[defenderPlayerId];
  const donAtDeclaration =
    state.activeAttack?.defenderLeaderDonAtDeclaration ??
    defender.leaderAttachedDon.length;
  return (
    defender.leaderCardNumber === "OP11-041" &&
    !leaderEffectsNegated(state, defenderPlayerId) &&
    donAtDeclaration >= 1 &&
    defender.leaderAttachedDon.length >= 1 &&
    defender.hand.length > 0 &&
    !state.oncePerTurn.includes(
      `${state.turn}:${defenderPlayerId}:OP11-041-def`,
    )
  );
}

function offerNamiLeaderEffect(state: GameState): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  const defenderPlayerId = attack.defenderPlayerId;
  const defender = state.players[defenderPlayerId];
  if (!namiLeaderDefenseAvailable(state, defenderPlayerId)) return false;
  state.pendingEffect = {
    kind: "nami-leader",
    playerId: defenderPlayerId,
    sourceCardNumber: "OP11-041",
    sourceInstanceId: leaderInstanceId(defenderPlayerId),
    eligibleInstanceIds: defender.hand.map((card) => card.instanceId),
    resumePhase: "block",
    resumePlayerId: defenderPlayerId,
  };
  state.phase = "block";
  state.activePlayer = defenderPlayerId;
  return true;
}

function katakuriLeaderEffectAvailable(
  state: GameState,
  playerId: PlayerId,
): boolean {
  return (
    state.players[playerId].leaderCardNumber === "OP11-062" &&
    !leaderEffectsNegated(state, playerId) &&
    fieldDonCount(state, playerId) > 0 &&
    !state.oncePerTurn.includes(`${state.turn}:${playerId}:OP11-062`)
  );
}

function offerKatakuriLeaderEffect(
  state: GameState,
  allowAttacker = true,
): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  const attackerPlayerId = attack.attackerPlayerId;
  const defenderPlayerId = attack.defenderPlayerId;
  const attackerUsesKatakuri =
    allowAttacker &&
    attack.attackerInstanceId === leaderInstanceId(attackerPlayerId) &&
    katakuriLeaderEffectAvailable(state, attackerPlayerId);
  const defenderUsesKatakuri = katakuriLeaderEffectAvailable(
    state,
    defenderPlayerId,
  );
  if (!attackerUsesKatakuri && !defenderUsesKatakuri) return false;
  const effectPlayerId = attackerUsesKatakuri
    ? attackerPlayerId
    : defenderPlayerId;
  state.pendingEffect = {
    kind: "katakuri-leader",
    playerId: effectPlayerId,
    sourceCardNumber: "OP11-062",
    sourceInstanceId: leaderInstanceId(effectPlayerId),
    resumePhase: "block",
    resumePlayerId: defenderPlayerId,
  };
  state.phase = "block";
  state.activePlayer = effectPlayerId;
  return true;
}

function onOpponentAttackSources(
  state: GameState,
  defenderPlayerId: PlayerId,
  target: BattleParticipant | null,
  offered: readonly string[],
  attacker: BattleParticipant | null,
): {
  source: CardInstance;
  program: NonNullable<ReturnType<typeof getOnOpponentAttackProgram>>;
  oncePerTurnKey: string;
}[] {
  const defender = state.players[defenderPlayerId];
  const candidates: { source: CardInstance; active: boolean }[] = [
    {
      source: {
        instanceId: leaderInstanceId(defenderPlayerId),
        cardNumber: defender.leaderCardNumber,
      },
      active: true,
    },
    ...defender.board.map((card) => ({
      source: card,
      active: !card.rested && !restLocked(state, card),
    })),
    ...(defender.stage
      ? [{ source: defender.stage, active: !defender.stage.rested }]
      : []),
  ];
  return candidates.flatMap(({ source, active }) => {
    const program = getOnOpponentAttackProgram(source.cardNumber);
    if (!program) return [];
    if (offered.includes(source.instanceId)) return [];
    if (effectsNegated(state, source.instanceId)) return [];
    const oncePerTurnKey = `${state.turn}:${defenderPlayerId}:${source.instanceId}:on-opponent-attack`;
    if (program.oncePerTurn && state.oncePerTurn.includes(oncePerTurnKey)) {
      return [];
    }
    if (
      programUsesBattlePower(program.program) &&
      (!target || defensiveBattlePower(program.program, target, attacker) === 0)
    ) {
      return [];
    }
    const redirectSelectors = programRedirectSelectors(program.program);
    if (
      redirectSelectors.length > 0 &&
      redirectSelectors.every(
        (selector) =>
          selectCards(
            state,
            { sourcePlayerId: defenderPlayerId, source },
            selector,
            {},
          ).length === 0,
      )
    ) {
      return [];
    }
    const requires = program.requires;
    if (requires) {
      if (
        requires.handCards !== undefined &&
        defender.hand.length < requires.handCards
      ) {
        return [];
      }
      if (
        requires.fieldDon !== undefined &&
        fieldDonCount(state, defenderPlayerId) < requires.fieldDon
      ) {
        return [];
      }
      if (
        requires.activeDon !== undefined &&
        defender.activeDon.length < requires.activeDon
      ) {
        return [];
      }
      if (requires.sourceActive && !active) return [];
      if (
        requires.handCardsOfCategory !== undefined &&
        !handHasCategory(defender, requires.handCardsOfCategory)
      ) {
        return [];
      }
      if (
        requires.handCardsMatching !== undefined &&
        selectCards(
          state,
          { sourcePlayerId: defenderPlayerId, source },
          {
            ...requires.handCardsMatching.match,
            player: "self",
            zone: "hand",
          },
          {},
        ).length < requires.handCardsMatching.count
      ) {
        return [];
      }
      if (
        requires.lifeCardsMatching !== undefined &&
        selectCards(
          state,
          { sourcePlayerId: defenderPlayerId, source },
          {
            ...requires.lifeCardsMatching.match,
            player: "self",
            zone: "life",
          },
          {},
        ).length < requires.lifeCardsMatching.count
      ) {
        return [];
      }
      const context = { sourcePlayerId: defenderPlayerId, source };
      if (
        requires.everyCharacterMatches !== undefined &&
        !conditionMatches(
          state,
          context,
          {
            kind: "every-character-matches",
            player: "self",
            selector: requires.everyCharacterMatches,
          },
          {},
        )
      ) {
        return [];
      }
      if (
        requires.battleAttacker !== undefined &&
        !conditionMatches(
          state,
          context,
          {
            kind: "battle-attacker",
            filter: requires.battleAttacker.filter,
            ...(requires.battleAttacker.attribute === undefined
              ? {}
              : { attribute: requires.battleAttacker.attribute }),
          },
          {},
        )
      ) {
        return [];
      }
      if (
        requires.leaderTypeIncluding !== undefined &&
        !conditionMatches(
          state,
          context,
          {
            kind: "leader-type-including",
            player: "self",
            text: requires.leaderTypeIncluding,
          },
          {},
        )
      ) {
        return [];
      }
    }
    return [{ source, program, oncePerTurnKey }];
  });
}

function leaderWatcherSources(
  state: GameState,
  controllerPlayerId: PlayerId,
  target: BattleParticipant | null,
  offered: readonly string[],
): {
  source: CardInstance;
  program: NonNullable<ReturnType<typeof getLeaderWatcherProgram>>;
  oncePerTurnKey: string;
}[] {
  const controller = state.players[controllerPlayerId];
  const candidates: CardInstance[] = [
    ...controller.board,
    ...(controller.stage ? [controller.stage] : []),
  ];
  return candidates.flatMap((source) => {
    const program = getLeaderWatcherProgram(source.cardNumber);
    if (!program) return [];
    if (offered.includes(source.instanceId)) return [];
    if (effectsNegated(state, source.instanceId)) return [];
    const oncePerTurnKey = `${state.turn}:${controllerPlayerId}:${source.instanceId}:leader-watcher`;
    if (program.oncePerTurn && state.oncePerTurn.includes(oncePerTurnKey)) {
      return [];
    }
    if (
      programUsesBattlePower(program.program) &&
      (!target || programBattlePower(program.program, "self", target) === 0)
    ) {
      return [];
    }
    const requires = program.requires;
    if (requires) {
      if (
        requires.handCards !== undefined &&
        controller.hand.length < requires.handCards
      ) {
        return [];
      }
      if (
        requires.leaderTypeIncluding !== undefined &&
        !hasCardTypeIncluding(
          controller.leaderCardNumber,
          requires.leaderTypeIncluding,
        )
      ) {
        return [];
      }
    }
    return [{ source, program, oncePerTurnKey }];
  });
}

function offerLeaderWatcherEffect(
  state: GameState,
  events: PublicEvent[],
): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  const offered = attack.leaderWatcherOffered ?? [];
  const attackerIsLeader =
    attack.attackerInstanceId === leaderInstanceId(attack.attackerPlayerId);
  const targetIsLeader =
    attack.targetInstanceId === leaderInstanceId(attack.defenderPlayerId);
  const attempt = (controllerPlayerId: PlayerId) => {
    const target = battleParticipant(state, controllerPlayerId);
    const [next] = leaderWatcherSources(
      state,
      controllerPlayerId,
      target,
      offered,
    );
    return next ? { controllerPlayerId, ...next } : null;
  };
  const found =
    (attackerIsLeader ? attempt(attack.attackerPlayerId) : null) ??
    (targetIsLeader ? attempt(attack.defenderPlayerId) : null);
  if (!found) return false;
  attack.leaderWatcherOffered = [...offered, found.source.instanceId];
  const dispatched = dispatchMechanicInvocations(state, [
    {
      context: {
        sourcePlayerId: found.controllerPlayerId,
        source: found.source,
      },
      program: found.program.program,
    },
  ]);
  events.push(...dispatched.events);
  state.pendingEffect =
    dispatched.pending && dispatched.invocation
      ? mechanicPendingEffect(
          dispatched.invocation,
          dispatched.pending,
          dispatched.continuations,
        )
      : null;
  if (found.program.oncePerTurn) {
    if (state.pendingEffect) {
      attack.leaderWatcherPending = {
        sourceInstanceId: found.source.instanceId,
        oncePerTurnKey: found.oncePerTurnKey,
      };
    } else {
      state.oncePerTurn.push(found.oncePerTurnKey);
    }
  }
  state.phase = "block";
  state.activePlayer = found.controllerPlayerId;
  return state.pendingEffect !== null;
}

// oncePerTurnKey reuses onOpponentAttackSources' format so cards with both timings share one Once Per Turn budget.
export function eligibleWhenAttackingProgram(
  state: GameState,
  activePlayer: PlayerId,
  attackerCard: CardInstance,
):
  | {
      program: NonNullable<ReturnType<typeof getWhenAttackingMechanicProgram>>;
      oncePerTurnKey: string;
    }
  | undefined {
  const program = getWhenAttackingMechanicProgram(attackerCard.cardNumber);
  if (!program) return undefined;
  const oncePerTurnKey = `${state.turn}:${activePlayer}:${attackerCard.instanceId}:on-opponent-attack`;
  if (program.oncePerTurn && state.oncePerTurn.includes(oncePerTurnKey)) {
    return undefined;
  }
  const requires = program.requires;
  if (requires) {
    const player = state.players[activePlayer];
    if (
      requires.handCards !== undefined &&
      player.hand.length < requires.handCards
    ) {
      return undefined;
    }
    if (
      requires.fieldDon !== undefined &&
      fieldDonCount(state, activePlayer) < requires.fieldDon
    ) {
      return undefined;
    }
    if (
      requires.activeDon !== undefined &&
      player.activeDon.length < requires.activeDon
    ) {
      return undefined;
    }
    if (
      requires.handCardsOfCategory !== undefined &&
      !handHasCategory(player, requires.handCardsOfCategory)
    ) {
      return undefined;
    }
    if (
      requires.handCardsMatching !== undefined &&
      selectCards(
        state,
        { sourcePlayerId: activePlayer, source: attackerCard },
        {
          ...requires.handCardsMatching.match,
          player: "self",
          zone: "hand",
        },
        {},
      ).length < requires.handCardsMatching.count
    ) {
      return undefined;
    }
    if (
      requires.lifeCardsMatching !== undefined &&
      selectCards(
        state,
        { sourcePlayerId: activePlayer, source: attackerCard },
        {
          ...requires.lifeCardsMatching.match,
          player: "self",
          zone: "life",
        },
        {},
      ).length < requires.lifeCardsMatching.count
    ) {
      return undefined;
    }
  }
  return { program, oncePerTurnKey };
}

function offerOnOpponentAttackEffect(
  state: GameState,
  events: PublicEvent[],
): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  // Re-scan sources each iteration instead of snapshotting: resolving one effect can make another source eligible (PRB02-004 Q&A 1).
  for (;;) {
    const [next] = onOpponentAttackSources(
      state,
      attack.defenderPlayerId,
      battleParticipant(state, attack.defenderPlayerId),
      attack.onOpponentAttackOffered ?? [],
      battleParticipant(state, attack.attackerPlayerId),
    );
    if (!next) return false;
    attack.onOpponentAttackOffered = [
      ...(attack.onOpponentAttackOffered ?? []),
      next.source.instanceId,
    ];
    const dispatched = dispatchMechanicInvocations(state, [
      {
        context: {
          sourcePlayerId: attack.defenderPlayerId,
          source: next.source,
        },
        program: next.program.program,
      },
    ]);
    events.push(...dispatched.events);
    state.pendingEffect =
      dispatched.pending && dispatched.invocation
        ? mechanicPendingEffect(
            dispatched.invocation,
            dispatched.pending,
            dispatched.continuations,
          )
        : null;
    if (next.program.oncePerTurn) {
      if (state.pendingEffect) {
        attack.onOpponentAttackPending = {
          sourceInstanceId: next.source.instanceId,
          oncePerTurnKey: next.oncePerTurnKey,
        };
      } else {
        state.oncePerTurn.push(next.oncePerTurnKey);
      }
    }
    state.phase = "block";
    state.activePlayer = attack.defenderPlayerId;
    if (state.pendingEffect !== null) return true;
  }
}

export function offerAttackReactions(
  state: GameState,
  events: PublicEvent[],
  resolved: PendingEffect | null = null,
): boolean {
  const attack = state.activeAttack;
  if (!attack) return false;
  if (offerBuggyBlockerEffect(state)) return true;
  const kind = resolved?.kind;
  const katakuriAttackerAnswered =
    kind === "katakuri-leader" && resolved.playerId === attack.attackerPlayerId;
  if (
    kind !== "nami-leader" &&
    (kind !== "katakuri-leader" || katakuriAttackerAnswered)
  ) {
    if (offerKatakuriLeaderEffect(state, !katakuriAttackerAnswered))
      return true;
  }
  if (kind !== "nami-leader" && !katakuriAttackerAnswered) {
    if (offerNamiLeaderEffect(state)) return true;
  }
  if (offerLeaderWatcherEffect(state, events)) return true;
  return offerOnOpponentAttackEffect(state, events);
}

function attackingCardNumber(state: GameState, attack: ActiveAttack): string {
  if (attack.attackerInstanceId === leaderInstanceId(attack.attackerPlayerId)) {
    return state.players[attack.attackerPlayerId].leaderCardNumber;
  }
  return (
    state.players[attack.attackerPlayerId].board.find(
      (card) => card.instanceId === attack.attackerInstanceId,
    )?.cardNumber ?? state.players[attack.attackerPlayerId].leaderCardNumber
  );
}

function attackingCardAttributes(
  state: GameState,
  attack: ActiveAttack,
  db: CardDatabase,
): readonly string[] {
  const board = state.players[attack.attackerPlayerId].board.find(
    (card) => card.instanceId === attack.attackerInstanceId,
  );
  return board
    ? boardCardAttributes(state, board, db)
    : cardAttributes(db.require(attackingCardNumber(state, attack)));
}

export function resolveBattle(
  state: GameState,
  events: PublicEvent[],
  db: CardDatabase = defaultCardDatabase,
): void {
  const attack = state.activeAttack;
  if (!attack) throw new Error("NO_ACTIVE_ATTACK");
  if (
    !attack.koReplacementOffered &&
    attack.attackerInstanceId === leaderInstanceId(attack.attackerPlayerId) &&
    attack.targetInstanceId !== leaderInstanceId(attack.defenderPlayerId) &&
    !leaderEffectsNegated(state, attack.attackerPlayerId)
  ) {
    state.oncePerTurn.push(
      leaderBattledCharacterKey(state.turn, attack.attackerPlayerId),
    );
  }
  noteCharacterBattleStand(state, attack);
  const defender = state.players[attack.defenderPlayerId];
  const defense =
    currentPower(
      state,
      attack.defenderPlayerId,
      attack.targetInstanceId,
      false,
      db,
    ) + attack.counterPower;
  const offense = battleAttackPower(state, db);
  if (offense < defense) {
    events.push({
      type: "battle-resolved",
      attackerPlayerId: attack.attackerPlayerId,
      defenderPlayerId: attack.defenderPlayerId,
      targetInstanceId: attack.targetInstanceId,
      attackPower: offense,
      defensePower: defense,
      outcome: "defended",
    });
    resumeMainAfterBattle(state);
    return;
  }
  if (attack.targetInstanceId !== leaderInstanceId(attack.defenderPlayerId)) {
    const threatened = defender.board.find(
      (card) => card.instanceId === attack.targetInstanceId,
    );
    if (
      threatened &&
      survivesBattleKo(
        state,
        attack.defenderPlayerId,
        threatened,
        {
          isLeader:
            attack.attackerInstanceId ===
            leaderInstanceId(attack.attackerPlayerId),
          cardNumber: attackingCardNumber(state, attack),
          attributes: attackingCardAttributes(state, attack, db),
        },
        db,
      )
    ) {
      events.push({
        type: "battle-resolved",
        attackerPlayerId: attack.attackerPlayerId,
        defenderPlayerId: attack.defenderPlayerId,
        targetInstanceId: attack.targetInstanceId,
        attackPower: offense,
        defensePower: defense,
        outcome: "defended",
      });
      resumeMainAfterBattle(state);
      return;
    }
    const lifeProtection =
      threatened !== undefined &&
      rosinanteLifeProtectionAvailable(
        state,
        attack.defenderPlayerId,
        threatened,
      );
    const mechanicOptions =
      threatened === undefined
        ? []
        : registeredReplacementOptions(
            state,
            attack.attackerPlayerId,
            attack.defenderPlayerId,
            threatened,
            attack.targetInstanceId,
            db,
            "battle",
          );
    if (
      threatened &&
      !attack.koReplacementOffered &&
      (lifeProtection || mechanicOptions.length > 0)
    ) {
      attack.koReplacementOffered = true;
      state.pendingEffect = {
        kind: "battle-ko-replacement",
        playerId: attack.defenderPlayerId,
        targetInstanceId: attack.targetInstanceId,
        sourceCardNumber:
          state.players[attack.attackerPlayerId].board.find(
            (card) => card.instanceId === attack.attackerInstanceId,
          )?.cardNumber ??
          state.players[attack.attackerPlayerId].leaderCardNumber,
        sourceInstanceId: attack.attackerInstanceId,
        ...(lifeProtection ? {} : { lifeProtection: false }),
        ...(mechanicOptions.length > 0 ? { mechanicOptions } : {}),
      };
      state.activePlayer = attack.defenderPlayerId;
      return;
    }
    const targetIndex = defender.board.findIndex(
      (card) => card.instanceId === attack.targetInstanceId,
    );
    const [target] = defender.board.splice(targetIndex, 1);
    if (!target)
      throw new Error(`MISSING_ATTACK_TARGET: ${attack.targetInstanceId}`);
    defender.restedDon.push(...(target.attachedDon ?? []));
    defender.trash.push({
      instanceId: target.instanceId,
      cardNumber: target.cardNumber,
    });
    state.characterKoedOnTurn = {
      ...state.characterKoedOnTurn,
      [attack.defenderPlayerId]: state.turn,
    };
    const attackerCardNumber = attackingCardNumber(state, attack);
    events.push({
      type: "battle-resolved",
      attackerPlayerId: attack.attackerPlayerId,
      defenderPlayerId: attack.defenderPlayerId,
      targetInstanceId: attack.targetInstanceId,
      attackPower: offense,
      defensePower: defense,
      outcome: "character-ko",
    });
    events.push({
      type: "character-ko",
      playerId: attack.defenderPlayerId,
      cardInstanceId: target.instanceId,
      cardNumber: target.cardNumber,
      sourceCardNumber: attackerCardNumber,
    });
    const onKo = createOnKoResult(
      state,
      attack.defenderPlayerId,
      target,
      attack.attackerPlayerId,
      db,
      "battle",
    );
    events.push(...onKo.events);
    if (onKo.pending) {
      state.activeAttack = null;
      state.pendingEffect = onKo.pending;
      state.pendingEffectResume = {
        phase: "main",
        playerId: attack.attackerPlayerId,
      };
      state.phase = "main";
      state.activePlayer = onKo.pending.playerId;
    } else {
      resumeMainAfterBattle(state);
    }
    return;
  }
  // Bandai EB05-052 Q&A 1: damage replacement must run before the 0-Life defeat check so a 0-Life Leader can still replace the damage.
  if (!attack.damageReplacementOffered) {
    const protectors = damageReplacementProtectors(
      state,
      attack.defenderPlayerId,
    );
    if (protectors.length > 0) {
      attack.damageReplacementOffered = true;
      state.pendingEffect = {
        kind: "damage-replacement",
        playerId: attack.defenderPlayerId,
        protectorInstanceIds: protectors.map((card) => card.instanceId),
        sourceCardNumber: attackingCardNumber(state, attack),
        sourceInstanceId: attack.attackerInstanceId,
      };
      state.activePlayer = attack.defenderPlayerId;
      return;
    }
  }
  const life = defender.life.shift();
  if (!life) {
    state.activeAttack = null;
    state.phase = "finished";
    state.winner = attack.attackerPlayerId;
    state.resultReason = "life";
    events.push({
      type: "battle-resolved",
      attackerPlayerId: attack.attackerPlayerId,
      defenderPlayerId: attack.defenderPlayerId,
      targetInstanceId: attack.targetInstanceId,
      attackPower: offense,
      defensePower: defense,
      outcome: "game-win",
    });
    events.push({
      type: "game-ended",
      winner: attack.attackerPlayerId,
      reason: "life",
    });
    return;
  }
  events.push({
    type: "battle-resolved",
    attackerPlayerId: attack.attackerPlayerId,
    defenderPlayerId: attack.defenderPlayerId,
    targetInstanceId: attack.targetInstanceId,
    attackPower: offense,
    defensePower: defense,
    outcome: "damage",
  });
  events.push({
    type: "damage-taken",
    playerId: attack.defenderPlayerId,
    lifeRemaining: defender.life.length,
  });
  if (
    hasKeyword(
      state,
      attack.attackerPlayerId,
      attack.attackerInstanceId,
      "Double Attack",
      db,
    )
  ) {
    state.pendingBattleDamage = {
      playerId: attack.defenderPlayerId,
      remaining: 1,
      // Capture banish now rather than in settleDoubleAttackDamage: a Trigger from the first damage may end the battle or remove the attacker.
      ...(hasKeyword(
        state,
        attack.attackerPlayerId,
        attack.attackerInstanceId,
        "Banish",
        db,
      )
        ? { banish: true as const }
        : {}),
    };
  }
  const lifeWatchers = getMechanicSignalInvocations(
    state,
    [
      {
        kind: "card-moved",
        card: life,
        ownerId: attack.defenderPlayerId,
        from: "life",
        to: "hand",
        ...(attack.attackerInstanceId ===
        leaderInstanceId(attack.attackerPlayerId)
          ? { byLeaderAttack: true as const }
          : {}),
      },
    ],
    false,
  );
  if (lifeWatchers.length > 0) {
    state.pendingDamageReactions = [
      ...(state.pendingDamageReactions ?? []),
      ...lifeWatchers,
    ];
  }
  if (
    hasKeyword(
      state,
      attack.attackerPlayerId,
      attack.attackerInstanceId,
      "Banish",
      db,
    )
  ) {
    defender.trash.push(life);
    events.push({
      type: "card-moved",
      playerId: attack.defenderPlayerId,
      cardInstanceId: life.instanceId,
      cardNumber: life.cardNumber,
      from: "life",
      to: "trash",
    });
    resumeMainAfterBattle(state);
    return;
  }
  if (opensTriggerWindow(state, attack.defenderPlayerId, life)) {
    // Trigger checks are private to the defender until activated; declining keeps the card hidden when it enters hand.
    events.push({
      type: "card-revealed",
      playerId: attack.defenderPlayerId,
      cardNumber: life.cardNumber,
      sourceCardNumber: life.cardNumber,
      ...(life.faceUp === true ? {} : { visibleTo: attack.defenderPlayerId }),
    });
    state.pendingTrigger = { playerId: attack.defenderPlayerId, card: life };
    state.phase = "trigger";
    state.activePlayer = attack.defenderPlayerId;
    return;
  }
  events.push(...bankDamagedLifeCard(state, attack.defenderPlayerId, life, db));
  resumeMainAfterBattle(state);
}

// Reaching the Damage Step's power comparison is what "battles your opponent's Character" means for the stand-after-battle cards.
function noteCharacterBattleStand(
  state: GameState,
  attack: ActiveAttack,
): void {
  if (attack.targetInstanceId === leaderInstanceId(attack.defenderPlayerId))
    return;
  const attacker = state.players[attack.attackerPlayerId].board.find(
    (card) => card.instanceId === attack.attackerInstanceId,
  );
  if (!attacker) return;
  const stand = getCharacterBattleStand(attacker.cardNumber);
  if (!stand) return;
  if ((attacker.attachedDon?.length ?? 0) < stand.minAttachedDon) return;
  const key = `battle-stand:${state.turn}:${attacker.instanceId}`;
  if (state.oncePerTurn.includes(key)) return;
  state.oncePerTurn.push(key);
  state.standAfterBattle = {
    playerId: attack.attackerPlayerId,
    instanceId: attacker.instanceId,
  };
}
