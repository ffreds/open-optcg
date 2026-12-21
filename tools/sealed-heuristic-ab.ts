import { GameService } from "@one-piece-sim/engine-core";
import {
  acceptsSimulator,
  RegistryRulesAgent,
  type Agent,
  type RegistryAgentOptions,
} from "@one-piece-sim/agents/local";
import {
  autoBuildSealedDeck,
  sealedDeckManifest,
  SEALED_LEADER,
  type SealedPool,
  resolveDeck,
} from "@one-piece-sim/decks";
import { openSeatPool } from "../packages/cli/src/sealed-analysis.js";
import {
  flagString,
  optionalFlagString,
  parseFlags,
  significance,
  zAgainstEven,
} from "./cli-helpers.js";

interface Options {
  modules: string[];
  seeds: number;
  seedPrefix: string;
  maxActions: number;
}

function parse(argv: string[]): Options {
  const flags = parseFlags(argv);
  const modules = (optionalFlagString(flags, "module") ?? "")
    .split(",")
    .filter(Boolean);
  if (modules.length === 0) {
    throw new Error(
      "Pass --module <id[,id]> naming the SEALED-LUFFY module(s) to A/B.",
    );
  }
  return {
    modules,
    seeds: Number(flagString(flags, "seeds", "200")),
    seedPrefix: flagString(flags, "seed-prefix", "sealed-heuristic-ab"),
    maxActions: Number(flagString(flags, "max-actions", "800")),
  };
}

const treatment: RegistryAgentOptions = {};
function control(modules: string[]): RegistryAgentOptions {
  return { disableModules: modules };
}

interface OpenedPool {
  pool: SealedPool;
  packsOpened: number;
}

async function playGame(
  gameSeed: string,
  treatmentPool: OpenedPool,
  controlPool: OpenedPool,
  treatmentSeat: "p1" | "p2",
  options: Options,
): Promise<"treatment" | "control" | null> {
  const treatmentDeck = autoBuildSealedDeck(treatmentPool.pool);
  const controlDeck = autoBuildSealedDeck(controlPool.pool);
  const treatmentManifest = sealedDeckManifest(
    treatmentDeck,
    treatmentPool.pool,
  );
  const controlManifest = sealedDeckManifest(controlDeck, controlPool.pool);

  const service = new GameService();
  let observation = service.create({
    p1: resolveDeck(
      treatmentSeat === "p1" ? treatmentManifest.id : controlManifest.id,
      treatmentSeat === "p1" ? treatmentManifest : controlManifest,
    ),
    p2: resolveDeck(
      treatmentSeat === "p2" ? treatmentManifest.id : controlManifest.id,
      treatmentSeat === "p2" ? treatmentManifest : controlManifest,
    ),
    seed: gameSeed,
    startingPlayer: "random",
  });
  const agents: Record<"p1" | "p2", Agent> = {
    p1: new RegistryRulesAgent(
      SEALED_LEADER,
      treatmentSeat === "p1" ? treatment : control(options.modules),
    ),
    p2: new RegistryRulesAgent(
      SEALED_LEADER,
      treatmentSeat === "p2" ? treatment : control(options.modules),
    ),
  };

  let actions = 0;
  while (observation.phase !== "finished" && actions < options.maxActions) {
    const seat = observation.activePlayer;
    const agent = agents[seat];
    if (acceptsSimulator(agent)) {
      agent.useSimulator(service.simulatorFor(observation.gameId, seat));
    }
    const action = await agent.chooseAction(observation);
    observation = service.act(
      observation.gameId,
      observation.revision,
      action.actionId,
    );
    actions += 1;
  }
  if (observation.phase !== "finished" || observation.winner === null) {
    return null;
  }
  return observation.winner === treatmentSeat ? "treatment" : "control";
}

async function main(): Promise<void> {
  const options = parse(process.argv.slice(2));
  const label = options.modules.join("+");
  let treatmentWins = 0;
  let games = 0;
  let incomplete = 0;
  let failed = 0;

  for (let index = 0; index < options.seeds; index += 1) {
    const seed = `${options.seedPrefix}-${index}`;
    const poolA = openSeatPool(`${seed}:p1`);
    const poolB = openSeatPool(`${seed}:p2`);

    for (const [treatmentPool, controlPool, treatmentSeat] of [
      [poolA, poolB, "p1"],
      [poolB, poolA, "p2"],
    ] as const) {
      let result: "treatment" | "control" | null;
      try {
        result = await playGame(
          `${seed}-${treatmentSeat}`,
          treatmentPool,
          controlPool,
          treatmentSeat,
          options,
        );
      } catch (error) {
        // Skip rare seeds that hit pre-existing MISSING_CARD throws instead of aborting the whole run.
        failed += 1;
        process.stderr.write(
          `  ${seed}-${treatmentSeat}: ${(error as Error).message}\n`,
        );
        continue;
      }
      if (result === null) {
        incomplete += 1;
        continue;
      }
      games += 1;
      if (result === "treatment") treatmentWins += 1;
    }
    if ((index + 1) % 25 === 0 || index + 1 === options.seeds) {
      process.stderr.write(`${index + 1}/${options.seeds} seeds done\n`);
    }
  }

  const z = zAgainstEven(treatmentWins, games);
  console.log(
    `\nSealed A/B: ${label} on, paired pool-swap, ${games} decided games (${incomplete} incomplete, ${failed} threw)`,
  );
  console.table([
    {
      games,
      "with module": treatmentWins,
      "without module": games - treatmentWins,
      winRate: `${((treatmentWins / Math.max(1, games)) * 100).toFixed(1)}%`,
      z: z.toFixed(2),
      sig: significance(z),
    },
  ]);
  console.log(
    "Win rate is the module-enabled seat's. 50.0% is the null; * p<0.05, ** p<0.01.",
  );
}

await main();
