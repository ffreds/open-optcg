import {
  printedText,
  requireKnownCard,
  type CardDefinition,
} from "@one-piece-sim/cards";
import {
  deckFormat,
  deckManifests,
  type DeckManifest,
} from "@one-piece-sim/decks";
import { genericDossier } from "./generic.js";
import { op13SaboTcgmmDossier } from "./op13-sabo-tcgmm.js";
import { op16EnelDossier } from "./op16-enel.js";
import { op17LuffyOpenDossier } from "./op17-luffy-open.js";
import { op17XebecTcgmmDossier } from "./op17-xebec-tcgmm.js";
import { op08PuddingDossier } from "./op08-pudding.js";
import { op12ZoroPostBanDossier } from "./op12-zoro-post-ban.js";
import { op15KriegDossier } from "./op15-krieg.js";
import { op17LinlinDossier } from "./op17-linlin.js";
import { op15LucyDossier } from "./op15-lucy.js";
import { op15BrookDossier } from "./op15-brook.js";
import { op15RebeccaDossier } from "./op15-rebecca.js";
import { op13ImuDossier } from "./op13-imu.js";
import { op15LuffyDossier } from "./op15-luffy.js";
import { eb03ViviDossier } from "./eb03-vivi.js";
import { op14LawDossier } from "./op14-law.js";
import { op14HancockDossier } from "./op14-hancock.js";
import { op14JinbeDossier } from "./op14-jinbe.js";
import { op16YamatoDossier } from "./op16-yamato.js";
import { op14CrocodileDossier } from "./op14-crocodile.js";
import { op14MoriaDossier } from "./op14-moria.js";
import { op12KoalaDossier } from "./op12-koala.js";
import { eb02LuffyDossier } from "./eb02-luffy.js";
import { op11ShirahoshiDossier } from "./op11-shirahoshi.js";
import { op06ReijuRegionalDossier } from "./op06-reiju-regional.js";
import { op13AceDossier } from "./op13-ace.js";
import { op12SanjiDossier } from "./op12-sanji.js";
import { op10UsoppDossier } from "./op10-usopp.js";
import { op11JinbeDossier } from "./op11-jinbe.js";
import { op09BuggyDossier } from "./op09-buggy.js";
import { op12RayleighDossier } from "./op12-rayleigh.js";
import { op14DoflamingoDossier } from "./op14-doflamingo.js";
import { op13RogerDossier } from "./op13-roger.js";
import { op16SengokuDossier } from "./op16-sengoku.js";
import { op16LuffyDossier } from "./op16-luffy.js";
import { op16NamiDossier } from "./op16-nami.js";
import { op16TeachDossier } from "./op16-teach.js";
import { op17LuffyDossier } from "./op17-luffy.js";
import { op06YamatoDossier } from "./op06-yamato.js";
import { eb04BonneyDossier } from "./eb04-bonney.js";
import { op09RobinDossier } from "./op09-robin.js";
import { op17NewgateDossier } from "./op17-newgate.js";
import { op16AceDossier } from "./op16-ace.js";
import { op17ShanksDossier } from "./op17-shanks.js";
import { op17KaidoDossier } from "./op17-kaido.js";
import { op17KaidoTcgmmDossier } from "./op17-kaido-tcgmm.js";
import { op17XebecDossier } from "./op17-xebec.js";
import { st18Dossier } from "./st18.js";
import { st26Dossier } from "./st26.js";
import { st27Dossier } from "./st27.js";
import { st22Dossier } from "./st22.js";
import { st23Dossier } from "./st23.js";
import { st29Dossier } from "./st29.js";
import { st30Dossier } from "./st30.js";
import { st30LuffyAceCdmxDossier } from "./st30-luffy-ace-cdmx.js";
import { st31Dossier } from "./st31.js";
import { st32Dossier } from "./st32.js";
import { st33Dossier } from "./st33.js";
import { st33KuzanTournamentDossier } from "./st33-kuzan-tournament.js";
import { op14HancockTournamentDossier } from "./op14-hancock-tournament.js";
import { op09BuggyTcgmmDossier } from "./op09-buggy-tcgmm.js";
import { op14LawTcgplayerDossier } from "./op14-law-tcgplayer.js";
import { eb05RobinTcgmmDossier } from "./eb05-robin-tcgmm.js";
import { op12RosinanteTcgmmDossier } from "./op12-rosinante-tcgmm.js";
import { st34Dossier } from "./st34.js";
import { st35Dossier } from "./st35.js";
import { st36Dossier } from "./st36.js";
import { st37Dossier } from "./st37.js";
import { st38Dossier } from "./st38.js";
import { st29LuffyTournamentDossier } from "./st29-luffy-tournament.js";
import { op11KatakuriTournamentDossier } from "./op11-katakuri-tournament.js";
import { op05LuffyStoreBattle2026Dossier } from "./op05-luffy-store-battle-2026.js";
import { op10KidChinoizeDossier } from "./op10-kid-chinoize.js";
import { op11ShirahoshiTournamentDossier } from "./op11-shirahoshi-tournament.js";
import { op12SanjiTournamentDossier } from "./op12-sanji-tournament.js";
import { op06YamatoTournamentDossier } from "./op06-yamato-tournament.js";
import { op07VegapunkStoreBattleDossier } from "./op07-vegapunk-store-battle.js";
import { op09ShanksStoreBattleDossier } from "./op09-shanks-store-battle.js";
import { op13RogerTournamentDossier } from "./op13-roger-tournament.js";
import { eb03ViviTournamentDossier } from "./eb03-vivi-tournament.js";
import { op14DoflamingoTournamentDossier } from "./op14-doflamingo-tournament.js";
import { op12KoalaTournamentDossier } from "./op12-koala-tournament.js";
import { op14MoriaTournamentDossier } from "./op14-moria-tournament.js";
import { op17ShanksTournamentDossier } from "./op17-shanks-tournament.js";
import { op15EnelChinoizeDossier } from "./op15-enel-chinoize.js";
import { op12RayleighTournamentDossier } from "./op12-rayleigh-tournament.js";
import { eb04BonneyTournamentDossier } from "./eb04-bonney-tournament.js";
import { op14JinbeTournamentDossier } from "./op14-jinbe-tournament.js";
import { op13AceTournamentDossier } from "./op13-ace-tournament.js";
import { op05EnelTcgmmDossier } from "./op05-enel-tcgmm.js";
import { eb02LuffyTournamentDossier } from "./eb02-luffy-tournament.js";
import { op11JinbeTournamentDossier } from "./op11-jinbe-tournament.js";
import { op09LuffyTournamentDossier } from "./op09-luffy-tournament.js";
import { st21LuffyOpenDossier } from "./st21-luffy-open.js";
import { op17LinlinTournamentDossier } from "./op17-linlin-tournament.js";
import { op13LuffyTcgmmDossier } from "./op13-luffy-tcgmm.js";
import { op16LuffyTcgplayerDossier } from "./op16-luffy-tcgplayer.js";
import { op11KobyRegionalT16Dossier } from "./op11-koby-regional-t16.js";
import { op17NewgateChinoizeDossier } from "./op17-newgate-chinoize.js";
import { op16AceFlameflameDossier } from "./op16-ace-flameflame.js";
import { st22AceNewgateTournamentDossier } from "./st22-ace-newgate-tournament.js";
import { op15RebeccaTournamentDossier } from "./op15-rebecca-tournament.js";
import { op13ImuTournamentDossier } from "./op13-imu-tournament.js";
import { op18KarooPreviewDossier } from "./op18-karoo-preview.js";
import { op18FrankyOpenDossier } from "./op18-franky-open.js";
import { op18LuffyChinoizeDossier } from "./op18-luffy-chinoize.js";
import { op18AllSundayTournamentDossier } from "./op18-all-sunday-tournament.js";
import { op18GunkoPreviewDossier } from "./op18-gunko-preview.js";
import { op18SpandamPreviewDossier } from "./op18-spandam-preview.js";
import type { DeckStrategyDossier } from "./types.js";

const dossiers: Readonly<Record<string, DeckStrategyDossier>> = {
  "(Red) Monkey.D.Luffy - Starter Deck 31": st31Dossier,
  "(Green) Roronoa Zoro - Starter Deck 32": st32Dossier,
  "(Blue) Kuzan - Starter Deck 33": st33Dossier,
  "(Purple) Charlotte Katakuri - Starter Deck 34": st34Dossier,
  "(Red/Black) Sabo - Starter Deck 35": st35Dossier,
  "(Yellow) Eustass Kid - Starter Deck 36": st36Dossier,
  "(Red/Blue) Monkey.D.Luffy - Starter Deck 37": st37Dossier,
  "(Blue/Black) Mr.0(Crocodile) - Starter Deck 38": st38Dossier,
  "(Blue/Yellow) Nami - Official Feature Deck": op16NamiDossier,
  "(Black/Yellow) Marshall.D.Teach - Official Feature Deck": op16TeachDossier,
  "(Purple) Enel - Official Feature Deck": op16EnelDossier,
  "(Purple) Sengoku - Official Feature Deck": op16SengokuDossier,
  "(Red/Green) Krieg - Official Feature Deck": op15KriegDossier,
  "(Yellow) Charlotte Linlin - Official Feature Deck": op17LinlinDossier,
  "(Red/Blue) Lucy - Official Feature Deck": op15LucyDossier,
  "(Blue) Rebecca - Official Feature Deck": op15RebeccaDossier,
  "(Black) Imu - Official Feature Deck": op13ImuDossier,
  "(Green/Black) Brook - Official Feature Deck": op15BrookDossier,
  "(Yellow) Monkey.D.Luffy - Official Feature Deck": op15LuffyDossier,
  "(Red/Blue) Nefeltari Vivi - Official Feature Deck": eb03ViviDossier,
  "(Red) Trafalgar Law - Official Feature Deck": op14LawDossier,
  "(Blue/Yellow) Boa Hancock - Official Feature Deck": op14HancockDossier,
  "(Blue) Jinbe - Official Feature Deck": op14JinbeDossier,
  "(Black) Yamato - Official Feature Deck": op16YamatoDossier,
  "(Black) Crocodile - Official Feature Deck": op14CrocodileDossier,
  "(Black/Yellow) Gecko Moria - Official Feature Deck": op14MoriaDossier,
  "(Black/Yellow) Koala - Official Feature Deck": op12KoalaDossier,
  "(Green/Purple) Monkey.D.Luffy - Official Feature Deck": eb02LuffyDossier,
  "(Green/Yellow) Shirahoshi - Official Feature Deck": op11ShirahoshiDossier,
  "(Blue/Purple) Vinsmoke Reiju - Top 32 Regional 2025-09-27":
    op06ReijuRegionalDossier,
  "(Red/Blue) Portgas.D.Ace - Official Feature Deck": op13AceDossier,
  "(Blue/Purple) Sanji - Official Feature Deck": op12SanjiDossier,
  "(Blue/Black) Usopp - Official Feature Deck": op10UsoppDossier,
  "(Green) Jinbe - Official Feature Deck": op11JinbeDossier,
  "(Blue) Buggy - Official Feature Deck": op09BuggyDossier,
  "(Red) Silvers Rayleigh - Official Feature Deck": op12RayleighDossier,
  "(Purple) Donquixote Doflamingo - Official Feature Deck":
    op14DoflamingoDossier,
  "(Red/Purple) Gol.D.Roger - Official Feature Deck": op13RogerDossier,
  "(Green/Blue) Monkey.D.Luffy - Official Feature Deck": op16LuffyDossier,
  "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10":
    op13SaboTcgmmDossier,
  "(Green) Shanks - Official Feature Deck": op17ShanksDossier,
  "(Red) Portgas.D.Ace - Official Feature Deck": op16AceDossier,
  "(Blue) Rocks.D.Xebec - TCG Match Making EB05 2026-11-12 #1":
    op17XebecTcgmmDossier,
  "(Purple/Yellow) Charlotte Pudding - Open OPTCG": op08PuddingDossier,
  "(Green) Roronoa Zoro - OP17 Post-Ban List": op12ZoroPostBanDossier,
  "(Blue) Kuzan - 1st Place Bandai Hiroshima": st33KuzanTournamentDossier,
  "(Blue/Yellow) Boa Hancock - 25th Place ChinoizeCup #105":
    op14HancockTournamentDossier,
  "(Blue) Buggy - TCG Match Making EB05 2026-11-12 #3": op09BuggyTcgmmDossier,
  "(Red) Trafalgar Law - TCGplayer EB-05 Heroines Vol.2":
    op14LawTcgplayerDossier,
  "(Green/Yellow) Nico Robin - TCG Match Making EB05 2026-11-12 #4":
    eb05RobinTcgmmDossier,
  "(Purple/Yellow) Donquixote Rosinante - TCG Match Making EB05 2026-11-12 #9":
    op12RosinanteTcgmmDossier,
  "(Blue) Rocks.D.Xebec - Official Feature Deck": op17XebecDossier,
  "(Black) Monkey.D.Luffy - Official Feature Deck": op17LuffyDossier,
  "(Black) Monkey.D.Luffy - Open OPTCG 2026-11-23": op17LuffyOpenDossier,
  "(Purple) Kaido - Official Feature Deck": op17KaidoDossier,
  "(Purple) Kaido - TCG Match Making EB05 2026-11-12 #5": op17KaidoTcgmmDossier,
  "(Green/Yellow) Yamato - Official Feature Deck": op06YamatoDossier,
  "(Red/Yellow) Jewelry Bonney - Official Feature Deck": eb04BonneyDossier,
  "(Red) Edward.Newgate - Official Feature Deck": op17NewgateDossier,
  "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1":
    op09RobinDossier,
  "(Purple) Monkey.D.Luffy - Starter Deck 18": st18Dossier,
  "(Blue) Ace & Newgate - Starter Deck 22": st22Dossier,
  "(Red) Shanks - Starter Deck 23": st23Dossier,
  "(Purple/Black) Monkey.D.Luffy - Starter Deck 26": st26Dossier,
  "(Black) Marshall.D.Teach - Starter Deck 27": st27Dossier,
  "(Yellow) Monkey.D.Luffy - Starter Deck 29": st29Dossier,
  "(Red/Green) Luffy & Ace - Starter Deck 30": st30Dossier,
  "(Red/Green) Luffy & Ace - 2nd Place CDMX Regional 2026-09-19":
    st30LuffyAceCdmxDossier,
  "(Yellow) Monkey.D.Luffy - 1st Place Store Battle 2026-07-15":
    st29LuffyTournamentDossier,
  "(Purple) Charlotte Katakuri - 1st Place Store Battle 2026-08-02":
    op11KatakuriTournamentDossier,
  "(Purple) Monkey.D.Luffy - 1st Place Store Battle 2026-09-10":
    op05LuffyStoreBattle2026Dossier,
  "(Yellow) Eustass Kid - 1st Place ChinoizeCup #94": op10KidChinoizeDossier,
  "(Green/Yellow) Shirahoshi - 3rd Place ChinoizeCup #125":
    op11ShirahoshiTournamentDossier,
  "(Blue/Purple) Sanji - ChinoizeCup #116": op12SanjiTournamentDossier,
  "(Green/Yellow) Yamato - 1st Place Pirates Party 2026-09-20":
    op06YamatoTournamentDossier,
  "(Yellow) Vegapunk - 1st Place Store Battle 2026-06-19":
    op07VegapunkStoreBattleDossier,
  "(Red) Shanks - 1st Place Store Battle 2026-06-13":
    op09ShanksStoreBattleDossier,
  "(Red/Purple) Gol.D.Roger - 1st Place OPTCGSim 2026-04-22":
    op13RogerTournamentDossier,
  "(Red/Blue) Nefeltari Vivi - 1st Place Store Battle 2026-05-28":
    eb03ViviTournamentDossier,
  "(Purple) Donquixote Doflamingo - 1st Place Store Battle 2026-01-30":
    op14DoflamingoTournamentDossier,
  "(Black/Yellow) Koala - 30th Place ChinoizeCup #113":
    op12KoalaTournamentDossier,
  "(Black/Yellow) Gecko Moria - 5th Place ChinoizeCup #120":
    op14MoriaTournamentDossier,
  "(Green) Shanks - 16th Place Rumble League #9": op17ShanksTournamentDossier,
  "(Purple) Enel - 2nd Place ChinoizeCup 2026-08-25": op15EnelChinoizeDossier,
  "(Red) Silvers Rayleigh - 4th Place ChinoizeCup #124":
    op12RayleighTournamentDossier,
  "(Red/Yellow) Jewelry Bonney - 13th Place ChinoizeCup #104":
    eb04BonneyTournamentDossier,
  "(Blue) Jinbe - 11th Place ChinoizeCup #120": op14JinbeTournamentDossier,
  "(Red/Blue) Portgas.D.Ace - 1st Place OPTCGSim 2026-06-01":
    op13AceTournamentDossier,
  "(Yellow) Enel - TCG Match Making EB05 2026-11-12 #6": op05EnelTcgmmDossier,
  "(Green/Purple) Monkey.D.Luffy - 1st Place Store Championship 2026-04-25":
    eb02LuffyTournamentDossier,
  "(Green) Jinbe - 1st Place Shop Event 2026-09-16": op11JinbeTournamentDossier,
  "(Purple/Black) Monkey.D.Luffy - 1st Place 2v2 2025-06-13":
    op09LuffyTournamentDossier,
  "(Red) Monkey.D.Luffy - Open OPTCG": st21LuffyOpenDossier,
  "(Yellow) Charlotte Linlin - ChinoizeCup #121": op17LinlinTournamentDossier,
  "(Red/Green) Monkey.D.Luffy - TCG Match Making EB05 2026-11-12 #2":
    op13LuffyTcgmmDossier,
  "(Green/Blue) Monkey.D.Luffy - TCGplayer EB-05 Heroines Vol.2":
    op16LuffyTcgplayerDossier,
  "(Red/Black) Koby - Top 16 Wolverhampton Regional 2026-07-19":
    op11KobyRegionalT16Dossier,
  "(Red) Edward.Newgate - ChinoizeCup #115": op17NewgateChinoizeDossier,
  "(Red) Portgas.D.Ace - FlameFlame 2026-10-04": op16AceFlameflameDossier,
  "(Blue) Ace & Newgate - 1st Place Patriot Games 2025-09-07":
    st22AceNewgateTournamentDossier,
  "(Blue) Rebecca - 1st Place Store Battle 2026-04-04":
    op15RebeccaTournamentDossier,
  "(Black) Imu - 1st Place 3on3 2026-11-23": op13ImuTournamentDossier,
  "(Red/Blue) Karoo - VersusTCG OP-18 Pre-release": op18KarooPreviewDossier,
  "(Green/Purple) Franky - Open OPTCG": op18FrankyOpenDossier,
  "(Green) Monkey.D.Luffy - 31st Place ChinoizeCup #136":
    op18LuffyChinoizeDossier,
  "(Blue) Ms. All Sunday - 4th Place ChinoizeCup #136":
    op18AllSundayTournamentDossier,
  "(Purple/Black) Saint Gunko - heartpiratestcg OP-18 Pre-release":
    op18GunkoPreviewDossier,
  "(Black/Yellow) Spandam - tinkerer OP-18 Pre-release":
    op18SpandamPreviewDossier,
};

export const DOSSIER_DECK_IDS: ReadonlySet<string> = new Set(
  Object.keys(dossiers),
);

export function deckStrategyDossier(deckId: string): DeckStrategyDossier {
  return dossiers[deckId] ?? genericDossier(deckId);
}

export function dossierDeckIdsForLeader(leader: string): readonly string[] {
  return Object.keys(dossiers).filter(
    (deckId) => deckManifests[deckId]?.leader === leader,
  );
}

export function deckDossierPrompt(
  deckId: string,
  manifest: DeckManifest,
): object {
  const { counterplay, ...strategy } = deckStrategyDossier(deckId);
  return {
    format: formatLine(manifest),
    strategy,
    howOpponentsBeatThisDeck: counterplay,
    leader: cardForPrompt(manifest.leader),
    cards: Object.entries(manifest.cards)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([cardNumber, count]) => ({
        count,
        ...cardForPrompt(cardNumber),
      })),
  };
}

function cardForPrompt(
  cardNumber: string,
): Omit<CardDefinition, "rules"> & { effect?: string; trigger?: string } {
  const card: Partial<CardDefinition> & Omit<CardDefinition, "rules"> = {
    ...requireKnownCard(cardNumber),
  };
  delete card.rules;
  const text = printedText(cardNumber);
  return text ? { ...card, ...text } : card;
}

function formatLine(manifest: DeckManifest): string {
  return deckFormat(manifest) === "extra"
    ? "Extra Regulation. This list contains printings that have rotated out of Standard, so it is legal only in Extra."
    : "Standard. Every printing in this list is legal in the current Standard format.";
}

export function opponentScoutingPrompt(
  deckId: string,
  manifest: DeckManifest,
): object {
  const strategy = deckStrategyDossier(deckId);
  return {
    scope:
      "Public scouting only. This is a representative archetype profile, not the opponent's submitted deck list, hand, Life, deck order, or exact card counts.",
    leader: cardForPrompt(manifest.leader),
    format: formatLine(manifest),
    archetype: strategy.archetype,
    commonVariants: strategy.commonVariants,
    commonCombos: strategy.commonCombos,
    commonStrategy: strategy.gamePlan,
    likelyPriorities: strategy.priorities,
    counterplay: strategy.counterplay,
    commonKeyCards: strategy.keyCardNumbers.map(cardForPrompt),
    sources: strategy.sources,
  };
}

export function llmMatchContext(
  selfDeckId: string,
  selfManifest: DeckManifest,
  opponentDeckId: string,
  opponentManifest: DeckManifest,
): object {
  return {
    selfDeck: deckDossierPrompt(selfDeckId, selfManifest),
    opponentScouting: opponentScoutingPrompt(opponentDeckId, opponentManifest),
  };
}
