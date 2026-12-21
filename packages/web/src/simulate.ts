import type { PlayerId } from "@one-piece-sim/protocol";
import type { MatchConfig } from "./controller.js";

export interface SimulationState {
  viewer: PlayerId;
  playing: boolean;
  paceMs: number;
}

export const SIMULATION_PACES: readonly { label: string; ms: number }[] = [
  { label: "1x", ms: 900 },
  { label: "2x", ms: 380 },
];

export const DEFAULT_SIMULATION_PACE_MS = SIMULATION_PACES[0]!.ms;

export function isSimulation(config: MatchConfig): boolean {
  return (["p1", "p2"] as const).every((player) => {
    const controller = config[`${player}Controller`];
    return controller !== "human";
  });
}

export function beginSimulation(config: MatchConfig): SimulationState | null {
  if (!isSimulation(config)) return null;
  return { viewer: "p1", playing: true, paceMs: DEFAULT_SIMULATION_PACE_MS };
}

export function nextPaceMs(paceMs: number): number {
  const index = SIMULATION_PACES.findIndex((pace) => pace.ms === paceMs);
  return SIMULATION_PACES[(index + 1) % SIMULATION_PACES.length]!.ms;
}

export function paceLabel(paceMs: number): string {
  return (
    SIMULATION_PACES.find((pace) => pace.ms === paceMs)?.label ??
    SIMULATION_PACES[0]!.label
  );
}
