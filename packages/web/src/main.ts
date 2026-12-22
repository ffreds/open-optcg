import {
  deckManifests,
  findDeckManifest,
  SEALED_LEADER,
  type DeckManifest,
} from "@one-piece-sim/decks";
import type { PlayerId } from "@one-piece-sim/protocol";
import { workerScriptUrl } from "./worker-url.js";
import { closeCatalogMenus, EMPTY_CATALOG_FILTER } from "./catalog.js";
import { hydrateIcons } from "./icons.js";
import {
  bindCardDetailDialog,
  bindImportDialog,
  renderCardDetailDialog,
  renderImportDialog,
  toggleAppDialog,
  type ObservedPowerDetails,
} from "./dialogs.js";
import { valueOfOptional } from "./dom.js";
import {
  deckLabel,
  deckLeaderName,
  deckManifestFor,
  leaderColors,
  type SavedDeck,
} from "./deck-labels.js";
import { deckGroups, leaderTitle } from "./deck-select.js";
import {
  BrowserGameController,
  type MatchConfig,
  type SavedMatch,
} from "./controller.js";
import { inspectExportedMatch, type RawLlmRecord } from "./diagnostics.js";
import { parseScorerReview, type ScorerReview } from "./scorer-review.js";
import { forgetMatch, rememberMatch, resumableMatch } from "./match-resume.js";
import { rememberedSetupDecks, rememberSetupDecks } from "./setup-decks.js";
import { replayTurnStarts, replayViewer, takeoverConfig } from "./replay.js";
import { beginSimulation } from "./simulate.js";
import { settleTurnOrder } from "./turn-order.js";
import { boardViewer } from "./viewer.js";
import { loadBuiltInPrintedText } from "./assets.js";
import { loadPrintedText, onPrintedTextChange } from "@one-piece-sim/cards";
import * as analyticsScreen from "./screens/analytics.js";
import type { AnalyticsContext, AnalyticsState } from "./screens/analytics.js";
import * as editorScreen from "./screens/editor.js";
import type { EditorContext, EditorState } from "./screens/editor.js";
import * as sealedScreen from "./screens/sealed.js";
import { playHeadlessTables } from "./swiss-tables.js";
import type { SealedContext, SealedState } from "./screens/sealed.js";
import * as homeScreen from "./screens/home.js";
import type { HomeContext } from "./screens/home.js";
import {
  learnedModelIsFetched,
  learnedModelText,
  sendLearnedModel,
} from "./learned-model.js";
import * as setupScreen from "./screens/setup.js";
import type { SeatPilot, SetupContext } from "./screens/setup.js";
import { createBattleScreen, type BattleContext } from "./screens/battle.js";
import {
  initialBattleState,
  type BattleState,
} from "./screens/battle-state.js";

const appElement = document.querySelector<HTMLDivElement>("#app");
if (!appElement) throw new Error("MISSING_APP_ROOT");
const app: HTMLDivElement = appElement;

/**
 * Root wiring for the screen modules under `screens/`: owns shared state,
 * routes between screens, and passes each screen its slice and context.
 */

/**
 * Named decks the user saved from the deck editor, keyed by their `CUSTOM-`
 * id. Every save is written to localStorage, so a deck outlives the session
 * and shows up as an option in the deck selects next time the page opens.
 */
const SAVED_DECKS_KEY = "open-optcg.saved-decks";
const SAVED_DECK_ID_COUNTER_KEY = "open-optcg.saved-decks.counter";

function loadSavedDecks(): Record<string, SavedDeck> {
  try {
    const raw = localStorage.getItem(SAVED_DECKS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const decks: Record<string, SavedDeck> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (
        !id.startsWith("CUSTOM-") ||
        typeof value !== "object" ||
        value === null
      )
        continue;
      const entry = value as {
        name?: unknown;
        deck?: unknown;
      };
      if (typeof entry.name !== "string") continue;
      const deck = entry.deck;
      if (typeof deck !== "object" || deck === null) continue;
      const manifest = deck as {
        id?: unknown;
        leader?: unknown;
        cards?: unknown;
      };
      if (
        typeof manifest.id !== "string" ||
        typeof manifest.leader !== "string" ||
        typeof manifest.cards !== "object" ||
        manifest.cards === null
      )
        continue;
      decks[id] = {
        name: entry.name,
        deck: manifest as DeckManifest,
      };
    }
    return decks;
  } catch {
    return {};
  }
}

function persistSavedDecks(): void {
  try {
    localStorage.setItem(SAVED_DECKS_KEY, JSON.stringify(store.savedDecks));
  } catch {
    // Storage full or blocked — the deck still works for this session.
  }
}

/** Where each seat starts, and where it falls back to when the deck it was
    set to is deleted. */
const DEFAULT_SETUP_DECKS: Record<PlayerId, string> = {
  p1: "(Red) Monkey.D.Luffy - Starter Deck 31",
  p2: "(Yellow) Eustass Kid - Starter Deck 36",
};

/**
 * Forget a deck the player saved.
 *
 * A seat set to it cannot stay there -- the deck is about to stop existing --
 * so it falls back to that seat's default, and the analytics page forgets the
 * games it played: their results are about a deck nobody can open again.
 */
function deleteSavedDeck(deckId: string): void {
  if (!store.savedDecks[deckId]) return;
  // In place, not a fresh object: every screen's context holds a reference to
  // this same record, so reassigning it would leave them all on the old one.
  Reflect.deleteProperty(store.savedDecks, deckId);
  persistSavedDecks();
  for (const seat of ["p1", "p2"] as const) {
    if (store.setupDecks[seat] === deckId) {
      store.setupDecks[seat] = DEFAULT_SETUP_DECKS[seat];
    }
  }
  analyticsScreen.forgetSimulated(
    store.analytics,
    (game) => game.firstDeck === deckId || game.secondDeck === deckId,
  );
}

/** A fresh, unique `CUSTOM-` id that no saved deck already owns. */
function nextCustomDeckId(): string {
  let counter = Number(localStorage.getItem(SAVED_DECK_ID_COUNTER_KEY) ?? "0");
  let id: string;
  do {
    counter += 1;
    id = `CUSTOM-${counter.toString(36).toUpperCase()}`;
  } while (store.savedDecks[id]);
  try {
    localStorage.setItem(SAVED_DECK_ID_COUNTER_KEY, String(counter));
  } catch {
    // Ignore: the id still works for this session.
  }
  return id;
}

/** Root state shared across screens, plus one slice per screen. */
interface Store {
  /** The match on screen. */
  game: BrowserGameController | null;
  worker: Worker;
  savedDecks: Record<string, SavedDeck>;
  setupDecks: Record<PlayerId, string>;
  /** Who plays each seat in a local match. Two agents is a match to watch;
      two people is one screen passed between them. */
  seatPilots: Record<PlayerId, SeatPilot>;
  /** The card shown in the "Card details" popup — shared by the deck
      editor's catalog and any in-game card that's clickable but not
      actionable, like a mulligan preview. The two screens never render at
      once, so one field is simpler than threading a duplicate through both. */
  cardDetailCard: string | null;
  /** The board instance the popup was raised from, when the card is in play.
      See `CardDetailState`. */
  cardDetailInstance: string | null;
  /** Whether the "Import a deck list" modal is open. */
  importDialogOpen: boolean;
  /** The deck list textarea's contents, kept in state so an import error
      (which re-renders the whole page) doesn't wipe out what the player
      typed. */
  importDraft: string;
  /** Which screen opened the import dialog, so one shared dialog can apply
      the parsed list to either the constructed deck editor or a sealed run. */
  importTarget: "editor" | "sealed";
  /** Parse-error text shown inside the import dialog itself. */
  importMessage: string;
  battle: BattleState;
  editor: EditorState;
  sealed: SealedState;
  analytics: AnalyticsState;
}

/** Set once a fetched learned model has failed to arrive; see `learnedModelAvailable`. */
let learnedModelMissing = false;

const initialSavedDecks = loadSavedDecks();

const mainWorkerUrl = workerScriptUrl(__WORKER_SOURCE__);
const mainWorker = new Worker(mainWorkerUrl);
URL.revokeObjectURL(mainWorkerUrl);

const store: Store = {
  game: null,
  worker: mainWorker,
  savedDecks: initialSavedDecks,
  setupDecks: rememberedSetupDecks(localStorage, DEFAULT_SETUP_DECKS, (id) =>
    Boolean(findDeckManifest(id) ?? initialSavedDecks[id]),
  ),
  seatPilots: { p1: "you", p2: "ai" },
  cardDetailCard: null,
  cardDetailInstance: null,
  importDialogOpen: false,
  importDraft: "",
  importTarget: "editor",
  importMessage: "",
  battle: initialBattleState(),
  editor: {
    target: null,
    deck: null,
    filter: { ...EMPTY_CATALOG_FILTER },
    sort: "cost",
    message: "",
    deckName: "",
    savedDeckId: null,
    catalogScrollTop: 0,
    stage: "edit",
    leaderDialogOpen: false,
    nameDialogOpen: false,
    nameMessage: "",
    replaceConfirmedFor: null,
    overviewOpen: true,
  },
  sealed: sealedScreen.emptyState(),
  analytics: analyticsScreen.emptyState(),
};

function randomSeed(): string {
  const values = new Uint32Array(2);
  crypto.getRandomValues(values);
  return `match-${values[0]!.toString(16)}${values[1]!.toString(16)}`;
}

/** Whose deck colours each half of the mat: yours and theirs. */
function matDecks(): { self: DeckManifest; opponent: DeckManifest } {
  const deckFor = (player: PlayerId, deckId: string): DeckManifest =>
    (deckId.startsWith("CUSTOM-") || deckId.startsWith("SEALED-")
      ? (store.game?.config[`${player}CustomDeck`] ??
        store.savedDecks[deckId]?.deck)
      : findDeckManifest(deckId)) ??
    deckManifests["(Red) Monkey.D.Luffy - Starter Deck 31"]!;
  if (!store.game) {
    const p1Deck =
      valueOfOptional("p1-deck") ?? "(Red) Monkey.D.Luffy - Starter Deck 31";
    const p2Deck =
      valueOfOptional("p2-deck") ?? "(Yellow) Eustass Kid - Starter Deck 36";
    return {
      self: deckFor("p1", p1Deck),
      opponent: deckFor("p2", p2Deck),
    };
  }
  // The seat the board is drawn from, not "the human seat": with a person in
  // both of them the board changes hands at the turn, and the mat has to go
  // with it or the second player plays their turn on the first one's colours.
  // A spectator's fixed side is the same question and the same answer.
  const self = boardViewer(
    store.game.config,
    store.battle.replay?.viewer ?? store.battle.simulation?.viewer ?? null,
    store.game.activeObservation.activePlayer,
  );
  return {
    self: deckFor(self, store.game.config[`${self}Deck`]),
    opponent: deckFor(
      self === "p1" ? "p2" : "p1",
      store.game.config[self === "p1" ? "p2Deck" : "p1Deck"],
    ),
  };
}

/**
 * A Leader may bring its own mat art rather than take the colour recipe. This
 * is the pairing: a Leader's card number to the key its art is filed under, in
 * packages/web/src/assets/sprite-<key>.webp and in styles/mat-skins.css. A
 * Leader that names no art keeps the colour mat, which is most of them.
 *
 * Keyed on the Leader rather than the deck list because the mat belongs to the
 * Leader: a custom or sealed deck built around one sits on the same mat as the
 * shipped list does, which is what a player picking that Leader expects.
 */
const LEADER_MATS: Readonly<Record<string, string>> = {
  "ST21-001": "ST31",
  "OP17-039": "XEBEC",
  "OP14-020": "MIHAWK",
};

function setMat(
  attribute: "data-self-mat" | "data-opp-mat",
  mat?: string,
): void {
  const root = document.documentElement;
  if (mat === undefined) root.removeAttribute(attribute);
  else root.setAttribute(attribute, mat);
}

function applyTheme(): void {
  const decks = matDecks();
  const [self, selfSecondary] = leaderColors(decks.self);
  const [opponent, opponentSecondary] = leaderColors(decks.opponent);
  document.documentElement.dataset.theme = self;
  document.documentElement.dataset.themeSecondary = selfSecondary;
  document.documentElement.dataset.themeDual = String(self !== selfSecondary);
  document.documentElement.dataset.oppTheme = opponent;
  document.documentElement.dataset.oppThemeSecondary = opponentSecondary;
  document.documentElement.dataset.oppThemeDual = String(
    opponent !== opponentSecondary,
  );
  // Absent, not empty: the wash in mat-skins.css keys off the attribute being
  // there at all, so a deck with no painting must not leave one behind.
  setMat("data-self-mat", LEADER_MATS[decks.self.leader]);
  setMat("data-opp-mat", LEADER_MATS[decks.opponent.leader]);
  // The Sealed Leader answers to every colour, so its mat and card back get a
  // genuine six-colour treatment instead of the two leader colours other
  // decks pick a mat theme from.
  document.documentElement.toggleAttribute(
    "data-self-rainbow",
    decks.self.leader === SEALED_LEADER,
  );
  document.documentElement.toggleAttribute(
    "data-opp-rainbow",
    decks.opponent.leader === SEALED_LEADER,
  );
}

function goHome(): void {
  // A Swiss round's match goes back to its event, recorded, rather than home.
  if (sealedScreen.playingEventRound(store.sealed)) {
    const observation = store.game?.activeObservation;
    sealedScreen.finishRound(
      store.sealed,
      sealedDeps,
      observation?.phase === "finished" ? (observation.winner ?? null) : null,
    );
    showSealedLobby();
    return;
  }
  showHome();
}

/* ---------------------------------------------------------------------------
   The match view

   The board itself lives in ./screens/battle.ts. It is built once, closing
   over the battle slice it owns plus the pieces it shares -- the live match,
   the AI worker, the card-detail popup, the theme and the way home.
   ------------------------------------------------------------------------ */

const battleDeps: BattleContext = {
  match: store,
  worker: store.worker,
  cardDetail: store,
  applyTheme,
  goHome,
  takeSeat,
  onBoardPainted: () => {
    // After the paint, not before: the board may still take a forced pass or
    // two on its way to the screen, and the position remembered should be the
    // one shown. Not a replay: the remembered match is the one to be picked
    // back up, and a trace being watched is nobody's match to resume.
    if (store.game && !store.battle.replay)
      rememberMatch(localStorage, store.game);
  },
  renderCardDetailDialog: (powerDetails?: ObservedPowerDetails) =>
    renderCardDetailDialog(store, powerDetails),
  bindCardDetailDialog: (rerender) => {
    bindCardDetailDialog(store, rerender);
  },
  app,
};

const battle = createBattleScreen(store.battle, battleDeps);

/** Why the remembered match could not be resumed, until the next attempt. */
let resumeNotice: string | null = null;

/**
 * The ways to play the landing page offers. 1v1 is the staple; sealed is one
 * format beside it, listed rather than hardcoded so another set's sealed or a
 * limited-time event is an entry here plus a screen, not a rewrite of the
 * page (see ./screens/home.ts).
 */
const homeDeps: HomeContext = {
  resumable: () => {
    const remembered = resumableMatch(localStorage);
    if (!remembered) return null;
    const { config } = remembered.save;
    // Leaders rather than deck ids: "Monkey.D.Luffy vs Eustass Kid" fits a
    // phone's banner where two full deck names do not, and a deck the player
    // built keeps the name they gave it.
    const name = (deck: string): string => {
      const leader = deckLeaderName(deck, store.savedDecks);
      return leader === "—" ? deckLabel(deck, store.savedDecks) : leader;
    };
    return {
      turn: remembered.turn,
      p1Deck: name(config.p1Deck),
      p2Deck: name(config.p2Deck),
    };
  },
  resume: () => {
    const remembered = resumableMatch(localStorage);
    if (!remembered) return;
    resumeNotice = null;
    try {
      resetBattleState();
      loadSave(remembered.save);
    } catch (error) {
      // A save from a build whose rules have since changed replays into an
      // illegal action somewhere in the middle. The file was right when it was
      // written; this build simply cannot reach the same position, and the
      // offer is dropped rather than made again on the next visit.
      forgetMatch(localStorage);
      store.game = null;
      resumeNotice = `That match could not be picked up again: ${error instanceof Error ? error.message : String(error)}`;
      showHome();
    }
  },
  resumeNotice: () => resumeNotice,
  modes: [
    {
      id: "1v1",
      icon: "swords",
      title: "1v1 match",
      blurb: "Pick two decks, choose an opponent, and play a full match.",
      art: true,
      open: () => {
        showSetup();
      },
    },
    {
      id: "sealed",
      icon: "sparkles",
      title: "Sealed",
      blurb:
        "Open boosters from any supported set, build a 40-card deck, and play a seeded match.",
      art: true,
      open: () => {
        showSealedLobby();
      },
    },
  ],
};

/** Reset transient match/battle state while preserving monotonic session counters. */
function resetBattleState(
  importedRecords: readonly RawLlmRecord[] = [],
  overrides: Partial<BattleState> = {},
): void {
  const fresh: Partial<BattleState> = initialBattleState();
  delete fresh.llmDebugRecords;
  delete fresh.agentSession;
  delete fresh.workerSequence;
  store.battle.llmDebugRecords.splice(
    0,
    store.battle.llmDebugRecords.length,
    ...importedRecords,
  );
  Object.assign(store.battle, fresh, {
    agentSession: store.battle.agentSession + 1,
    workerSequence: store.battle.workerSequence + 1,
    ...overrides,
  });
  store.cardDetailCard = null;
  store.cardDetailInstance = null;
}

/** Leaving a match for any menu screen abandons the AI's turn loop. */
function leaveMatch(): void {
  store.game = null;
  resetBattleState();
}

/**
 * The landing page is the 1v1 lobby.
 *
 * 1v1 is the one mode that ships, so a player lands on it rather than on a
 * choice of one. The fan of modes -- sealed beside 1v1 -- stays
 * as code behind `#modes`, for the formats that are not shipped yet and the
 * tests that drive them; nothing on the page leads there.
 */
function showHome(): void {
  if (window.location.hash !== "#modes") {
    showSetup();
    return;
  }
  leaveMatch();
  app.innerHTML = homeScreen.render(homeDeps);
  // Bound before the icons are hydrated, not after: binding is what points
  // each painted mode card at its image, and a mode with no painting is
  // rewritten there as a composed card whose icon still needs hydrating.
  homeScreen.bind(homeDeps);
  hydrateIcons();
}

const setupDeps: SetupContext = {
  savedDecks: store.savedDecks,
  setupDecks: store.setupDecks,
  seatPilots: store.seatPilots,
  refreshLobby: () => {
    renderSetup();
  },
  persistSetupDecks,
  scorerAvailable: learnedModelAvailable,
  randomSeed,
  applyTheme,
  beginMatch,
  bindTraceImport: bindImport,
  landing: {
    render: () => homeScreen.renderLanding(homeDeps),
    bind: () => {
      homeScreen.bindLanding(homeDeps);
    },
  },
  simulateMatchup: (games) => {
    showAnalytics();
    analyticsScreen.simulate(store.analytics, analyticsDeps, games);
  },
  editDeck: (target, basedOn) => {
    openDeckEditor(target, basedOn);
  },
  deleteDeck: deleteSavedDeck,
  startTournament: () => {
    const yours = deckManifestFor(store.setupDecks.p1, store.savedDecks);
    if (!yours) return;
    const field = deckGroups([])[1]!.deckIds.flatMap((id) => {
      const deck = findDeckManifest(id);
      return deck ? [{ name: leaderTitle(deck.leader), deck }] : [];
    });
    sealedScreen.enterConstructedEvent(store.sealed, sealedDeps, yours, field);
    showSealedLobby();
  },
};

function renderSetup(): void {
  // Every other way a pick changes -- a deck saved from the editor, a deleted
  // save falling back to the default -- comes back through the lobby here.
  persistSetupDecks();
  app.innerHTML = setupScreen.render(setupDeps);
  hydrateIcons();
  setupScreen.bind(setupDeps);
}

function showSetup(): void {
  leaveMatch();
  renderSetup();
}

function persistSetupDecks(): void {
  rememberSetupDecks(localStorage, store.setupDecks);
}

/** Pull the lobby's two deck fields into {@link Store.setupDecks}. */
function readDeckSelects(): void {
  store.setupDecks.p1 = valueOfOptional("p1-deck") ?? store.setupDecks.p1;
  store.setupDecks.p2 = valueOfOptional("p2-deck") ?? store.setupDecks.p2;
}

function beginMatch(config: MatchConfig): void {
  void settleTurnOrder(config).then(startMatch);
}

function startMatch(config: MatchConfig): void {
  store.game = new BrowserGameController(config);
  resetBattleState([], { simulation: beginSimulation(config) });
  applyTheme();
  battle.render();
}

/**
 * Open the deck editor for one seat.
 *
 * `basedOn` is the deck to load: a saved deck opens as itself, and a format
 * deck opens as a copy to build from -- which is how the lobby's picker doubles
 * as a way to read a preset list. Without it the editor opens empty, with no
 * Leader and no cards: "build your own deck" used to start as a copy of
 * whatever was selected, which meant deleting fifty cards before adding one.
 */
function openDeckEditor(target: PlayerId, basedOn?: string): void {
  readDeckSelects();
  store.editor.target = target;
  const saved = basedOn ? store.savedDecks[basedOn] : undefined;
  const manifest =
    basedOn && !saved ? findDeckManifest(basedOn) : (saved?.deck ?? undefined);
  store.editor.deck = manifest
    ? { leader: manifest.leader, cards: { ...manifest.cards } }
    : { leader: "", cards: {} };
  store.editor.savedDeckId = saved && basedOn ? basedOn : null;
  // Named only when the deck already has a name of its own. A copy of a preset,
  // like a deck from scratch, is named in the save dialog.
  store.editor.deckName = saved?.name ?? "";
  store.editor.filter = { ...EMPTY_CATALOG_FILTER };
  closeCatalogMenus();
  store.editor.message = "";
  store.editor.nameMessage = "";
  store.editor.replaceConfirmedFor = null;
  store.editor.nameDialogOpen = false;
  // No Leader means no card pool, so a deck started from nothing opens on the
  // choice of how to get one, ahead of the editor itself.
  store.editor.stage = store.editor.deck.leader ? "edit" : "choose";
  store.editor.leaderDialogOpen = false;
  store.cardDetailCard = null;
  store.cardDetailInstance = null;
  store.editor.catalogScrollTop = 0;
  renderEditor();
}

/* ---------------------------------------------------------------------------
   Sealed mode

   The page itself lives in ./screens/sealed.ts; this is the wiring that
   gives it the store slice it owns plus the shared pieces (the shared
   dialogs, match launch, navigation) it does not.
   ------------------------------------------------------------------------ */

const sealedDeps: SealedContext = {
  renderCardDetailDialog: (powerDetails?: ObservedPowerDetails) =>
    renderCardDetailDialog(store, powerDetails),
  bindCardDetailDialog: (rerender) => {
    bindCardDetailDialog(store, rerender);
  },
  renderImportDialog: () => renderImportDialog(store),
  bindImportDialog: (hostRerender, onImported) => {
    bindImportDialog(store, hostRerender, onImported);
  },
  openImportDialog: () => {
    store.importTarget = "sealed";
    store.importDialogOpen = true;
    store.importMessage = "";
  },
  applyTheme,
  beginMatch,
  randomSeed,
  scorerAvailable: learnedModelAvailable,
  rerender: () => {
    if (store.sealed.event) showSealedLobby();
    else if (store.sealed.run) renderSealedBuilder();
    else showSealedLobby();
  },
  goHome,
  playTables: playHeadlessTables,
};

function showSealedLobby(): void {
  store.game = null;
  battle.clearSelection();
  // An event in progress is where sealed opens until it is left.
  if (store.sealed.event) {
    app.innerHTML = sealedScreen.renderEvent(store.sealed);
    hydrateIcons();
    sealedScreen.bindEvent(store.sealed, sealedDeps);
    return;
  }
  store.sealed.message = "";
  app.innerHTML = sealedScreen.renderLobby(store.sealed, sealedDeps);
  hydrateIcons();
  sealedScreen.bindLobby(store.sealed, sealedDeps);
}

function renderSealedBuilder(): void {
  if (!store.sealed.run) {
    showSealedLobby();
    return;
  }
  store.sealed.catalogScrollTop =
    document.querySelector<HTMLElement>(".card-catalog")?.scrollTop ??
    store.sealed.catalogScrollTop;
  sealedScreen.normalizeOpponentController(store.sealed, sealedDeps);
  app.innerHTML = sealedScreen.renderBuilder(store.sealed, sealedDeps);
  hydrateIcons();
  sealedScreen.bindBuilder(store.sealed, sealedDeps);
  const catalog = document.querySelector<HTMLElement>(".card-catalog");
  if (catalog) catalog.scrollTop = store.sealed.catalogScrollTop;
}

const editorDeps: EditorContext = {
  savedDecks: store.savedDecks,
  setupDecks: store.setupDecks,
  renderCardDetailDialog: (powerDetails?: ObservedPowerDetails) =>
    renderCardDetailDialog(store, powerDetails),
  bindCardDetailDialog: (rerender) => {
    bindCardDetailDialog(store, rerender);
  },
  clearCardDetail: () => {
    store.cardDetailCard = null;
    store.cardDetailInstance = null;
  },
  renderImportDialog: () => renderImportDialog(store),
  bindImportDialog: (hostRerender, onImported) => {
    bindImportDialog(store, hostRerender, onImported);
  },
  openImportDialog: () => {
    store.importTarget = "editor";
    store.importDialogOpen = true;
    store.importMessage = "";
  },
  nextCustomDeckId,
  persistSavedDecks,
  forgetSimulatedFor: (deckId) => {
    analyticsScreen.forgetSimulated(
      store.analytics,
      (game) => game.firstDeck === deckId || game.secondDeck === deckId,
    );
  },
  rerender: renderEditor,
  goToSetup: showSetup,
};

function renderEditor(): void {
  if (!store.editor.target || !store.editor.deck) {
    showSetup();
    return;
  }
  store.editor.catalogScrollTop =
    document.querySelector<HTMLElement>(".card-catalog")?.scrollTop ??
    store.editor.catalogScrollTop;
  const { theme, secondaryTheme } = editorScreen.editorTheme(store.editor);
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themeSecondary = secondaryTheme;
  document.documentElement.dataset.themeDual = String(theme !== secondaryTheme);
  app.innerHTML = editorScreen.render(store.editor, editorDeps);
  hydrateIcons();
  editorScreen.bind(store.editor, editorDeps);
  const catalog = document.querySelector<HTMLElement>(".card-catalog");
  if (catalog) catalog.scrollTop = store.editor.catalogScrollTop;
}

/* ---------------------------------------------------------------------------
   Matchup analytics

   The lobby picks two decks; this page plays the games the reader picks between them in
   the analytics worker, both turn orders, and reads the result. The decks are
   changed only in the lobby, so the page has no selects of its own.

   The page itself lives in ./screens/analytics.ts; this is the wiring that
   gives it the store slice it owns plus the shared pieces (the card-detail
   dialog, navigation) it does not.
   ------------------------------------------------------------------------ */

const analyticsDeps: AnalyticsContext = {
  setupDecks: store.setupDecks,
  savedDecks: store.savedDecks,
  renderCardDetailDialog: (powerDetails?: ObservedPowerDetails) =>
    renderCardDetailDialog(store, powerDetails),
  bindCardDetailDialog: (rerender) => {
    bindCardDetailDialog(store, rerender);
  },
  rerender: renderAnalytics,
  goToSetup: showSetup,
  randomSeed,
  scorerAvailable: learnedModelAvailable,
};

function showAnalytics(): void {
  store.game = null;
  battle.clearSelection();
  readDeckSelects();
  renderAnalytics();
}

function renderAnalytics(): void {
  app.innerHTML = analyticsScreen.render(store.analytics, analyticsDeps);
  hydrateIcons();
  analyticsScreen.bind(store.analytics, analyticsDeps);
  applyTheme();
}

/**
 * A file that has been read and parsed, waiting on the one thing the file
 * cannot say: whether it is to be played on from or watched back.
 */
let pendingImport: {
  match: SavedMatch;
  llmRecords: readonly RawLlmRecord[];
  review: ScorerReview | null;
} | null = null;

function bindImport(buttonSelector: string, inputSelector: string): void {
  const input = document.querySelector<HTMLInputElement>(inputSelector);
  document.querySelector(buttonSelector)?.addEventListener("click", () => {
    input?.click();
  });
  input?.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file)
      void file
        .text()
        .then((text) => {
          pendingImport = {
            ...inspectExportedMatch(text),
            review: parseScorerReview(text),
          };
          askHowToLoad(pendingImport.match);
        })
        .catch((error: unknown) => {
          window.alert(error instanceof Error ? error.message : String(error));
        });
    // Cleared so that picking the same file twice in a row still fires a
    // change event, which is the only signal this input gives.
    input.value = "";
  });
  document.querySelector("#trace-pilot")?.addEventListener("click", () => {
    const imported = pendingImport;
    pendingImport = null;
    toggleAppDialog("trace-load-choice", false);
    if (imported) loadSave(imported.match, imported.llmRecords);
  });
  document.querySelector("#trace-replay")?.addEventListener("click", () => {
    const imported = pendingImport;
    pendingImport = null;
    toggleAppDialog("trace-load-choice", false);
    if (imported)
      loadReplay(imported.match, imported.llmRecords, imported.review);
  });
}

/** The dialog, with the file it is about named in it. */
function askHowToLoad(save: SavedMatch): void {
  const summary = document.querySelector("#trace-choice-summary");
  if (summary) {
    const count = save.actions.length;
    summary.textContent = `${deckLabel(save.config.p1Deck, store.savedDecks)} against ${deckLabel(save.config.p2Deck, store.savedDecks)} — ${String(count)} action${count === 1 ? "" : "s"}.`;
  }
  toggleAppDialog("trace-load-choice", true);
}

function loadSave(
  save: SavedMatch,
  importedRecords: readonly RawLlmRecord[] = [],
): void {
  store.game = BrowserGameController.load(save);
  resetBattleState(importedRecords, {
    simulation: beginSimulation(save.config),
    historyOpen: importedRecords.length > 0,
  });
  battle.render();
}

/** Open a trace as a spectator wound back to before its first action. */
function loadReplay(
  save: SavedMatch,
  importedRecords: readonly RawLlmRecord[] = [],
  review: ScorerReview | null = null,
): void {
  let controller: BrowserGameController;
  try {
    controller = BrowserGameController.load(save);
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
    return;
  }
  const turns = replayTurnStarts(controller.trace().checkpoints);
  controller.rewindTo(0);
  store.game = controller;
  resetBattleState(importedRecords, {
    replay: {
      actions: [...save.actions],
      turns,
      playing: false,
      viewer: replayViewer(save.config),
      review,
      flags: [],
      hideOtherHand: false,
      flagging: null,
    },
  });
  applyTheme();
  battle.render();
}

/** Sit down at `seat` in the current replay/simulation position and play the rest. */
function takeSeat(seat: PlayerId): void {
  const game = store.game;
  if (!game) return;
  if (!store.battle.replay && !store.battle.simulation) return;
  const played = game.save().actions;
  const resumed = new BrowserGameController(takeoverConfig(game.config, seat));
  for (const actionId of played) resumed.act(actionId);
  store.game = resumed;
  resetBattleState();
  applyTheme();
  battle.render();
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !store.battle.mainSelection) return;
  if (store.battle.targetMode) store.battle.targetMode = null;
  else battle.clearSelection();
  battle.render();
});

onPrintedTextChange(() => {
  if (store.game) battle.render();
});

// The learned model, where this page fetches it rather than carrying it
// (`learned-model.ts`): asked for now, in the background, so it is usually in
// hand before a match against it starts; a seat that is first waits for it.
sendLearnedModel(store.worker);

/**
 * Whether to offer the learned model. A page that fetches it stops offering
 * it once the fetch has failed -- a copy saved to disk, which has no file
 * beside it, or no network -- so its seats fall back to the rules agents
 * rather than stopping at the first decision.
 */
function learnedModelAvailable(): boolean {
  return __SCORER_AVAILABLE__ && !learnedModelMissing;
}
if (learnedModelIsFetched()) {
  void learnedModelText().then((text) => {
    if (text !== null) return;
    learnedModelMissing = true;
    // Redrawn only where the choice is on screen; a match in progress keeps
    // its seats.
    if (!store.game && document.getElementById("setup-form")) renderSetup();
  });
}

/* A `--with-text` build's own pack. */
loadBuiltInPrintedText();

/* A build for the e2e suite can set a card's printed text after the page is
   up, where a player's build gets it from the pack baked in at build time. */
if (typeof __TEST_HOOKS__ !== "undefined" && __TEST_HOOKS__) {
  (
    window as unknown as { __openOptcgLoadText?: typeof loadPrintedText }
  ).__openOptcgLoadText = loadPrintedText;
}

goHome();
