import { isSearchResult, optionCard } from "./generic-policy.js";
import { heuristics, preferAmong, WEIGHT } from "./heuristics.js";
import type { PolicyModule } from "./policy-module.js";

export type SearchValues = ReadonlyMap<string, number>;

export function createSearchValueModule(
  slug: string,
  values: SearchValues,
): PolicyModule {
  return heuristics(`search:${slug}`, [
    preferAmong(`Take the search result this deck wants most.`)
      .by(WEIGHT.deck)
      .effect((action) => {
        if (!isSearchResult(action)) return false;
        const card = optionCard(action)?.card;
        if (!card) return false;
        // Return -1 instead of false so unlisted cards rank below all listed cards rather than abstaining.
        return values.get(card.cardNumber) ?? -1;
      }),
  ]);
}

export type SearchTier = string | readonly string[];

function ranked(tiers: readonly SearchTier[]): SearchValues {
  const values = new Map<string, number>();
  tiers.forEach((tier, index) => {
    const score = tiers.length - index;
    for (const cardNumber of typeof tier === "string" ? [tier] : tier) {
      values.set(cardNumber, score);
    }
  });
  return values;
}

export function tabledCards(tiers: readonly SearchTier[]): string[] {
  return tiers.flatMap((tier) =>
    typeof tier === "string" ? [tier] : [...tier],
  );
}

export interface SearchTable {
  slug: string;
  leader: string;
  order: readonly SearchTier[];
}

export const SEARCH_TABLES: readonly SearchTable[] = [
  {
    slug: "st30-luffy-ace",
    leader: "ST30-001",
    order: [
      "ST30-012",
      "ST30-008",
      "ST30-010",
      "ST30-007",
      "ST30-006",
      "ST30-003",
      ["ST30-005", "ST30-013"],
      "ST21-014",
      "OP12-015",
      "ST31-001",
      "OP17-017",
      "OP04-016",
      "OP13-040",
      "OP12-037",
      "OP06-017",
      "ST31-005",
      ["OP01-016", "EB02-017"],
    ],
  },
  {
    slug: "op17-shanks",
    leader: "OP17-020",
    order: [
      "OP17-029",
      "OP17-033",
      "OP17-031",
      "OP17-025",
      "OP17-032",
      "OP17-021",
      "OP17-026",
      "OP17-037",
      "OP17-038",
      "OP17-036",
      "OP17-027",
      "OP17-024",
      "ST16-004",
      "OP17-022",
      "OP08-036",
      "OP10-030",
      "ST32-002",
    ],
  },
  {
    slug: "op13-sabo",
    leader: "OP13-004",
    order: [
      "OP17-089",
      "EB05-047",
      "OP17-119",
      "OP17-095",
      "OP17-082",
      "OP17-087",
      "OP17-080",
      "OP17-084",
      "OP17-086",
      "OP17-083",
      "OP17-093",
      "OP17-096",
    ],
  },
  {
    slug: "op17-luffy",
    leader: "OP17-079",
    order: [
      "OP17-094",
      "OP17-081",
      "OP17-089",
      "EB05-047",
      "OP17-119",
      "OP15-088",
      "OP17-095",
      "OP17-082",
      "OP17-087",
      "OP17-091",
      "OP17-080",
      "OP17-084",
      "OP17-086",
      "OP17-085",
      "OP17-092",
      "OP17-093",
      "EB05-046",
      "OP17-096",
      "OP17-098",
    ],
  },
  {
    slug: "op16-enel",
    leader: "OP15-058",
    order: [
      "OP12-071",
      "OP15-061",
      "OP15-066",
      "OP15-067",
      "OP05-077",
      "OP09-072",
      "OP12-063",
      "OP15-078",
      "OP15-076",
      "OP15-074",
      "OP15-075",
      "OP15-077",
      "OP15-118",
      "OP10-067",
      "OP15-071",
      "OP13-076",
    ],
  },
  {
    slug: "op17-kaido",
    leader: "OP17-058",
    order: [
      "EB04-031",
      "OP17-073",
      "EB04-032",
      "EB04-030",
      "OP17-060",
      "OP17-062",
      "OP17-063",
      "OP17-061",
      "OP17-065",
      "OP17-075",
      "OP17-076",
      "EB04-040",
      "EB05-037",
    ],
  },
  {
    slug: "op16-teach",
    leader: "OP16-080",
    order: [
      ["OP09-093", "OP16-116", "OP16-119"],
      [
        "OP16-109",
        "OP09-086",
        "OP16-108",
        "OP09-096",
        "OP16-110",
        "OP16-103",
        "OP16-106",
      ],
      ["OP16-104", "OP09-099"],
    ],
  },
  {
    slug: "op15-lucy",
    leader: "OP15-002",
    order: [
      "OP15-014",
      ["OP15-057", "OP15-046", "OP15-048"],
      ["OP15-055", "OP15-020", "OP15-006", "OP15-021"],
      ["OP15-040", "OP15-053", "OP10-060"],
      ["OP15-054", "OP15-019", "OP10-059", "OP15-052"],
    ],
  },
  {
    slug: "op15-rebecca",
    leader: "OP15-039",
    order: [
      "OP15-042",
      ["OP15-053", "OP15-040"],
      ["OP15-047", "OP15-051", "OP15-046", "OP10-060"],
      ["OP10-045", "OP10-046"],
      ["OP10-054", "OP15-041", "OP15-052"],
      "OP10-059",
      ["OP10-049", "OP14-049", "OP07-051", "OP08-047", "OP08-046"],
    ],
  },
  {
    slug: "op14-doflamingo",
    leader: "OP14-060",
    order: [
      "OP14-074",
      "OP10-071",
      ["OP14-071", "OP14-072", "OP14-063"],
      "OP14-067",
      "OP14-069",
      ["OP14-061", "OP14-068", "OP14-073"],
      ["OP10-065", "OP10-078", "OP14-076"],
      ["OP10-072", "EB04-038", "OP14-078"],
    ],
  },
  {
    slug: "eb02-luffy",
    leader: "EB02-010",
    order: [
      "EB02-035",
      "EB02-037",
      "EB02-019",
      "EB02-061",
      "ST18-005",
      ["OP05-061", "ST18-001"],
      "OP05-070",
      "ST18-004",
      "EB02-041",
      "OP03-072",
      "EB02-017",
      [
        "OP07-064",
        "OP08-036",
        "OP09-078",
        "OP12-037",
        "OP13-040",
        "OP13-118",
        "OP14-031",
        "OP15-032",
        "OP15-078",
        "P-111",
        "PRB02-005",
        "PRB02-012",
      ],
    ],
  },
  {
    slug: "op11-jinbe",
    leader: "OP11-021",
    order: [
      ["OP11-031", "OP11-035"],
      "OP06-035",
      "OP11-024",
      "OP11-039",
      "OP11-029",
      "OP11-033",
      "OP11-038",
      "OP11-030",
      "OP11-032",
      [
        "EB04-015",
        "EB04-018",
        "EB04-020",
        "OP06-025",
        "OP06-033",
        "OP07-026",
        "OP14-031",
        "OP15-023",
        "OP15-032",
        "OP17-022",
        "OP17-029",
      ],
    ],
  },
];

export function searchValueModules(): readonly {
  leader: string;
  create: () => PolicyModule;
}[] {
  return SEARCH_TABLES.map((table) => ({
    leader: table.leader,
    create: () => createSearchValueModule(table.slug, ranked(table.order)),
  }));
}
