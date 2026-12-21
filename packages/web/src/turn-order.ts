import { nextInt, seedRng } from "@one-piece-sim/engine-core";
import type { PlayerId } from "@one-piece-sim/protocol";
import {
  turnOrderChoice,
  type TurnOrderChoice,
} from "@one-piece-sim/agents/local";
import { requireSupportedDeck } from "@one-piece-sim/decks";
import type { MatchConfig } from "./controller.js";
import { escapeHtml } from "./card-text.js";
import { hydrateIcons, icon } from "./icons.js";

export type { TurnOrderChoice };

export function turnOrderChooser(seed: string): PlayerId {
  return nextInt(seedRng(`${seed}:turn-order-roll`), 2).value === 0
    ? "p1"
    : "p2";
}

export function startingPlayerFor(
  chooser: PlayerId,
  choice: TurnOrderChoice,
): PlayerId {
  if (choice === "first") return chooser;
  return chooser === "p1" ? "p2" : "p1";
}

function agentChoice(config: MatchConfig, seat: PlayerId): TurnOrderChoice {
  const controller = config[`${seat}Controller`];
  if (controller !== "rules" && controller !== "scorer") return "first";
  const custom = seat === "p1" ? config.p1CustomDeck : config.p2CustomDeck;
  const leader = custom?.leader ?? leaderOf(config[`${seat}Deck`]);
  return leader ? turnOrderChoice(leader) : "first";
}

function leaderOf(deckId: string): string | undefined {
  try {
    return requireSupportedDeck(deckId).leader;
  } catch {
    return undefined;
  }
}

export async function settleTurnOrder(
  config: MatchConfig,
): Promise<MatchConfig> {
  if (config.startingPlayer !== "random") return config;
  const chooser = turnOrderChooser(config.seed);
  const humans = (["p1", "p2"] as const).filter(
    (seat) => config[`${seat}Controller`] === "human",
  );
  let choice = agentChoice(config, chooser);
  if (humans.includes(chooser)) {
    choice = await askTurnOrder(seatName(chooser, humans.length));
  } else if (humans.length > 0) {
    await announceTurnOrder(choice);
  }
  return { ...config, startingPlayer: startingPlayerFor(chooser, choice) };
}

function seatName(seat: PlayerId, people: number): string {
  if (people < 2) return "You";
  return seat === "p1" ? "The left player" : "The right player";
}

function askTurnOrder(chooser: string): Promise<TurnOrderChoice> {
  const verb = chooser === "You" ? "choose" : "chooses";
  return showDialog(
    `${chooser} won the roll`,
    `${chooser} ${verb} whether to go first or second, before the opening hands are seen.`,
    `<button class="primary" type="button" data-turn-order="first">${icon("play", "Go first")}Go first</button>
     <button class="secondary" type="button" data-turn-order="second">${icon("hourglass", "Go second")}Go second</button>`,
  );
}

async function announceTurnOrder(choice: TurnOrderChoice): Promise<void> {
  await showDialog(
    "Your opponent won the roll",
    `They chose to go ${choice}.`,
    `<button class="primary" type="button" data-turn-order="${choice}">${icon("check", "Continue")}Continue</button>`,
  );
}

function showDialog(
  title: string,
  message: string,
  actions: string,
): Promise<TurnOrderChoice> {
  const backdrop = document.createElement("div");
  backdrop.className = "app-dialog-backdrop";
  backdrop.id = "turn-order";
  backdrop.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true" aria-labelledby="turn-order-title">
    <h2 id="turn-order-title">${escapeHtml(title)}</h2>
    <p class="app-dialog-note">${escapeHtml(message)}</p>
    <div class="app-dialog-actions">${actions}</div>
  </div>`;
  document.body.append(backdrop);
  hydrateIcons();
  backdrop
    .querySelector<HTMLElement>("[data-turn-order]")
    ?.focus({ preventScroll: true });
  return new Promise((resolve) => {
    backdrop
      .querySelectorAll<HTMLElement>("[data-turn-order]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          backdrop.remove();
          resolve(button.dataset.turnOrder as TurnOrderChoice);
        });
      });
  });
}
