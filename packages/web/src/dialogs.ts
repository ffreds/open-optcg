import { printedText, requireKnownCard } from "@one-piece-sim/cards";
import { DEFAULT_SEALED_EXPANSION, SEALED_LEADER } from "@one-piece-sim/decks";
import type {
  CardKeyword,
  GrantedKeywordObservation,
  PowerModifierObservation,
  StaticPowerContributionObservation,
} from "@one-piece-sim/protocol";
import { assetUrl } from "./assets.js";
import { escapeHtml, renderCardText } from "./card-text.js";
import {
  formatCompactStat,
  GRANTED_KEYWORD_CONSEQUENCE,
} from "@one-piece-sim/engine-core";
import { parseDeckList, type EditableDeck } from "./deck-editor.js";
import { icon } from "./icons.js";

export interface ObservedPowerDetails {
  currentPower: number | null;
  basePower?: number;
  attachedDon: number;
  attachedDonApplies: boolean;
  powerModifiers: PowerModifierObservation[];
  staticPowerModifiers: StaticPowerContributionObservation[];
  grantedKeywords?: GrantedKeywordObservation[];
  attacksActiveUntilTurn?: number;
  effectiveKeywords?: readonly CardKeyword[];
  currentCost?: number;
}

export interface ObservedRemovalImmunity {
  active: boolean;
  fieldDon: number;
}

export interface CardDetailState {
  cardDetailCard: string | null;
  cardDetailInstance: string | null;
}

export interface ImportDialogState {
  importDialogOpen: boolean;
  importDraft: string;
  importTarget: "editor" | "sealed";
  importMessage: string;
}

function hasActivePowerEffects(details: ObservedPowerDetails): boolean {
  return (
    details.basePower !== undefined ||
    details.attachedDon > 0 ||
    details.powerModifiers.length > 0 ||
    details.staticPowerModifiers.length > 0
  );
}

function renderPowerBreakdown(
  printedPower: number,
  details: ObservedPowerDetails,
): string {
  const rows: Array<{
    amount: number;
    label: string;
    detail: string;
    inactive?: boolean;
  }> = [
    ...(details.attachedDon
      ? [
          details.attachedDonApplies
            ? {
                amount: details.attachedDon * 1000,
                label: "Attached DON!!",
                detail: "",
              }
            : {
                amount: 0,
                label: "Attached DON!!",
                detail: `×${details.attachedDon} · pays out only on its controller's turn`,
                inactive: true,
              },
        ]
      : []),
    ...details.staticPowerModifiers.map((modifier) => {
      const source = requireKnownCard(modifier.sourceCardNumber);
      return {
        amount: modifier.amount,
        label: source.name,
        detail: source.cardNumber,
      };
    }),
    ...details.powerModifiers.map((modifier) => {
      const source = modifier.sourceCardNumber
        ? requireKnownCard(modifier.sourceCardNumber)
        : null;
      return {
        amount: modifier.amount,
        label: source?.name ?? "Card effect",
        detail: `${source ? source.cardNumber : "Unknown source"} · through turn ${modifier.expiresAtTurn}`,
      };
    }),
  ];
  const base = details.basePower ?? printedPower;
  const baseRow =
    details.basePower === undefined
      ? `<span>Printed power</span>`
      : `<span>Base power<small>set by an effect · printed ${formatCompactStat(printedPower)}</small></span>`;
  return `<div class="power-breakdown"><div>${baseRow}<b>${formatCompactStat(base)}</b></div>${rows.map((row) => `<div class="${row.inactive ? "inactive" : row.amount < 0 ? "negative" : "positive"}"><span>${escapeHtml(row.label)}${row.detail ? `<small>${escapeHtml(row.detail)}</small>` : ""}</span><b>${row.inactive ? "—" : `${row.amount > 0 ? "+" : "−"}${formatCompactStat(Math.abs(row.amount))}`}</b></div>`).join("")}</div>`;
}

function renderRuleStats(
  cardNumber: string,
  powerDetails?: ObservedPowerDetails,
): string {
  const card = requireKnownCard(cardNumber);
  const displayedPower = powerDetails?.currentPower ?? card.power;
  const displayedCost = powerDetails?.currentCost ?? card.cost;
  const costShift =
    displayedCost !== null && card.cost !== null && displayedCost !== card.cost
      ? displayedCost - card.cost
      : 0;
  const costNote = costShift
    ? `<small>printed ${card.cost} · ${costShift > 0 ? "+" : "−"}${Math.abs(costShift)} from effects</small>`
    : "";
  const breakdown =
    powerDetails && card.power !== null && hasActivePowerEffects(powerDetails)
      ? renderPowerBreakdown(card.power, powerDetails)
      : "";
  return `<div class="rule-stats"><span class="${costShift > 0 ? "raised" : costShift < 0 ? "lowered" : ""}">Cost <b>${displayedCost ?? "—"}</b>${costNote}</span><span>Power <b>${displayedPower === null ? "—" : formatCompactStat(displayedPower)}</b>${breakdown}</span><span>Counter <b>${card.counter === null ? "—" : formatCompactStat(card.counter)}</b></span></div>`;
}

function renderRuleTypes(cardNumber: string): string {
  const card = requireKnownCard(cardNumber);
  return `<div class="rule-types"><small>Type</small><span>${card.types.length ? card.types.map((type) => `<b>${escapeHtml(type)}</b>`).join("") : "—"}</span></div>`;
}

export function renderRuleText(cardNumber: string): string {
  const text = printedText(cardNumber);
  if (!text) {
    return `<p class="card-text card-text-missing">This build carries no printed text for this card.</p>`;
  }
  return `<p class="card-text">${text.effect && text.effect !== "-" ? renderCardText(text.effect) : "No effect text."}</p>${text.trigger ? `<h3>Trigger</h3><p class="card-text">${renderCardText(text.trigger)}</p>` : ""}`;
}

function renderCardStatusBadges(
  cardNumber: string,
  powerDetails?: ObservedPowerDetails,
  removalImmunity?: ObservedRemovalImmunity,
): string {
  const card = requireKnownCard(cardNumber);
  const grantedBadges = (powerDetails?.grantedKeywords ?? [])
    .map(
      (grant) =>
        `<div class="ability-status active" role="status"><span>${icon("sparkles", `Granted ${grant.keyword}`)}</span><div><b>[${grant.keyword}] granted this turn</b><small>Through turn ${grant.expiresAtTurn} · ${escapeHtml(GRANTED_KEYWORD_CONSEQUENCE[grant.keyword])}</small></div></div>`,
    )
    .join("");
  const grantedNow = new Set(
    (powerDetails?.grantedKeywords ?? []).map((grant) => grant.keyword),
  );
  const conditionalBadges = (powerDetails?.effectiveKeywords ?? [])
    .filter(
      (keyword) =>
        !grantedNow.has(keyword) && !card.rules.keywords.includes(keyword),
    )
    .map((keyword) =>
      card.rules.tokens.includes(`[${keyword}]`)
        ? `<div class="ability-status active" role="status"><span>${icon("sparkles", `${keyword} active`)}</span><div><b>[${keyword}] active</b><small>This card's own condition holds · ${escapeHtml(GRANTED_KEYWORD_CONSEQUENCE[keyword])}</small></div></div>`
        : `<div class="ability-status active" role="status"><span>${icon("sparkles", `${keyword} from another card`)}</span><div><b>[${keyword}] from another card</b><small>Lasts while that card's condition holds · ${escapeHtml(GRANTED_KEYWORD_CONSEQUENCE[keyword])}</small></div></div>`,
    )
    .join("");
  const attacksActiveBadge =
    powerDetails?.attacksActiveUntilTurn === undefined
      ? ""
      : `<div class="ability-status active" role="status"><span>${icon("sparkles", "Can attack active Characters")}</span><div><b>Can attack active Characters this turn</b><small>Through turn ${powerDetails.attacksActiveUntilTurn} · it may attack the opponent's active Characters, not only rested ones</small></div></div>`;
  const immunityBadge = removalImmunity
    ? `<div class="ability-status ${removalImmunity.active ? "active" : "inactive"}" role="status"><span>${icon("shield", "Removal immunity")}</span><div><b>Opponent-effect removal immunity ${removalImmunity.active ? "active" : "inactive"}</b><small>${removalImmunity.fieldDon} field DON!! ${removalImmunity.active ? "(6 or fewer)" : "(requires 6 or fewer)"}</small></div></div>`
    : "";
  return `${grantedBadges}${attacksActiveBadge}${conditionalBadges}${immunityBadge}`;
}

export function renderCardOverview(
  cardNumber: string,
  artColumn: string,
  options: {
    powerDetails?: ObservedPowerDetails;
    removalImmunity?: ObservedRemovalImmunity;
    notes?: string;
    actions?: string;
  } = {},
): string {
  const { powerDetails, removalImmunity, notes = "", actions = "" } = options;
  return `<div class="card-action-overview">${artColumn}<div class="card-action-stats">${renderRuleStats(cardNumber, powerDetails)}${renderRuleTypes(cardNumber)}</div><div class="card-action-text rule-card">${renderRuleText(cardNumber)}${renderCardStatusBadges(cardNumber, powerDetails, removalImmunity)}${notes}${actions}</div></div>`;
}

export function renderCardDetailDialog(
  state: CardDetailState,
  powerDetails?: ObservedPowerDetails,
): string {
  if (!state.cardDetailCard) return "";
  const card = requireKnownCard(state.cardDetailCard);
  const art = assetUrl(card.cardNumber);
  const artColumn = art
    ? `<div class="card-detail-art has-art" role="img" aria-label="${escapeHtml(card.name)} card art" style="--card-detail-art:url('${art}')"></div>`
    : `<div class="card-detail-art no-art" role="img" aria-label="${escapeHtml(card.name)} card art"><b>${escapeHtml(card.name)}</b><small>${escapeHtml(card.cardNumber)}</small></div>`;
  const heading = `<h2 class="card-detail-heading">${escapeHtml(card.name)} · ${escapeHtml(card.cardNumber)}</h2>`;
  return `<div class="card-detail-backdrop" data-close-card-detail><aside class="card-detail-dialog" role="dialog" aria-modal="true" aria-label="Card details"><button class="card-detail-close" data-close-card-detail title="Close">${icon("x", "Close")}</button>${heading}${renderCardOverview(state.cardDetailCard, artColumn, powerDetails ? { powerDetails } : {})}</aside></div>`;
}

export function bindCardDetailDialog(
  state: CardDetailState,
  rerender: () => void,
): void {
  document
    .querySelectorAll<HTMLElement>("[data-inspect-card]")
    .forEach((card) => {
      card.addEventListener("click", () => {
        state.cardDetailCard = card.dataset.inspectCard!;
        state.cardDetailInstance = card.dataset.inspectInstance ?? null;
        rerender();
      });
    });
  document
    .querySelectorAll<HTMLElement>("[data-close-card-detail]")
    .forEach((element) => {
      element.addEventListener("click", (event) => {
        if (
          element.classList.contains("card-detail-backdrop") &&
          event.target !== element
        )
          return;
        state.cardDetailCard = null;
        state.cardDetailInstance = null;
        rerender();
      });
    });
}

export function renderImportDialog(state: ImportDialogState): string {
  if (!state.importDialogOpen) return "";
  const placeholder =
    state.importTarget === "sealed"
      ? `1x ${SEALED_LEADER}&#10;3x ${DEFAULT_SEALED_EXPANSION}-002&#10;1x ${DEFAULT_SEALED_EXPANSION}-003`
      : "1x ST21-001&#10;4x ST31-001";
  return `<div class="card-detail-backdrop" data-close-import><aside class="card-detail-dialog import-dialog" role="dialog" aria-modal="true" aria-label="Import a deck list"><button class="card-detail-close" data-close-import title="Close">${icon("x", "Close")}</button><h2>Import a deck list</h2><label>Paste a deck list<textarea id="deck-list-input" rows="12" placeholder="${placeholder}">${escapeHtml(state.importDraft)}</textarea></label>${state.importMessage ? `<p class="editor-message">${escapeHtml(state.importMessage)}</p>` : ""}<button class="primary wide" id="import-list">${icon("file-up", "Import deck list")}Import</button></aside></div>`;
}

export function bindImportDialog(
  state: ImportDialogState,
  hostRerender: () => void,
  onImported: (parsed: EditableDeck) => void,
): void {
  document
    .querySelectorAll<HTMLElement>("[data-close-import]")
    .forEach((element) => {
      element.addEventListener("click", (event) => {
        if (
          element.classList.contains("card-detail-backdrop") &&
          event.target !== element
        )
          return;
        state.importDialogOpen = false;
        hostRerender();
      });
    });
  document
    .querySelector("#deck-list-input")
    ?.addEventListener("input", (event) => {
      state.importDraft = (event.currentTarget as HTMLTextAreaElement).value;
    });
  document.querySelector("#import-list")?.addEventListener("click", () => {
    try {
      const parsed = parseDeckList(state.importDraft);
      onImported(parsed);
      state.importDialogOpen = false;
      state.importMessage = "";
    } catch (error) {
      state.importMessage =
        error instanceof Error ? error.message : String(error);
      hostRerender();
    }
  });
}

export function toggleAppDialog(id: string, open: boolean): void {
  const dialog = document.querySelector<HTMLElement>(`#${id}`);
  if (!dialog) return;
  dialog.hidden = !open;
  if (open) {
    // `preventScroll` avoids scrolling the lobby's background scroll container when focusing inside the fixed overlay.
    dialog
      .querySelector<HTMLElement>("button, select, input")
      ?.focus({ preventScroll: true });
    return;
  }
  releaseFocus(dialog);
}

// Blur focused descendant before hiding to prevent scroll-bounce loops and stray focus.
function releaseFocus(dialog: HTMLElement): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && dialog.contains(focused))
    focused.blur();
}

function closeAppDialogsOnClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  const closer = target.closest<HTMLElement>("[data-close-dialog]");
  if (closer) {
    toggleAppDialog(closer.dataset.closeDialog ?? "", false);
    return;
  }
  if (target.classList.contains("app-dialog-backdrop")) {
    target.hidden = true;
    releaseFocus(target);
  }
}

function closeAppDialogsOnEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  document
    .querySelectorAll<HTMLElement>(".app-dialog-backdrop:not([hidden])")
    .forEach((dialog) => {
      dialog.hidden = true;
    });
}

// Safe across re-renders because addEventListener deduplicates the named module-level handlers.
export function bindAppDialogDismissal(): void {
  document.addEventListener("click", closeAppDialogsOnClick);
  document.addEventListener("keydown", closeAppDialogsOnEscape);
}
