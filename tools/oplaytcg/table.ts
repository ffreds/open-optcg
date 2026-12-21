/**
 * OPlayTCG's state as a `TableSnapshot`, and a `SimMove` as OPlayTCG's intent.
 *
 * The two halves of the adapter between OPlayTCG and the table bridge
 * (`tools/table-bridge/`): everything that knows OPlayTCG's field names is
 * here, and everything that knows this engine is the bridge's. OPlayTCG
 * already names every card by a stable instance id (`p0-c12`), so its ids are
 * the snapshot's ids unchanged and a move needs no id table of its own.
 */
import type { PlayerId } from "@one-piece-sim/protocol";
import type {
  SimBattle,
  SimCard,
  SimEffectPrompt,
  SimFieldCard,
  SimKeyword,
  SimModifier,
  SimMove,
  SimSide,
  SimStep,
  TableLegalOffers,
  TableSnapshot,
} from "../table-bridge/snapshot.js";
import { SNAPSHOT_VERSION } from "../table-bridge/snapshot.js";
import {
  openDecision,
  type OplayCard,
  type OplayDecision,
  type OplayIntent,
  type OplayOffers,
  type OplaySeat,
  type OplayState,
  type OplayStatModifier,
  type OplayTicket,
  type OplayView,
  type PendingKind,
} from "./protocol.js";

/** What one match tells the adapter once, before its first state. */
export interface OplayMatch {
  /** The seat this client plays. */
  seat: OplaySeat;
  ticket?: OplayTicket;
  /** Deck lists by seat when known from the match ticket. */
  deckLists?: Partial<Record<OplaySeat, string[]>>;
  /** Every card in the match by printed number, from `welcome`. */
  cards: ReadonlyMap<string, OplayCard>;
}

export function playerId(seat: OplaySeat): PlayerId {
  return seat === 0 ? "p1" : "p2";
}

function visible(view: OplayView, id: string): SimCard | undefined {
  const code = view.instances[id]?.code;
  if (!code || code === "hidden" || code === "DON") return undefined;
  return { id, cardNumber: code };
}

function mapKeyword(raw: string): SimKeyword | undefined {
  switch (raw) {
    case "Blocker":
      return "Blocker";
    case "Rush":
      return "Rush";
    case "Rush: Character":
    case "RushCharacter":
      return "Rush: Character";
    case "DoubleAttack":
    case "Double Attack":
      return "Double Attack";
    case "Banish":
      return "Banish";
    case "Unblockable":
      return "Unblockable";
    default:
      return undefined;
  }
}

function modifierExpiry(
  mod: OplayStatModifier,
  view: OplayView,
  owner: OplaySeat,
): number {
  const untilNextOppEnd =
    mod.duration === "untilEndOfOpponentNextTurn" ||
    mod.duration === "untilEndOfYourNextTurn";
  return untilNextOppEnd
    ? view.turnPlayer === owner
      ? view.turnNumber + 1
      : view.turnNumber
    : view.turnNumber;
}

function mapModifiers(
  mods: readonly OplayStatModifier[] | undefined,
  view: OplayView,
  owner: OplaySeat,
): SimModifier[] | undefined {
  if (!mods || mods.length === 0) return undefined;
  return mods.map((mod) => ({
    amount: mod.amount,
    expiresAtTurn: modifierExpiry(mod, view, owner),
    ...(mod.duration === "thisBattle" ? { battleScoped: true } : {}),
  }));
}

function defenderCounterPower(view: OplayView, id: string): number {
  if (view.battle?.targetInstanceId !== id) return 0;
  const instance = view.instances[id];
  if (!instance || instance.owner === view.turnPlayer) return 0;
  let total = 0;
  for (const mod of instance.powerModifiers ?? []) {
    if (mod.duration === "thisBattle" && mod.amount > 0) total += mod.amount;
  }
  return total;
}

function field(
  state: OplayState,
  id: string,
  splitCounterPower = false,
): SimFieldCard {
  const view = state.view;
  const instance = view.instances[id];
  if (!instance) throw new Error(`the state has no instance ${id}`);
  const fact = state.offers?.facts?.[id];
  const counterBonus = splitCounterPower ? defenderCounterPower(view, id) : 0;
  const power = fact?.p === undefined ? undefined : fact.p - counterBonus;
  const cost = fact?.c;

  const keywordSet = new Set<SimKeyword>();
  const keywordExpiries: Partial<Record<SimKeyword, number>> = {};
  for (const kw of [...(instance.grantedKeywords ?? []), ...(fact?.kw ?? [])]) {
    const mapped = mapKeyword(kw);
    if (mapped) keywordSet.add(mapped);
  }
  for (const entry of instance.grantedKeywordsUntilTurn ?? []) {
    const mapped = mapKeyword(entry.keyword);
    if (!mapped) continue;
    keywordSet.add(mapped);
    if (
      typeof entry.untilTurn === "number" &&
      entry.untilTurn >= view.turnNumber
    ) {
      keywordExpiries[mapped] = Math.max(
        keywordExpiries[mapped] ?? 0,
        entry.untilTurn,
      );
    }
  }
  if (fact?.rushChr || view.attackCharsOnPlayThisTurn?.includes(id)) {
    keywordSet.add("Rush: Character");
  }
  if (view.noBlockerAttackers?.includes(id)) {
    keywordSet.add("Unblockable");
  }

  const oppSeat: "0" | "1" = instance.owner === 0 ? "1" : "0";
  const attackTargets = state.offers?.main?.attack?.[id]?.targets;
  const attacksActive =
    Boolean(view.canAttackActiveThisTurn?.includes(id)) ||
    Boolean(
      attackTargets?.some(
        (targetId) =>
          view.players[oppSeat].characters.includes(targetId) &&
          view.instances[targetId]?.orientation === "active",
      ),
    );

  const blockers = state.offers?.battle?.blockers;
  const cannotBlock =
    view.battle?.step === "block" &&
    Array.isArray(blockers) &&
    view.players[String(instance.owner) as "0" | "1"].characters.includes(id) &&
    !blockers.includes(id);

  const rawPowerModifiers = instance.powerModifiers?.filter(
    (mod) =>
      !mod.baseOverride &&
      !(counterBonus > 0 && mod.duration === "thisBattle" && mod.amount > 0),
  );
  const powerModifiers = mapModifiers(rawPowerModifiers, view, instance.owner);
  const rawBaseOverrides = instance.powerModifiers?.filter(
    (mod) => mod.baseOverride === true,
  );
  const basePowerOverrides =
    rawBaseOverrides && rawBaseOverrides.length > 0
      ? rawBaseOverrides.map((mod) => ({
          value: mod.amount,
          expiresAtTurn: modifierExpiry(mod, view, instance.owner),
        }))
      : undefined;
  const costModifiers = mapModifiers(
    instance.costModifiers,
    view,
    instance.owner,
  );

  return {
    id,
    cardNumber: instance.code,
    rested: instance.orientation === "rested",
    don: instance.attachedDon.length,
    ...(power === undefined ? {} : { power }),
    ...(cost === undefined ? {} : { cost }),
    ...(powerModifiers ? { powerModifiers } : {}),
    ...(basePowerOverrides ? { basePowerOverrides } : {}),
    ...(costModifiers ? { costModifiers } : {}),
    ...(keywordSet.size > 0 ? { keywords: [...keywordSet] } : {}),
    ...(Object.keys(keywordExpiries).length > 0 ? { keywordExpiries } : {}),
    ...(instance.enteredTurn === view.turnNumber
      ? { playedThisTurn: true }
      : {}),
    ...(activatedThisTurn(view, id) ? { activatedThisTurn: true } : {}),
    ...(fact?.atkVeto ? { cannotAttack: true } : {}),
    ...(typeof instance.cannotAttackUntilTurn === "number" &&
    instance.cannotAttackUntilTurn >= view.turnNumber
      ? { cannotAttackUntilTurn: instance.cannotAttackUntilTurn }
      : {}),
    ...(typeof instance.cannotRestUntilTurn === "number" &&
    instance.cannotRestUntilTurn >= view.turnNumber
      ? { cannotRestUntilTurn: instance.cannotRestUntilTurn }
      : {}),
    ...(instance.skipNextRefresh ? { cannotRefresh: true } : {}),
    ...(cannotBlock ? { cannotBlock: true } : {}),
    ...(attacksActive ? { attacksActive: true } : {}),
    ...(instance.effectsNegated ? { effectsNegated: true } : {}),
  };
}

/**
 * Whether one of the card's abilities is spent this turn: the server keeps
 * them as `<instance>#<ability index>`, and adds an [Activate: Main] once it
 * is used.
 */
function activatedThisTurn(view: OplayView, id: string): boolean {
  const used = view.activatedThisTurn;
  return (
    Array.isArray(used) &&
    used.some(
      (entry) => typeof entry === "string" && entry.startsWith(`${id}#`),
    )
  );
}

function side(
  state: OplayState,
  match: OplayMatch,
  seat: OplaySeat,
  splitCounterPower = false,
): SimSide {
  const view = state.view;
  const player = view.players[String(seat) as "0" | "1"];
  const ticketList =
    match.deckLists?.[seat] ??
    (match.ticket
      ? seat === match.seat
        ? match.ticket.human.deck
        : match.ticket.cpu.deck
      : undefined);
  const known = (ids: readonly string[]): SimCard[] =>
    ids.flatMap((id) => {
      const card = visible(view, id);
      return card ? [card] : [];
    });
  const hand = known(player.hand);
  const stage = player.stage ? visible(view, player.stage) : undefined;
  const don = player.costArea.map((id) => view.instances[id]);
  const faceUpLife = player.life.flatMap((id, index) => {
    const card = visible(view, id);
    return card ? [{ index, card }] : [];
  });
  const knownDeckTop = player.deck[0]
    ? visible(view, player.deck[0])
    : undefined;
  const onPlayNegated =
    (state.offers?.players ?? [])[seat]?.onPlayNegated === true;
  const handTrashedThisTurn = view.handTrashedThisTurn?.[seat] === true;
  const characterKoedThisTurn =
    Array.isArray(view.charactersKOdThisTurnByOwner) &&
    view.charactersKOdThisTurnByOwner.includes(seat);
  const maxEventCostThisTurn = view.maxEventBaseCostActivatedThisTurn?.[seat];

  return {
    ...(ticketList ? { deckList: ticketList } : {}),
    leader: field(state, player.leaderInstanceId, splitCounterPower),
    // The seat's own hand is all named; the other seat's is a count, because
    // that is all a player at the table knows of it.
    hand: hand.length === player.hand.length ? hand : player.hand.length,
    characters: player.characters.map((id) =>
      field(state, id, splitCounterPower),
    ),
    stage:
      stage && player.stage
        ? {
            ...stage,
            rested: view.instances[player.stage]?.orientation === "rested",
            ...(activatedThisTurn(view, player.stage)
              ? { activatedThisTurn: true }
              : {}),
          }
        : null,
    trash: known(player.trash),
    life: player.life.length,
    ...(faceUpLife.length > 0 ? { faceUpLife } : {}),
    ...(knownDeckTop ? { knownDeckTop } : {}),
    deckCount: player.deck.length,
    don: {
      active: don.filter((card) => card?.orientation !== "rested").length,
      rested: don.filter((card) => card?.orientation === "rested").length,
    },
    ...(onPlayNegated ? { onPlayNegated: true } : {}),
    ...(handTrashedThisTurn ? { handTrashedThisTurn: true } : {}),
    ...(characterKoedThisTurn ? { characterKoedThisTurn: true } : {}),
    ...(maxEventCostThisTurn && maxEventCostThisTurn > 0
      ? { maxEventCostThisTurn }
      : {}),
  };
}

type Facts = NonNullable<OplayOffers["facts"]>;

/** How many cards a pending must be answered with when accepted. */
function requiredCount(
  value: Record<string, unknown>,
  pending?: PendingKind,
  offers?: OplayOffers,
): number {
  if (pending === "pendingActivationCost") {
    const selCount = offers?.decision?.activationCost?.sel?.count;
    if (typeof selCount === "number") return selCount;
  }
  if (pending === "pendingKOReplacement") {
    if (value.costKind === "returnDon") return 1;
    if (typeof value.debuffAmount === "number" && value.debuffAmount > 0) {
      return value.debuffAmount;
    }
    if (
      typeof value.trashLifeFromEnd === "number" &&
      value.trashLifeFromEnd > 0
    ) {
      return value.trashLifeFromEnd;
    }
    return 1;
  }
  if (pending === "pendingAttackTax" && typeof value.count === "number") {
    return value.count;
  }
  if (typeof value.amount === "number") {
    return value.upTo === true ? 0 : value.amount;
  }
  if (typeof value.min === "number") return value.min;
  if (typeof value.trashFromHand === "number") return value.trashFromHand;
  return 0;
}

/** The fields a pending names its choices in, as OPlayTCG's server sends them. */
const CANDIDATE_FIELDS = [
  "candidateInstanceIds",
  "legalTargets",
  "handOptions",
  "trashOptions",
  "restOptions",
  "options",
  "candidates",
  "cards",
  "lifeInstanceIds",
  "lookedAtInstanceIds",
] as const;

/**
 * The instance ids a pending decision offers, reading `state.offers.decision`
 * first when the server published the exact candidate pool and falling back to
 * the pending's own fields.
 */
export function pendingCandidates(
  view: OplayView,
  pending: Record<string, unknown>,
  kind?: PendingKind,
  offers?: OplayOffers,
): string[] {
  const onTable = (value: unknown): string[] =>
    (Array.isArray(value) ? value : [value]).filter(
      (entry): entry is string =>
        typeof entry === "string" && entry in view.instances,
    );
  const seatKey =
    typeof pending.handOwner === "number"
      ? (String(pending.handOwner) as "0" | "1")
      : typeof pending.player === "number"
        ? (String(pending.player) as "0" | "1")
        : undefined;
  const own = seatKey ? view.players[seatKey] : undefined;

  if (kind === "pendingEffectPlayRoom" && own) return own.characters;
  if (kind === "pendingDiscard" && own) return own.hand;
  if (kind === "pendingAttackTax" && own) return own.hand;
  if (kind === "pendingActivationCost") {
    const offeredPool = offers?.decision?.activationCost?.pool;
    if (Array.isArray(offeredPool)) return onTable(offeredPool);
    const fromHand =
      typeof pending.trashFromHand === "number" ? pending.trashFromHand : 0;
    return fromHand > 0 && own
      ? own.hand.filter((id) => id !== pending.sourceInstanceId)
      : [];
  }
  if (kind === "pendingEffect") {
    const offered = offers?.decision?.effect?.offered;
    if (Array.isArray(offered)) return onTable(offered);
  }
  if (kind === "pendingHandToLife") {
    const eligible = offers?.decision?.handToLife?.eligible;
    if (Array.isArray(eligible)) return onTable(eligible);
    if (own) {
      return [...own.hand, ...(pending.fromTrashToo ? own.trash : [])];
    }
  }
  if (kind === "pendingKOReplacement") {
    if (pending.costKind === "returnDon" && own) {
      const hosts = [own.leaderInstanceId, ...own.characters].filter(
        (id) => (view.instances[id]?.attachedDon.length ?? 0) > 0,
      );
      return [...own.costArea, ...hosts];
    }
    if (Array.isArray(pending.handOptions)) return onTable(pending.handOptions);
    if (Array.isArray(pending.trashOptions)) {
      return onTable(pending.trashOptions);
    }
  }
  if (
    (kind === "pendingSelfReturnDon" ||
      kind === "pendingOpponentReturnDon" ||
      kind === "pendingOpponentDonChoice") &&
    own
  ) {
    const hosts = [own.leaderInstanceId, ...own.characters].filter(
      (id) => (view.instances[id]?.attachedDon.length ?? 0) > 0,
    );
    const freeDon =
      kind === "pendingOpponentDonChoice"
        ? own.costArea.filter(
            (id) => view.instances[id]?.orientation !== "rested",
          )
        : own.costArea;
    return [...freeDon, ...hosts];
  }

  for (const fieldName of CANDIDATE_FIELDS) {
    if (Array.isArray(pending[fieldName])) return onTable(pending[fieldName]);
  }
  const ids = new Set<string>();
  for (const [key, value] of Object.entries(pending)) {
    if (/^(chosen|selected|picked)|source|granter/i.test(key)) continue;
    for (const id of onTable(value)) ids.add(id);
  }
  return [...ids];
}

/** The pending's source card, when it names one. */
function pendingSource(
  view: OplayView,
  pending: Record<string, unknown>,
): string | undefined {
  for (const key of [
    "sourceInstanceId",
    "effectSourceInstanceId",
    "instanceId",
  ]) {
    const id = pending[key];
    if (typeof id === "string" && view.instances[id]) return id;
  }
  return undefined;
}

function activeBattle(state: OplayState): SimBattle | undefined {
  const battle = state.view.battle;
  if (!battle) return undefined;
  const counterPower = defenderCounterPower(
    state.view,
    battle.targetInstanceId,
  );
  return {
    attacker: battle.attackerInstanceId,
    target: battle.targetInstanceId,
    attackPower: state.offers?.facts?.[battle.attackerInstanceId]?.p ?? 0,
    ...(counterPower > 0 ? { counterPower } : {}),
  };
}

function promptForPending(
  kind: PendingKind,
  value: Record<string, unknown>,
  offers?: OplayOffers,
): {
  prompt: SimEffectPrompt;
  remaining: number;
  min: number;
  optional: boolean;
} {
  const needed = requiredCount(value, kind, offers);
  switch (kind) {
    case "pendingActivationCost": {
      const count =
        offers?.decision?.activationCost?.sel?.count ??
        (typeof value.trashFromHand === "number" ? value.trashFromHand : 0);
      if (
        typeof value.donReturnMin === "number" &&
        typeof value.donReturnMax === "number"
      ) {
        return {
          prompt: "don-count",
          remaining: value.donReturnMax,
          min: value.donReturnMin,
          optional: true,
        };
      }
      return {
        prompt: "cost",
        remaining: Math.max(count, 1),
        min: count,
        optional: true,
      };
    }
    case "pendingDiscard":
      return {
        prompt: "discard",
        remaining:
          typeof value.amount === "number" ? Math.max(1, value.amount) : 1,
        min: needed,
        optional: value.upTo === true,
      };
    case "pendingAttackTax": {
      const count = typeof value.count === "number" ? value.count : 1;
      return {
        prompt: "discard",
        remaining: count,
        min: count,
        optional: false,
      };
    }
    case "pendingDeckLook": {
      const max = typeof value.toHand === "number" ? value.toHand : 1;
      const canDecline = offers?.decision?.listPick?.canDecline !== false;
      return {
        prompt: "search",
        remaining: max,
        min: canDecline ? 0 : Math.min(1, max),
        optional: canDecline,
      };
    }
    case "pendingDeckSearch":
    case "pendingTrashEventActivate": {
      const max = typeof value.max === "number" ? value.max : 1;
      const canDecline = offers?.decision?.listPick?.canDecline !== false;
      return {
        prompt:
          kind === "pendingDeckSearch" && value.toHand === false
            ? "play"
            : "search",
        remaining: max,
        min: canDecline ? 0 : Math.min(1, max),
        optional: canDecline,
      };
    }
    case "pendingHandPlay":
    case "pendingOpponentPlay":
    case "pendingStartGameStage": {
      const max = typeof value.max === "number" ? value.max : 1;
      return {
        prompt: "play",
        remaining: max,
        min: 0,
        optional: true,
      };
    }
    case "pendingEffectPlayRoom":
      return {
        prompt: "play-room",
        remaining: 1,
        min: 1,
        optional: false,
      };
    case "pendingModalChoice":
      return { prompt: "mode", remaining: 1, min: 1, optional: false };
    case "pendingCostGuess":
      return { prompt: "cost-guess", remaining: 1, min: 1, optional: false };
    case "pendingSelfReturnDon":
    case "pendingOpponentReturnDon":
      return { prompt: "don-return", remaining: 1, min: 1, optional: false };
    case "pendingOpponentDonChoice":
      return { prompt: "don-return", remaining: 1, min: 0, optional: true };
    case "pendingDonChoice":
    case "pendingDeckToLife":
    case "pendingTrashLife":
    case "pendingOpponentLifeToHand": {
      const max = typeof value.max === "number" ? value.max : 1;
      return { prompt: "don-count", remaining: max, min: 0, optional: true };
    }
    case "pendingDeckBottomOrder":
    case "pendingLifeReorder":
    case "pendingScry":
      return {
        prompt: "order",
        remaining: Array.isArray(value.cards)
          ? value.cards.length
          : Array.isArray(value.lifeInstanceIds)
            ? value.lifeInstanceIds.length
            : 1,
        min: 0,
        optional: true,
      };
    case "pendingLifePlacement":
    case "pendingLifeEndToHand":
    case "pendingLifeScry":
      return {
        prompt: "position",
        remaining: 1,
        min: value.required === true || value.obligatorio === true ? 1 : 0,
        optional: !(value.required === true || value.obligatorio === true),
      };
    case "pendingKOReplacement":
      return {
        prompt: "replacement",
        remaining: Math.max(1, needed),
        min: Math.max(1, needed),
        optional: true,
      };
    case "pendingRestReplacement":
    case "pendingDamageReplacement":
      return { prompt: "target", remaining: 1, min: 0, optional: true };
    case "pendingMill":
    case "pendingStartOfTurn":
    case "pendingLifeToHand":
    case "pendingRevealLifePlay":
    case "pendingOpponentAddDon":
      return { prompt: "cost", remaining: 0, min: 0, optional: true };
    case "pendingVariableSelect": {
      const list = Array.isArray(value.candidates)
        ? value.candidates.length
        : 1;
      return {
        prompt: "target",
        remaining: Math.max(1, list),
        min: 0,
        optional: true,
      };
    }
    default: {
      const max =
        typeof value.max === "number"
          ? value.max
          : typeof value.amount === "number"
            ? value.amount
            : 1;
      return {
        prompt: "target",
        remaining: Math.max(1, max),
        min: needed,
        optional: needed === 0 || value.upTo === true,
      };
    }
  }
}

function step(state: OplayState, decision: OplayDecision): SimStep | undefined {
  const view = state.view;
  const offers = state.offers;
  switch (decision.kind) {
    case "mulligan":
      return { kind: "mulligan" };
    case "main":
      return { kind: "main" };
    case "block":
    case "counter": {
      const { attackerInstanceId, targetInstanceId } = decision.battle;
      const counterPower = defenderCounterPower(view, targetInstanceId);
      return {
        kind: decision.kind,
        attacker: attackerInstanceId,
        target: targetInstanceId,
        attackPower: offers?.facts?.[attackerInstanceId]?.p ?? 0,
        ...(counterPower > 0 ? { counterPower } : {}),
      };
    }
    case "pending": {
      if (decision.pending === "pendingLifeTrigger") {
        // A Life card with no [Trigger] prints no choice: `fallbackIntent`
        // acknowledges it with `activate: false` without counting a decision.
        if (decision.value.hasTrigger !== true) return undefined;
        const id = decision.value.lifeCardInstanceId;
        const card = typeof id === "string" ? visible(view, id) : undefined;
        const battle = activeBattle(state);
        return {
          kind: "trigger",
          ...(card ? { card } : {}),
          ...(battle ? { battle } : {}),
        };
      }
      if (decision.pending === "pendingOrderChoice") {
        return undefined;
      }
      const source = pendingSource(view, decision.value) ?? "";
      const candidates = pendingCandidates(
        view,
        decision.value,
        decision.pending,
        offers,
      );
      const lookedAt = Array.isArray(decision.value.lookedAtInstanceIds)
        ? (decision.value.lookedAtInstanceIds as unknown[]).filter(
            (id): id is string => typeof id === "string",
          )
        : candidates.filter((id) => view.instances[id]?.zone === "deck");
      const revealed = [...new Set(lookedAt)].flatMap((id) => {
        const card = visible(view, id);
        return card ? [card] : [];
      });
      const sourceCard =
        (typeof decision.value.code === "string" &&
        decision.value.code !== "hidden"
          ? decision.value.code
          : undefined) ?? view.instances[source]?.code;
      const meta = promptForPending(decision.pending, decision.value, offers);
      const battle = activeBattle(state);
      const rawVerbs = offers?.decision?.effect?.verbs;
      let verbs = rawVerbs?.map((v) => ({
        kind: v.k,
        ...(typeof v.n === "number" ? { amount: v.n } : {}),
      }));
      if (!verbs || verbs.length === 0) {
        if (decision.pending === "pendingDamageReplacement") {
          verbs = [{ kind: "damageReplacement" }];
        } else if (decision.pending === "pendingDeckToLife") {
          verbs = [{ kind: "deckToLife" }];
        } else if (decision.pending === "pendingDonChoice") {
          const max =
            typeof decision.value.max === "number" ? decision.value.max : 1;
          verbs = [{ kind: "giveDon", amount: max }];
          const giveTarget = (
            decision.value.give as { targetInstanceId?: unknown } | undefined
          )?.targetInstanceId;
          if (candidates.length === 0 && typeof giveTarget === "string") {
            candidates.push(giveTarget);
          }
        }
      }

      let modes: { text: string; available: boolean }[] | undefined;
      if (decision.pending === "pendingModalChoice") {
        const rawOptions = Array.isArray(decision.value.options)
          ? (decision.value.options as { text?: string; available?: boolean }[])
          : [];
        const offerModes = offers?.decision?.modeChoice?.options ?? [];
        modes = rawOptions.map((opt, idx) => ({
          text:
            offerModes[idx]?.en ??
            offerModes[idx]?.es ??
            opt.text ??
            `mode ${idx}`,
          available: opt.available !== false,
        }));
      }

      const removal: "trash" | "deck" =
        decision.value.removalKind === "deck" ? "deck" : "trash";
      const costKind: "trashFromHand" | "returnDon" | "life" | "trashToDeck" =
        decision.value.costKind === "returnDon"
          ? "returnDon"
          : Array.isArray(decision.value.trashOptions)
            ? "trashToDeck"
            : typeof decision.value.trashLifeFromEnd === "number" &&
                decision.value.trashLifeFromEnd > 0
              ? "life"
              : "trashFromHand";
      const replacement =
        decision.pending === "pendingKOReplacement" &&
        typeof decision.value.instanceId === "string"
          ? {
              target: decision.value.instanceId,
              removal,
              costKind,
              count: Math.max(
                1,
                requiredCount(decision.value, decision.pending, offers),
              ),
            }
          : undefined;

      const playRoomCard =
        decision.pending === "pendingEffectPlayRoom" &&
        typeof decision.value.instanceId === "string"
          ? visible(view, decision.value.instanceId)
          : undefined;
      const playRoomRested =
        decision.pending === "pendingEffectPlayRoom" &&
        decision.value.rested === true;

      return {
        kind: "effect",
        source,
        ...(sourceCard && sourceCard !== "hidden" ? { sourceCard } : {}),
        candidates,
        revealed,
        remaining: meta.remaining,
        min: meta.min,
        optional: meta.optional,
        prompt: meta.prompt,
        ...(battle ? { battle } : {}),
        ...(verbs && verbs.length > 0 ? { verbs } : {}),
        ...(modes ? { modes } : {}),
        ...(replacement ? { replacement } : {}),
        ...(playRoomCard ? { playRoomCard } : {}),
        ...(playRoomRested ? { playRoomRested: true } : {}),
      };
    }
    case "turn-order":
    case "resolve-battle":
      return undefined;
  }
}

function legalOffers(
  state: OplayState,
  decision: OplayDecision,
): TableLegalOffers | undefined {
  const offers = state.offers;
  if (!offers) return undefined;
  if (decision.kind === "main" && offers.main) {
    const main = offers.main;
    const playableHand = main.hand
      ? Object.entries(main.hand)
          .filter(([, info]) => !info.veto && !info.inertMain)
          .map(([id]) => id)
      : undefined;
    const replaceTargets = main.replace
      ? Object.fromEntries(
          Object.entries(main.replace).map(([handId, boardMap]) => [
            handId,
            Object.entries(boardMap)
              .filter(([, veto]) => !veto)
              .map(([boardId]) => boardId),
          ]),
        )
      : undefined;
    const attacks = main.attack
      ? Object.fromEntries(
          Object.entries(main.attack).map(([attackerId, entry]) => [
            attackerId,
            entry.targets,
          ]),
        )
      : undefined;
    const activations = main.activate
      ? Object.fromEntries(
          Object.entries(main.activate).map(([cardId, slots]) => [
            cardId,
            slots.map((slot) => ({
              index: slot.idx,
              ...(slot.sel?.count
                ? {
                    costCount: slot.sel.count,
                    ...(slot.pool ? { costCandidates: slot.pool } : {}),
                  }
                : {}),
            })),
          ]),
        )
      : undefined;
    return {
      ...(playableHand ? { playableHand } : {}),
      ...(replaceTargets ? { replaceTargets } : {}),
      ...(attacks ? { attacks } : {}),
      ...(activations ? { activations } : {}),
    };
  }
  if (decision.kind === "block" && offers.battle?.blockers) {
    return { blockers: offers.battle.blockers };
  }
  if (decision.kind === "counter" && offers.battle?.counters) {
    const counters = Object.entries(offers.battle.counters)
      .filter(([, info]) => !info.inert)
      .map(([id]) => id);
    return { counters };
  }
  return undefined;
}

/**
 * The table at `state` as the bridge reads it, when the decision it waits on
 * is `match.seat`'s and is one the bridge can be asked; otherwise undefined.
 */
export function tableSnapshot(
  state: OplayState,
  match: OplayMatch,
): { snapshot: TableSnapshot; decision: OplayDecision } | undefined {
  const decision = openDecision(state.view);
  if (!decision || decision.player !== match.seat) return undefined;
  const kind = step(state, decision);
  if (!kind) return undefined;
  const view = state.view;
  const legal = legalOffers(state, decision);
  const splitCounterPower =
    kind.kind === "block" ||
    kind.kind === "counter" ||
    (kind.kind === "trigger" && Boolean(kind.card) && Boolean(kind.battle)) ||
    (kind.kind === "effect" &&
      Boolean(kind.battle) &&
      view.turnPlayer !== match.seat);
  return {
    decision,
    snapshot: {
      version: SNAPSHOT_VERSION,
      turn: view.turnNumber,
      turnPlayer: playerId(view.turnPlayer),
      seat: playerId(match.seat),
      step: kind,
      first: playerId(view.firstPlayer),
      ...(legal ? { legal } : {}),
      players: {
        p1: side(state, match, 0, splitCounterPower),
        p2: side(state, match, 1, splitCounterPower),
      },
    },
  };
}

/**
 * Which DON!! to return to the DON!! deck: honours the model's chosen pool or
 * host card when given, and otherwise prefers rested cost-area DON!!, then
 * active cost-area DON!!, then DON!! attached to a rested Character, active
 * Character, or Leader.
 */
function donToReturn(
  view: OplayView,
  player: OplaySeat,
  preferredPool?: "active" | "rested" | "attached",
  preferredHost?: string,
  activeOnly = false,
): Record<string, string> {
  const own = view.players[String(player) as "0" | "1"];
  const rested = (id: string): boolean =>
    view.instances[id]?.orientation === "rested";

  if (preferredHost && view.instances[preferredHost]) {
    if (own.costArea.includes(preferredHost)) {
      return { donInstanceId: preferredHost };
    }
    if (view.instances[preferredHost].attachedDon.length > 0) {
      return { hostInstanceId: preferredHost };
    }
  }
  if (preferredPool === "rested" && !activeOnly) {
    const pick = own.costArea.find((id) => rested(id));
    if (pick) return { donInstanceId: pick };
  }
  if (preferredPool === "active" || activeOnly) {
    const pick = own.costArea.find((id) => !rested(id));
    if (pick) return { donInstanceId: pick };
  }
  const freePool = activeOnly
    ? own.costArea.filter((id) => !rested(id))
    : [...own.costArea].sort((a, b) => Number(rested(b)) - Number(rested(a)));
  if (freePool[0]) return { donInstanceId: freePool[0] };

  const hosts = [...own.characters]
    .sort((a, b) => Number(rested(b)) - Number(rested(a)))
    .concat(own.leaderInstanceId)
    .filter((id) => (view.instances[id]?.attachedDon.length ?? 0) > 0);
  return hosts[0] ? { hostInstanceId: hosts[0] } : {};
}

type ChooseMove = Extract<SimMove, { kind: "choose" }>;

/**
 * The intent that answers a pending decision with `cards` chosen, or declines
 * it when `cards` is empty: one entry per pending kind, from the payloads the
 * client sends for each.
 */
function answerPending(
  pending: PendingKind,
  player: OplaySeat,
  chosen: string[],
  view: OplayView,
  value: Record<string, unknown>,
  decline: boolean,
  facts: Facts = {},
  offers?: OplayOffers,
  choice?: ChooseMove,
): OplayIntent {
  const forced = pending === "pendingDiscard" || pending === "pendingAttackTax";
  const needed = decline && !forced ? 0 : requiredCount(value, pending, offers);
  const candidates = pendingCandidates(view, value, pending, offers);
  const cards =
    chosen.length >= needed
      ? chosen
      : [
          ...chosen,
          ...candidates
            .filter((id) => !chosen.includes(id))
            .sort((a, b) => (facts[a]?.c ?? 0) - (facts[b]?.c ?? 0))
            .slice(0, needed - chosen.length),
        ];
  const insufficient = needed > 0 && cards.length < needed;
  const take = !insufficient && cards.length > 0 && (!decline || forced);
  const intent = (type: string, fields: Record<string, unknown> = {}) => ({
    type,
    player,
    ...fields,
  });

  switch (pending) {
    case "pendingEffect":
      return intent("chooseTargets", { targetInstanceIds: take ? cards : [] });
    case "pendingOrderChoice": {
      const options = Array.isArray(value.optionIds)
        ? (value.optionIds as number[])
        : [];
      return intent("chooseEffectOrder", { effectId: options[0] });
    }
    case "pendingLifeTrigger":
      return intent("resolveLifeTrigger", {
        activate: !decline && value.hasTrigger === true,
      });
    case "pendingDeckLook":
      return intent("resolveDeckLook", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingDeckSearch":
      return intent("resolveDeckSearch", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingHandPlay":
      return intent("resolveHandPlay", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingVariableSelect":
      return intent("resolveVariableSelect", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingTrashEventActivate":
      return intent("resolveTrashEventActivate", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingHandToLife":
      return intent("resolveHandToLife", {
        chosenInstanceIds: take ? cards : [],
      });
    case "pendingDiscard":
      return intent("resolveDiscard", {
        cardInstanceIds: decline && value.upTo === true ? [] : cards,
      });
    case "pendingAttackTax":
      return intent("resolveAttackTax", { cardInstanceIds: cards });
    case "pendingOpponentTrashToDeck":
      return intent("resolveOpponentTrashToDeck", {
        cardInstanceIds: take ? cards : [],
      });
    case "pendingScry":
      return intent("resolveScry", {
        toBottomInstanceIds:
          choice?.position === "bottom" && cards.length > 0 ? cards : [],
        ...(choice?.position !== "bottom" && cards.length > 0
          ? { topOrder: cards }
          : {}),
      });
    case "pendingModalChoice": {
      const options = Array.isArray(value.options)
        ? (value.options as { available?: boolean }[])
        : [];
      const requested = choice?.modeIndex;
      if (
        typeof requested === "number" &&
        requested >= 0 &&
        requested < options.length &&
        options[requested]?.available !== false
      ) {
        return intent("chooseMode", { optionIndex: requested });
      }
      const open = options.findIndex((option) => option.available !== false);
      return intent("chooseMode", { optionIndex: Math.max(open, 0) });
    }
    case "pendingCostGuess": {
      if (typeof choice?.guess === "number") {
        return intent("chooseCostGuess", { cost: choice.guess });
      }
      return intent("chooseCostGuess", { cost: 4 });
    }
    case "pendingActivationCost": {
      if (decline || insufficient) {
        return intent("resolveActivationCost", { pay: false });
      }
      if (
        typeof value.donReturnMin === "number" &&
        typeof value.donReturnMax === "number"
      ) {
        const donAmount = Math.min(
          Math.max(choice?.count ?? value.donReturnMin, value.donReturnMin),
          value.donReturnMax,
        );
        return intent("resolveActivationCost", { pay: true, donAmount });
      }
      return cards.length > 0
        ? intent("resolveActivationCost", {
            pay: true,
            costCardInstanceIds: cards,
          })
        : intent("resolveActivationCost", { pay: true });
    }
    case "pendingKOReplacement": {
      if (decline || insufficient) {
        return intent("resolveKOReplacement", { use: false });
      }
      if (value.costKind === "returnDon") {
        const picked = donToReturn(view, player, choice?.donPool, chosen[0]);
        const id =
          picked.donInstanceId ??
          (picked.hostInstanceId
            ? view.instances[picked.hostInstanceId]?.attachedDon.at(-1)
            : undefined);
        return id
          ? intent("resolveKOReplacement", {
              use: true,
              lifeCardInstanceIds: [id],
            })
          : intent("resolveKOReplacement", { use: false });
      }
      return take
        ? intent("resolveKOReplacement", {
            use: true,
            lifeCardInstanceIds: cards,
          })
        : intent("resolveKOReplacement", { use: false });
    }
    case "pendingRestReplacement":
      return intent(
        "resolveRestReplacement",
        take ? { chosenInstanceId: cards[0] } : {},
      );
    case "pendingDamageReplacement":
      return intent(
        "resolveDamageReplacement",
        take ? { chosenInstanceId: cards[0] } : {},
      );
    case "pendingOpponentBounce":
      return intent("resolveOpponentBounce", {
        instanceId: cards[0] ?? candidates[0],
      });
    case "pendingOpponentPlay":
      return intent(
        "resolveOpponentPlay",
        take ? { instanceId: cards[0] } : {},
      );
    case "pendingStartGameStage":
      return intent(
        "resolveStartGameStage",
        take ? { instanceId: cards[0] } : {},
      );
    case "pendingConditionalReturn":
      return intent("resolveConditionalReturn", {
        returnInstanceIds: take ? cards : [],
      });
    case "pendingEffectPlayRoom":
      return intent(
        "resolveEffectPlayRoom",
        take || cards[0]
          ? { trashInstanceId: cards[0] ?? candidates[0] }
          : { trashInstanceId: candidates[0] },
      );
    case "pendingDeckBottomOrder": {
      const base = Array.isArray(value.cards)
        ? (value.cards as string[])
        : candidates;
      const ordered =
        cards.length === base.length && base.every((c) => cards.includes(c))
          ? cards
          : base;
      return intent("resolveDeckBottomOrder", { order: ordered });
    }
    case "pendingLifeScry": {
      if (decline) {
        return intent("resolveLifeScry", { pile: "none", placement: "top" });
      }
      const picked = chosen[0];
      const selfId =
        typeof value.selfTopInstanceId === "string"
          ? value.selfTopInstanceId
          : undefined;
      const oppId =
        typeof value.oppTopInstanceId === "string"
          ? value.oppTopInstanceId
          : undefined;
      const pile =
        picked && picked === oppId
          ? "opponent"
          : picked && picked === selfId
            ? "self"
            : selfId && !oppId
              ? "self"
              : oppId && !selfId
                ? "opponent"
                : choice?.position === "bottom" && selfId
                  ? "self"
                  : "none";
      const placement =
        pile === "none" ? "top" : (choice?.position ?? "bottom");
      return intent("resolveLifeScry", { pile, placement });
    }
    case "pendingLifeReorder": {
      const life = Array.isArray(value.lifeInstanceIds)
        ? (value.lifeInstanceIds as string[])
        : [];
      const ordered =
        cards.length === life.length && life.every((c) => cards.includes(c))
          ? cards
          : life;
      const toTop = typeof value.toDeckTop === "number" ? value.toDeckTop : 0;
      return intent("resolveLifeReorder", {
        deckTop: ordered.slice(0, toTop),
        lifeOrder: ordered.slice(toTop),
      });
    }
    case "pendingLifePlacement":
      return intent("resolveLifePlacement", {
        placement: choice?.position ?? "top",
      });
    case "pendingLifeEndToHand": {
      const required = value.required === true || value.obligatorio === true;
      return intent("resolveLifeEndToHand", {
        choice:
          decline && !required
            ? "none"
            : (choice?.position ?? (required ? "top" : "none")),
      });
    }
    case "pendingStartOfTurn":
      return intent("resolveStartOfTurn", { activate: !decline });
    case "pendingDonChoice":
      return intent("resolveDonChoice", {
        amount: decline
          ? 0
          : typeof choice?.count === "number"
            ? choice.count
            : typeof value.max === "number"
              ? value.max
              : 0,
      });
    case "pendingOpponentDonChoice": {
      if (decline) {
        return intent("resolveOpponentDonChoice", { returnDon: false });
      }
      const picked = donToReturn(
        view,
        player,
        choice?.donPool,
        chosen[0],
        true,
      );
      const donId =
        picked.donInstanceId ??
        (picked.hostInstanceId
          ? view.instances[picked.hostInstanceId]?.attachedDon.at(-1)
          : undefined);
      return donId
        ? intent("resolveOpponentDonChoice", {
            returnDon: true,
            donInstanceId: donId,
          })
        : intent("resolveOpponentDonChoice", { returnDon: false });
    }
    case "pendingMill":
      return intent("resolveMill", { accept: !decline });
    case "pendingLifeToHand":
      return intent("resolveLifeToHand", { accept: !decline });
    case "pendingRevealLifePlay":
      return intent("resolveRevealLifePlay", { accept: !decline });
    case "pendingOpponentAddDon":
      return intent("resolveOpponentAddDon", { accept: !decline });
    case "pendingOpponentReturnDon":
      return intent(
        "resolveOpponentReturnDon",
        donToReturn(view, player, choice?.donPool, chosen[0]),
      );
    case "pendingSelfReturnDon":
      return intent(
        "resolveSelfReturnDon",
        donToReturn(view, player, choice?.donPool, chosen[0]),
      );
    case "pendingDeckToLife":
      return intent("resolveDeckToLife", {
        count: decline
          ? 0
          : typeof choice?.count === "number"
            ? choice.count
            : typeof value.max === "number"
              ? value.max
              : 0,
      });
    case "pendingOpponentLifeToHand":
      return intent("resolveOpponentLifeToHand", {
        count: decline
          ? 0
          : typeof choice?.count === "number"
            ? choice.count
            : typeof value.max === "number"
              ? value.max
              : 1,
      });
    case "pendingTrashLife":
      return intent("resolveTrashLife", {
        count: decline
          ? 0
          : typeof choice?.count === "number"
            ? choice.count
            : typeof value.max === "number"
              ? value.max
              : 1,
      });
  }
}

/**
 * The intent that performs `move` at `state`, or undefined for a move with
 * nothing to send (`defer`).
 */
export function oplayIntent(
  move: SimMove,
  state: OplayState,
  match: OplayMatch,
  decision: OplayDecision,
): OplayIntent | undefined {
  const view = state.view;
  const player = match.seat;
  const typeOf = (id: string): OplayCard["type"] | undefined => {
    const code = view.instances[id]?.code;
    return code ? match.cards.get(code)?.type : undefined;
  };
  switch (move.kind) {
    case "keep":
    case "mulligan":
      return { type: "mulligan", player, keep: move.kind === "keep" };
    case "play": {
      const type = typeOf(move.card);
      if (type === "EVENT" || type === "STAGE") {
        return {
          type: type === "EVENT" ? "playEvent" : "playStage",
          player,
          cardInstanceId: move.card,
        };
      }
      const board = view.players[String(player) as "0" | "1"].characters;
      const facts = state.offers?.facts ?? {};
      const replaceMap = state.offers?.main?.replace?.[move.card];
      const allowedReplace = replaceMap
        ? board.filter((id) => !replaceMap[id])
        : board;
      const replaced =
        board.length >= 5
          ? (move.replace ??
            [...allowedReplace].sort(
              (a, b) =>
                (facts[a]?.p ?? 0) - (facts[b]?.p ?? 0) ||
                (facts[a]?.c ?? 0) - (facts[b]?.c ?? 0),
            )[0])
          : undefined;
      return {
        type: "playCharacter",
        player,
        cardInstanceId: move.card,
        ...(replaced ? { replaceInstanceId: replaced } : {}),
      };
    }
    case "attach-don": {
      const own = view.players[String(player) as "0" | "1"];
      const don = own.costArea.find(
        (id) => view.instances[id]?.orientation !== "rested",
      );
      if (!don) return undefined;
      return {
        type: "giveDon",
        player,
        donInstanceId: don,
        targetInstanceId: move.target,
      };
    }
    case "activate": {
      if (view.instances[move.card]?.zone === "hand") {
        return { type: "playEvent", player, cardInstanceId: move.card };
      }
      const offerSlot = state.offers?.main?.activate?.[move.card]?.[0];
      const abilityIndex = move.abilityIndex ?? offerSlot?.idx ?? 0;
      return {
        type: "activateAbility",
        player,
        instanceId: move.card,
        abilityIndex,
        ...(move.costCards && move.costCards.length > 0
          ? { costCardInstanceIds: move.costCards }
          : {}),
      };
    }
    case "attack":
      return {
        type: "declareAttack",
        player,
        attackerInstanceId: move.attacker,
        targetInstanceId: move.target,
      };
    case "block":
      return {
        type: "declareBlocker",
        player,
        blockerInstanceId: move.blocker,
      };
    case "no-block":
      return { type: "declareBlocker", player, blockerInstanceId: null };
    case "counter":
      return { type: "playCounter", player, cardInstanceId: move.card };
    case "no-counter":
      return { type: "declareCounter", player, done: true };
    case "end-turn":
      return { type: "endTurn", player };
    case "trigger":
    case "choose": {
      if (decision.kind !== "pending") return undefined;
      const cards = move.kind === "choose" ? move.cards : [];
      const decline =
        move.kind === "trigger" ? !move.activate : move.decline === true;
      return answerPending(
        decision.pending,
        player,
        cards,
        view,
        decision.value,
        decline,
        state.offers?.facts,
        state.offers,
        move.kind === "choose" ? move : undefined,
      );
    }
    case "defer":
      return undefined;
  }
}

/**
 * The answer to give when the bridge has none: the end of the turn in the
 * main phase, no block and no Counter in a battle, and the decline of a
 * pending. It keeps a game moving past a decision the engine cannot be asked,
 * and is never better than the engine's own answer.
 */
export function fallbackIntent(
  decision: OplayDecision,
  view: OplayView,
  facts?: Facts,
  offers?: OplayOffers,
  goFirst = true,
): OplayIntent {
  const player = decision.player;
  switch (decision.kind) {
    case "turn-order":
      return { type: "chooseTurnOrder", player, goFirst };
    case "mulligan":
      return { type: "mulligan", player, keep: true };
    case "main":
      return { type: "endTurn", player };
    case "resolve-battle":
      return { type: "resolveBattle", player };
    case "block":
      return { type: "declareBlocker", player, blockerInstanceId: null };
    case "counter":
      return { type: "declareCounter", player, done: true };
    case "pending":
      return answerPending(
        decision.pending,
        player,
        [],
        view,
        decision.value,
        true,
        facts,
        offers,
      );
  }
}
