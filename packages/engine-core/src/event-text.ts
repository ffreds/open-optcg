import { requireKnownCard } from "@one-piece-sim/cards";
import type {
  GrantableKeyword,
  PlayerId,
  PublicEvent,
  TimeLimitProcedure,
} from "@one-piece-sim/protocol";

export function formatCompactStat(value: number): string {
  return Math.abs(value) >= 1000 ? `${value / 1000}k` : String(value);
}

const TIME_LIMIT_PROCEDURE_TEXT: Record<TimeLimitProcedure, string> = {
  life: "more Life cards",
  deck: "more cards left in the deck",
  characters: "more Characters",
  "life-drawn": "the last card drawn from Life",
  "final-turn": "a tie on every count, against the player whose turn ended it",
};

export function gameEndText(
  reason: string,
  procedure?: TimeLimitProcedure | null,
): string {
  if (reason === "time") {
    return procedure
      ? `on time, by ${TIME_LIMIT_PROCEDURE_TEXT[procedure]}`
      : "on time";
  }
  return `by ${reason.replace("-", " ")}`;
}

export function seat(playerId: PlayerId, viewer: PlayerId | undefined): string {
  if (!viewer) return playerId.toUpperCase();
  return playerId === viewer ? "You" : "Opponent";
}

export function seatOwns(
  playerId: PlayerId,
  viewer: PlayerId | undefined,
): string {
  if (!viewer) return `${playerId.toUpperCase()}'s`;
  return playerId === viewer ? "your" : "the opponent's";
}

export function cardLabel(cardNumber: string | null): string {
  if (!cardNumber) return "a card";
  try {
    return requireKnownCard(cardNumber).name;
  } catch {
    return cardNumber;
  }
}

export function sourceSuffix(sourceCardNumber: string | undefined): string {
  return sourceCardNumber
    ? ` (via ${cardLabel(sourceCardNumber)} [${sourceCardNumber}])`
    : "";
}

export type CardInstanceNames = ReadonlyMap<string, string>;

export function collectCardInstances(
  events: readonly PublicEvent[],
  seed: readonly (readonly [string, string])[] = [],
): Map<string, string> {
  const names = new Map<string, string>(
    seed.map(([id, number]) => [id, number]),
  );
  for (const event of events) {
    if ("cardInstanceId" in event && event.cardInstanceId && event.cardNumber) {
      names.set(event.cardInstanceId, event.cardNumber);
    }
    if ("targetCardNumber" in event) {
      names.set(event.targetInstanceId, event.targetCardNumber);
    }
    if (
      (event.type === "power-changed" || event.type === "base-power-set") &&
      event.sourceInstanceId &&
      event.sourceCardNumber
    ) {
      names.set(event.sourceInstanceId, event.sourceCardNumber);
    }
  }
  return names;
}

function instanceOwner(instanceId: string): PlayerId | undefined {
  return instanceId.startsWith("p1-")
    ? "p1"
    : instanceId.startsWith("p2-")
      ? "p2"
      : undefined;
}

function instanceLabel(
  instanceId: string,
  names: CardInstanceNames | undefined,
  viewer: PlayerId | undefined,
): string | undefined {
  const owner = instanceOwner(instanceId);
  const isLeader = instanceId.endsWith("-leader");
  const cardNumber = names?.get(instanceId);
  if (!cardNumber) {
    if (!isLeader || !owner) return undefined;
    return `${seatOwns(owner, viewer)} Leader`;
  }
  const name = `${cardLabel(cardNumber)}${isLeader ? " (Leader)" : ""}`;
  return owner ? `${seatOwns(owner, viewer)} ${name}` : name;
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function signedPower(amount: number): string {
  return `${amount > 0 ? "+" : "\u2212"}${formatCompactStat(Math.abs(amount))}`;
}

const ZONE_LABELS: Record<string, string> = {
  deck: "deck",
  hand: "hand",
  life: "Life",
  board: "the field",
  trash: "trash",
  stage: "stage",
  leader: "Leader",
  revealed: "the revealed cards",
};

function cardMovedText(
  event: Extract<PublicEvent, { type: "card-moved" }>,
  viewer: PlayerId | undefined,
): string {
  const owns = seatOwns(event.playerId, viewer);
  const zone = (name: string) => ZONE_LABELS[name] ?? name;
  const card = cardLabel(event.cardNumber);
  const source = sourceSuffix(event.sourceCardNumber);
  const body =
    event.to === "life"
      ? `${card} went from ${zone(event.from)} to the ${event.position ?? "top"} of ${owns} Life${event.faceUp ? " face-up" : ""}`
      : event.from === "life"
        ? `${card} went from the ${event.position ?? "top"} of ${owns} Life to ${owns} ${zone(event.to)}`
        : event.to === "deck" && event.position === "bottom"
          ? `${card} went from ${zone(event.from)} to the bottom of ${owns} ${zone(event.to)}`
          : `${card} went from ${zone(event.from)} to ${owns} ${zone(event.to)}`;
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}${source}.`;
}

export const GRANTED_KEYWORD_CONSEQUENCE: Record<GrantableKeyword, string> = {
  Rush: "it can attack on the turn it was played",
  "Rush: Character": "it can attack Characters on the turn it was played",
  Blocker: "it can be rested to become the target of an attack",
  Unblockable: "its attacks cannot be blocked",
  "Double Attack": "its successful attacks deal 2 damage",
  Banish:
    "the Life card its damage takes is trashed instead of going to the hand, and its Trigger never opens",
};

export function restrictionClause(
  event: Extract<PublicEvent, { type: "player-restricted" }>,
  subject: string,
  possessive: string,
): string {
  switch (event.restriction) {
    case "cannot-play-characters":
      return `${subject} cannot play Characters${
        event.minBaseCost === undefined
          ? ""
          : ` with a cost of ${event.minBaseCost} or more`
      }`;
    case "cannot-play-from-hand":
      return `${subject} cannot play cards from hand`;
    case "cannot-draw-by-effect":
      return `${subject} cannot draw cards with effects`;
    case "cannot-activate-don-by-character":
      return `${subject} cannot set DON!! active with a Character's effect`;
    case "on-play-negated":
      return `${capitalize(possessive)} [On Play] effects are negated`;
    case "leader-cannot-attack-characters":
      return `${capitalize(possessive)} Leader cannot attack Characters${
        event.maxBaseCost === undefined
          ? ""
          : ` with a base cost of ${event.maxBaseCost} or less`
      }`;
    case "cannot-attack-leaders":
      return `${subject} cannot attack Leaders`;
    case "cannot-life-to-hand":
      return `${subject} cannot add Life cards to hand with their own effects`;
  }
}

export function eventText(
  event: PublicEvent,
  viewer?: PlayerId,
  names?: CardInstanceNames,
): string {
  const who = (playerId: PlayerId) => seat(playerId, viewer);
  const owns = (playerId: PlayerId) => seatOwns(playerId, viewer);
  const named = (instanceId: string | undefined) =>
    instanceId ? instanceLabel(instanceId, names, viewer) : undefined;
  switch (event.type) {
    case "game-created":
      return `Game created. ${who(event.activePlayer)} ${viewer ? "go" : "goes"} first.`;
    case "mulligan-decided":
      return `${who(event.playerId)} chose to ${event.decision}.`;
    case "setup-complete":
      return "Setup complete.";
    case "card-played":
      return `${who(event.playerId)} played ${cardLabel(event.cardNumber)} [${event.cardNumber}].`;
    case "stage-played":
      return `${who(event.playerId)} played stage ${cardLabel(event.cardNumber)} [${event.cardNumber}].`;
    case "attack-declared": {
      const attacker = named(event.attackerInstanceId);
      const target = named(event.targetInstanceId);
      return `${who(event.playerId)} attacked${target ? ` ${target}` : ""}${attacker ? ` with ${attacker}` : ""} for ${formatCompactStat(event.power)}.`;
    }
    case "attack-blocked": {
      const blocker = named(event.blockerInstanceId);
      return `${who(event.playerId)} blocked the attack${blocker ? ` with ${blocker}` : ""}.`;
    }
    case "attack-redirected": {
      const target = named(event.targetInstanceId);
      return `${who(event.playerId)} changed the attack target${target ? ` to ${target}` : ""} with ${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}].`;
    }
    case "battle-resolved": {
      const target = named(event.targetInstanceId);
      const on = target ? ` on ${target}` : "";
      return event.outcome === "defended"
        ? `Attack${on} stopped (${formatCompactStat(event.attackPower)} vs ${formatCompactStat(event.defensePower)}).`
        : event.outcome === "character-ko"
          ? `Attack K.O.'d ${target ?? "a Character"}.`
          : event.outcome === "game-win"
            ? `Attack${on} dealt the final hit.`
            : `Attack${on} dealt 1 damage.`;
    }
    case "counter-used":
      return `${who(event.playerId)} countered with ${cardLabel(event.cardNumber)} (${signedPower(event.power)} defense).`;
    case "event-activated":
      return `${who(event.playerId)} activated ${cardLabel(event.cardNumber)} [${event.cardNumber}].`;
    case "ability-triggered":
      return event.noEffect
        ? `${capitalize(`${owns(event.playerId)} ${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}]`)} fired on its own but had nothing to do; it is spent for this turn.`
        : `${capitalize(`${owns(event.playerId)} ${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}]`)} fired on its own.`;
    case "ability-activated":
      return `${who(event.playerId)} activated ${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}].`;
    case "damage-taken":
      return `${who(event.playerId)} took damage (${event.lifeRemaining} Life).`;
    case "cards-drawn":
      return `${who(event.playerId)} drew ${event.count} card${event.count === 1 ? "" : "s"}${sourceSuffix(event.sourceCardNumber)}.`;
    case "turn-ended":
      return `${who(event.playerId)} ended the turn.`;
    case "extra-turn-granted":
      return `${who(event.playerId)} will take an extra turn after this one${sourceSuffix(event.sourceCardNumber)}.`;
    case "time-called":
      return `Time was called on turn ${event.turn}: the game is decided at the end of turn ${event.finalTurn}.`;
    case "game-ended":
      return `${who(event.winner)} won ${gameEndText(event.reason, event.procedure)}.`;
    case "don-attached": {
      const target = named(event.targetInstanceId);
      return `${who(event.playerId)} attached ${event.count} DON!!${target ? ` to ${target}` : ""}.`;
    }
    case "don-activated":
      return `${who(event.playerId)} set ${event.count} DON!! as active${sourceSuffix(event.sourceCardNumber)}.`;
    case "player-restricted":
      return `${restrictionClause(event, who(event.playerId), owns(event.playerId))} through turn ${event.untilTurn}${sourceSuffix(event.sourceCardNumber)}.`;
    case "don-added":
      return `${who(event.playerId)} added ${event.count} ${event.rested ? "rested" : "active"} DON!!${sourceSuffix(event.sourceCardNumber)}.`;
    case "don-returned":
      return `${who(event.playerId)} returned ${event.count} DON!! to ${owns(event.playerId)} DON!! deck${sourceSuffix(event.sourceCardNumber)}.`;
    case "character-ko":
      return `${capitalize(`${owns(event.playerId)} ${cardLabel(event.cardNumber)}`)} was K.O.'d${sourceSuffix(event.sourceCardNumber)}.`;
    case "character-trashed":
      return `${who(event.playerId)} trashed ${cardLabel(event.cardNumber)} to make room.`;
    case "character-rested":
      return `${capitalize(`${owns(event.playerId)} ${cardLabel(event.cardNumber)}`)} was rested${sourceSuffix(event.sourceCardNumber)}.`;
    case "power-changed": {
      const target = named(event.targetInstanceId);
      if (!target)
        return `Power changed by ${formatCompactStat(event.amount)}.`;
      const source = event.sourceCardNumber
        ? `${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}]`
        : "A card effect";
      return `${source} gave ${target} ${signedPower(event.amount)} power through turn ${event.expiresAtTurn}.`;
    }
    case "base-power-set": {
      const target = named(event.targetInstanceId);
      const source = event.sourceCardNumber
        ? `${cardLabel(event.sourceCardNumber)} [${event.sourceCardNumber}]`
        : "A card effect";
      if (event.outrankedBy !== undefined)
        return `${source} set ${target ?? "a card"}'s base power to ${formatCompactStat(event.basePower)} through turn ${event.expiresAtTurn}, but it stays ${formatCompactStat(event.outrankedBy)}: the higher base-power effect applies.`;
      return `${source} made ${target ?? "a card"}'s base power ${formatCompactStat(event.basePower)} through turn ${event.expiresAtTurn}.`;
    }
    case "attack-prevented":
      return `${cardLabel(event.sourceCardNumber)} prevented ${cardLabel(event.targetCardNumber)} from attacking through turn ${event.expiresAtTurn}.`;
    case "rest-prevented":
      return `${cardLabel(event.sourceCardNumber)} barred ${cardLabel(event.targetCardNumber)} from being rested through turn ${event.expiresAtTurn} — it can neither attack nor use [Blocker], both of which cost a rest.`;
    case "refresh-prevented":
      return `${cardLabel(event.sourceCardNumber)} kept ${cardLabel(event.targetCardNumber)} rested through turn ${event.expiresAtTurn} — it will not become active in the Refresh Phase.`;
    case "keyword-granted":
      return `${cardLabel(event.sourceCardNumber)} gave ${cardLabel(event.targetCardNumber)} [${event.keyword}] through turn ${event.expiresAtTurn} — ${GRANTED_KEYWORD_CONSEQUENCE[event.keyword]}.`;
    case "attack-active-granted":
      return `${cardLabel(event.sourceCardNumber)} let ${cardLabel(event.targetCardNumber)} attack active Characters through turn ${event.expiresAtTurn} — not only rested ones.`;
    case "effect-negated":
      return `${cardLabel(event.sourceCardNumber)} negated ${cardLabel(event.targetCardNumber)}'s effects through turn ${event.expiresAtTurn}.`;
    case "card-moved":
      return cardMovedText(event, viewer);
    case "life-flipped":
      return `${who(event.playerId)} turned the ${event.position} card of ${owns(event.playerId)} Life ${event.faceUp ? "face-up" : "face-down"}${event.cardNumber ? ` — ${cardLabel(event.cardNumber)}` : ""}${sourceSuffix(event.sourceCardNumber)}.`;
    case "card-revealed":
      return `${who(event.playerId)} revealed ${cardLabel(event.cardNumber)} [${event.cardNumber}]${event.sourceCardNumber === event.cardNumber ? "" : sourceSuffix(event.sourceCardNumber)}.`;
    case "characters-refreshed": {
      const refreshed = event.cardInstanceIds
        .map((instanceId) => names?.get(instanceId))
        .filter((cardNumber): cardNumber is string => cardNumber !== undefined)
        .map((cardNumber) => cardLabel(cardNumber));
      return `${who(event.playerId)} refreshed ${event.cardInstanceIds.length} character(s)${refreshed.length === event.cardInstanceIds.length && refreshed.length > 0 ? ` (${refreshed.join(", ")})` : ""}.`;
    }
  }
}
