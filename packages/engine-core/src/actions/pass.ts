import { resolveBattle } from "../battle.js";
import { endTurn } from "../turn.js";
import type { ActionContext } from "./context.js";

export function applyPass({ state, events, db }: ActionContext<"pass">): void {
  if (state.phase === "block") {
    state.phase = "counter";
  } else if (state.phase === "counter") {
    resolveBattle(state, events, db);
  } else {
    endTurn(state, events, db);
  }
}
