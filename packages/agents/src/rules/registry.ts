import {
  chooseSt31Rules,
  createSt31MulliganModule,
} from "./decks/st31-policy.js";
import {
  createOp16LuffyBoardModule,
  createOp16LuffyCrocodileModule,
  createOp16LuffyPrisonerModule,
  createOp16LuffyMulliganModule,
  createOp16LuffyRulesPolicy,
} from "./decks/op16-luffy-policy.js";
import { OP16_NAMI_RULES } from "./decks/op16-nami-policy.js";
import { createOp16TeachRulesPolicy } from "./decks/op16-teach-policy.js";
import {
  createOp16EnelBlockPolicy,
  createOp16EnelCounterReserveModule,
  createOp16EnelDefensePolicy,
  createOp16EnelDonPostureModule,
  createOp16EnelDoubleAttackDonModule,
  createOp16EnelDoubleAttackGiftModule,
  createOp16EnelGiftGuardModule,
  createOp16EnelMulliganModule,
  createOp16EnelRulesPolicy,
} from "./decks/op16-enel-policy.js";
import {
  createOp13SaboDecideModule,
  createOp13SaboMulliganModule,
  createOp13SaboRulesPolicy,
  isElbaphSaboList,
} from "./decks/op13-sabo-policy.js";
import {
  createOp16AceMulliganModule,
  createOp16AceRulesPolicy,
  createOp16AceDefensePolicy,
} from "./decks/op16-ace-policy.js";
import {
  createEb04BonneyDyingBlockModule,
  createEb04BonneyLifeFloorModule,
  createEb04BonneyMulliganModule,
  createEb04BonneyWallModule,
} from "./decks/eb04-bonney-policy.js";
import {
  createOp09RobinMulliganModule,
  ROBIN_RULES,
} from "./decks/op09-robin-policy.js";
import {
  createSt18LuffyModules,
  createSt18LuffyMulliganModule,
} from "./decks/st18-luffy-policy.js";
import {
  createSt26LuffyModules,
  createSt26LuffyMulliganModule,
} from "./decks/st26-luffy-policy.js";
import {
  createSt27TeachModules,
  createSt27TeachMulliganModule,
  createSt27TeachDefensePolicy,
  createSt27TeachPitchPolicy,
} from "./decks/st27-teach-policy.js";
import { createSt22AceNewgateMulliganModule } from "./decks/st22-ace-newgate-policy.js";
import { createSt23ShanksMulliganModule } from "./decks/st23-shanks-policy.js";
import { ST29_PITCH_ORDER } from "./decks/st29-luffy-policy.js";
import {
  createSt30LuffyAceDefenseModule,
  createSt30LuffyAceMulliganModule,
  createSt30LuffyAceRulesPolicy,
} from "./decks/st30-luffy-ace-policy.js";
import {
  createOp06YamatoGiftModule,
  createOp06YamatoLoadLeaderModule,
  createOp06YamatoMulliganModule,
  createOp06YamatoOtamaModule,
  createOp06YamatoRushModule,
} from "./decks/op06-yamato-policy.js";
import {
  OP16_SENGOKU_RULES,
  createOp16SengokuDefensePolicy,
} from "./decks/op16-sengoku-policy.js";
import {
  createOp15KriegBlockDiscountModule,
  createOp15KriegDeadGiftModule,
  createOp15KriegPayoffKoBlockModule,
  createOp15KriegCounterPolicy,
  createOp15KriegAuraModule,
  createOp15KriegJangoFirstModule,
  createOp15KriegJangoModule,
  createOp15KriegMulliganModule,
} from "./decks/op15-krieg-policy.js";
import {
  createOp13LuffyCounterPolicy,
  createOp13LuffyLeaderPolicy,
  createOp13LuffyMulliganModule,
} from "./decks/op13-luffy-policy.js";
import {
  createOp17LinlinCounterPolicy,
  LINLIN_RULES,
} from "./decks/op17-linlin-policy.js";
import {
  createOp17LuffyBlockPolicy,
  createOp17LuffyCounterPolicy,
  OP17_LUFFY_PITCH_ORDER,
} from "./decks/op17-luffy-policy.js";
import {
  createOp15LucyPitchPolicy,
  createOp15LucyStagePolicy,
  createOp15LucyFreeEventPolicy,
  createOp15LucyCounterPolicy,
  createOp15LucyMulliganModule,
  createOp15LucyStageFirstModule,
  createOp15LucyHandPaymentModule,
  createOp15LucyFireFistPolicy,
  createOp15LucyMementoLineModule,
  createOp15LucyPressModule,
} from "./decks/op15-lucy-policy.js";
import {
  createOp13ImuResetGateModule,
  createOp13ImuResetHoldModule,
  createOp13ImuLeaderModule,
  createOp13ImuThroneMarsModule,
  createOp13ImuDiscardModule,
  createOp13ImuIdleRemovalModule,
  createOp13ImuMulliganModule,
  createOp13ImuThroneModule,
} from "./decks/op13-imu-policy.js";
import {
  createOp15RebeccaCounterPolicy,
  createOp15RebeccaDiscardModule,
  createOp15RebeccaFuelFirstModule,
  createOp15RebeccaKyrosModule,
  createOp15RebeccaLeaderModule,
  createOp15RebeccaMulliganModule,
  createOp15RebeccaOrlumbusModule,
} from "./decks/op15-rebecca-policy.js";
import { createOp15LuffyMulliganModule } from "./decks/op15-luffy-policy.js";
import {
  createOp15BrookCounterPolicy,
  createOp15BrookDeckBudgetModule,
  createOp15BrookRestandModule,
  createOp15BrookTrashChoiceModule,
} from "./decks/op15-brook-policy.js";
import {
  createEb03ViviBounceModule,
  createEb03ViviLeaderModule,
  createEb03ViviMulliganModule,
  createEb03ViviSearchModule,
  EB03_VIVI_DISCARD_ORDER,
} from "./decks/eb03-vivi-policy.js";
import { createOp14HancockMulliganModule } from "./decks/op14-hancock-policy.js";
import {
  createOp10UsoppCounterModule,
  createOp10UsoppDeadRestModule,
  createOp10UsoppRestStageModule,
  createOp10UsoppDiscardModule,
  createOp10UsoppMulliganModule,
  createOp10UsoppRebeccaModule,
  createOp10UsoppSearchModule,
} from "./decks/op10-usopp-policy.js";
import {
  createOp12SanjiBoeufModule,
  createOp12SanjiEventModule,
  createOp12SanjiGateModule,
  createOp12SanjiMulliganModule,
} from "./decks/op12-sanji-policy.js";
import {
  createOp11JinbeCounterModule,
  createOp11JinbeDefendModule,
} from "./decks/op11-jinbe-policy.js";
import {
  createOp14LawGuardModule,
  createOp14LawMulliganModule,
  createOp14LawSwapModule,
} from "./decks/op14-law-policy.js";
import {
  createOp14JinbeBounceModule,
  createOp14JinbeLeaderModule,
  createOp14JinbeMulliganModule,
  OP14_JINBE_PITCH_ORDER,
} from "./decks/op14-jinbe-policy.js";
import { createOp13RogerMulliganModule } from "./decks/op13-roger-policy.js";
import {
  createOp16YamatoCounterPolicy,
  createOp16YamatoDigModule,
  createOp16YamatoHoldEightModule,
  createOp16YamatoMulliganModule,
  createOp16YamatoRecoverModule,
  createOp16YamatoReviveModule,
  createOp16YamatoSetupModule,
  createOp16YamatoSwapModule,
} from "./decks/op16-yamato-policy.js";
import { createOp08PuddingMulliganModule } from "./decks/op08-pudding-policy.js";
import { createOp05EnelMulliganModule } from "./decks/op05-enel-policy.js";
import {
  createOp14CrocodileFodderModule,
  createOp14CrocodileGateModule,
  createOp14CrocodileMulliganModule,
  createOp14CrocodileCounterPolicy,
} from "./decks/op14-crocodile-policy.js";
import {
  createOp14MoriaBankModule,
  createOp14MoriaFodderModule,
  createOp14MoriaGateModule,
  createOp14MoriaMulliganModule,
  createOp14MoriaRevivalModule,
  createOp14MoriaCounterPolicy,
} from "./decks/op14-moria-policy.js";
import {
  createOp09BuggyCounterPolicy,
  createOp09BuggyDiscardModule,
  createOp09BuggyLeaderModule,
  createOp09BuggyMulliganModule,
  createOp09BuggyPlayPickModule,
} from "./decks/op09-buggy-policy.js";
import {
  createEb02LuffyCounterPolicy,
  createEb02LuffyModules,
  createEb02LuffyMulliganModule,
} from "./decks/eb02-luffy-policy.js";
import {
  createOp12KoalaMulliganModule,
  createOp12KoalaRobinModule,
  createOp12KoalaCounterPolicy,
} from "./decks/op12-koala-policy.js";
import {
  createOp11ShirahoshiMulliganModule,
  createOp11ShirahoshiLeaderModule,
  createOp11ShirahoshiLeaderPickModule,
  createOp11ShirahoshiOtohimeModule,
  createOp11ShirahoshiZeusModule,
  createOp11ShirahoshiLeaderDonModule,
} from "./decks/op11-shirahoshi-policy.js";
import {
  createOp06ReijuMulliganModule,
  OP06_REIJU_RULES,
} from "./decks/op06-reiju-policy.js";
import { createEb05RobinMulliganModule } from "./decks/eb05-robin-policy.js";
import { createOp12RosinanteMulliganModule } from "./decks/op12-rosinante-policy.js";
import {
  createOp11KobyCounterPolicy,
  createOp11KobyMulliganModule,
  KOBY_RULES,
} from "./decks/op11-koby-policy.js";
import {
  createOp07VegapunkLeaderFirstModule,
  createOp07VegapunkLeaderModeModule,
  createOp07VegapunkLeaderPickModule,
  createOp07VegapunkMulliganModule,
  createOp07VegapunkSearchModule,
  createOp07VegapunkStageModule,
  createOp07VegapunkTakeTheTriggerModule,
} from "./decks/op07-vegapunk-policy.js";
import {
  ACE_RULES,
  createOp13AceMulliganModule,
} from "./decks/op13-ace-policy.js";
import {
  createOp12RayleighCounterEventsModule,
  createOp12RayleighHancockModule,
  createOp12RayleighMulliganModule,
  createOp12RayleighReachModule,
  createOp12RayleighReserveModule,
  createOp12RayleighSearchModule,
  OP12_RAYLEIGH_PRESS_RULES,
} from "./decks/op12-rayleigh-policy.js";
import {
  createOp14DoflamingoMulliganModule,
  createOp14DoflamingoFinisherModule,
  createOp14DoflamingoRedirectModule,
  OP14_DOFLAMINGO_TRASH_ORDER,
} from "./decks/op14-doflamingo-policy.js";
import {
  createOp17NewgateCostPolicy,
  createOp17NewgateCounterPolicy,
  createOp17NewgateDefensePolicy,
  createOp17NewgateOdenPolicy,
  createOp17NewgateMulliganModule,
} from "./decks/op17-newgate-policy.js";
import {
  createOp17ShanksMulliganModule,
  createOp17ShanksRulesPolicy,
} from "./decks/op17-shanks-policy.js";
import {
  createOp17XebecCounterPolicy,
  createOp17XebecDefensiveTriggerPolicy,
  createOp17XebecDeployPolicy,
  createOp17XebecKeepPayoffPolicy,
  createOp17XebecLethalPumpPolicy,
  createOp17XebecLockPolicy,
  createOp17XebecMulliganModule,
  createOp17XebecRulesPolicy,
  createOp17XebecTrashPolicy,
} from "./decks/op17-xebec-policy.js";
import {
  createOp17KaidoCounterHorizonPolicy,
  createOp17KaidoDefensePolicy,
  createOp17KaidoMulliganModule,
  createOp17KaidoEconomyPolicy,
  createOp17KaidoRulesPolicy,
  createOp17KaidoLeaderFloorPolicy,
  KAIDO_EFFECT_RULES,
  KAIDO_FIELD_LIST_RULES,
} from "./decks/op17-kaido-policy.js";
import {
  createSt32MulliganModule,
  createSt32RulesPolicy,
} from "./decks/st32-policy.js";
import { ST32_PLAY_RULES } from "./decks/st32-cards.js";
import {
  createSt33MulliganModule,
  createSt33RulesPolicy,
  ST33_PLAY_RULES,
} from "./decks/st33-policy.js";
import {
  createSt34MulliganModule,
  createSt34RulesPolicy,
  ST34_PLAY_RULES,
} from "./decks/st34-policy.js";
import {
  createSt35DefensePolicy,
  createSt35MulliganModule,
  ST35_RULES,
} from "./decks/st35-policy.js";
import {
  createSt36MulliganModule,
  createSt36RulesPolicy,
} from "./decks/st36-policy.js";
import { createOp18KarooMulliganModule } from "./decks/op18-karoo-policy.js";
import { createOp18FrankyMulliganModule } from "./decks/op18-franky-policy.js";
import { createOp18LuffyMulliganModule } from "./decks/op18-luffy-policy.js";
import { createOp18AllSundayMulliganModule } from "./decks/op18-all-sunday-policy.js";
import { createOp18GunkoMulliganModule } from "./decks/op18-gunko-policy.js";
import { createOp18SpandamMulliganModule } from "./decks/op18-spandam-policy.js";
import {
  createCounterBudgetModule,
  createCounterEventReserveModule,
  createDeadAttachmentModule,
  createPreCombatAttachmentModule,
  createDeadOpeningPlayModule,
  createDeadGiftActivationModule,
  createRestedDonGiftModule,
  createDeadKeywordGrantModule,
  createInertActivationModule,
  createDeadRampModule,
  createCappedRampModule,
  createInertTriggerModule,
  createDeadRampTriggerModule,
  createDeadBuffTriggerModule,
  createDeadTriggerModule,
  createTriggerDebuffTargetModule,
  createMainDebuffTargetModule,
  createDonReservationModule,
  createAttackOrderModule,
  createClauseSwingModule,
  createAuraAttachmentModule,
  createCounterOverDyingBlockModule,
  createDonThresholdModule,
  createKoReachAttachmentModule,
  createPressThroughBlockersModule,
  createFreeBlockModule,
  LETHAL_CLOSE_RULES,
  COUNTER_SAVE_RULES,
  createNoHopelessAttackModule,
  createAreaReplacementChoiceModule,
  createSearchBlockerModule,
  createHandCostChoiceModule,
  createHandCostOrderModule,
  createEqualCostPlayModule,
  createReplacementBlockerModule,
  createReplacementTempoModule,
  createBoardReplacementModule,
  createOwnBoardRemovalModule,
  createGloriosaBottomModule,
  createThreatRemovalModule,
  createKoPayoffTargetModule,
  createStageReplacementModule,
} from "./format-heuristics.js";
import { heuristicModules, type Heuristic } from "./heuristics.js";
import { RAMP_RULES } from "./strategy/ramp.js";
import { searchValueModules } from "./search-values.js";
import { decideModule, type PolicyModule } from "./policy-module.js";
import { BUILT_IN_STRATEGY_PROFILES } from "./strategy/archetypes.js";
import { compileProfile, resolveProfile } from "./strategy/profile.js";

export const LEADERS = {
  ST31: "ST21-001",
  ST32: "OP12-020",
  ST33: "OP12-040",
  ST34: "OP11-062",
  ST35: "OP13-004",
  ST36: "OP10-099",
  OP16_LUFFY: "OP16-022",
  NAMI: "OP11-041",
  TEACH: "OP16-080",
  ENEL: "OP15-058",
  SHANKS: "OP17-020",
  XEBEC: "OP17-039",
  OP16_ACE: "OP16-001",
  KAIDO: "OP17-058",
  LUFFY_ACE: "ST30-001",
  BONNEY: "EB04-001",
  YAMATO: "OP06-022",
  NEWGATE: "OP17-001",
  ROBIN: "OP09-062",
  SENGOKU: "OP16-060",
  ST18_LUFFY: "OP05-060",
  ST26_LUFFY: "OP09-061",
  ST27_TEACH: "OP09-081",
  ST22_ACE_NEWGATE: "ST22-001",
  ST23_SHANKS: "OP09-001",
  ST29_LUFFY: "ST29-001",
  KRIEG: "OP15-001",
  LINLIN: "OP17-099",
  LUCY: "OP15-002",
  REBECCA: "OP15-039",
  IMU: "OP13-079",
  RED_PURPLE_ROGER: "OP13-003",
  BROOK: "OP15-022",
  OP15_LUFFY: "OP15-098",
  VIVI: "EB03-001",
  RED_LAW: "OP14-001",
  OP14_HANCOCK: "OP14-041",
  OP14_JINBE: "OP14-040",
  BLACK_YAMATO: "OP16-079",
  BLACK_CROCODILE: "OP14-079",
  BLACK_YELLOW_MORIA: "OP14-080",
  BLACK_YELLOW_KOALA: "OP12-081",
  GREEN_PURPLE_LUFFY: "EB02-010",
  GREEN_YELLOW_SHIRAHOSHI: "OP11-022",
  BLUE_PURPLE_REIJU: "OP06-042",
  RED_BLACK_KOBY: "OP11-001",
  YELLOW_VEGAPUNK: "OP07-097",
  RED_BLUE_ACE: "OP13-002",
  BLUE_PURPLE_SANJI: "OP12-041",
  GREEN_JINBE: "OP11-021",
  BLUE_BUGGY: "OP09-042",
  RED_RAYLEIGH: "OP12-001",
  OP14_DOFLAMINGO: "OP14-060",
  BLUE_BLACK_USOPP: "OP10-042",
  PUDDING: "OP08-058",
  YELLOW_ENEL: "OP05-098",
  OP13_LUFFY: "OP13-001",
  ELBAPH_LUFFY: "OP17-079",
  GREEN_YELLOW_ROBIN: "EB05-010",
  PURPLE_YELLOW_ROSINANTE: "OP12-061",
  KAROO: "OP18-001",
  FRANKY: "OP18-021",
  OP18_LUFFY: "OP18-022",
  ALL_SUNDAY: "OP18-041",
  SAINT_GUNKO: "OP18-060",
  SPANDAM: "OP18-079",
} as const;

const EVERY_DECK = "*" as const;

export interface Registration {
  deck: string;
  opponent?: string;
  priority?: number;
  create: () => PolicyModule;
}

const registrations: Registration[] = [];

export function registerPolicy(registration: Registration): void {
  registrations.push(registration);
}

export function policiesForDeck(deck: string): PolicyModule[] {
  return registrations
    .filter((entry) => entry.deck === deck || entry.deck === EVERY_DECK)
    .map((entry, index) => ({
      entry,
      index,
      priority: entry.priority ?? (entry.opponent === undefined ? 0 : 100),
    }))
    .sort(
      (left, right) =>
        right.priority - left.priority || left.index - right.index,
    )
    .map(({ entry }) => {
      const { opponent } = entry;
      const inner = entry.create();
      if (opponent === undefined) return inner;
      return {
        ...inner,
        applies: (context) =>
          context.opponentLeader === opponent &&
          (inner.applies?.(context) ?? true),
      } satisfies PolicyModule;
    });
}

export function registeredDecks(): string[] {
  return [
    ...new Set(
      registrations
        .map((entry) => entry.deck)
        .filter((deck) => deck !== EVERY_DECK),
    ),
  ];
}

const STRATEGY_PRIORITY_BASE = 160;

const MULLIGAN_PRIORITY = 1;

// Re-compile inside create so each agent gets independent module instances with no shared state.
function registerEachCompiled(
  compile: () => PolicyModule[],
  entry: Omit<Registration, "create">,
  decorate: (module: PolicyModule) => PolicyModule = (module) => module,
): void {
  const count = compile().length;
  for (let index = 0; index < count; index += 1) {
    registerPolicy({
      ...entry,
      create: () => decorate(compile()[index]!),
    });
  }
}

function registerStrategyProfiles(): void {
  for (const profile of BUILT_IN_STRATEGY_PROFILES) {
    const leaders = profile.leaders ?? [];
    if (leaders.length === 0) continue;
    const depth = resolveProfile(profile.id).chain.length;
    for (const leader of leaders) {
      registerEachCompiled(() => compileProfile(profile.id), {
        deck: leader,
        priority: STRATEGY_PRIORITY_BASE + depth,
      });
    }
  }
}

function registerFormatRules(
  id: string,
  rules: readonly Heuristic[],
  priority: number,
): void {
  registerEachCompiled(() => heuristicModules(id, rules), {
    deck: EVERY_DECK,
    priority,
  });
}

function registerDeckRules(
  deck: string,
  id: string,
  rules: readonly Heuristic[],
  applies?: PolicyModule["applies"],
): void {
  registerEachCompiled(
    () => heuristicModules(id, rules),
    { deck },
    applies ? (module) => ({ ...module, applies }) : undefined,
  );
}

function registerDeckModules(
  deck: string,
  factories: readonly (() => PolicyModule)[],
  priority?: number,
): void {
  for (const create of factories) {
    registerPolicy({
      deck,
      ...(priority === undefined ? {} : { priority }),
      create,
    });
  }
}

registerPolicy({
  deck: EVERY_DECK,
  priority: 200,
  create: createDonReservationModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 198,
  create: createCounterEventReserveModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 194,
  create: createCounterBudgetModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 197,
  create: createNoHopelessAttackModule,
});
registerFormatRules("lethal-close", LETHAL_CLOSE_RULES, 199);
registerDeckRules(LEADERS.OP16_LUFFY, "counter-save", COUNTER_SAVE_RULES);
registerPolicy({
  deck: EVERY_DECK,
  priority: 195,
  create: createThreatRemovalModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193,
  create: createKoPayoffTargetModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createInertActivationModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createDeadRampModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createCappedRampModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193,
  create: createDeadKeywordGrantModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193.5,
  create: createDeadAttachmentModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193.6,
  create: createPreCombatAttachmentModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193.7,
  create: createDeadOpeningPlayModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193.4,
  create: createRestedDonGiftModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 193.3,
  create: createDeadGiftActivationModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createDeadTriggerModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createTriggerDebuffTargetModule,
});
registerPolicy({
  deck: LEADERS.ST31,
  priority: 196,
  create: createMainDebuffTargetModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createDeadBuffTriggerModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createInertTriggerModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createDeadRampTriggerModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 196,
  create: createStageReplacementModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 192,
  create: createOwnBoardRemovalModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 191,
  create: createBoardReplacementModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 190,
  create: createAreaReplacementChoiceModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 189,
  create: createReplacementTempoModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 189,
  create: createReplacementBlockerModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 188,
  create: createEqualCostPlayModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 190,
  create: createSearchBlockerModule,
});
for (const table of searchValueModules()) {
  registerPolicy({ deck: table.leader, create: table.create });
}
registerPolicy({
  deck: EVERY_DECK,
  priority: 193,
  create: createFreeBlockModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 189,
  create: createCounterOverDyingBlockModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 188,
  create: createAuraAttachmentModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 187,
  create: createAttackOrderModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 187,
  create: createClauseSwingModule,
});
registerPolicy({
  deck: EVERY_DECK,
  priority: 186,
  create: createGloriosaBottomModule,
});
registerPolicy({
  deck: LEADERS.ST35,
  priority: 199,
  create: createDonThresholdModule,
});

registerStrategyProfiles();

for (const leader of [LEADERS.KAIDO, LEADERS.ENEL, LEADERS.ST34]) {
  registerDeckRules(leader, "ramp", RAMP_RULES);
}

registerPolicy({
  deck: LEADERS.ST31,
  priority: MULLIGAN_PRIORITY,
  create: createSt31MulliganModule,
});
registerPolicy({
  deck: LEADERS.ST32,
  priority: MULLIGAN_PRIORITY,
  create: createSt32MulliganModule,
});
registerPolicy({
  deck: LEADERS.ST33,
  priority: MULLIGAN_PRIORITY,
  create: createSt33MulliganModule,
});
registerPolicy({
  deck: LEADERS.ST34,
  priority: MULLIGAN_PRIORITY,
  create: createSt34MulliganModule,
});
registerPolicy({
  deck: LEADERS.ST35,
  priority: MULLIGAN_PRIORITY,
  create: createSt35MulliganModule,
});
registerPolicy({
  deck: LEADERS.ST35,
  priority: MULLIGAN_PRIORITY,
  create: createOp13SaboMulliganModule,
});
registerPolicy({
  deck: LEADERS.ST36,
  priority: MULLIGAN_PRIORITY,
  create: createSt36MulliganModule,
});
registerPolicy({
  deck: LEADERS.OP16_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createOp16LuffyMulliganModule,
});
registerPolicy({
  deck: LEADERS.KAIDO,
  priority: MULLIGAN_PRIORITY,
  create: createOp17KaidoMulliganModule,
});
registerPolicy({
  deck: LEADERS.YAMATO,
  priority: MULLIGAN_PRIORITY,
  create: createOp06YamatoMulliganModule,
});
registerPolicy({
  deck: LEADERS.YAMATO,
  priority: 191,
  create: createOp06YamatoGiftModule,
});
registerPolicy({
  deck: LEADERS.YAMATO,
  priority: 191,
  create: createOp06YamatoRushModule,
});
registerPolicy({
  deck: LEADERS.YAMATO,
  priority: 191,
  create: createOp06YamatoOtamaModule,
});
registerPolicy({
  deck: LEADERS.YAMATO,
  priority: 191,
  create: createOp06YamatoLoadLeaderModule,
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  priority: MULLIGAN_PRIORITY,
  create: createOp17NewgateMulliganModule,
});
registerPolicy({
  deck: LEADERS.ROBIN,
  priority: MULLIGAN_PRIORITY,
  create: createOp09RobinMulliganModule,
});
registerDeckRules(LEADERS.ROBIN, "op09-robin", ROBIN_RULES);
registerPolicy({
  deck: LEADERS.ST18_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createSt18LuffyMulliganModule,
});
registerEachCompiled(() => [...createSt18LuffyModules()], {
  deck: LEADERS.ST18_LUFFY,
});
registerPolicy({
  deck: LEADERS.ST26_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createSt26LuffyMulliganModule,
});
registerPolicy({
  deck: LEADERS.ST27_TEACH,
  priority: MULLIGAN_PRIORITY,
  create: createSt27TeachMulliganModule,
});
registerEachCompiled(() => [...createSt27TeachModules()], {
  deck: LEADERS.ST27_TEACH,
});
registerPolicy({
  deck: LEADERS.ST27_TEACH,
  create: () => decideModule("st27-teach-pitch", createSt27TeachPitchPolicy()),
});
registerPolicy({
  deck: LEADERS.ST27_TEACH,
  create: () =>
    decideModule("st27-teach-defense", createSt27TeachDefensePolicy()),
});
registerEachCompiled(() => [...createSt26LuffyModules()], {
  deck: LEADERS.ST26_LUFFY,
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  create: () =>
    decideModule("op17-newgate-defense", createOp17NewgateDefensePolicy()),
});
registerDeckRules(LEADERS.SENGOKU, "op16-sengoku", OP16_SENGOKU_RULES);
registerPolicy({
  deck: LEADERS.SENGOKU,
  create: () =>
    decideModule("op16-sengoku-defense", createOp16SengokuDefensePolicy()),
});
registerDeckRules(LEADERS.LINLIN, "op17-linlin", LINLIN_RULES);
registerPolicy({
  deck: LEADERS.LINLIN,
  priority: 199,
  create: createKoReachAttachmentModule,
});
registerPolicy({
  deck: LEADERS.LINLIN,
  create: () =>
    decideModule("op17-linlin-counter", createOp17LinlinCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.KRIEG,
  create: () =>
    decideModule("op15-krieg-counter", createOp15KriegCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: () => decideModule("op15-lucy-pitch", createOp15LucyPitchPolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: () => decideModule("op15-lucy-stage", createOp15LucyStagePolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: () =>
    decideModule("op15-lucy-free-event", createOp15LucyFreeEventPolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: () =>
    decideModule("op15-lucy-counter", createOp15LucyCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: createOp15LucyMulliganModule,
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: createOp15LucyStageFirstModule,
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: createOp15LucyHandPaymentModule,
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: () =>
    decideModule("op15-lucy-fire-fist", createOp15LucyFireFistPolicy()),
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: createOp15LucyMementoLineModule,
});
registerPolicy({
  deck: LEADERS.LUCY,
  create: createOp15LucyPressModule,
});

registerPolicy({
  deck: LEADERS.KRIEG,
  create: createOp15KriegDeadGiftModule,
});

registerPolicy({
  deck: LEADERS.KRIEG,
  create: createOp15KriegJangoModule,
});
registerPolicy({
  deck: LEADERS.KRIEG,
  create: createOp15KriegJangoFirstModule,
});
registerPolicy({
  deck: LEADERS.KRIEG,
  create: createOp15KriegAuraModule,
});
registerPolicy({
  deck: LEADERS.KRIEG,
  priority: MULLIGAN_PRIORITY,
  create: createOp15KriegMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP13_LUFFY,
  create: () =>
    decideModule("op13-luffy-leader", createOp13LuffyLeaderPolicy()),
});
registerPolicy({
  deck: LEADERS.OP13_LUFFY,
  create: () =>
    decideModule("op13-luffy-counter", createOp13LuffyCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.OP13_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createOp13LuffyMulliganModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createDonThresholdModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  priority: MULLIGAN_PRIORITY,
  create: createOp10UsoppMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppSearchModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppDiscardModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppRebeccaModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppCounterModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppRestStageModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BLACK_USOPP,
  create: createOp10UsoppDeadRestModule,
});
registerPolicy({
  deck: LEADERS.OP15_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createOp15LuffyMulliganModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  priority: MULLIGAN_PRIORITY,
  create: createOp15RebeccaMulliganModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createOp15RebeccaLeaderModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createOp15RebeccaOrlumbusModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createOp15RebeccaKyrosModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: () =>
    decideModule("op15-rebecca-counter", createOp15RebeccaCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createOp15RebeccaFuelFirstModule,
});
registerPolicy({
  deck: LEADERS.REBECCA,
  create: createOp15RebeccaDiscardModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  priority: MULLIGAN_PRIORITY,
  create: createOp13ImuMulliganModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuThroneModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuLeaderModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuResetGateModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuResetHoldModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuThroneMarsModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuDiscardModule,
});
registerPolicy({
  deck: LEADERS.IMU,
  create: createOp13ImuIdleRemovalModule,
});
registerPolicy({
  deck: LEADERS.BROOK,
  create: createOp15BrookDeckBudgetModule,
});
registerPolicy({
  deck: LEADERS.BROOK,
  create: createOp15BrookTrashChoiceModule,
});
registerPolicy({
  deck: LEADERS.BROOK,
  create: createOp15BrookRestandModule,
});
registerPolicy({
  deck: LEADERS.BROOK,
  create: () =>
    decideModule("op15-brook-counter", createOp15BrookCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.VIVI,
  priority: MULLIGAN_PRIORITY,
  create: createEb03ViviMulliganModule,
});
registerPolicy({
  deck: LEADERS.VIVI,
  create: createEb03ViviLeaderModule,
});
registerPolicy({
  deck: LEADERS.VIVI,
  create: createEb03ViviBounceModule,
});
registerPolicy({
  deck: LEADERS.VIVI,
  create: createEb03ViviSearchModule,
});
registerPolicy({
  deck: LEADERS.VIVI,
  create: () =>
    createHandCostOrderModule("eb03-vivi-discard", EB03_VIVI_DISCARD_ORDER),
});
registerPolicy({
  deck: LEADERS.RED_LAW,
  priority: MULLIGAN_PRIORITY,
  create: createOp14LawMulliganModule,
});
registerPolicy({
  deck: LEADERS.RED_LAW,
  create: createOp14LawSwapModule,
});
registerPolicy({
  deck: LEADERS.RED_LAW,
  create: createOp14LawGuardModule,
});
registerPolicy({
  deck: LEADERS.GREEN_JINBE,
  create: createOp11JinbeCounterModule,
});
registerPolicy({
  deck: LEADERS.GREEN_JINBE,
  create: createOp11JinbeDefendModule,
});
registerPolicy({
  deck: LEADERS.BLUE_PURPLE_SANJI,
  priority: MULLIGAN_PRIORITY,
  create: createOp12SanjiMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLUE_PURPLE_SANJI,
  create: createOp12SanjiEventModule,
});
registerPolicy({
  deck: LEADERS.BLUE_PURPLE_SANJI,
  create: createOp12SanjiGateModule,
});
registerPolicy({
  deck: LEADERS.BLUE_PURPLE_SANJI,
  create: createOp12SanjiBoeufModule,
});
registerPolicy({
  deck: LEADERS.OP14_HANCOCK,
  priority: MULLIGAN_PRIORITY,
  create: createOp14HancockMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP14_JINBE,
  priority: MULLIGAN_PRIORITY,
  create: createOp14JinbeMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP14_JINBE,
  create: createOp14JinbeLeaderModule,
});
registerPolicy({
  deck: LEADERS.OP14_JINBE,
  create: () =>
    createHandCostOrderModule("op14-jinbe-pitch", OP14_JINBE_PITCH_ORDER),
});
registerPolicy({
  deck: LEADERS.OP14_JINBE,
  create: createOp14JinbeBounceModule,
});
registerPolicy({
  deck: LEADERS.OP14_DOFLAMINGO,
  priority: MULLIGAN_PRIORITY,
  create: createOp14DoflamingoMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP14_DOFLAMINGO,
  create: createOp14DoflamingoRedirectModule,
});
registerPolicy({
  deck: LEADERS.OP14_DOFLAMINGO,
  create: () =>
    createHandCostOrderModule(
      "op14-doflamingo-trash",
      OP14_DOFLAMINGO_TRASH_ORDER,
    ),
});
registerPolicy({
  deck: LEADERS.OP14_DOFLAMINGO,
  create: createOp14DoflamingoFinisherModule,
});
registerPolicy({
  deck: LEADERS.RED_PURPLE_ROGER,
  priority: MULLIGAN_PRIORITY,
  create: createOp13RogerMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  priority: MULLIGAN_PRIORITY,
  create: createOp16YamatoMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoSwapModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoSetupModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoHoldEightModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoReviveModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoRecoverModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoDigModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YAMATO,
  create: createOp16YamatoCounterPolicy,
});
registerPolicy({
  deck: LEADERS.BLACK_CROCODILE,
  priority: MULLIGAN_PRIORITY,
  create: createOp14CrocodileMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLACK_CROCODILE,
  create: createOp14CrocodileFodderModule,
});
registerPolicy({
  deck: LEADERS.BLACK_CROCODILE,
  create: createOp14CrocodileGateModule,
});
registerPolicy({
  deck: LEADERS.BLACK_CROCODILE,
  create: createOp14CrocodileCounterPolicy,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  priority: MULLIGAN_PRIORITY,
  create: createOp14MoriaMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  create: createOp14MoriaFodderModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  create: createOp14MoriaGateModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  create: createOp14MoriaBankModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  create: createOp14MoriaRevivalModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_MORIA,
  create: createOp14MoriaCounterPolicy,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_KOALA,
  priority: MULLIGAN_PRIORITY,
  create: createOp12KoalaMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_KOALA,
  create: createOp12KoalaRobinModule,
});
registerPolicy({
  deck: LEADERS.BLACK_YELLOW_KOALA,
  create: createOp12KoalaCounterPolicy,
});
registerPolicy({
  deck: LEADERS.GREEN_PURPLE_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createEb02LuffyMulliganModule,
});
registerEachCompiled(() => [...createEb02LuffyModules()], {
  deck: LEADERS.GREEN_PURPLE_LUFFY,
});
registerPolicy({
  deck: LEADERS.GREEN_PURPLE_LUFFY,
  create: createEb02LuffyCounterPolicy,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  priority: MULLIGAN_PRIORITY,
  create: createOp11ShirahoshiMulliganModule,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  create: createOp11ShirahoshiLeaderModule,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  create: createOp11ShirahoshiLeaderPickModule,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  create: createOp11ShirahoshiOtohimeModule,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  create: createOp11ShirahoshiZeusModule,
});
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_SHIRAHOSHI,
  create: createOp11ShirahoshiLeaderDonModule,
});
registerPolicy({
  deck: LEADERS.BLUE_PURPLE_REIJU,
  priority: MULLIGAN_PRIORITY,
  create: createOp06ReijuMulliganModule,
});
registerDeckRules(LEADERS.BLUE_PURPLE_REIJU, "op06-reiju", OP06_REIJU_RULES);
registerPolicy({
  deck: LEADERS.GREEN_YELLOW_ROBIN,
  priority: MULLIGAN_PRIORITY,
  create: createEb05RobinMulliganModule,
});
registerPolicy({
  deck: LEADERS.PURPLE_YELLOW_ROSINANTE,
  priority: MULLIGAN_PRIORITY,
  create: createOp12RosinanteMulliganModule,
});
registerPolicy({
  deck: LEADERS.KAROO,
  priority: MULLIGAN_PRIORITY,
  create: createOp18KarooMulliganModule,
});
registerPolicy({
  deck: LEADERS.FRANKY,
  priority: MULLIGAN_PRIORITY,
  create: createOp18FrankyMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP18_LUFFY,
  priority: MULLIGAN_PRIORITY,
  create: createOp18LuffyMulliganModule,
});
registerPolicy({
  deck: LEADERS.ALL_SUNDAY,
  priority: MULLIGAN_PRIORITY,
  create: createOp18AllSundayMulliganModule,
});
registerPolicy({
  deck: LEADERS.SAINT_GUNKO,
  priority: MULLIGAN_PRIORITY,
  create: createOp18GunkoMulliganModule,
});
registerPolicy({
  deck: LEADERS.SPANDAM,
  priority: MULLIGAN_PRIORITY,
  create: createOp18SpandamMulliganModule,
});
registerPolicy({
  deck: LEADERS.RED_BLACK_KOBY,
  priority: MULLIGAN_PRIORITY,
  create: createOp11KobyMulliganModule,
});
registerDeckRules(LEADERS.RED_BLACK_KOBY, "op11-koby", KOBY_RULES);
registerPolicy({
  deck: LEADERS.RED_BLACK_KOBY,
  create: createOp11KobyCounterPolicy,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  priority: MULLIGAN_PRIORITY,
  create: createOp07VegapunkMulliganModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkLeaderFirstModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkLeaderPickModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkLeaderModeModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkStageModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkTakeTheTriggerModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_VEGAPUNK,
  create: createOp07VegapunkSearchModule,
});
registerPolicy({
  deck: LEADERS.RED_BLUE_ACE,
  priority: MULLIGAN_PRIORITY,
  create: createOp13AceMulliganModule,
});
registerDeckRules(LEADERS.RED_BLUE_ACE, "op13-ace", ACE_RULES);
registerPolicy({
  deck: LEADERS.BLUE_BUGGY,
  priority: MULLIGAN_PRIORITY,
  create: createOp09BuggyMulliganModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BUGGY,
  create: createOp09BuggyLeaderModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BUGGY,
  create: createOp09BuggyPlayPickModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BUGGY,
  create: createOp09BuggyDiscardModule,
});
registerPolicy({
  deck: LEADERS.BLUE_BUGGY,
  create: createOp09BuggyCounterPolicy,
});
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  priority: MULLIGAN_PRIORITY,
  create: createOp12RayleighMulliganModule,
});
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  create: createOp12RayleighReserveModule,
});
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  create: createOp12RayleighHancockModule,
});
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  create: createOp12RayleighCounterEventsModule,
});
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  create: createOp12RayleighSearchModule,
});
// Priority 175 must stay above aggro's don-threshold, which otherwise hides the attachment.
registerPolicy({
  deck: LEADERS.RED_RAYLEIGH,
  priority: 175,
  create: createOp12RayleighReachModule,
});
// Priority 197.5 must stay above threat-removal, whose prefer otherwise hides the Leader hit.
registerEachCompiled(
  () => heuristicModules("op12-rayleigh-press", OP12_RAYLEIGH_PRESS_RULES),
  { deck: LEADERS.RED_RAYLEIGH, priority: 197.5 },
);
registerPolicy({
  deck: LEADERS.PUDDING,
  priority: MULLIGAN_PRIORITY,
  create: createOp08PuddingMulliganModule,
});
registerPolicy({
  deck: LEADERS.YELLOW_ENEL,
  priority: MULLIGAN_PRIORITY,
  create: createOp05EnelMulliganModule,
});
// Priorities must sit between free-block (193) and counter-over-dying-block (189), with payoff K.O. above discount.
registerPolicy({
  deck: LEADERS.KRIEG,
  priority: 192,
  create: createOp15KriegPayoffKoBlockModule,
});
registerPolicy({
  deck: LEADERS.KRIEG,
  priority: 191,
  create: createOp15KriegBlockDiscountModule,
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  create: () =>
    decideModule("op17-newgate-cost", createOp17NewgateCostPolicy()),
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  create: () =>
    decideModule("op17-newgate-counter", createOp17NewgateCounterPolicy()),
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  priority: 197.5,
  create: createPressThroughBlockersModule,
});
registerPolicy({
  deck: LEADERS.NEWGATE,
  create: () =>
    decideModule("op17-newgate-oden", createOp17NewgateOdenPolicy()),
});

registerPolicy({
  deck: LEADERS.ST31,
  create: () => decideModule("st31", chooseSt31Rules),
});

registerPolicy({
  deck: LEADERS.ST32,
  create: () => decideModule("st32", createSt32RulesPolicy()),
});
registerDeckRules(LEADERS.ST32, "st32", ST32_PLAY_RULES);

registerPolicy({
  deck: LEADERS.ST33,
  create: () => decideModule("st33", createSt33RulesPolicy()),
});
registerDeckRules(LEADERS.ST33, "st33", ST33_PLAY_RULES);
registerPolicy({
  deck: LEADERS.ST34,
  create: () => decideModule("st34", createSt34RulesPolicy()),
});
registerDeckRules(LEADERS.ST34, "st34", ST34_PLAY_RULES);
// OP13-004 fronts both ST-35 and OP-17 Elbaph Sabo; registerDeckRules keys by Leader, so ST35_RULES must gate on visible deck cards.
registerDeckRules(
  LEADERS.ST35,
  "st35",
  ST35_RULES,
  (context) => !isElbaphSaboList(context.observation),
);
registerPolicy({
  deck: LEADERS.ST35,
  create: () => decideModule("st35-defense", createSt35DefensePolicy()),
});
registerPolicy({
  deck: LEADERS.ST35,
  create: createOp13SaboDecideModule,
});
registerPolicy({
  deck: LEADERS.ST35,
  create: createOp13SaboRulesPolicy,
});
registerPolicy({
  deck: LEADERS.ST36,
  create: () => decideModule("st36", createSt36RulesPolicy()),
});
registerDeckModules(
  LEADERS.OP16_LUFFY,
  [
    createOp16LuffyPrisonerModule,
    createOp16LuffyCrocodileModule,
    createOp16LuffyBoardModule,
  ],
  10,
);
registerPolicy({
  deck: LEADERS.OP16_LUFFY,
  create: () => decideModule("op16-luffy", createOp16LuffyRulesPolicy()),
});
registerDeckRules(LEADERS.NAMI, "op16-nami", OP16_NAMI_RULES);
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelRulesPolicy,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: () =>
    decideModule("op16-enel-defense", createOp16EnelDefensePolicy()),
});
registerPolicy({
  deck: LEADERS.ENEL,
  priority: MULLIGAN_PRIORITY,
  create: createOp16EnelMulliganModule,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: () => decideModule("op16-enel-block", createOp16EnelBlockPolicy()),
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelGiftGuardModule,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelDonPostureModule,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelCounterReserveModule,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelDoubleAttackGiftModule,
});
registerPolicy({
  deck: LEADERS.ENEL,
  create: createOp16EnelDoubleAttackDonModule,
});
registerPolicy({
  deck: LEADERS.TEACH,
  create: createOp16TeachRulesPolicy,
});
registerPolicy({
  deck: LEADERS.SHANKS,
  create: createOp17ShanksRulesPolicy,
});

registerPolicy({
  deck: LEADERS.OP16_ACE,
  create: createOp16AceRulesPolicy,
});
registerPolicy({
  deck: LEADERS.OP16_ACE,
  create: () => decideModule("op16-ace-defense", createOp16AceDefensePolicy()),
});

registerPolicy({
  deck: LEADERS.KAIDO,
  create: createOp17KaidoRulesPolicy,
});
// Must run ahead of op17-kaido-defense: both decide Counter, so this overrides it unless disabled via deck:ab.
registerPolicy({
  deck: LEADERS.KAIDO,
  create: () =>
    decideModule(
      "op17-kaido-counter-horizon",
      createOp17KaidoCounterHorizonPolicy(),
    ),
});
registerPolicy({
  deck: LEADERS.KAIDO,
  create: () =>
    decideModule("op17-kaido-defense", createOp17KaidoDefensePolicy()),
});
registerPolicy({
  deck: LEADERS.KAIDO,
  create: createOp17KaidoEconomyPolicy,
});
registerPolicy({
  deck: LEADERS.KAIDO,
  create: createOp17KaidoLeaderFloorPolicy,
});
registerDeckRules(LEADERS.KAIDO, "op17-kaido-effects", KAIDO_EFFECT_RULES);
registerDeckRules(LEADERS.KAIDO, "op17-kaido-field", KAIDO_FIELD_LIST_RULES);
registerPolicy({
  deck: LEADERS.LUFFY_ACE,
  create: createSt30LuffyAceRulesPolicy,
});

registerDeckModules(LEADERS.XEBEC, [
  createOp17XebecRulesPolicy,
  createOp17XebecCounterPolicy,
  createOp17XebecLethalPumpPolicy,
  createOp17XebecDefensiveTriggerPolicy,
  createOp17XebecDeployPolicy,
  createOp17XebecKeepPayoffPolicy,
  createOp17XebecTrashPolicy,
  createOp17XebecLockPolicy,
]);
registerPolicy({
  deck: LEADERS.XEBEC,
  priority: MULLIGAN_PRIORITY,
  create: createOp17XebecMulliganModule,
});
registerDeckModules(LEADERS.ELBAPH_LUFFY, [
  createOp17LuffyBlockPolicy,
  createOp17LuffyCounterPolicy,
]);
registerPolicy({
  deck: LEADERS.ELBAPH_LUFFY,
  create: () =>
    createHandCostOrderModule("op17-luffy-pitch", OP17_LUFFY_PITCH_ORDER),
});
registerPolicy({
  deck: LEADERS.LUFFY_ACE,
  priority: MULLIGAN_PRIORITY,
  create: createSt30LuffyAceMulliganModule,
});
registerPolicy({
  deck: LEADERS.ST22_ACE_NEWGATE,
  priority: MULLIGAN_PRIORITY,
  create: createSt22AceNewgateMulliganModule,
});
registerPolicy({
  deck: LEADERS.ST23_SHANKS,
  priority: MULLIGAN_PRIORITY,
  create: createSt23ShanksMulliganModule,
});
registerPolicy({
  deck: LEADERS.BONNEY,
  priority: MULLIGAN_PRIORITY,
  create: createEb04BonneyMulliganModule,
});
registerPolicy({
  deck: LEADERS.BONNEY,
  create: createEb04BonneyLifeFloorModule,
});
registerPolicy({
  deck: LEADERS.BONNEY,
  create: createEb04BonneyDyingBlockModule,
});
registerPolicy({
  deck: LEADERS.BONNEY,
  create: createHandCostChoiceModule,
});
registerPolicy({
  deck: LEADERS.LUFFY_ACE,
  create: createSt30LuffyAceDefenseModule,
});
registerPolicy({
  deck: LEADERS.ST29_LUFFY,
  create: () => createHandCostOrderModule("st29-luffy-pitch", ST29_PITCH_ORDER),
});
registerPolicy({
  deck: LEADERS.BONNEY,
  create: createEb04BonneyWallModule,
});
registerPolicy({
  deck: LEADERS.SHANKS,
  priority: MULLIGAN_PRIORITY,
  create: createOp17ShanksMulliganModule,
});
registerPolicy({
  deck: LEADERS.OP16_ACE,
  priority: MULLIGAN_PRIORITY,
  create: createOp16AceMulliganModule,
});

export type ModuleScope = "matchup" | "deck" | "strategy" | "format";

export function moduleScopes(): Map<string, ModuleScope> {
  const rank: Record<ModuleScope, number> = {
    matchup: 0,
    deck: 1,
    strategy: 2,
    format: 3,
  };
  const scopes = new Map<string, ModuleScope>();
  for (const entry of registrations) {
    const { id } = entry.create();
    const scope: ModuleScope = id.startsWith("strategy:")
      ? "strategy"
      : entry.deck === EVERY_DECK
        ? "format"
        : entry.opponent !== undefined
          ? "matchup"
          : "deck";
    const existing = scopes.get(id);
    if (existing === undefined || rank[scope] < rank[existing])
      scopes.set(id, scope);
  }
  return scopes;
}
