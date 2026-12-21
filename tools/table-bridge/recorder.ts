import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PlayerId } from "@one-piece-sim/protocol";
import type { Decider, Decision } from "./decide.js";
import { ShadowGame } from "./shadow.js";
import type { TableSnapshot } from "./snapshot.js";

export interface RecordStatus {
  status: "in-sync" | "diverged";
  actions: number;
  file: string;
  why?: string;
}

interface Recording {
  shadow: ShadowGame;
  name: string;
  sim: string[];
  indexed: boolean;
}

export class Recorder {
  readonly #games = new Map<string, Recording>();
  #count = 0;

  constructor(
    readonly directory: string,
    readonly decider: Decider,
    readonly now: () => Date = () => new Date(),
    readonly blind?: PlayerId,
  ) {}

  async decide(
    asked: TableSnapshot,
  ): Promise<Decision & { record: RecordStatus }> {
    const snapshot = this.blind ? { ...asked, person: this.blind } : asked;
    const recording = this.#recording(snapshot);
    const { shadow } = recording;
    let decision: Decision | undefined;
    let failure: string | undefined;
    if (snapshot.seat === this.blind) {
      try {
        shadow.follow(snapshot);
      } catch {
        // Settled on the next decision.
      }
      if (shadow.unfollowed) {
        recording.sim.push(JSON.stringify({ unfollowed: shadow.unfollowed }));
      }
    } else {
      try {
        decision = await shadow.decide(snapshot);
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }
    }
    decision ??= await this.decider.decide(snapshot);
    recording.sim.push(JSON.stringify({ snapshot, move: decision.move }));
    this.#write(recording, failure);
    return {
      ...decision,
      record: {
        status: shadow.divergence || failure ? "diverged" : "in-sync",
        actions: shadow.actionCount,
        file: join(this.directory, `${recording.name}.jsonl`),
        ...(shadow.divergence ? { why: shadow.divergence.why } : {}),
        ...(failure ? { why: failure } : {}),
      },
    };
  }

  observe(snapshot: TableSnapshot): { followed: boolean } {
    const recording = this.#recording(snapshot);
    let followed = false;
    try {
      followed = recording.shadow.follow(snapshot);
    } catch {
      // Settled on the next decision.
    }
    recording.sim.push(
      JSON.stringify({
        snapshot,
        ...(recording.shadow.unfollowed
          ? { unfollowed: recording.shadow.unfollowed }
          : {}),
      }),
    );
    if (followed) this.#write(recording, undefined);
    return { followed };
  }

  finish(
    game: string,
    winner: PlayerId | null,
    abandoned?: string,
  ): RecordStatus | undefined {
    const recording = this.#games.get(game);
    if (!recording) return undefined;
    if (abandoned) recording.shadow.abandon(abandoned);
    else recording.shadow.finish(winner);
    this.#write(recording, undefined, true);
    this.#games.delete(game);
    const { shadow } = recording;
    return {
      status: shadow.divergence ? "diverged" : "in-sync",
      actions: shadow.actionCount,
      file: join(this.directory, `${recording.name}.jsonl`),
      why: shadow.divergence?.why ?? shadow.ended?.detail ?? "",
    };
  }

  #recording(snapshot: TableSnapshot): Recording {
    const id = snapshot.game ?? "game";
    let recording = this.#games.get(id);
    if (!recording) {
      const stamp = this.now().toISOString().replace(/[:.]/g, "-");
      this.#count += 1;
      const leaders = `${snapshot.players.p1.leader.cardNumber}-vs-${snapshot.players.p2.leader.cardNumber}`;
      recording = {
        shadow: new ShadowGame(
          snapshot,
          (observation, deck) => this.decider.choose(observation, deck),
          `optcgsim-${stamp}-${this.#count}`,
        ),
        name: `${stamp}-${leaders}`.replace(/[^A-Za-z0-9._-]/g, "_"),
        sim: [],
        indexed: false,
      };
      this.#games.set(id, recording);
    }
    return recording;
  }

  #write(
    recording: Recording,
    failure: string | undefined,
    final = false,
  ): void {
    const { shadow, name } = recording;
    mkdirSync(this.directory, { recursive: true });
    const path = (suffix: string): string =>
      join(this.directory, `${name}${suffix}`);
    try {
      writeFileSync(path(".jsonl"), shadow.trace(this.now().toISOString()));
    } catch (error) {
      failure ??= `the record does not export: ${error instanceof Error ? error.message : String(error)}`;
    }
    const outcome = shadow.ended
      ? { kind: "end", ...shadow.ended }
      : failure
        ? { kind: "failure", why: failure }
        : undefined;
    const story: string[] = [];
    shadow.plays.forEach((play, index) => {
      for (const parted of shadow.divergences) {
        if (parted.afterPlay === index) {
          story.push(JSON.stringify({ kind: "divergence", ...parted }));
        }
      }
      story.push(JSON.stringify({ kind: "play", ...play }));
    });
    for (const parted of shadow.divergences) {
      if (parted.afterPlay >= shadow.plays.length) {
        story.push(JSON.stringify({ kind: "divergence", ...parted }));
      }
    }
    if (outcome) story.push(JSON.stringify(outcome));
    writeFileSync(path(".plays.jsonl"), story.join("\n") + "\n");
    writeFileSync(path(".sim.jsonl"), recording.sim.join("\n") + "\n");
    if (final && !recording.indexed) {
      recording.indexed = true;
      const match = shadow.match();
      appendFileSync(
        join(this.directory, "index.jsonl"),
        JSON.stringify({
          game: name,
          p1Deck: match.p1Deck,
          p2Deck: match.p2Deck,
          actions: shadow.actionCount,
          decisions: shadow.plays.length,
          complete: shadow.divergences.length === 0 && !!shadow.ended?.agrees,
          ended: shadow.ended,
          divergences: shadow.divergences,
        }) + "\n",
      );
    }
  }
}
