import {
  CURATED_BUILDS,
  EVENT_BUILDS,
  deckBuildId,
} from "@one-piece-sim/decks";

export interface DeckVariant {
  base: string;
  label: string;
  cards: Readonly<Record<string, number>>;
  source: string;
}

export const POOLED_BUILD_IDS: ReadonlySet<string> = new Set(
  CURATED_BUILDS.filter(
    (build) =>
      build.label === "TCGMM OP18 Nov 26" ||
      build.label === "TCGMM OP18 Dec 03",
  )
    .map(deckBuildId)
    .concat(["(Green/Purple) Franky - Open OPTCG ~ maintainer's build 2"]),
);

export const DECK_VARIANTS: readonly DeckVariant[] = [
  ...CURATED_BUILDS,
  ...EVENT_BUILDS,
]
  .filter((build) => !POOLED_BUILD_IDS.has(deckBuildId(build)))
  .map(({ base, label, cards, source }) => ({ base, label, cards, source }));

export const variantId = (variant: DeckVariant): string =>
  `${variant.base} ~ ${variant.label}`;
