import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  foldBlockPrintings,
  normalize,
  parseBlockIcons,
  parseBlockUpdates,
  toBlockPrintingMap,
} from "./block-icons.js";
import { parseOfficialCards, type OfficialCard } from "./parse-cardlist.js";
import {
  textPackEntry,
  textPackFile,
  toCommittedRecord,
} from "./committed-record.js";

interface EgmanCard {
  card_code: string;
  category: string;
  rarity: string;
  name: string;
  cost: number | null;
  power: number | null;
  counter: number | null;
  color: string[];
  type: string[];
  attribute: string | null;
  effect: string | null;
  trigger: string | null;
}

const snapshot = process.argv[2];
if (!snapshot || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot)) {
  throw new Error("Usage: pnpm reference:audit <YYYY-MM-DD>");
}

const root = join(process.cwd(), "fixtures", "reference", snapshot);
const sha256 = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

const bandaiRoot = join(root, "bandai");
const cardlistFiles = (await readdir(bandaiRoot))
  .filter((file) => file.startsWith("cardlist-") && file.endsWith(".html"))
  .sort();
const blockPrintings = foldBlockPrintings([
  ...(await Promise.all(
    cardlistFiles.map(async (file) =>
      parseBlockIcons(await readFile(join(bandaiRoot, file), "utf8")),
    ),
  )),
  parseBlockUpdates(
    await readFile(join(bandaiRoot, "blockicon-card.html"), "utf8"),
  ),
]);

const gameData = JSON.parse(
  await readFile(join(root, "egman", "gamedata.json"), "utf8"),
) as { structureDecks: Array<{ label: string; url: string; image: string }> };
const egmanCards = JSON.parse(
  await readFile(join(root, "egman", "cards.json"), "utf8"),
) as EgmanCard[];
const egmanByNumber = new Map(egmanCards.map((card) => [card.card_code, card]));
const decks = [];
const officialByNumber = new Map<string, OfficialCard>();

const STRUCTURE_DECK_IDS: Record<number, string> = {
  31: "(Red) Monkey.D.Luffy - Starter Deck 31",
  32: "(Green) Roronoa Zoro - Starter Deck 32",
  33: "(Blue) Kuzan - Starter Deck 33",
  34: "(Purple) Charlotte Katakuri - Starter Deck 34",
  35: "(Red/Black) Sabo - Starter Deck 35",
  36: "(Yellow) Eustass Kid - Starter Deck 36",
};

for (let number = 31; number <= 36; number += 1) {
  const egmanLabel = `ST${number}`;
  const id = STRUCTURE_DECK_IDS[number]!;
  const source = gameData.structureDecks.find(
    (deck) => deck.label === egmanLabel,
  );
  if (!source) throw new Error(`Missing ${egmanLabel} structure deck`);
  const parameter = new URL(source.url).searchParams.get("deck");
  if (!parameter) throw new Error(`Missing deck parameter for ${id}`);
  const parsedEntries = Object.fromEntries(
    parameter.split(",").map((entry) => {
      const [cardNumber, quantity] = entry.split(":");
      if (!cardNumber || !quantity)
        throw new Error(`Malformed ${id} entry: ${entry}`);
      return [cardNumber, Number(quantity)];
    }),
  );
  const official = parseOfficialCards(
    await readFile(join(root, "bandai", `cardlist-st${number}.html`), "utf8"),
  );
  if (official.length !== 15)
    throw new Error(
      `${id} official list has ${official.length} records, expected 15`,
    );
  for (const card of official) {
    const existing = officialByNumber.get(card.cardNumber);
    if (existing && sha256(existing) !== sha256(card))
      throw new Error(`Conflicting official records for ${card.cardNumber}`);
    officialByNumber.set(card.cardNumber, card);
  }
  const leader = official.find(
    (card) => card.category === "LEADER",
  )?.cardNumber;
  if (!leader) throw new Error(`${id} has no official Leader`);
  const mainDeckEntries = Object.fromEntries(
    Object.entries(parsedEntries).filter(
      ([cardNumber]) => cardNumber !== leader,
    ),
  );
  const total = Object.values(mainDeckEntries).reduce(
    (sum, quantity) => sum + quantity,
    0,
  );
  if (total !== 50) throw new Error(`${id} has ${total} main-deck cards`);
  decks.push({
    id,
    leader,
    cards: mainDeckEntries,
  });
}

function compareToSecondary(official: OfficialCard) {
  const secondary = egmanByNumber.get(official.cardNumber);
  if (!secondary)
    return {
      cardNumber: official.cardNumber,
      sourceMatch: false,
      mismatches: ["missing-secondary-record"],
    };
  const fields: Array<[string, unknown, unknown]> = [
    ["name", official.name, secondary.name],
    ["category", official.category, secondary.category.toUpperCase()],
    ["cost", official.cost, secondary.cost],
    ["power", official.power, secondary.power],
    ["counter", official.counter, secondary.counter],
    ["color", official.color.map(normalize), secondary.color.map(normalize)],
    ["types", official.types.map(normalize), secondary.type.map(normalize)],
    ["attribute", official.attribute, secondary.attribute],
    ["effect", official.effect, normalize(secondary.effect)],
    ["trigger", official.trigger, normalize(secondary.trigger)],
  ];
  const mismatches = fields
    .filter(
      ([, primary, candidate]) =>
        JSON.stringify(primary) !== JSON.stringify(candidate),
    )
    .map(([field]) => field);
  return {
    cardNumber: official.cardNumber,
    sourceMatch: true,
    exactSecondaryMatch: mismatches.length === 0,
    mismatches,
  };
}

const cards = [...officialByNumber.values()].sort((left, right) =>
  left.cardNumber.localeCompare(right.cardNumber),
);
const comparisons = cards.map(compareToSecondary);

const communityDecks: Array<{
  id: string;
  cardlistFiles: string[];
  cardNumbers: string[];
  secondaryOnly?: string[];
}> = [
  {
    id: "(Blue/Yellow) Nami - Official Feature Deck",
    cardlistFiles: [
      "cardlist-op06.html",
      "cardlist-op11.html",
      "cardlist-op13.html",
      "cardlist-op14-eb04.html",
      "cardlist-op15-eb04.html",
      "cardlist-op16.html",
      "cardlist-eb03.html",
      "cardlist-prb02.html",
    ],
    cardNumbers: [
      "OP11-041",
      "OP14-102",
      "OP06-106",
      "OP11-106",
      "OP14-110",
      "OP14-111",
      "OP16-056",
      "OP06-104",
      "PRB02-008",
      "OP15-113",
      "EB03-053",
      "EB04-058",
      "OP15-114",
      "EB03-055",
      "OP14-104",
      "OP16-119",
      "OP13-042",
      "OP06-058",
    ],
  },
  {
    id: "(Black/Yellow) Marshall.D.Teach - Official Feature Deck",
    cardlistFiles: ["cardlist-op09.html", "cardlist-op15-eb04.html"],
    cardNumbers: ["OP09-086", "OP09-093", "OP09-096", "OP09-099", "EB04-059"],
  },
  {
    id: "(Purple) Enel - Official Feature Deck",
    cardlistFiles: [
      "cardlist-op05.html",
      "cardlist-op09.html",
      "cardlist-op10.html",
      "cardlist-op12.html",
      "cardlist-op15-eb04.html",
    ],
    cardNumbers: [
      "OP15-058",
      "OP12-071",
      "OP15-061",
      "OP15-066",
      "OP15-067",
      "OP09-072",
      "OP12-063",
      "OP10-067",
      "OP15-118",
      "OP15-074",
      "OP15-075",
      "OP15-076",
      "OP15-077",
      "OP15-078",
      "OP05-077",
    ],
  },
  {
    id: "(Green) Shanks - Official Feature Deck",
    cardlistFiles: ["cardlist-op13.html", "cardlist-st16.html"],
    cardNumbers: ["OP13-031", "ST16-004"],
  },
  {
    id: "(Red) Portgas.D.Ace - Official Feature Deck",
    cardlistFiles: ["cardlist-op13.html"],
    cardNumbers: ["OP13-007", "OP13-016"],
  },
  {
    id: "(Blue) Rocks.D.Xebec - Official Feature Deck",
    cardlistFiles: ["cardlist-op08.html"],
    cardNumbers: ["OP08-051"],
  },
  {
    id: "(Purple) Kaido - Official Feature Deck",
    cardlistFiles: ["cardlist-op07.html", "cardlist-op14-eb04.html"],
    cardNumbers: ["EB04-030", "EB04-031", "EB04-032", "OP07-077"],
  },
  {
    id: "OP-14 Green Mihawk off-set singles (list retired)",
    cardlistFiles: [
      "cardlist-op01.html",
      "cardlist-op06.html",
      "cardlist-op07.html",
      "cardlist-op08.html",
      "cardlist-op12.html",
      "cardlist-st24.html",
    ],
    cardNumbers: [
      "OP01-055",
      "OP06-033",
      "OP06-035",
      "OP06-038",
      "OP07-022",
      "OP08-036",
      "OP12-034",
      "OP12-037",
      "ST24-004",
    ],
  },
  {
    id: "Hand-authored singles",
    cardlistFiles: [
      "cardlist-op01.html",
      "cardlist-op02.html",
      "cardlist-op07.html",
      "cardlist-op09.html",
      "cardlist-eb03.html",
      "cardlist-st21.html",
      "cardlist-st30.html",
      "cardlist-promo.html",
    ],
    cardNumbers: [
      "OP01-025",
      "OP02-068",
      "OP07-056",
      "OP07-064",
      "OP09-112",
      "EB03-060",
      "ST21-003",
      "ST21-015",
      "ST30-014",
      "P-096",
    ],
  },
  {
    id: "(Red/Yellow) Jewelry Bonney - Official Feature Deck",
    cardlistFiles: [
      "cardlist-op15-eb04.html",
      "cardlist-prb02.html",
      "cardlist-st29.html",
    ],
    cardNumbers: [
      "EB04-001",
      "EB04-007",
      "EB04-052",
      "EB04-054",
      "EB04-056",
      "EB04-061",
      "OP07-107",
      "OP07-114",
      "ST29-010",
    ],
  },
  // Keep cardlist-prb02.html last: later files win, and only PRB-02 spells out OP06-118's DON!!-resting cost instead of using icons
  {
    id: "(Green/Yellow) Yamato - Official Feature Deck",
    cardlistFiles: [
      "cardlist-op06.html",
      "cardlist-st28.html",
      "cardlist-op08.html",
      "cardlist-prb02.html",
    ],
    cardNumbers: [
      "OP06-022",
      "OP06-107",
      "OP06-109",
      "OP06-110",
      "OP06-115",
      "OP06-118",
      "OP08-023",
      "PRB02-016",
      "ST28-001",
      "ST28-002",
      "ST28-003",
      "ST28-004",
      "ST28-005",
    ],
  },
  {
    id: "(Purple) Monkey.D.Luffy - Starter Deck 18",
    cardlistFiles: ["cardlist-st18.html"],
    cardNumbers: [
      "ST18-001",
      "ST18-002",
      "ST18-003",
      "ST18-004",
      "ST18-005",
      "P-041",
    ],
  },
  {
    id: "(Red) Shanks - Starter Deck 23",
    cardlistFiles: ["cardlist-st23.html"],
    cardNumbers: ["ST23-001", "ST23-002", "ST23-003", "ST23-005"],
  },
  {
    id: "ST01-011 Brook (block-4 reprint)",
    cardlistFiles: ["cardlist-st01.html"],
    cardNumbers: ["ST01-011"],
  },
  {
    id: "Block-4 and X reprints",
    cardlistFiles: ["cardlist-op02.html", "cardlist-prb02.html"],
    cardNumbers: [
      "OP02-013",
      "OP03-008",
      "OP03-048",
      "OP03-097",
      "ST02-007",
      "ST06-008",
    ],
  },
  {
    id: "(Purple/Black) Monkey.D.Luffy - Starter Deck 26",
    cardlistFiles: [
      "cardlist-op05.html",
      "cardlist-st14.html",
      "cardlist-st26.html",
    ],
    cardNumbers: [
      "OP05-065",
      "OP05-066",
      "OP05-070",
      "ST14-010",
      "ST26-001",
      "ST26-002",
      "ST26-003",
      "ST26-004",
      "ST26-005",
    ],
  },
  {
    id: "(Black) Marshall.D.Teach - Starter Deck 27",
    cardlistFiles: ["cardlist-prb02.html", "cardlist-st27.html"],
    cardNumbers: ["EB01-048", "PRB02-014", "PRB02-015", "ST27-003", "ST27-005"],
  },
  {
    id: "(Green/Purple) Monkey.D.Luffy - Official Feature Deck",
    cardlistFiles: ["cardlist-prb02.html"],
    cardNumbers: ["OP03-072"],
  },
  {
    id: "(Blue/Black) Usopp - Official Feature Deck",
    cardlistFiles: ["cardlist-op04.html"],
    cardNumbers: ["OP04-077", "OP04-083", "OP04-096"],
  },
  {
    // Block 1 card numbers still legal in Standard: Super Parallel Rare numbers and
    // Block 4 re-designations (en.onepiece-cardgame.com/news/blockicon-card.html, 2026-11-20).
    id: "Standard-legal Block 1 cards",
    cardlistFiles: [
      "cardlist-op01.html",
      "cardlist-op02.html",
      "cardlist-op03.html",
    ],
    cardNumbers: ["OP01-039", "OP01-120", "OP02-005", "OP03-044", "OP03-122"],
  },
];

const textPack: Record<string, ReturnType<typeof textPackEntry>> = {};
const communityRecords = new Map<
  string,
  { card: OfficialCard; sourceMatch: boolean }
>();
const communityComparisons: ReturnType<typeof compareToSecondary>[] = [];
for (const deck of communityDecks) {
  const communityOfficialByNumber = new Map<string, OfficialCard>();
  for (const file of deck.cardlistFiles) {
    for (const card of parseOfficialCards(
      await readFile(join(root, "bandai", file), "utf8"),
    )) {
      communityOfficialByNumber.set(card.cardNumber, card);
    }
  }
  for (const cardNumber of deck.cardNumbers) {
    const official = communityOfficialByNumber.get(cardNumber);
    if (!official) {
      if (!deck.secondaryOnly?.includes(cardNumber))
        throw new Error(
          `${deck.id}: missing official record for ${cardNumber}`,
        );
      const secondary = egmanByNumber.get(cardNumber);
      if (!secondary)
        throw new Error(`${deck.id}: no record at all for ${cardNumber}`);
      communityComparisons.push({
        cardNumber,
        sourceMatch: false,
        mismatches: ["missing-primary-record"],
      });
      communityRecords.set(cardNumber, {
        card: {
          cardNumber,
          rarity: normalize(secondary.rarity),
          category: normalize(secondary.category).toUpperCase(),
          name: normalize(secondary.name),
          cost: secondary.cost,
          power: secondary.power,
          counter: secondary.counter,
          color: secondary.color.map((value) => normalize(value)),
          types: secondary.type.map((value) => normalize(value)),
          attribute: secondary.attribute
            ? normalize(secondary.attribute)
            : null,
          effect: normalize(secondary.effect),
          trigger: normalize(secondary.trigger),
        },
        sourceMatch: false,
      });
      continue;
    }
    if (deck.secondaryOnly?.includes(cardNumber)) {
      throw new Error(
        `${deck.id}: ${cardNumber} is listed as secondary-only but Bandai now publishes it`,
      );
    }
    const comparison = compareToSecondary(official);
    communityComparisons.push(comparison);
    communityRecords.set(cardNumber, {
      card: official,
      sourceMatch: comparison.sourceMatch,
    });
  }
}

const setSeries = [
  {
    id: "ST01",
    files: ["cardlist-st01.html"],
    prefix: "ST01-",
    expected: 17,
    output: "generated-st01.ts",
    binding: "st01CardRecords",
  },
  {
    id: "ST02",
    files: ["cardlist-st02.html"],
    prefix: "ST02-",
    expected: 17,
    output: "generated-st02.ts",
    binding: "st02CardRecords",
  },
  {
    id: "ST03",
    files: ["cardlist-st03.html"],
    prefix: "ST03-",
    expected: 17,
    output: "generated-st03.ts",
    binding: "st03CardRecords",
  },
  {
    id: "ST04",
    files: ["cardlist-st04.html"],
    prefix: "ST04-",
    expected: 17,
    output: "generated-st04.ts",
    binding: "st04CardRecords",
  },
  {
    id: "ST05",
    files: ["cardlist-st05.html"],
    prefix: "ST05-",
    expected: 17,
    output: "generated-st05.ts",
    binding: "st05CardRecords",
  },
  {
    id: "ST06",
    files: ["cardlist-st06.html"],
    prefix: "ST06-",
    expected: 17,
    output: "generated-st06.ts",
    binding: "st06CardRecords",
  },
  {
    id: "ST07",
    files: ["cardlist-st07.html"],
    prefix: "ST07-",
    expected: 17,
    output: "generated-st07.ts",
    binding: "st07CardRecords",
  },
  {
    id: "ST08",
    files: ["cardlist-st08.html"],
    prefix: "ST08-",
    expected: 15,
    output: "generated-st08.ts",
    binding: "st08CardRecords",
  },
  {
    id: "ST09",
    files: ["cardlist-st09.html"],
    prefix: "ST09-",
    expected: 15,
    output: "generated-st09.ts",
    binding: "st09CardRecords",
  },
  {
    id: "OP05",
    files: ["cardlist-op05.html"],
    prefix: "OP05-",
    expected: 119,
    output: "generated-op05.ts",
    binding: "op05CardRecords",
  },
  {
    id: "OP06",
    files: ["cardlist-op06.html"],
    prefix: "OP06-",
    expected: 119,
    output: "generated-op06.ts",
    binding: "op06CardRecords",
  },
  {
    id: "OP07",
    files: ["cardlist-op07.html"],
    prefix: "OP07-",
    expected: 119,
    output: "generated-op07.ts",
    binding: "op07CardRecords",
  },
  {
    id: "OP08",
    files: ["cardlist-op08.html"],
    prefix: "OP08-",
    expected: 119,
    output: "generated-op08.ts",
    binding: "op08CardRecords",
  },
  {
    id: "OP09",
    files: ["cardlist-op09.html"],
    prefix: "OP09-",
    expected: 119,
    output: "generated-op09.ts",
    binding: "op09CardRecords",
  },
  {
    id: "OP10",
    files: ["cardlist-op10.html"],
    prefix: "OP10-",
    expected: 119,
    output: "generated-op10.ts",
    binding: "op10CardRecords",
  },
  {
    id: "OP11",
    files: ["cardlist-op11.html"],
    prefix: "OP11-",
    expected: 119,
    output: "generated-op11.ts",
    binding: "op11CardRecords",
  },
  {
    id: "OP12",
    files: ["cardlist-op12.html"],
    prefix: "OP12-",
    expected: 119,
    output: "generated-op12.ts",
    binding: "op12CardRecords",
  },
  {
    id: "OP13",
    files: ["cardlist-op13.html"],
    prefix: "OP13-",
    expected: 120,
    output: "generated-op13.ts",
    binding: "op13CardRecords",
  },
  {
    id: "OP14",
    files: ["cardlist-op14-eb04.html"],
    prefix: "OP14-",
    expected: 120,
    output: "generated-op14.ts",
    binding: "op14CardRecords",
  },
  {
    id: "OP15",
    files: ["cardlist-op15-eb04.html"],
    prefix: "OP15-",
    expected: 119,
    output: "generated-op15.ts",
    binding: "op15CardRecords",
  },
  {
    id: "OP16",
    files: ["cardlist-op16.html"],
    prefix: "OP16-",
    expected: 119,
    output: "generated-op16.ts",
    binding: "op16CardRecords",
  },
  {
    id: "OP17",
    files: ["cardlist-op17.html"],
    prefix: "OP17-",
    expected: 119,
    output: "generated-op17.ts",
    binding: "op17CardRecords",
  },
  {
    id: "OP18",
    files: ["cardlist-op18.html"],
    prefix: "OP18-",
    expected: 119,
    output: "generated-op18.ts",
    binding: "op18CardRecords",
  },
  {
    id: "EB04",
    files: ["cardlist-op14-eb04.html", "cardlist-op15-eb04.html"],
    prefix: "EB04-",
    expected: 61,
    output: "generated-eb04.ts",
    binding: "eb04CardRecords",
  },
  {
    id: "EB05",
    files: ["cardlist-eb05.html"],
    prefix: "EB05-",
    expected: 61,
    output: "generated-eb05.ts",
    binding: "eb05CardRecords",
  },
  {
    id: "EB03",
    files: ["cardlist-eb03.html"],
    prefix: "EB03-",
    expected: 62,
    output: "generated-eb03.ts",
    binding: "eb03CardRecords",
  },
  {
    id: "EB02",
    files: ["cardlist-eb02.html"],
    prefix: "EB02-",
    expected: 61,
    output: "generated-eb02.ts",
    binding: "eb02CardRecords",
  },
  {
    id: "EB01",
    files: ["cardlist-eb01.html"],
    prefix: "EB01-",
    expected: 61,
    output: "generated-eb01.ts",
    binding: "eb01CardRecords",
  },
  {
    id: "PRB02",
    files: ["cardlist-prb02.html"],
    prefix: "PRB02-",
    expected: 18,
    output: "generated-prb02.ts",
    binding: "prb02CardRecords",
  },
  {
    id: "ST10",
    files: ["cardlist-st10.html"],
    prefix: "ST10-",
    expected: 17,
    output: "generated-st10.ts",
    binding: "st10CardRecords",
  },
  {
    id: "ST14",
    files: ["cardlist-st14.html"],
    prefix: "ST14-",
    expected: 17,
    output: "generated-st14.ts",
    binding: "st14CardRecords",
  },
  {
    id: "ST29",
    files: ["cardlist-st29.html"],
    prefix: "ST29-",
    expected: 17,
    output: "generated-st29.ts",
    binding: "st29CardRecords",
  },
  {
    id: "ST30",
    files: ["cardlist-st30.html"],
    prefix: "ST30-",
    expected: 17,
    output: "generated-st30.ts",
    binding: "st30CardRecords",
  },
  {
    id: "ST37",
    files: ["cardlist-st37.html"],
    prefix: "ST37-",
    expected: 17,
    output: "generated-st37.ts",
    binding: "st37CardRecords",
  },
  {
    id: "ST38",
    files: ["cardlist-st38.html"],
    prefix: "ST38-",
    expected: 17,
    output: "generated-st38.ts",
    binding: "st38CardRecords",
  },
  {
    id: "ST21",
    files: ["cardlist-st21.html"],
    prefix: "ST21-",
    expected: 17,
    output: "generated-st21.ts",
    binding: "st21CardRecords",
  },
  {
    id: "ST22",
    files: ["cardlist-st22.html"],
    prefix: "ST22-",
    expected: 17,
    output: "generated-st22.ts",
    binding: "st22CardRecords",
  },
  {
    id: "ST16",
    files: ["cardlist-st16.html"],
    prefix: "ST16-",
    expected: 5,
    output: "generated-st16.ts",
    binding: "st16CardRecords",
  },
  {
    id: "ST24",
    files: ["cardlist-st24.html"],
    prefix: "ST24-",
    expected: 5,
    output: "generated-st24.ts",
    binding: "st24CardRecords",
  },
  {
    id: "ST25",
    files: ["cardlist-st25.html"],
    prefix: "ST25-",
    expected: 5,
    output: "generated-st25.ts",
    binding: "st25CardRecords",
  },
  {
    id: "ST27",
    files: ["cardlist-st27.html"],
    prefix: "ST27-",
    expected: 5,
    output: "generated-st27.ts",
    binding: "st27CardRecords",
  },
  {
    id: "P",
    files: [
      "cardlist-promo.html",
      "cardlist-prb02.html",
      "cardlist-st25.html",
      "cardlist-other.html",
    ],
    prefix: "P-",
    expected: 111,
    output: "generated-p.ts",
    binding: "pCardRecords",
  },
  {
    id: "ST11",
    files: ["cardlist-st11.html"],
    prefix: "ST11-",
    expected: 5,
    output: "generated-st11.ts",
    binding: "st11CardRecords",
  },
  {
    id: "ST12",
    files: ["cardlist-st12.html"],
    prefix: "ST12-",
    expected: 17,
    output: "generated-st12.ts",
    binding: "st12CardRecords",
  },
  {
    id: "ST13",
    files: ["cardlist-st13.html"],
    prefix: "ST13-",
    expected: 19,
    output: "generated-st13.ts",
    binding: "st13CardRecords",
  },
  {
    id: "ST15",
    files: ["cardlist-st15.html"],
    prefix: "ST15-",
    expected: 5,
    output: "generated-st15.ts",
    binding: "st15CardRecords",
  },
  {
    id: "ST17",
    files: ["cardlist-st17.html"],
    prefix: "ST17-",
    expected: 5,
    output: "generated-st17.ts",
    binding: "st17CardRecords",
  },
  {
    id: "ST19",
    files: ["cardlist-st19.html"],
    prefix: "ST19-",
    expected: 5,
    output: "generated-st19.ts",
    binding: "st19CardRecords",
  },
  {
    id: "ST20",
    files: ["cardlist-st20.html"],
    prefix: "ST20-",
    expected: 5,
    output: "generated-st20.ts",
    binding: "st20CardRecords",
  },
] as const;

const CARD_RARITIES = new Set(["C", "UC", "R", "SR", "SEC", "L", "P"]);

const setCards: Array<OfficialCard & { rarity: string }> = [];
const setComparisons: ReturnType<typeof compareToSecondary>[] = [];
const setCardsBySeries = new Map<
  string,
  Array<OfficialCard & { rarity: string }>
>();
for (const series of setSeries) {
  const seriesCards: Array<OfficialCard & { rarity: string }> = [];
  setCardsBySeries.set(series.id, seriesCards);
  const byNumber = new Map<string, OfficialCard & { rarity: string }>();
  const pages = await Promise.all(
    series.files.map((file) => readFile(join(root, "bandai", file), "utf8")),
  );
  for (const card of pages.flatMap((page) => parseOfficialCards(page))) {
    if (!card.cardNumber.startsWith(series.prefix)) continue;
    const existing = byNumber.get(card.cardNumber);
    if (!existing) {
      byNumber.set(card.cardNumber, card);
      continue;
    }
    if (sha256({ ...existing, rarity: "" }) !== sha256({ ...card, rarity: "" }))
      throw new Error(
        `${series.id}: prints of ${card.cardNumber} disagree beyond rarity`,
      );
    if (!CARD_RARITIES.has(existing.rarity) && CARD_RARITIES.has(card.rarity))
      byNumber.set(card.cardNumber, card);
  }
  if (byNumber.size !== series.expected)
    throw new Error(
      `${series.id} official list has ${byNumber.size} cards, expected ${series.expected}`,
    );
  for (const card of [...byNumber.values()].sort((left, right) =>
    left.cardNumber.localeCompare(right.cardNumber),
  )) {
    if (!CARD_RARITIES.has(card.rarity))
      throw new Error(
        `${series.id}: ${card.cardNumber} has no printable rarity, only ${card.rarity}`,
      );
    setCards.push(card);
    seriesCards.push(card);
    setComparisons.push(compareToSecondary(card));
  }
}

// Older Bandai card lists spell some types differently from current printings; keep one spelling so type checks match.
const TYPE_SPELLINGS: Readonly<Record<string, string>> = {
  Smile: "SMILE",
  // ST11-005's English page leaves this type in Japanese.
  音楽: "Music",
};
const canonicalType = (type: string) => TYPE_SPELLINGS[type] ?? type;

// Bandai lists the ST-31 reprint of ST23-004 with Chopper's Animal type; the ST-23 listing has the card's own. Remove once the two pages agree.
const TYPE_CORRECTIONS: Readonly<Record<string, readonly string[]>> = {
  "ST23-004": ["FILM", "Supernovas", "Straw Hat Crew"],
};

const parsedRecord = (
  card: OfficialCard,
  sourceMatch: boolean,
  rarity?: string,
) => ({
  cardNumber: card.cardNumber,
  name: card.name,
  category: card.category.toLowerCase(),
  cost: card.cost,
  power: card.power,
  counter: card.counter,
  colors: card.color,
  types: [
    ...(TYPE_CORRECTIONS[card.cardNumber] ?? card.types.map(canonicalType)),
  ],
  attribute: card.attribute,
  effect: card.effect,
  trigger: card.trigger,
  ...(rarity === undefined ? {} : { rarity }),
  sourceMatch,
});
const commit = (
  parsed: ReturnType<typeof parsedRecord>,
  options: { keepExistingText?: boolean } = {},
) => {
  if (!(options.keepExistingText && parsed.cardNumber in textPack)) {
    textPack[parsed.cardNumber] = textPackEntry(parsed);
  }
  return toCommittedRecord(parsed);
};

const generatedSetCards = (
  records: readonly (OfficialCard & { rarity: string })[],
) => records.map((card) => commit(parsedRecord(card, true, card.rarity)));

// Commit format records before set records so set-page text overwrites format-page text in the pack, matching the registry.
const generatedCards = cards.map((card) =>
  commit(
    parsedRecord(
      card,
      comparisons.find((entry) => entry.cardNumber === card.cardNumber)
        ?.sourceMatch ?? false,
    ),
  ),
);

await writeFile(
  join(process.cwd(), "packages", "cards", "src", "generated.ts"),
  `// Generated by pnpm reference:audit. Do not edit.\nexport const formatCardRecords = ${JSON.stringify(generatedCards, null, 2)} as const;\n`,
);
await writeFile(
  join(process.cwd(), "packages", "decks", "src", "generated.ts"),
  `// Generated by pnpm reference:audit. Do not edit.\nexport const formatDeckManifests = ${JSON.stringify(decks, null, 2)} as const;\n`,
);
for (const series of setSeries) {
  await writeFile(
    join(process.cwd(), "packages", "cards", "src", series.output),
    `// Generated by pnpm reference:audit. Do not edit.\nexport const ${series.binding} = ${JSON.stringify(
      generatedSetCards(setCardsBySeries.get(series.id) ?? []),
      null,
      2,
    )} as const;\n`,
  );
}
await writeFile(
  join(process.cwd(), "packages", "cards", "src", "generated-blocks.ts"),
  [
    "// Generated by pnpm reference:audit. Do not edit.",
    "/** A block icon as Bandai prints it. `X` never rotates out of Standard. */",
    'export type GeneratedBlockIcon = "1" | "2" | "3" | "4" | "5" | "X";',
    "/** The reference snapshot these printings were read from. */",
    `export const blockPrintingSnapshot = ${JSON.stringify(snapshot)};`,
    "/** Every block icon each card number is printed with, across the snapshot. */",
    `export const cardBlockPrintings: Readonly<Record<string, readonly GeneratedBlockIcon[]>> = ${JSON.stringify(
      toBlockPrintingMap(blockPrintings),
      null,
      2,
    )};`,
    "",
  ].join("\n"),
);
const generatedCommunityCards = [...communityRecords.entries()]
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([, { card, sourceMatch }]) =>
    commit(parsedRecord(card, sourceMatch), { keepExistingText: true }),
  );
await writeFile(
  join(process.cwd(), "packages", "cards", "printed-text.json"),
  textPackFile(`Bandai card list, reference snapshot ${snapshot}`, textPack),
);
await writeFile(
  join(process.cwd(), "packages", "cards", "src", "generated-community.ts"),
  `// Generated by pnpm reference:audit. Do not edit.\nexport const communityCardRecords = ${JSON.stringify(generatedCommunityCards, null, 2)} as const;\n`,
);
await mkdir(join(process.cwd(), "docs", "rules-map"), { recursive: true });
await writeFile(
  join(process.cwd(), "docs", "rules-map", "card-audit.json"),
  `${JSON.stringify(
    {
      snapshot,
      officialRecords: cards.length,
      exactSecondaryMatches: comparisons.filter(
        (entry) => entry.exactSecondaryMatch,
      ).length,
      comparisons,
      communityDecks: communityDecks.map((deck) => deck.id),
      communityComparisons,
      blockPrintingFiles: cardlistFiles,
      blockPrintingIdentities: blockPrintings.size,
      sets: setSeries.map((series) => series.id),
      setRecords: setCards.length,
      setExactSecondaryMatches: setComparisons.filter(
        (entry) => entry.exactSecondaryMatch,
      ).length,
      setComparisons,
    },
    null,
    2,
  )}\n`,
);
console.log(
  `Audited ${cards.length} official records across ${decks.length} decks; ${comparisons.filter((entry) => entry.exactSecondaryMatch).length} exact secondary matches.`,
);
console.log(
  `Audited ${communityComparisons.length} community-deck identities across ${communityDecks.length} decks; ${communityComparisons.filter((entry) => entry.exactSecondaryMatch).length} exact secondary matches.`,
);
console.log(
  `Stamped block icons for ${blockPrintings.size} identities across ${cardlistFiles.length} cardlist pages.`,
);
console.log(
  `Audited ${setComparisons.length} set identities across ${setSeries.length} sets; ${setComparisons.filter((entry) => entry.exactSecondaryMatch).length} exact secondary matches.`,
);
