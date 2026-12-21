import type { PlayerId } from "@one-piece-sim/protocol";
import type { DeckFormat } from "@one-piece-sim/cards";
import {
  cardsForLeader,
  deckAnalytics,
  exportDeckList,
  supportedLeaders,
  toManifest,
  validateDeck,
  type DeckAnalytics,
  type EditableDeck,
} from "../deck-editor.js";
import type { SavedDeck } from "../deck-labels.js";
import {
  bindCatalogFilters,
  catalogFilterIsEmpty,
  matchesCatalogFilter,
  renderCatalogCard,
  renderCatalogCount,
  renderCatalogFilters,
  sortCatalogCards,
  type CatalogFilter,
  type CatalogSortKey,
} from "../catalog.js";
import { loadedPrintedTextCount } from "@one-piece-sim/cards";
import { assetUrl } from "../assets.js";
import { escapeHtml } from "../card-text.js";
import { icon } from "../icons.js";
import { downloadText, valueOf } from "../dom.js";
import { pickerDeckLabel, renderDeckLeaderPreview } from "../deck-select.js";
import { SELECTABLE_DECK_IDS, findDeckManifest } from "@one-piece-sim/decks";

export interface EditorState {
  target: PlayerId | null;
  stage: EditorStage;
  deck: EditableDeck | null;
  filter: CatalogFilter;
  sort: CatalogSortKey;
  message: string;
  deckName: string;
  savedDeckId: string | null;
  catalogScrollTop: number;
  leaderDialogOpen: boolean;
  nameDialogOpen: boolean;
  nameMessage: string;
  replaceConfirmedFor: string | null;
  overviewOpen: boolean;
}

export type EditorStage = "choose" | "leader" | "base" | "edit";

export interface EditorContext {
  savedDecks: Record<string, SavedDeck>;
  setupDecks: Record<PlayerId, string>;
  renderCardDetailDialog(): string;
  bindCardDetailDialog(rerender: () => void): void;
  clearCardDetail(): void;
  renderImportDialog(): string;
  bindImportDialog(
    hostRerender: () => void,
    onImported: (parsed: EditableDeck) => void,
  ): void;
  openImportDialog(): void;
  nextCustomDeckId(): string;
  persistSavedDecks(): void;
  forgetSimulatedFor(deckId: string): void;
  rerender(): void;
  goToSetup(): void;
}

export function editorTheme(state: EditorState): {
  theme: string;
  secondaryTheme: string;
} {
  const leader = supportedLeaders.find(
    (card) => card.cardNumber === state.deck?.leader,
  );
  const colors = leader?.colors?.map((color) => color.toLowerCase()) ?? ["red"];
  const theme = colors[0] ?? "red";
  return { theme, secondaryTheme: colors[1] ?? theme };
}

export function render(state: EditorState, ctx: EditorContext): string {
  if (!state.target || !state.deck) return "";
  if (state.stage !== "edit") return renderStart(state, ctx);
  const validation = validateDeck(state.deck);
  const leader = supportedLeaders.find(
    (card) => card.cardNumber === state.deck!.leader,
  );
  const pool = cardsForLeader(state.deck.leader);
  const supportedCards = sortCatalogCards(pool, state.sort);
  const deckCards = supportedCards.filter(
    (card) => (state.deck!.cards[card.cardNumber] ?? 0) > 0,
  );
  const poolCards = supportedCards.filter(
    (card) =>
      !state.deck!.cards[card.cardNumber] &&
      matchesCatalogFilter(card, state.filter),
  );
  const leaderCard = leader ? renderCatalogCard(leader, 0, false) : "";
  return `<main class="deck-editor-shell">
    <header class="deck-editor-header"><button class="text-button" id="editor-back">${icon("arrow-left", "Back")}Back</button><div><h1>Deck editor</h1></div><div class="deck-editor-verdict"><div class="deck-rule-status ${validation.errors.length ? "invalid" : "valid"}"><strong>${validation.errors.length ? "Deck needs attention" : "Ready to play"}</strong>${validation.errors.length ? `<ul>${validation.errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>` : `<p>50 cards, legal copies, Leader colors match, and every printing is legal in ${validation.format === "standard" ? "Standard" : "Extra Regulation"}.</p>`}</div><div class="deck-count ${validation.cardCount === 50 ? "valid" : ""}"><b>${validation.cardCount}</b><span>/ 50 cards</span></div>${renderFormatSelect(validation.format)}</div></header>
    <aside class="deck-editor-tools">
      <div class="editor-leader-card">${leaderCard || `<div class="deck-select-preview empty"></div>`}<div class="leader-summary"><span>${leader?.colors?.join(" / ") ?? "No color"}</span><strong>${escapeHtml(leader?.name ?? "Choose a Leader")}</strong></div></div>
      <div class="deck-editor-actions">
        <button class="secondary wide" id="open-leader-picker">${icon("crown", "Choose a Leader")}${leader ? "Change Leader" : "Choose a Leader"}</button>
        <button class="secondary wide" id="export-list">${icon("download", "Export deck list")}Export</button>
        ${state.message ? `<p class="editor-message">${escapeHtml(state.message)}</p>` : ""}
        <button class="primary wide" id="save-custom" ${validation.errors.length ? "disabled" : ""}>${icon("save", "Save this deck")}Save this deck</button>
      </div>
      ${renderOverview(state.deck, state.overviewOpen)}
    </aside>
    <section class="card-catalog">
      <section class="deck-card-section"><div class="catalog-heading"><div><p class="eyebrow">Current deck</p><h2>${deckCards.length} unique cards</h2></div></div>
        <div class="catalog-list deck-card-list">${deckCards
          .map((card) => {
            const quantity = state.deck!.cards[card.cardNumber] ?? 0;
            return renderCatalogCard(card, quantity);
          })
          .join("")}</div>
      </section>
      <section class="pool-card-section"><div class="catalog-heading">${renderCatalogFilters("card", state.filter, state.sort, pool)}${renderCatalogCount(poolCards.length, pool.length - deckCards.length, state.filter)}</div>
        ${renderTextSearchNote(state)}
        <div class="catalog-list pool-card-list">${poolCards.map((card) => renderCatalogCard(card, 0)).join("") || `<p class="catalog-empty">${catalogFilterIsEmpty(state.filter) ? "Every card in this pool is already in the deck." : "No available cards match these filters."}</p>`}</div>
      </section>
    </section>
    ${renderLeaderDialog(state)}
    ${renderNameDialog(state)}
    ${ctx.renderCardDetailDialog()}
  </main>`;
}

function grouped(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function renderOverview(deck: EditableDeck, open: boolean): string {
  const analytics = deckAnalytics(deck);
  return `<section class="deck-overview">
    <button class="deck-overview-toggle" type="button" id="toggle-overview" aria-expanded="${open}" aria-controls="deck-overview-body">
      ${icon("chevron-down", open ? "Hide the deck overview" : "Show the deck overview")}
      <span class="eyebrow">Deck overview</span>
      <span class="deck-overview-average">${analytics.total ? `avg cost ${analytics.averageCost.toFixed(1)}` : "empty"}</span>
    </button>
    <div class="deck-overview-body" id="deck-overview-body" ${open ? "" : "hidden"}>
      ${renderCostCurve(analytics)}
      ${renderOverviewBlock(
        "Counters",
        [
          ["+1000", analytics.counters.plus1000],
          ["+2000", analytics.counters.plus2000],
          ["Events", analytics.counterEvents],
        ],
        `${grouped(analytics.counterPower)} held`,
      )}
      ${renderLeaderSynergy(analytics)}
      ${renderOverviewFooter(analytics)}
    </div>
  </section>`;
}

function renderLeaderSynergy(analytics: DeckAnalytics): string {
  if (!analytics.leaderTypes.length) return "";
  const rows: (readonly [string, number])[] = [
    ["Shares a type", analytics.sharedType],
  ];
  if (analytics.named) rows.push(["Named", analytics.named]);
  return renderOverviewBlock(
    "Built around your Leader",
    rows,
    analytics.leaderTypes.join(" · "),
    true,
  );
}

function renderOverviewFooter(analytics: DeckAnalytics): string {
  const { character, event, stage } = analytics.categories;
  const mix = [
    [character, "Characters"],
    [event, "Events"],
    [stage, "Stages"],
    [analytics.blockers, "Blockers"],
    [analytics.triggers, "Triggers"],
  ] as const;
  const split =
    analytics.colors.length > 1
      ? analytics.colors.map(
          ({ color, count }) => [count, color] as readonly [number, string],
        )
      : [];
  const line = (parts: readonly (readonly [number, string])[]) =>
    parts
      .map(
        ([count, label]) => `<span><b>${count}</b> ${escapeHtml(label)}</span>`,
      )
      .join("");
  return `<p class="overview-footer">${line(mix)}</p>
    ${split.length ? `<p class="overview-footer">${line(split)}</p>` : ""}`;
}

function renderCostCurve(analytics: DeckAnalytics): string {
  const bars = analytics.curve
    .map((bucket) => {
      const height = analytics.peak
        ? Math.round((bucket.count / analytics.peak) * 100)
        : 0;
      return `<div class="cost-bar${bucket.count ? "" : " empty"}" style="--fill:${height}%">
        <span class="cost-bar-track"><b>${bucket.count || ""}</b><i></i></span>
        <span class="cost-bar-label">${bucket.label}</span>
      </div>`;
    })
    .join("");
  const spoken = analytics.curve
    .filter((bucket) => bucket.count)
    .map((bucket) => `${bucket.count} at cost ${bucket.label}`)
    .join(", ");
  return `<div class="cost-curve" role="img" aria-label="Cost curve: ${spoken || "no cards yet"}">${bars}</div>`;
}

function renderOverviewBlock(
  caption: string,
  rows: readonly (readonly [string, number])[],
  note = "",
  noteBelow = false,
): string {
  const tiles = rows
    .map(
      ([label, value]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`,
    )
    .join("");
  const aside = note ? `<span>${escapeHtml(note)}</span>` : "";
  return `<div class="overview-block">
    <p class="overview-caption">${escapeHtml(caption)}${noteBelow ? "" : aside}</p>
    ${noteBelow && aside ? `<p class="overview-note">${aside}</p>` : ""}
    <dl class="overview-tiles" style="--tiles:${rows.length}">${tiles}</dl>
  </div>`;
}

function renderTextSearchNote(state: EditorState): string {
  if (!state.filter.text.trim()) return "";
  if (loadedPrintedTextCount() > 0) return "";
  return `<p class="catalog-note">No card text in this build, so this searches keywords and timings only -- try <b>DON!!</b>, <b>On Play</b> or <b>Blocker</b>.</p>`;
}

function renderFormatSelect(format: DeckFormat): string {
  const option = (value: DeckFormat, label: string) =>
    `<option value="${value}" ${value === format ? "selected" : ""}>${label}</option>`;
  return `<label class="deck-format-select">Format<select id="editor-format" aria-label="Constructed format">${option("standard", "Standard")}${option("extra", "Extra Regulation")}</select></label>`;
}

function renderStart(state: EditorState, ctx: EditorContext): string {
  const back =
    state.stage === "choose"
      ? `<button class="text-button" id="editor-back">${icon("arrow-left", "Back")}Back</button>`
      : `<button class="text-button" id="editor-start-back">${icon("arrow-left", "Back")}Back</button>`;
  const title =
    state.stage === "choose"
      ? "New deck"
      : state.stage === "leader"
        ? "Choose a Leader"
        : "Choose a base deck";
  const body =
    state.stage === "choose"
      ? renderStartChoice()
      : state.stage === "leader"
        ? `<div class="deck-picker-grid deck-start-grid">${renderLeaderTiles("")}</div>`
        : `<div class="deck-picker-grid deck-start-grid">${renderBaseDeckTiles(ctx)}</div>`;
  return `<main class="deck-editor-shell deck-start-shell" data-stage="${state.stage}">
    <header class="deck-editor-header deck-start-header">${back}<div><p class="eyebrow">Deck editor</p><h1>${title}</h1></div><div></div></header>
    <section class="deck-start-body">${body}</section>
    ${state.stage === "choose" ? ctx.renderImportDialog() : ""}
  </main>`;
}

function renderStartChoice(): string {
  return `<p class="deck-start-lead">How do you want to start?</p>
    <div class="deck-start-options">
      <button class="deck-start-option" type="button" id="start-from-leader">
        <span class="deck-start-option-art" aria-hidden="true">${icon("crown", "")}</span>
        <strong>Choose a Leader</strong>
        <span>Start from an empty list. The Leader's colours decide which cards you can add.</span>
      </button>
      <button class="deck-start-option" type="button" id="start-from-base">
        <span class="deck-start-option-art" aria-hidden="true">${icon("copy", "")}</span>
        <strong>Choose a base deck</strong>
        <span>Start from a shipped deck, or one of your own, and change what you like. Saving writes a new deck.</span>
      </button>
      <button class="deck-start-option" type="button" id="start-from-import">
        <span class="deck-start-option-art" aria-hidden="true">${icon("file-up", "")}</span>
        <strong>Import a deck list</strong>
        <span>Paste a list built somewhere else, one card per line, and change what you like.</span>
      </button>
    </div>`;
}

function renderLeaderTiles(chosen: string): string {
  return supportedLeaders
    .map((card) => {
      const art = assetUrl(card.cardNumber);
      const color = card.colors?.[0]?.toLowerCase() ?? "neutral";
      return `<button class="deck-tile ${card.cardNumber === chosen ? "picked" : ""}" type="button" data-pick-leader="${card.cardNumber}" aria-pressed="${card.cardNumber === chosen}">
        <span class="deck-select-preview">
          <span class="game-card deck-select-leader-card ${art ? "has-art" : ""}" style="--card-color:var(--${color})${art ? `;--card-art:url('${art}')` : ""}">
            <span class="card-top"><b>L</b><small>${card.cardNumber}</small></span>
            <strong>${escapeHtml(card.name)}</strong>
          </span>
        </span>
        <span class="deck-tile-name">${escapeHtml(card.name)}<br /><small>${card.cardNumber} · ${escapeHtml(card.colors?.join("/") ?? "")}</small></span>
      </button>`;
    })
    .join("");
}

function renderBaseDeckTiles(ctx: EditorContext): string {
  const deckIds = [...SELECTABLE_DECK_IDS, ...Object.keys(ctx.savedDecks)];
  return deckIds
    .map(
      (deckId) =>
        `<button class="deck-tile" type="button" data-pick-base="${escapeHtml(deckId)}">
        ${renderDeckLeaderPreview(ctx.savedDecks, deckId)}
        <span class="deck-tile-name">${escapeHtml(pickerDeckLabel(ctx.savedDecks, deckId))}</span>
      </button>`,
    )
    .join("");
}

function startFromBase(state: EditorState, ctx: EditorContext, deckId: string) {
  const manifest = ctx.savedDecks[deckId]?.deck ?? findDeckManifest(deckId);
  if (!manifest) return;
  state.deck = {
    leader: manifest.leader,
    cards: { ...manifest.cards },
    ...(manifest.format ? { format: manifest.format } : {}),
  };
  state.savedDeckId = null;
  state.deckName = "";
  state.stage = "edit";
}

function renderLeaderDialog(state: EditorState): string {
  const tiles = renderLeaderTiles(state.deck?.leader ?? "");
  return `<div class="app-dialog-backdrop" id="leader-picker" ${state.leaderDialogOpen ? "" : "hidden"}>
    <div class="app-dialog deck-picker" role="dialog" aria-modal="true" aria-label="Choose a Leader">
      <div class="app-dialog-head">
        <h2>Choose a Leader</h2>
        <button class="text-button" type="button" id="close-leader-picker">${icon("x", "Close")}Close</button>
      </div>
      <div class="deck-picker-grid">${tiles}</div>
    </div>
  </div>`;
}

function renderNameDialog(state: EditorState): string {
  const replacing =
    state.replaceConfirmedFor !== null &&
    sameDeckName(state.replaceConfirmedFor, state.deckName);
  return `<div class="app-dialog-backdrop" id="deck-name-dialog" ${state.nameDialogOpen ? "" : "hidden"}>
    <form class="app-dialog" id="deck-name-form" role="dialog" aria-modal="true" aria-label="Name this deck">
      <div class="app-dialog-head">
        <h2>Name this deck</h2>
        <button class="text-button" type="button" id="cancel-deck-name">${icon("x", "Cancel")}Cancel</button>
      </div>
      <label>Deck name
        <input id="editor-deck-name" value="${escapeHtml(state.deckName)}" maxlength="40" placeholder="e.g. Red Rush" spellcheck="false" autocomplete="off" />
      </label>
      ${state.nameMessage ? `<p class="app-dialog-message">${escapeHtml(state.nameMessage)}</p>` : ""}
      <div class="app-dialog-actions">
        <button class="primary" type="submit" id="confirm-deck-name">${icon("save", "Save this deck")}<span id="confirm-deck-name-label">${replacing ? "Replace deck" : "Save deck"}</span></button>
      </div>
    </form>
  </div>`;
}

function close(state: EditorState, ctx: EditorContext): void {
  state.target = null;
  ctx.goToSetup();
}

export function bind(state: EditorState, ctx: EditorContext): void {
  document.querySelector("#editor-back")?.addEventListener("click", () => {
    close(state, ctx);
  });
  document
    .querySelector("#editor-start-back")
    ?.addEventListener("click", () => {
      state.stage = "choose";
      ctx.rerender();
    });
  document
    .querySelector("#start-from-leader")
    ?.addEventListener("click", () => {
      state.stage = "leader";
      ctx.rerender();
    });
  document.querySelector("#start-from-base")?.addEventListener("click", () => {
    state.stage = "base";
    ctx.rerender();
  });
  document.querySelectorAll<HTMLElement>("[data-pick-base]").forEach((tile) => {
    tile.addEventListener("click", () => {
      startFromBase(state, ctx, tile.dataset.pickBase ?? "");
      ctx.rerender();
    });
  });
  document
    .querySelector("#open-leader-picker")
    ?.addEventListener("click", () => {
      state.leaderDialogOpen = true;
      ctx.rerender();
    });
  document
    .querySelector("#close-leader-picker")
    ?.addEventListener("click", () => {
      state.leaderDialogOpen = false;
      ctx.rerender();
    });
  document
    .querySelectorAll<HTMLElement>("[data-pick-leader]")
    .forEach((tile) => {
      tile.addEventListener("click", () => {
        if (state.deck) state.deck.leader = tile.dataset.pickLeader ?? "";
        state.leaderDialogOpen = false;
        state.stage = "edit";
        ctx.clearCardDetail();
        ctx.rerender();
      });
    });
  ctx.bindCardDetailDialog(() => {
    ctx.rerender();
  });
  bindCatalogFilters("card", state.filter, () => {
    ctx.rerender();
  });
  document.querySelector("#toggle-overview")?.addEventListener("click", () => {
    state.overviewOpen = !state.overviewOpen;
    ctx.rerender();
  });
  document.querySelector("#editor-format")?.addEventListener("change", () => {
    if (!state.deck) return;
    state.deck.format = valueOf("editor-format") as DeckFormat;
    ctx.rerender();
  });
  document.querySelector("#card-sort")?.addEventListener("change", () => {
    state.sort = valueOf("card-sort") as CatalogSortKey;
    ctx.rerender();
  });
  document
    .querySelectorAll<HTMLButtonElement>("[data-increase], [data-decrease]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        if (!state.deck) return;
        const cardNumber = button.dataset.increase ?? button.dataset.decrease!;
        const delta = button.dataset.increase ? 1 : -1;
        const next = (state.deck.cards[cardNumber] ?? 0) + delta;
        if (next > 0) state.deck.cards[cardNumber] = next;
        else {
          state.deck.cards = Object.fromEntries(
            Object.entries(state.deck.cards).filter(
              ([existingCardNumber]) => existingCardNumber !== cardNumber,
            ),
          );
        }
        ctx.rerender();
      });
    });
  document
    .querySelector("#start-from-import")
    ?.addEventListener("click", () => {
      ctx.openImportDialog();
      ctx.rerender();
    });
  ctx.bindImportDialog(
    () => {
      ctx.rerender();
    },
    (parsed) => {
      state.deck = parsed;
      state.savedDeckId = null;
      state.deckName = "";
      state.message = "Deck list imported.";
      state.stage = "edit";
      ctx.rerender();
    },
  );
  document
    .querySelector("#editor-deck-name")
    ?.addEventListener("input", (event) => {
      state.deckName = (event.currentTarget as HTMLInputElement).value;
      // Mutate label directly instead of re-rendering on input, which would destroy the input element and drop the caret.
      const label = document.querySelector("#confirm-deck-name-label");
      if (label)
        label.textContent =
          state.replaceConfirmedFor !== null &&
          sameDeckName(state.replaceConfirmedFor, state.deckName)
            ? "Replace deck"
            : "Save deck";
    });
  document.querySelector("#cancel-deck-name")?.addEventListener("click", () => {
    state.nameDialogOpen = false;
    state.nameMessage = "";
    state.replaceConfirmedFor = null;
    ctx.rerender();
  });
  document
    .querySelector("#deck-name-form")
    ?.addEventListener("submit", (event) => {
      event.preventDefault();
      saveDeck(state, ctx);
    });
  document.querySelector("#export-list")?.addEventListener("click", () => {
    if (state.deck)
      downloadText("open-optcg-deck.txt", exportDeckList(state.deck));
  });
  document.querySelector("#save-custom")?.addEventListener("click", () => {
    if (!state.target || !state.deck || validateDeck(state.deck).errors.length)
      return;
    state.nameDialogOpen = true;
    state.nameMessage = "";
    state.replaceConfirmedFor = null;
    ctx.rerender();
    document.querySelector<HTMLInputElement>("#editor-deck-name")?.focus();
  });
}

function saveDeck(state: EditorState, ctx: EditorContext): void {
  if (!state.target || !state.deck || validateDeck(state.deck).errors.length)
    return;
  const name = state.deckName.trim();
  if (!name) {
    state.nameMessage = "Give this deck a name before saving.";
    ctx.rerender();
    document.querySelector<HTMLInputElement>("#editor-deck-name")?.focus();
    return;
  }
  const target = saveTargetFor(
    name,
    state.savedDeckId,
    ctx.savedDecks,
    state.replaceConfirmedFor,
  );
  if (target.kind === "clash") {
    state.replaceConfirmedFor = name;
    state.nameMessage = `You already have a deck called "${ctx.savedDecks[target.deckId]!.name}". Save again to replace it, or pick another name to keep both.`;
    ctx.rerender();
    document.querySelector<HTMLInputElement>("#editor-deck-name")?.focus();
    return;
  }
  const deckId =
    target.kind === "replace" ? target.deckId : ctx.nextCustomDeckId();
  ctx.savedDecks[deckId] = {
    name,
    deck: toManifest(state.deck, deckId),
  };
  ctx.persistSavedDecks();
  state.savedDeckId = deckId;
  state.nameDialogOpen = false;
  state.replaceConfirmedFor = null;
  ctx.setupDecks[state.target] = deckId;
  ctx.forgetSimulatedFor(deckId);
  close(state, ctx);
}

function sameDeckName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export type SaveTarget =
  | { kind: "new" }
  | { kind: "replace"; deckId: string }
  | { kind: "clash"; deckId: string };

export function saveTargetFor(
  name: string,
  editingId: string | null,
  savedDecks: Record<string, SavedDeck>,
  confirmedFor: string | null,
): SaveTarget {
  if (
    editingId &&
    savedDecks[editingId] &&
    sameDeckName(savedDecks[editingId].name, name)
  )
    return { kind: "replace", deckId: editingId };
  const clash = Object.keys(savedDecks).find((deckId) =>
    sameDeckName(savedDecks[deckId]!.name, name),
  );
  if (!clash) return { kind: "new" };
  return confirmedFor !== null && sameDeckName(confirmedFor, name)
    ? { kind: "replace", deckId: clash }
    : { kind: "clash", deckId: clash };
}
