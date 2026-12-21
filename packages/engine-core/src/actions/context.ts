import type { CardDatabase } from "@one-piece-sim/cards";
import type {
  LegalAction,
  PlayerId,
  PublicEvent,
} from "@one-piece-sim/protocol";
import type { GameAction, GameState } from "../model.js";

export interface ActionContext<
  T extends GameAction["type"] = GameAction["type"],
> {
  state: GameState;
  events: PublicEvent[];
  activePlayer: PlayerId;
  action: Extract<GameAction, { type: T }>;
  offered: Extract<LegalAction, { type: T }>;
  db: CardDatabase;
}

export type ActionHandler<T extends GameAction["type"]> = (
  ctx: ActionContext<T>,
) => void;

export type ActionHandlers = {
  [K in GameAction["type"]]: ActionHandler<K>;
};
