import { printedText, type CardDefinition } from "@one-piece-sim/cards";
import { assetUrl } from "./assets.js";
import { escapeHtml } from "./card-text.js";
import { icon } from "./icons.js";
import { rerenderPreservingCaret } from "./dom.js";

export type CatalogSortKey = "cost" | "name" | "number";

const CATALOG_SORT_OPTIONS: ReadonlyArray<{
  value: CatalogSortKey;
  label: string;
}> = [
  { value: "cost", label: "Cost" },
  { value: "name", label: "Name" },
  { value: "number", label: "Number" },
];

function renderSortSelect(id: string, sort: CatalogSortKey): string {
  return `<label class="catalog-sort">Sort<select id="${id}">${CATALOG_SORT_OPTIONS.map(
    (option) =>
      `<option value="${option.value}" ${option.value === sort ? "selected" : ""}>${option.label}</option>`,
  ).join("")}</select></label>`;
}

export interface CatalogFilter {
  identity: string;
  text: string;
  hiddenColors: readonly string[];
  hiddenCategories: readonly string[];
  minCost: number | null;
  maxCost: number | null;
}

export const EMPTY_CATALOG_FILTER: CatalogFilter = {
  identity: "",
  text: "",
  hiddenColors: [],
  hiddenCategories: [],
  minCost: null,
  maxCost: null,
};

const COLOR_ORDER = ["Red", "Green", "Blue", "Purple", "Black", "Yellow"];

export function catalogPoolColors(cards: readonly CardDefinition[]): string[] {
  const present = new Set<string>();
  for (const card of cards)
    for (const color of card.colors ?? []) present.add(color);
  return [
    ...COLOR_ORDER.filter((color) => present.has(color)),
    ...[...present].filter((color) => !COLOR_ORDER.includes(color)).sort(),
  ];
}

const CATEGORY_ORDER = ["character", "event", "stage"];

export function catalogPoolCategories(
  cards: readonly CardDefinition[],
): string[] {
  const present = new Set(cards.map((card) => card.category));
  return CATEGORY_ORDER.filter((category) => present.has(category));
}

export function catalogMaxCost(cards: readonly CardDefinition[]): number {
  return cards.reduce((highest, card) => Math.max(highest, card.cost ?? 0), 0);
}

function identityHaystack(card: CardDefinition): string {
  return [
    card.cardNumber,
    card.name,
    ...(card.colors ?? []),
    ...card.types,
    card.attribute ?? "",
  ].join(" ");
}

function textHaystack(card: CardDefinition): string {
  const text = printedText(card.cardNumber);
  return [
    ...card.rules.clauses,
    ...card.rules.keywords,
    ...card.rules.tokens,
    text?.effect ?? "",
    text?.trigger ?? "",
  ].join(" ");
}

function contains(haystack: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return !needle || haystack.toLowerCase().includes(needle);
}

export function matchesCatalogFilter(
  card: CardDefinition,
  filter: CatalogFilter,
): boolean {
  if (!contains(identityHaystack(card), filter.identity)) return false;
  if (!contains(textHaystack(card), filter.text)) return false;
  const colors = card.colors ?? [];
  if (
    colors.length &&
    colors.every((color) => filter.hiddenColors.includes(color))
  ) {
    return false;
  }
  if (filter.hiddenCategories.includes(card.category)) return false;
  if (filter.minCost !== null || filter.maxCost !== null) {
    if (card.cost === null) return false;
    if (filter.minCost !== null && card.cost < filter.minCost) return false;
    if (filter.maxCost !== null && card.cost > filter.maxCost) return false;
  }
  return true;
}

export function catalogFilterIsEmpty(filter: CatalogFilter): boolean {
  return (
    !filter.identity.trim() &&
    !filter.text.trim() &&
    filter.hiddenColors.length === 0 &&
    filter.hiddenCategories.length === 0 &&
    filter.minCost === null &&
    filter.maxCost === null
  );
}

export function renderCatalogFilters(
  prefix: string,
  filter: CatalogFilter,
  sort: CatalogSortKey,
  pool: readonly CardDefinition[],
): string {
  const colors = catalogPoolColors(pool);
  const categories = catalogPoolCategories(pool);
  const maxCost = catalogMaxCost(pool);
  const costInput = (
    which: "min" | "max",
    value: number | null,
    label: string,
  ): string =>
    `<input type="number" inputmode="numeric" min="0" max="${maxCost}" step="1" id="${prefix}-cost-${which}" aria-label="${label} cost" placeholder="${label}" value="${value ?? ""}" />`;
  return `<div class="catalog-controls">
    <label class="catalog-search">Name &amp; number<input id="${prefix}-search" value="${escapeHtml(filter.identity)}" placeholder="Luffy, OP17, Straw Hat Crew" /></label>
    <label class="catalog-search">Card text<input id="${prefix}-text" value="${escapeHtml(filter.text)}" placeholder="Blocker, Rush, DON!!" /></label>
    ${renderCheckMenu({
      id: `${prefix}-colors`,
      label: "Colors",
      noun: "colors",
      attribute: "data-catalog-color",
      values: colors,
      hidden: filter.hiddenColors,
      optionId: (color) => `${prefix}-color-${color.toLowerCase()}`,
      optionLabel: (color) => color,
      swatch: true,
    })}
    ${renderCheckMenu({
      id: `${prefix}-types`,
      label: "Card type",
      noun: "types",
      attribute: "data-catalog-category",
      values: categories,
      hidden: filter.hiddenCategories,
      optionId: (category) => `${prefix}-type-${category}`,
      optionLabel: categoryLabel,
      swatch: false,
    })}
    <fieldset class="catalog-cost"><legend>Cost</legend>${costInput("min", filter.minCost, "Min")}<span aria-hidden="true">&ndash;</span>${costInput("max", filter.maxCost, "Max")}</fieldset>
    ${renderSortSelect(`${prefix}-sort`, sort)}
  </div>`;
}

const openMenus = new Set<string>();

export function closeCatalogMenus(): void {
  openMenus.clear();
}

interface CheckMenu {
  id: string;
  label: string;
  noun: string;
  attribute: string;
  values: readonly string[];
  hidden: readonly string[];
  optionId: (value: string) => string;
  optionLabel: (value: string) => string;
  swatch: boolean;
}

function renderCheckMenu(menu: CheckMenu): string {
  if (menu.values.length < 2) return "";
  const shown = menu.values.filter((value) => !menu.hidden.includes(value));
  const summary =
    shown.length === menu.values.length
      ? `All ${menu.noun}`
      : shown.length === 0
        ? `No ${menu.noun}`
        : shown.length <= 2
          ? shown.map(menu.optionLabel).join(", ")
          : `${shown.length} of ${menu.values.length} ${menu.noun}`;
  const rows = menu.values
    .map((value) => {
      const checked = !menu.hidden.includes(value);
      const dot = menu.swatch
        ? `<i class="catalog-menu-dot" style="background:var(--${value.toLowerCase()})"></i>`
        : "";
      return `<label class="catalog-menu-row"><input type="checkbox" id="${menu.optionId(value)}" ${menu.attribute}="${escapeHtml(value)}"${checked ? " checked" : ""} />${dot}<span>${escapeHtml(menu.optionLabel(value))}</span></label>`;
    })
    .join("");
  const everything = shown.length === menu.values.length;
  return `<div class="catalog-menu-field"><span class="catalog-menu-label" id="${menu.id}-label">${escapeHtml(menu.label)}</span><details class="catalog-menu" id="${menu.id}" data-catalog-menu${openMenus.has(menu.id) ? " open" : ""}>
    <summary aria-labelledby="${menu.id}-label ${menu.id}-summary"><span id="${menu.id}-summary">${escapeHtml(summary)}</span></summary>
    <div class="catalog-menu-panel">${rows}<button type="button" class="catalog-menu-all" data-catalog-menu-all="${menu.attribute}"${everything ? " disabled" : ""}>Select all</button></div>
  </details></div>`;
}

function categoryLabel(category: string): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function renderCatalogCount(
  shown: number,
  total: number,
  filter: CatalogFilter,
): string {
  if (catalogFilterIsEmpty(filter)) return "";
  return `<p class="catalog-count"><b>${shown}</b> of ${total} cards</p>`;
}

const SEARCH_SETTLE_MS = 250;

let settleTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPendingApply(): void {
  if (settleTimer !== null) clearTimeout(settleTimer);
  settleTimer = null;
}

export function bindCatalogFilters(
  prefix: string,
  filter: CatalogFilter,
  apply: () => void,
): void {
  cancelPendingApply();
  const applyNow = (): void => {
    if (!document.querySelector(`#${prefix}-search`)) return;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.id) {
      rerenderPreservingCaret(active.id, active, apply);
      return;
    }
    apply();
  };
  const typed = (
    id: string,
    assign: (input: HTMLInputElement) => void,
  ): void => {
    const input = document.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) return;
    input.addEventListener("input", () => {
      assign(input);
      cancelPendingApply();
      settleTimer = setTimeout(() => {
        settleTimer = null;
        applyNow();
      }, SEARCH_SETTLE_MS);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      assign(input);
      cancelPendingApply();
      applyNow();
    });
  };
  typed(`${prefix}-search`, (input) => {
    filter.identity = input.value;
  });
  typed(`${prefix}-text`, (input) => {
    filter.text = input.value;
  });
  typed(`${prefix}-cost-min`, (input) => {
    filter.minCost = costBound(input);
  });
  typed(`${prefix}-cost-max`, (input) => {
    filter.maxCost = costBound(input);
  });
  const menu = (
    selector: string,
    read: () => readonly string[],
    write: (hidden: readonly string[]) => void,
  ): void => {
    document
      .querySelectorAll<HTMLInputElement>(`.catalog-controls [${selector}]`)
      .forEach((box) => {
        box.addEventListener("change", () => {
          const value = box.getAttribute(selector)!;
          const hidden = read().filter((entry) => entry !== value);
          write(box.checked ? hidden : [...hidden, value]);
          cancelPendingApply();
          applyNow();
        });
      });
    document
      .querySelectorAll<HTMLButtonElement>(
        `.catalog-controls [data-catalog-menu-all="${selector}"]`,
      )
      .forEach((button) => {
        button.addEventListener("click", () => {
          write([]);
          cancelPendingApply();
          applyNow();
        });
      });
  };
  menu(
    "data-catalog-color",
    () => filter.hiddenColors,
    (hidden) => {
      filter.hiddenColors = hidden;
    },
  );
  menu(
    "data-catalog-category",
    () => filter.hiddenCategories,
    (hidden) => {
      filter.hiddenCategories = hidden;
    },
  );
  document
    .querySelectorAll<HTMLDetailsElement>(
      ".catalog-controls [data-catalog-menu]",
    )
    .forEach((details) => {
      details.addEventListener("toggle", () => {
        if (details.open) openMenus.add(details.id);
        else openMenus.delete(details.id);
      });
    });
  bindMenuDismissal();
}

let menuDismissalBound = false;

function bindMenuDismissal(): void {
  if (menuDismissalBound) return;
  menuDismissalBound = true;
  document.addEventListener("click", (event) => {
    const target = event.target;
    const inside =
      target instanceof Element ? target.closest("[data-catalog-menu]") : null;
    document
      .querySelectorAll<HTMLDetailsElement>("[data-catalog-menu][open]")
      .forEach((details) => {
        if (details !== inside) details.open = false;
      });
  });
}

function costBound(input: HTMLInputElement): number | null {
  const value = Number(input.value.trim());
  if (!input.value.trim() || !Number.isFinite(value)) return null;
  return Math.max(0, Math.trunc(value));
}

export function sortCatalogCards(
  cards: readonly CardDefinition[],
  sort: CatalogSortKey,
): CardDefinition[] {
  const sorted = [...cards];
  sorted.sort((left, right) => {
    if (sort === "name") {
      return (
        left.name.localeCompare(right.name) ||
        left.cardNumber.localeCompare(right.cardNumber)
      );
    }
    if (sort === "cost") {
      const leftCost = left.cost ?? Number.POSITIVE_INFINITY;
      const rightCost = right.cost ?? Number.POSITIVE_INFINITY;
      return (
        leftCost - rightCost || left.cardNumber.localeCompare(right.cardNumber)
      );
    }
    return left.cardNumber.localeCompare(right.cardNumber);
  });
  return sorted;
}

export function renderCatalogCard(
  card: CardDefinition,
  quantity: number,
  editable = true,
): string {
  const art = assetUrl(card.cardNumber);
  const color = card.colors?.[0]?.toLowerCase() ?? "neutral";
  return `<article class="catalog-card ${quantity ? "in-deck" : ""}" data-colors="${card.colors?.join(" ") ?? ""}">
    <button class="game-card catalog-card-face ${art ? "has-art" : ""}" style="--card-color:var(--${color})${art ? `;--card-art:url('${art}')` : ""}" data-inspect-card="${card.cardNumber}" aria-label="View ${escapeHtml(card.name)} details">
      <span class="card-top"><b>${card.cost ?? "L"}</b><small>${card.cardNumber}</small></span>
      <strong>${escapeHtml(card.name)}</strong>
    </button>
    <div class="catalog-card-caption"><span class="card-number">${card.cardNumber}</span><strong>${escapeHtml(card.name)}</strong></div>
    ${editable ? `<div class="quantity-control"><button data-decrease="${card.cardNumber}" title="Remove ${escapeHtml(card.name)}" ${quantity === 0 ? "disabled" : ""}>${icon("minus", "Remove one")}</button><output>${quantity}</output><button data-increase="${card.cardNumber}" title="Add ${escapeHtml(card.name)}">${icon("plus", "Add one")}</button></div>` : ""}
  </article>`;
}
