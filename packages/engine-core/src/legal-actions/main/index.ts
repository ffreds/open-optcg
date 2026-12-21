// Offer concatenation order is part of the replay contract: reordering offer kinds changes what recorded trace actions resolve to.
import {
  cards as defaultCardDatabase,
  type CardDatabase,
} from "@one-piece-sim/cards";
import { type LegalAction, type PlayerId } from "@one-piece-sim/protocol";

import { type GameState } from "../../model.js";
import { effectsNegated } from "../../static-abilities.js";
import { mechanicActivationOffers } from "./activations.js";
import { attackOffers } from "./attacks.js";
import { donOffers } from "./don.js";
import { handOffers } from "./hand.js";
import { passOffer } from "./pass.js";

export function mainActions(
  state: GameState,
  playerId: PlayerId,
  db: CardDatabase = defaultCardDatabase,
): LegalAction[] {
  const actions = [
    ...handOffers(state, playerId, db),
    ...mechanicActivationOffers(state, playerId, db),
    ...donOffers(state, playerId, db),
    ...attackOffers(state, playerId, db),
  ];
  actions.push(passOffer(state, playerId, actions));
  return actions.filter(
    (action) =>
      !("sourceInstanceId" in action) ||
      !effectsNegated(state, action.sourceInstanceId),
  );
}
