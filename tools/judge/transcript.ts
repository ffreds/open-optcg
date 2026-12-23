/**
 * A judged game written out for reading: the table before each decision, what
 * was chosen, what happened, and the official record of every card involved.
 * It shows both hands and the hidden cards, so it is for reviewing a finished
 * game, never for a player still in one.
 */
import type { GameState } from "@one-piece-sim/engine-core";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { DecisionRecord } from "./judge.js";
import type { CardReference, OfficialCard } from "./official-cards.js";

const SEATS: readonly PlayerId[] = ["p1", "p2"];

export function cardSheet(card: OfficialCard): string {
  const facts = [
    card.category,
    card.colors.join("/"),
    card.cost === null ? undefined : `cost ${card.cost}`,
    card.life === null ? undefined : `life ${card.life}`,
    card.power === null ? undefined : `power ${card.power}`,
    card.counter === null ? undefined : `counter ${card.counter}`,
    card.types.join("/"),
  ].filter(Boolean);
  return [
    `${card.id} ${card.name} (${facts.join(", ")})`,
    ...(card.effect ? [`  ${card.effect.replace(/\n/g, "\n  ")}`] : []),
    ...(card.trigger
      ? [`  [Trigger] ${card.trigger.replace(/^\[Trigger\] ?/, "")}`]
      : []),
  ].join("\n");
}

function table(state: GameState, reference: CardReference): string[] {
  const label = (id: string) => `${reference.get(id).name} ${id}`;
  return SEATS.map((seat) => {
    const player = state.players[seat];
    const board = player.board.map(
      (card) =>
        `${label(card.cardNumber)}${card.rested ? " rested" : ""}${card.playedTurn === state.turn ? " played this turn" : ""}`,
    );
    return [
      `  ${seat} ${label(player.leaderCardNumber)}${player.leaderRested ? " rested" : ""}`,
      `DON!! ${player.activeDon.length} active, ${player.restedDon.length} rested, ${player.leaderAttachedDon.length} on Leader`,
      `Life ${player.life.length}`,
      `hand: ${player.hand.map((card) => label(card.cardNumber)).join(", ") || "none"}`,
      `Stage: ${player.stage ? label(player.stage.cardNumber) : "none"}`,
      `Characters: ${board.join(", ") || "none"}`,
      `trash ${player.trash.length}`,
    ].join(" | ");
  });
}

export function transcript(
  records: readonly DecisionRecord[],
  reference: CardReference,
  from = 0,
  to = records.length - 1,
): string {
  const lines: string[] = [];
  const seen = new Set<string>();
  let turn = -1;
  records.slice(from, to + 1).forEach((record, index) => {
    const { before } = record;
    for (const seat of SEATS) {
      const player = before.players[seat];
      for (const card of [...player.board, ...player.hand])
        seen.add(card.cardNumber);
      seen.add(player.leaderCardNumber);
      if (player.stage) seen.add(player.stage.cardNumber);
    }
    if (before.turn !== turn) {
      turn = before.turn;
      lines.push(`\n== Turn ${turn}, ${before.turnPlayerId}'s turn`);
    }
    lines.push(
      `\n#${from + index} ${before.phase}, ${before.activePlayer} to choose from ${record.offered.length}`,
      ...table(before, reference),
      `  chose: ${record.action.summary}`,
      ...record.events.map((event) => `    ${JSON.stringify(event)}`),
    );
  });
  const sheets = [...seen]
    .sort()
    .map((cardNumber) => cardSheet(reference.get(cardNumber)));
  return [...lines, "\n== Official card records", ...sheets, ""].join("\n");
}
