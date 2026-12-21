import type { DeckManifest } from "./index.js";
import { op16EnelManifest } from "./op16-enel-manifest.js";
import { op16SengokuManifest } from "./op16-sengoku-manifest.js";
import { op16NamiManifest } from "./op16-nami-manifest.js";
import { op16TeachManifest } from "./op16-teach-manifest.js";
import { op13SaboTcgmmManifest } from "./op13-sabo-tcgmm-manifest.js";
import { op17ShanksManifest } from "./op17-shanks-manifest.js";
import { op17XebecManifest } from "./op17-xebec-manifest.js";
import { op17KaidoManifest } from "./op17-kaido-manifest.js";
import { op17KaidoTcgmmManifest } from "./op17-kaido-tcgmm-manifest.js";
import { op17LuffyManifest } from "./op17-luffy-manifest.js";
import { op17LuffyOpenManifest } from "./op17-luffy-open-manifest.js";
import { st33KuzanTournamentManifest } from "./st33-kuzan-tournament-manifest.js";
import { op06ReijuRegionalManifest } from "./op06-reiju-regional-manifest.js";
import { op17XebecTcgmmManifest } from "./op17-xebec-tcgmm-manifest.js";
import { op08PuddingManifest } from "./op08-pudding-manifest.js";
import { op12ZoroManifest } from "./op12-zoro-manifest.js";
import { op16AceManifest } from "./op16-ace-manifest.js";
import { op06YamatoManifest } from "./op06-yamato-manifest.js";
import { eb04BonneyManifest } from "./eb04-bonney-manifest.js";
import { op09RobinManifest } from "./op09-robin-manifest.js";
import { op17NewgateManifest } from "./op17-newgate-manifest.js";
import { op15KriegManifest } from "./op15-krieg-manifest.js";
import { op17LinlinManifest } from "./op17-linlin-manifest.js";
import { op15LucyManifest } from "./op15-lucy-manifest.js";
import { op15BrookManifest } from "./op15-brook-manifest.js";
import { op15RebeccaManifest } from "./op15-rebecca-manifest.js";
import { op13ImuManifest } from "./op13-imu-manifest.js";
import { op13RogerManifest } from "./op13-roger-manifest.js";
import { op15LuffyManifest } from "./op15-luffy-manifest.js";
import { eb03ViviManifest } from "./eb03-vivi-manifest.js";
import { op14LawManifest } from "./op14-law-manifest.js";
import { op14HancockManifest } from "./op14-hancock-manifest.js";
import { op14HancockTournamentManifest } from "./op14-hancock-tournament-manifest.js";
import { st29LuffyTournamentManifest } from "./st29-luffy-tournament-manifest.js";
import { op11KatakuriTournamentManifest } from "./op11-katakuri-tournament-manifest.js";
import { op05LuffyStoreBattle2026Manifest } from "./op05-luffy-store-battle-2026-manifest.js";
import { op10KidChinoizeManifest } from "./op10-kid-chinoize-manifest.js";
import { op11ShirahoshiTournamentManifest } from "./op11-shirahoshi-tournament-manifest.js";
import { op12SanjiTournamentManifest } from "./op12-sanji-tournament-manifest.js";
import { op06YamatoTournamentManifest } from "./op06-yamato-tournament-manifest.js";
import { op07VegapunkStoreBattleManifest } from "./op07-vegapunk-store-battle-manifest.js";
import { op09ShanksStoreBattleManifest } from "./op09-shanks-store-battle-manifest.js";
import { op13RogerTournamentManifest } from "./op13-roger-tournament-manifest.js";
import { eb03ViviTournamentManifest } from "./eb03-vivi-tournament-manifest.js";
import { op14DoflamingoTournamentManifest } from "./op14-doflamingo-tournament-manifest.js";
import { op12KoalaTournamentManifest } from "./op12-koala-tournament-manifest.js";
import { op14MoriaTournamentManifest } from "./op14-moria-tournament-manifest.js";
import { op17ShanksTournamentManifest } from "./op17-shanks-tournament-manifest.js";
import { op15EnelChinoizeManifest } from "./op15-enel-chinoize-manifest.js";
import { op12RayleighTournamentManifest } from "./op12-rayleigh-tournament-manifest.js";
import { eb04BonneyTournamentManifest } from "./eb04-bonney-tournament-manifest.js";
import { op14JinbeTournamentManifest } from "./op14-jinbe-tournament-manifest.js";
import { op13AceTournamentManifest } from "./op13-ace-tournament-manifest.js";
import { op05EnelTcgmmManifest } from "./op05-enel-tcgmm-manifest.js";
import { eb02LuffyTournamentManifest } from "./eb02-luffy-tournament-manifest.js";
import { op11JinbeTournamentManifest } from "./op11-jinbe-tournament-manifest.js";
import { op09LuffyTournamentManifest } from "./op09-luffy-tournament-manifest.js";
import { st21LuffyOpenManifest } from "./st21-luffy-open-manifest.js";
import { op17LinlinTournamentManifest } from "./op17-linlin-tournament-manifest.js";
import { op18KarooPreviewManifest } from "./op18-karoo-preview-manifest.js";
import { op18FrankyOpenManifest } from "./op18-franky-open-manifest.js";
import { op18LuffyChinoizeManifest } from "./op18-luffy-chinoize-manifest.js";
import { op18AllSundayTournamentManifest } from "./op18-all-sunday-tournament-manifest.js";
import { op18GunkoPreviewManifest } from "./op18-gunko-preview-manifest.js";
import { op18SpandamPreviewManifest } from "./op18-spandam-preview-manifest.js";
import { st22AceNewgateTournamentManifest } from "./st22-ace-newgate-tournament-manifest.js";
import { op16LuffyTcgplayerManifest } from "./op16-luffy-tcgplayer-manifest.js";
import { op11KobyRegionalT16Manifest } from "./op11-koby-regional-t16-manifest.js";
import { op17NewgateChinoizeManifest } from "./op17-newgate-chinoize-manifest.js";
import { op16AceFlameflameManifest } from "./op16-ace-flameflame-manifest.js";
import { op15RebeccaTournamentManifest } from "./op15-rebecca-tournament-manifest.js";
import { op13ImuTournamentManifest } from "./op13-imu-tournament-manifest.js";
import { op13LuffyTcgmmManifest } from "./op13-luffy-tcgmm-manifest.js";
import { op09BuggyTcgmmManifest } from "./op09-buggy-tcgmm-manifest.js";
import { op12RosinanteTcgmmManifest } from "./op12-rosinante-tcgmm-manifest.js";
import { op14LawTcgplayerManifest } from "./op14-law-tcgplayer-manifest.js";
import { eb05RobinTcgmmManifest } from "./eb05-robin-tcgmm-manifest.js";
import { op14JinbeManifest } from "./op14-jinbe-manifest.js";
import { op16YamatoManifest } from "./op16-yamato-manifest.js";
import { op14CrocodileManifest } from "./op14-crocodile-manifest.js";
import { op14MoriaManifest } from "./op14-moria-manifest.js";
import { op12KoalaManifest } from "./op12-koala-manifest.js";
import { eb02LuffyManifest } from "./eb02-luffy-manifest.js";
import { op11ShirahoshiManifest } from "./op11-shirahoshi-manifest.js";
import { op13AceManifest } from "./op13-ace-manifest.js";
import { op12SanjiManifest } from "./op12-sanji-manifest.js";
import { op10UsoppManifest } from "./op10-usopp-manifest.js";
import { op11JinbeManifest } from "./op11-jinbe-manifest.js";
import { op09BuggyManifest } from "./op09-buggy-manifest.js";
import { op12RayleighManifest } from "./op12-rayleigh-manifest.js";
import { op14DoflamingoManifest } from "./op14-doflamingo-manifest.js";
import { st18LuffyManifest } from "./st18-luffy-manifest.js";
import { st26LuffyManifest } from "./st26-luffy-manifest.js";
import { st27TeachManifest } from "./st27-teach-manifest.js";
import { st22AceNewgateManifest } from "./st22-ace-newgate-manifest.js";
import { st23ShanksManifest } from "./st23-shanks-manifest.js";
import { st29LuffyManifest } from "./st29-luffy-manifest.js";
import { st30LuffyAceManifest } from "./st30-luffy-ace-manifest.js";
import { st30LuffyAceCdmxManifest } from "./st30-luffy-ace-cdmx-manifest.js";
import { st37LuffyManifest } from "./st37-luffy-manifest.js";
import { st38CrocodileManifest } from "./st38-crocodile-manifest.js";

export const tournamentDecks = {
  "(Blue/Yellow) Nami - Official Feature Deck": op16NamiManifest,
  "(Black/Yellow) Marshall.D.Teach - Official Feature Deck": op16TeachManifest,
  "(Purple) Enel - Official Feature Deck": op16EnelManifest,
  "(Red/Black) Sabo - TCG Match Making EB05 2026-11-12 #10":
    op13SaboTcgmmManifest,
  "(Green) Shanks - Official Feature Deck": op17ShanksManifest,
  "(Blue) Rocks.D.Xebec - Official Feature Deck": op17XebecManifest,
  "(Black) Monkey.D.Luffy - Official Feature Deck": op17LuffyManifest,
  "(Red) Portgas.D.Ace - Official Feature Deck": op16AceManifest,
  "(Purple) Kaido - Official Feature Deck": op17KaidoManifest,
  "(Green/Yellow) Yamato - Official Feature Deck": op06YamatoManifest,
  "(Red/Yellow) Jewelry Bonney - Official Feature Deck": eb04BonneyManifest,
  "(Red) Edward.Newgate - Official Feature Deck": op17NewgateManifest,
  "(Purple) Sengoku - Official Feature Deck": op16SengokuManifest,
  "(Red/Green) Krieg - Official Feature Deck": op15KriegManifest,
  "(Red/Blue) Lucy - Official Feature Deck": op15LucyManifest,
  "(Blue) Rebecca - Official Feature Deck": op15RebeccaManifest,
  "(Black) Imu - Official Feature Deck": op13ImuManifest,
  "(Red/Purple) Gol.D.Roger - Official Feature Deck": op13RogerManifest,
  "(Green/Black) Brook - Official Feature Deck": op15BrookManifest,
  "(Yellow) Monkey.D.Luffy - Official Feature Deck": op15LuffyManifest,
  "(Red/Blue) Nefeltari Vivi - Official Feature Deck": eb03ViviManifest,
  "(Red) Trafalgar Law - Official Feature Deck": op14LawManifest,
  "(Blue/Yellow) Boa Hancock - Official Feature Deck": op14HancockManifest,
  "(Blue) Jinbe - Official Feature Deck": op14JinbeManifest,
  "(Black) Yamato - Official Feature Deck": op16YamatoManifest,
  "(Black) Crocodile - Official Feature Deck": op14CrocodileManifest,
  "(Black/Yellow) Gecko Moria - Official Feature Deck": op14MoriaManifest,
  "(Black/Yellow) Koala - Official Feature Deck": op12KoalaManifest,
  "(Green/Purple) Monkey.D.Luffy - Official Feature Deck": eb02LuffyManifest,
  "(Green/Yellow) Shirahoshi - Official Feature Deck": op11ShirahoshiManifest,
  "(Red/Blue) Portgas.D.Ace - Official Feature Deck": op13AceManifest,
  "(Blue/Purple) Sanji - Official Feature Deck": op12SanjiManifest,
  "(Blue/Black) Usopp - Official Feature Deck": op10UsoppManifest,
  "(Green) Jinbe - Official Feature Deck": op11JinbeManifest,
  "(Blue) Buggy - Official Feature Deck": op09BuggyManifest,
  "(Red) Silvers Rayleigh - Official Feature Deck": op12RayleighManifest,
  "(Purple) Donquixote Doflamingo - Official Feature Deck":
    op14DoflamingoManifest,
  "(Yellow) Charlotte Linlin - Official Feature Deck": op17LinlinManifest,
  "(Purple/Yellow) Nico Robin - 2nd Place EU Championship 26-27 S1":
    op09RobinManifest,
  "(Purple) Kaido - TCG Match Making EB05 2026-11-12 #5":
    op17KaidoTcgmmManifest,
  "(Red/Green) Luffy & Ace - 2nd Place CDMX Regional 2026-09-19":
    st30LuffyAceCdmxManifest,
  "(Black) Monkey.D.Luffy - Open OPTCG 2026-11-23": op17LuffyOpenManifest,
  "(Blue) Rocks.D.Xebec - TCG Match Making EB05 2026-11-12 #1":
    op17XebecTcgmmManifest,
  "(Purple/Yellow) Charlotte Pudding - Open OPTCG": op08PuddingManifest,
  "(Green) Roronoa Zoro - OP17 Post-Ban List": op12ZoroManifest,
  "(Blue) Kuzan - 1st Place Bandai Hiroshima": st33KuzanTournamentManifest,
  "(Blue/Purple) Vinsmoke Reiju - Top 32 Regional 2025-09-27":
    op06ReijuRegionalManifest,
  "(Blue/Yellow) Boa Hancock - 25th Place ChinoizeCup #105":
    op14HancockTournamentManifest,
  "(Blue) Buggy - TCG Match Making EB05 2026-11-12 #3": op09BuggyTcgmmManifest,
  "(Red) Trafalgar Law - TCGplayer EB-05 Heroines Vol.2":
    op14LawTcgplayerManifest,
  "(Green/Yellow) Nico Robin - TCG Match Making EB05 2026-11-12 #4":
    eb05RobinTcgmmManifest,
  "(Yellow) Monkey.D.Luffy - 1st Place Store Battle 2026-07-15":
    st29LuffyTournamentManifest,
  "(Purple) Charlotte Katakuri - 1st Place Store Battle 2026-08-02":
    op11KatakuriTournamentManifest,
  "(Purple) Monkey.D.Luffy - 1st Place Store Battle 2026-09-10":
    op05LuffyStoreBattle2026Manifest,
  "(Yellow) Eustass Kid - 1st Place ChinoizeCup #94": op10KidChinoizeManifest,
  "(Green/Yellow) Shirahoshi - 3rd Place ChinoizeCup #125":
    op11ShirahoshiTournamentManifest,
  "(Blue/Purple) Sanji - ChinoizeCup #116": op12SanjiTournamentManifest,
  "(Green/Yellow) Yamato - 1st Place Pirates Party 2026-09-20":
    op06YamatoTournamentManifest,
  "(Yellow) Vegapunk - 1st Place Store Battle 2026-06-19":
    op07VegapunkStoreBattleManifest,
  "(Red) Shanks - 1st Place Store Battle 2026-06-13":
    op09ShanksStoreBattleManifest,
  "(Red/Purple) Gol.D.Roger - 1st Place OPTCGSim 2026-04-22":
    op13RogerTournamentManifest,
  "(Red/Blue) Nefeltari Vivi - 1st Place Store Battle 2026-05-28":
    eb03ViviTournamentManifest,
  "(Purple) Donquixote Doflamingo - 1st Place Store Battle 2026-01-30":
    op14DoflamingoTournamentManifest,
  "(Black/Yellow) Koala - 30th Place ChinoizeCup #113":
    op12KoalaTournamentManifest,
  "(Black/Yellow) Gecko Moria - 5th Place ChinoizeCup #120":
    op14MoriaTournamentManifest,
  "(Green) Shanks - 16th Place Rumble League #9": op17ShanksTournamentManifest,
  "(Purple) Enel - 2nd Place ChinoizeCup 2026-08-25": op15EnelChinoizeManifest,
  "(Red) Silvers Rayleigh - 4th Place ChinoizeCup #124":
    op12RayleighTournamentManifest,
  "(Red/Yellow) Jewelry Bonney - 13th Place ChinoizeCup #104":
    eb04BonneyTournamentManifest,
  "(Blue) Jinbe - 11th Place ChinoizeCup #120": op14JinbeTournamentManifest,
  "(Red/Blue) Portgas.D.Ace - 1st Place OPTCGSim 2026-06-01":
    op13AceTournamentManifest,
  "(Yellow) Enel - TCG Match Making EB05 2026-11-12 #6": op05EnelTcgmmManifest,
  "(Green/Purple) Monkey.D.Luffy - 1st Place Store Championship 2026-04-25":
    eb02LuffyTournamentManifest,
  "(Green) Jinbe - 1st Place Shop Event 2026-09-16":
    op11JinbeTournamentManifest,
  "(Purple/Black) Monkey.D.Luffy - 1st Place 2v2 2025-06-13":
    op09LuffyTournamentManifest,
  "(Red) Monkey.D.Luffy - Open OPTCG": st21LuffyOpenManifest,
  "(Yellow) Charlotte Linlin - ChinoizeCup #121": op17LinlinTournamentManifest,
  "(Red/Green) Monkey.D.Luffy - TCG Match Making EB05 2026-11-12 #2":
    op13LuffyTcgmmManifest,
  "(Purple/Yellow) Donquixote Rosinante - TCG Match Making EB05 2026-11-12 #9":
    op12RosinanteTcgmmManifest,
  "(Green/Blue) Monkey.D.Luffy - TCGplayer EB-05 Heroines Vol.2":
    op16LuffyTcgplayerManifest,
  "(Red/Black) Koby - Top 16 Wolverhampton Regional 2026-07-19":
    op11KobyRegionalT16Manifest,
  "(Red) Edward.Newgate - ChinoizeCup #115": op17NewgateChinoizeManifest,
  "(Red) Portgas.D.Ace - FlameFlame 2026-10-04": op16AceFlameflameManifest,
  "(Blue) Ace & Newgate - 1st Place Patriot Games 2025-09-07":
    st22AceNewgateTournamentManifest,
  "(Blue) Rebecca - 1st Place Store Battle 2026-04-04":
    op15RebeccaTournamentManifest,
  "(Black) Imu - 1st Place 3on3 2026-11-23": op13ImuTournamentManifest,
  "(Red/Blue) Karoo - VersusTCG OP-18 Pre-release": op18KarooPreviewManifest,
  "(Green/Purple) Franky - Open OPTCG": op18FrankyOpenManifest,
  "(Green) Monkey.D.Luffy - 31st Place ChinoizeCup #136":
    op18LuffyChinoizeManifest,
  "(Blue) Ms. All Sunday - 4th Place ChinoizeCup #136":
    op18AllSundayTournamentManifest,
  "(Purple/Black) Saint Gunko - heartpiratestcg OP-18 Pre-release":
    op18GunkoPreviewManifest,
  "(Black/Yellow) Spandam - tinkerer OP-18 Pre-release":
    op18SpandamPreviewManifest,
} as const satisfies Record<string, DeckManifest>;

export const starterDecks = {
  "(Purple) Monkey.D.Luffy - Starter Deck 18": st18LuffyManifest,
  "(Blue) Ace & Newgate - Starter Deck 22": st22AceNewgateManifest,
  "(Red) Shanks - Starter Deck 23": st23ShanksManifest,
  "(Purple/Black) Monkey.D.Luffy - Starter Deck 26": st26LuffyManifest,
  "(Black) Marshall.D.Teach - Starter Deck 27": st27TeachManifest,
  "(Yellow) Monkey.D.Luffy - Starter Deck 29": st29LuffyManifest,
  "(Red/Green) Luffy & Ace - Starter Deck 30": st30LuffyAceManifest,
  "(Red/Blue) Monkey.D.Luffy - Starter Deck 37": st37LuffyManifest,
  "(Blue/Black) Mr.0(Crocodile) - Starter Deck 38": st38CrocodileManifest,
} as const satisfies Record<string, DeckManifest>;

export type TournamentDeckId = keyof typeof tournamentDecks;
export const TOURNAMENT_DECK_IDS = Object.keys(
  tournamentDecks,
) as readonly TournamentDeckId[];

export type StarterDeckId = keyof typeof starterDecks;
export const STARTER_DECK_IDS = Object.keys(
  starterDecks,
) as unknown as readonly [StarterDeckId, StarterDeckId, ...StarterDeckId[]];

export const communityDeckManifests = {
  ...tournamentDecks,
  ...starterDecks,
} as const satisfies Record<string, DeckManifest>;

export type CommunityDeckId = keyof typeof communityDeckManifests;
export const COMMUNITY_DECK_IDS = Object.keys(
  communityDeckManifests,
) as readonly CommunityDeckId[];
