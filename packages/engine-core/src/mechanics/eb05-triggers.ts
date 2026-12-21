import { type MechanicEffect, SOURCE_BINDING } from "../mechanics.js";
import { atlasSearch } from "./eb05-on-play.js";
import { seraphimTrigger } from "./op08-triggers.js";
import { type SetMechanics } from "./registry.js";
import {
  asOnPlayTrigger,
  drawAndDiscard,
  lookAndAdd,
  restCostAtMost,
  lookAndAddOrTrash,
} from "./shared.js";
import { playCharacterFromHand } from "./eb05-shared.js";

const playThisCard: MechanicEffect = { kind: "play", binding: SOURCE_BINDING };

const playFromHand = (
  bind: string,
  max: number,
  filter: {
    minPower?: number;
    maxPower: number;
    type?: string;
    hasTrigger?: boolean;
  },
): MechanicEffect => ({
  kind: "choose",
  selector: {
    player: "self",
    zone: "hand",
    category: "character",
    ...filter,
  },
  bind,
  min: 0,
  max,
  effect: { kind: "play", binding: bind },
});

export const eb05TriggerMechanics: SetMechanics = {
  trigger: [
    ["EB05-016", { effect: restCostAtMost(6, "eb05-016-rest") }],
    [
      "EB05-019",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "opponent",
            zone: "life",
            operator: "lte",
            value: 3,
          },
          then: playCharacterFromHand(
            { type: "Land of Wano", maxPower: 6000 },
            "eb05-019-play",
          ),
        },
      },
    ],
    [
      "EB05-025",
      asOnPlayTrigger(
        lookAndAdd(3, "eb05-025-trigger-look", { type: "Impel Down" }),
      ),
    ],
    ["EB05-029", { effect: drawAndDiscard(2, 1, "eb05-029-trigger-trash") }],
    ["EB05-050", asOnPlayTrigger(atlasSearch)],
    ["EB05-051", { effect: playThisCard }],
    ["EB05-052", { effect: drawAndDiscard(2, 1, "eb05-052-trash") }],
    ["EB05-053", seraphimTrigger("eb05-053-trigger-cost")],
    [
      "EB05-054",
      {
        effect: playFromHand("eb05-054-play", 2, {
          minPower: 4_000,
          maxPower: 4_000,
          type: "Big Mom Pirates",
        }),
      },
    ],
    ["EB05-055", seraphimTrigger("eb05-055-trigger-cost")],
    ["EB05-056", { effect: playThisCard }],
    [
      "EB05-057",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "zone-count",
            player: "self",
            zone: "life",
            operator: "lte",
            value: 2,
          },
          then: playFromHand("eb05-057-play", 1, {
            maxPower: 6_000,
            hasTrigger: true,
          }),
        },
      },
    ],
    [
      "EB05-059",
      {
        effect: {
          kind: "sequence",
          effects: [
            { kind: "draw", player: "self", count: 1 },
            playFromHand("eb05-059-play", 1, {
              minPower: 4_000,
              maxPower: 4_000,
              hasTrigger: true,
            }),
          ],
        },
      },
    ],
  ],
  onKo: [
    [
      "EB05-004",
      {
        effect: playCharacterFromHand(
          { maxPower: 6000 },
          "eb05-004-play",
          true,
        ),
      },
    ],
    ["EB05-022", { effect: { kind: "draw", player: "self", count: 2 } }],
    [
      "EB05-043",
      {
        effect: {
          kind: "if",
          condition: {
            kind: "selector-count",
            player: "opponent",
            selector: { zone: "board", category: "character", maxCost: 6 },
            operator: "gte",
            value: 1,
          },
          then: {
            kind: "choice",
            branches: [
              {
                id: "ko",
                label: "K.O. an opposing cost-6-or-less Character",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 6,
                  },
                  bind: "eb05-043-ko",
                  min: 0,
                  max: 1,
                  effect: { kind: "knock-out", binding: "eb05-043-ko" },
                },
              },
              {
                id: "rest",
                label: "Rest an opposing cost-6-or-less Character",
                effect: {
                  kind: "choose",
                  selector: {
                    player: "opponent",
                    zone: "board",
                    category: "character",
                    maxCost: 6,
                    canRest: true,
                  },
                  bind: "eb05-043-rest",
                  min: 0,
                  max: 1,
                  effect: { kind: "rest", binding: "eb05-043-rest" },
                },
              },
            ],
          },
        },
      },
    ],
    [
      "EB05-045",
      lookAndAddOrTrash(3, "eb05-045-look", { typeIncluding: "Baroque Works" }),
    ],
  ],
  onEndOfYourTurn: [
    [
      "EB05-007",
      {
        effect: {
          kind: "modify-power",
          binding: SOURCE_BINDING,
          amount: 5000,
          expiresAfterTurns: 1,
        },
      },
    ],
  ],
};
