import {
  blockPrintingSnapshot,
  cardBlockPrintings,
  type GeneratedBlockIcon,
} from "./generated-blocks.js";

export type BlockIcon = GeneratedBlockIcon;

const EVERGREEN_BLOCK: BlockIcon = "X";

export { blockPrintingSnapshot };

export type DeckFormat = "standard" | "extra";
export type FormatRegion = "en";

export interface StandardFloor {
  block: number;
  effectiveFrom: string;
  verifiedOn: string;
  reviewBy: string;
  source: string;
}

export const STANDARD_FLOORS: Readonly<Record<FormatRegion, StandardFloor>> = {
  en: {
    block: 2,
    effectiveFrom: "2026-04-01",
    verifiedOn: "2026-08-22",
    reviewBy: "2027-06-01",
    source: "https://onepiece.gg/rotation/",
  },
};

export const DEFAULT_FORMAT_REGION: FormatRegion = "en";

export const UNSTAMPED_BLOCK_PRINTINGS: readonly string[] = [
  "SEALED-LUFFY",
  "OP15-096",
];

export function cardBlockIcons(cardNumber: string): readonly BlockIcon[] {
  return cardBlockPrintings[cardNumber] ?? [];
}

export interface FormatLegality {
  cardNumber: string;
  blocks: readonly BlockIcon[];
  stamped: boolean;
  legal: boolean;
  reason: string | null;
}

export function cardFormatLegality(
  cardNumber: string,
  format: DeckFormat,
  region: FormatRegion = DEFAULT_FORMAT_REGION,
): FormatLegality {
  return blockIconLegality(
    cardNumber,
    cardBlockIcons(cardNumber),
    format,
    region,
  );
}

export function blockIconLegality(
  cardNumber: string,
  blocks: readonly BlockIcon[],
  format: DeckFormat,
  region: FormatRegion = DEFAULT_FORMAT_REGION,
): FormatLegality {
  const stamped = blocks.length > 0;
  if (format === "extra") {
    return { cardNumber, blocks, stamped, legal: true, reason: null };
  }
  const floor = STANDARD_FLOORS[region];
  if (!stamped) {
    const exempt = UNSTAMPED_BLOCK_PRINTINGS.includes(cardNumber);
    return {
      cardNumber,
      blocks,
      stamped,
      legal: exempt,
      reason: exempt
        ? null
        : `no block icon in the ${blockPrintingSnapshot} reference snapshot`,
    };
  }
  const legal = blocks.some(
    (block) => block === EVERGREEN_BLOCK || Number(block) >= floor.block,
  );
  return {
    cardNumber,
    blocks,
    stamped,
    legal,
    reason: legal
      ? null
      : `block ${blocks.join("/")} rotated out of Standard on ${floor.effectiveFrom} (${region} floor is block ${floor.block})`,
  };
}

export function isStandardLegal(
  cardNumber: string,
  region: FormatRegion = DEFAULT_FORMAT_REGION,
): boolean {
  return cardFormatLegality(cardNumber, "standard", region).legal;
}
