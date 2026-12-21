import { fork } from "node:child_process";
import { availableParallelism } from "node:os";

export interface Shard {
  index: number;
  count: number;
}

export function parseShard(
  value: string | boolean | undefined,
): Shard | undefined {
  if (value === undefined) return undefined;
  const [rawIndex, rawCount] =
    typeof value === "string" ? value.split("/", 2) : [];
  const index = Number(rawIndex);
  const count = Number(rawCount);
  if (
    !Number.isInteger(index) ||
    !Number.isInteger(count) ||
    count < 1 ||
    index < 0 ||
    index >= count
  )
    throw new Error("--shard must be <index>/<count> with index < count");
  return { index, count };
}

export function shardGroups<T>(
  groups: readonly T[],
  shard: Shard | undefined,
): T[] {
  if (!shard) return [...groups];
  return groups.filter((_, index) => index % shard.count === shard.index);
}

export function resolveJobs(
  requested: string | boolean | undefined,
  groups: number,
): number {
  if (isShardWorker()) return 1;
  const parsed =
    requested === undefined || typeof requested !== "string"
      ? availableParallelism()
      : Number(requested);
  if (!Number.isInteger(parsed) || parsed < 1)
    throw new Error("--jobs must be a positive integer");
  return Math.max(1, Math.min(parsed, groups));
}

export function composeShard(
  outer: Shard | undefined,
  index: number,
  count: number,
): Shard {
  if (!outer) return { index, count };
  return {
    index: outer.index + index * outer.count,
    count: outer.count * count,
  };
}

// Explicit env marker required: Vitest also forks workers with process.send, so IPC alone misidentifies test runners.
const SHARD_WORKER_ENV = "OPTCG_SHARD_WORKER";

export function isShardWorker(): boolean {
  return (
    process.env[SHARD_WORKER_ENV] === "1" && typeof process.send === "function"
  );
}

export type ShardMessage<Result> =
  { type: "progress"; completed: number } | { type: "result"; result: Result };

export function reportShardProgress(completed: number): void {
  process.send?.({ type: "progress", completed } satisfies ShardMessage<never>);
}

export function reportShardResult(result: unknown): void {
  process.send?.({ type: "result", result } satisfies ShardMessage<unknown>);
}

export function stripFlags(
  arguments_: readonly string[],
  keys: readonly string[],
): string[] {
  const kept: string[] = [];
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index]!;
    const key = argument.startsWith("--")
      ? argument.slice(2).split("=", 1)[0]
      : undefined;
    if (key === undefined || !keys.includes(key)) {
      kept.push(argument);
      continue;
    }
    if (
      !argument.includes("=") &&
      arguments_[index + 1] &&
      !arguments_[index + 1]!.startsWith("--")
    )
      index += 1;
  }
  return kept;
}

export interface RunShardsOptions {
  arguments: readonly string[];
  jobs: number;
  totalGames: number;
  unit?: string;
  shard?: Shard;
}

export async function runShards<Result>(
  options: RunShardsOptions,
): Promise<Result[]> {
  const completed = new Array<number>(options.jobs).fill(0);
  let lastPercent = -1;
  const unit = options.unit ?? "games";
  const onProgress = (index: number, count: number): void => {
    completed[index] = count;
    const done = completed.reduce((sum, value) => sum + value, 0);
    const percent = Math.floor((done / Math.max(1, options.totalGames)) * 100);
    if (percent === lastPercent) return;
    lastPercent = percent;
    process.stderr.write(
      `\r${done}/${options.totalGames} ${unit} (${percent}%), ${options.jobs} workers`,
    );
  };
  const results = await Promise.all(
    Array.from({ length: options.jobs }, (_, index) =>
      runShardWorker<Result>(
        [
          ...options.arguments,
          `--shard=${shardFlag(composeShard(options.shard, index, options.jobs))}`,
        ],
        (count) => {
          onProgress(index, count);
        },
      ),
    ),
  );
  process.stderr.write("\n");
  return results;
}

function shardFlag(shard: Shard): string {
  return `${String(shard.index)}/${String(shard.count)}`;
}

function runShardWorker<Result>(
  arguments_: readonly string[],
  onProgress: (completed: number) => void,
): Promise<Result> {
  return new Promise((fulfil, reject) => {
    const child = fork(process.argv[1]!, [...arguments_], {
      execArgv: process.execArgv,
      env: { ...process.env, [SHARD_WORKER_ENV]: "1" },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    let result: { value: Result } | undefined;
    child.on("message", (message: ShardMessage<Result>) => {
      if (message.type === "progress") onProgress(message.completed);
      else result = { value: message.result };
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (result) fulfil(result.value);
      else reject(new Error(`Shard exited with code ${code} and no result`));
    });
  });
}
