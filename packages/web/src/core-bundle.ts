/**
 * The rules engine, the cards, the decks and the agents, built once and
 * shared. The page runs this script first, and every worker is started from
 * this same text followed by its own small script (worker-url.ts), so the
 * engine is shipped in the page one time instead of once per worker.
 *
 * tools/build-web.ts turns each `@one-piece-sim/...` import in the page and
 * the workers into a read of this object; a module added to the list below is
 * the only change a new import needs.
 */
import * as llmBrowser from "@one-piece-sim/agents/llm-browser";
import * as local from "@one-piece-sim/agents/local";
import * as scorer from "@one-piece-sim/agents/scorer";
import * as cards from "@one-piece-sim/cards";
import * as decks from "@one-piece-sim/decks";
import * as engine from "@one-piece-sim/engine-core";
import * as protocol from "@one-piece-sim/protocol";

(globalThis as { __openOptcgCore?: unknown }).__openOptcgCore = {
  "@one-piece-sim/agents/llm-browser": llmBrowser,
  "@one-piece-sim/agents/local": local,
  "@one-piece-sim/agents/scorer": scorer,
  "@one-piece-sim/cards": cards,
  "@one-piece-sim/decks": decks,
  "@one-piece-sim/engine-core": engine,
  "@one-piece-sim/protocol": protocol,
};
