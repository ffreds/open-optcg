/** Runs the judge over whole games: a saved match, or a fresh one. */
import {
  GameService,
  describeStampMismatch,
  type GameState,
} from "@one-piece-sim/engine-core";
import { resolveMatchDecks } from "@one-piece-sim/decks";
import type { GameObservation, LegalAction } from "@one-piece-sim/protocol";
import { parseExportedMatch } from "../../packages/web/src/diagnostics.js";
import type { MatchConfig } from "../../packages/web/src/controller.js";
import { Judge, type DecisionRecord } from "./judge.js";
import type { CardReference } from "./official-cards.js";

export interface OfficiatedGame {
  judge: Judge;
  actions: string[];
  records: DecisionRecord[];
  finished: boolean;
  /** Set when the engine itself refused a recorded move or threw. */
  stopped?: string;
}

type Choose = (
  observation: GameObservation,
  service: GameService,
) => Promise<LegalAction | undefined> | LegalAction | undefined;

export async function officiate(
  config: MatchConfig,
  reference: CardReference,
  choose: Choose,
  options: { keepRecords?: boolean; cap?: number } = {},
): Promise<OfficiatedGame> {
  const service = new GameService();
  const judge = new Judge(reference);
  let observation = service.create({
    ...resolveMatchDecks(config),
    seed: config.seed,
    ...(config.seedMode ? { seedMode: config.seedMode } : {}),
    startingPlayer: config.startingPlayer,
    ...(config.timeLimit ? { timeLimit: config.timeLimit } : {}),
  });
  const { gameId } = observation;
  let before: GameState = service.save(gameId).state;
  judge.start(before);
  const game: OfficiatedGame = {
    judge,
    actions: [],
    records: [],
    finished: false,
  };
  const cap = options.cap ?? 2000;
  while (observation.phase !== "finished" && game.actions.length < cap) {
    const action = await choose(observation, service);
    if (!action) return game;
    const offered = observation.legalActions;
    try {
      observation = service.act(gameId, observation.revision, action.actionId);
    } catch (error) {
      return { ...game, stopped: String(error) };
    }
    const after = service.save(gameId).state;
    const record: DecisionRecord = {
      before,
      action,
      offered,
      after,
      events: after.events.slice(before.events.length),
    };
    judge.watch(record);
    game.actions.push(action.actionId);
    if (options.keepRecords) game.records.push(record);
    before = after;
  }
  game.finished = observation.phase === "finished";
  return game;
}

/** Judge a match file: "Export match", "Report a problem" or a robot-run file. */
export async function officiateFile(
  contents: string,
  reference: CardReference,
  force = false,
): Promise<OfficiatedGame & { config: MatchConfig }> {
  const match = parseExportedMatch(contents);
  const stale = describeStampMismatch(match.rules);
  if (stale && !force)
    throw new Error(`${stale} Pass --force to judge it anyway.`);
  let next = 0;
  let unknown: string | undefined;
  const game = await officiate(
    match.config,
    reference,
    (observation) => {
      const actionId = match.actions[next];
      if (actionId === undefined) return undefined;
      next += 1;
      const action = observation.legalActions.find(
        (offer) => offer.actionId === actionId,
      );
      if (!action)
        unknown = `decision ${next} (${actionId}) was not a legal move here: ${observation.legalActions.map((offer) => offer.summary).join("; ")}`;
      return action;
    },
    { keepRecords: true },
  );
  return {
    ...game,
    config: match.config,
    ...(unknown ? { stopped: unknown } : {}),
  };
}
