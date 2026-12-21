import type { CardDatabase } from "@one-piece-sim/cards";
import type { PublicEvent } from "@one-piece-sim/protocol";
import type { GameState, PendingEffect } from "../model.js";

export interface EffectContext<
  K extends PendingEffect["kind"] = PendingEffect["kind"],
> {
  state: GameState;
  effect: Extract<PendingEffect, { kind: K }>;
  optionId: string;
  db: CardDatabase;
}

export type EffectResolver<K extends PendingEffect["kind"]> = (
  ctx: EffectContext<K>,
) => PublicEvent[];

export type EffectResolvers = {
  [K in PendingEffect["kind"]]: EffectResolver<K>;
};
