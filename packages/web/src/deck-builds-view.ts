import { requireKnownCard } from "@one-piece-sim/cards";
import {
  SELECTABLE_DECK_IDS,
  deckBuildsFor,
  findDeckManifest,
  recommendedDeckFor,
} from "@one-piece-sim/decks";
import { assetUrl } from "./assets.js";
import { escapeHtml } from "./card-text.js";
import {
  builtInDeckStandings,
  orderByWinRate,
  type DeckStanding,
  type DeckStandings,
} from "./deck-standings.js";
import { renderCardDetailDialog } from "./dialogs.js";
import { hydrateIcons, icon } from "./icons.js";

export interface BuildOption {
  id: string;
  source?: string;
  sourceUrl?: string;
  rate?: DeckStanding;
}

export const BUILDS_PER_LEADER = 5;

function cardSetKey(id: string): string {
  return Object.keys(findDeckManifest(id)?.cards ?? {})
    .sort()
    .join(",");
}

export function leaderBuildOptions(
  leader: string,
  standings: DeckStandings | null = builtInDeckStandings(),
): BuildOption[] {
  const recommended = recommendedDeckFor(leader);
  const rates = standings?.builds ?? {};
  const rateOf = (id: string): DeckStanding | undefined =>
    Object.hasOwn(rates, id) ? rates[id] : undefined;
  const shipped = SELECTABLE_DECK_IDS.filter(
    (id) => findDeckManifest(id)?.leader === leader,
  ).sort(
    (left, right) =>
      Number(right === recommended) - Number(left === recommended),
  );
  const options = new Map<string, BuildOption>();
  for (const id of shipped) {
    const rate = rateOf(id);
    options.set(id, { id, ...(rate ? { rate } : {}) });
  }
  for (const build of deckBuildsFor(leader)) {
    const rate = rateOf(build.id);
    const url = /https?:\/\/[^\s)]+/.exec(build.source)?.[0];
    options.set(build.id, {
      id: build.id,
      source: build.source,
      ...(url ? { sourceUrl: url } : {}),
      ...(rate ? { rate } : {}),
    });
  }
  const seen = new Set<string>();
  return orderByWinRate([...options.keys()], {
    model: standings?.model ?? "",
    decks: rates,
  })
    .flatMap((id) => {
      const key = cardSetKey(id);
      if (seen.has(key)) return [];
      seen.add(key);
      return [options.get(id)!];
    })
    .slice(0, BUILDS_PER_LEADER);
}

export function defaultDeckFor(
  leader: string,
  standings: DeckStandings | null = builtInDeckStandings(),
): string | undefined {
  return leaderBuildOptions(leader, standings)[0]?.id;
}

export interface BuildCardRow {
  cardNumber: string;
  count: number;
  reference: number;
  differs: boolean;
}

function byCost(left: string, right: string): number {
  const cost = (cardNumber: string): number =>
    requireKnownCard(cardNumber).cost ?? Number.POSITIVE_INFINITY;
  return cost(left) - cost(right) || left.localeCompare(right);
}

export function buildCardRows(
  cards: Readonly<Record<string, number>>,
  reference: Readonly<Record<string, number>>,
): BuildCardRow[] {
  const numbers = [
    ...new Set([...Object.keys(cards), ...Object.keys(reference)]),
  ];
  const rows = numbers.map((cardNumber) => {
    const count = cards[cardNumber] ?? 0;
    const inReference = reference[cardNumber] ?? 0;
    return {
      cardNumber,
      count,
      reference: inReference,
      differs: count !== inReference,
    };
  });
  const group = (differs: boolean): BuildCardRow[] =>
    rows
      .filter((row) => row.differs === differs)
      .sort((left, right) => byCost(left.cardNumber, right.cardNumber));
  return [...group(true), ...group(false)];
}

export function buildSummary(
  cards: Readonly<Record<string, number>>,
  reference: Readonly<Record<string, number>>,
): string {
  const rows = buildCardRows(cards, reference);
  const names = (keep: (row: BuildCardRow) => boolean): string =>
    rows
      .filter(keep)
      .map((row) => requireKnownCard(row.cardNumber).name)
      .join(", ");
  const added = names((row) => row.reference === 0);
  const dropped = names((row) => row.count === 0);
  return [added && `+ ${added}`, dropped && `− ${dropped}`]
    .filter(Boolean)
    .join(" · ");
}

function cardTile(row: BuildCardRow, compared: boolean): string {
  const card = requireKnownCard(row.cardNumber);
  const art = assetUrl(card.cardNumber);
  const color = card.colors?.[0]?.toLowerCase() ?? "neutral";
  const dropped = row.count === 0;
  const kind = !compared
    ? ""
    : dropped
      ? "dropped"
      : row.differs
        ? "differs"
        : "shared";
  const delta =
    compared && row.differs
      ? `<span class="deck-build-card-was">${row.reference > 0 ? `was ${row.reference}` : "new"}</span>`
      : "";
  const label = `${card.name}, ${card.cardNumber}: ${row.count} ${row.count === 1 ? "copy" : "copies"}${compared && row.differs ? `, the first build plays ${row.reference}` : ""}`;
  return `<li class="deck-build-card ${kind}" title="${escapeHtml(label)}">
      <button class="game-card deck-build-card-face ${art ? "has-art" : ""}" type="button" style="--card-color:var(--${color})${art ? `;--card-art:url('${art}')` : ""}" data-inspect-card="${card.cardNumber}" aria-label="${escapeHtml(`View ${label}`)}"><span class="card-top"><b>${card.cost ?? "–"}</b><small>${card.cardNumber}</small></span><strong>${escapeHtml(card.name)}</strong></button>
      <span class="deck-build-card-count"><b>×${row.count}</b>${delta}</span>
    </li>`;
}

function renderBuildDetail(option: BuildOption, referenceId: string): string {
  const manifest = findDeckManifest(option.id);
  const reference = findDeckManifest(referenceId);
  if (!manifest) return "";
  const compared = option.id !== referenceId && Boolean(reference);
  const rows = buildCardRows(
    manifest.cards,
    reference?.cards ?? manifest.cards,
  );
  const differing = rows.filter((row) => row.differs);
  const shared = rows.filter((row) => !row.differs);
  // Must be a button, not <a href>: tools/build-web.ts forbids external href attributes in the built artifact.
  const source = option.sourceUrl
    ? `<small>From <button class="text-button deck-build-source" type="button" data-open-source="${escapeHtml(option.sourceUrl)}" title="${escapeHtml(option.sourceUrl)}">${escapeHtml(new URL(option.sourceUrl).hostname.replace(/^www\./, ""))}</button></small>`
    : "";
  const groups = compared
    ? `<section class="deck-build-group differs"><h4>Differs from the first build <span>${differing.length}</span></h4><ul class="deck-build-strip">${differing.map((row) => cardTile(row, true)).join("")}</ul></section>
       <section class="deck-build-group shared"><h4>Shared core <span>${shared.length}</span></h4><ul class="deck-build-strip">${shared.map((row) => cardTile(row, true)).join("")}</ul></section>`
    : `<section class="deck-build-group"><h4>Cards <span>${rows.length}</span></h4><ul class="deck-build-strip">${rows.map((row) => cardTile(row, false)).join("")}</ul></section>`;
  return `<div class="deck-build-detail-head">
      <div class="deck-build-detail-title">${source}</div>
      <div class="deck-build-detail-actions">
        <button class="text-button" type="button" data-edit-build="${escapeHtml(option.id)}">${icon("copy", "Edit a copy")}Edit a copy</button>
        <button class="primary" type="button" data-play-build="${escapeHtml(option.id)}">${icon("play", "Play")}Play this build</button>
      </div>
    </div>
    <div class="deck-build-cards">${groups}</div>`;
}

export function renderDeckBuilds(
  leader: string,
  selectedId: string,
  standings: DeckStandings | null = builtInDeckStandings(),
): string {
  const options = leaderBuildOptions(leader, standings);
  if (options.length === 0) return "";
  const referenceId = options[0]!.id;
  const reference = findDeckManifest(referenceId)!.cards;
  const selected =
    options.find((option) => option.id === selectedId) ?? options[0]!;
  const card = requireKnownCard(leader);
  const list = options
    .map((option, index) => {
      const summary =
        index === 0
          ? "Default"
          : buildSummary(findDeckManifest(option.id)!.cards, reference);
      return `<button class="deck-build-option" type="button" data-build-option="${escapeHtml(option.id)}" aria-pressed="${option.id === selected.id}" title="${escapeHtml(summary)}">
        <span class="deck-build-option-rank">${index + 1}</span>
        <span class="deck-build-option-name">${escapeHtml(summary)}</span>
      </button>`;
    })
    .join("");
  return `<div class="deck-builds-head">
      <button class="text-button" type="button" data-builds-back>${icon("arrow-left", "Back")}All decks</button>
      <div class="deck-builds-title">
        <h3>${escapeHtml(card.name)} builds</h3>
        <p class="muted small">Best first, by how the learned model plays each.</p>
      </div>
    </div>
    <div class="deck-builds-body">
      <div class="deck-builds-list" role="group" aria-label="${escapeHtml(`Builds of ${card.name}`)}">${list}</div>
      <div class="deck-build-detail" data-build-detail data-reference="${escapeHtml(referenceId)}" aria-live="polite">${renderBuildDetail(selected, referenceId)}</div>
    </div>`;
}

export function bindDeckBuilds(
  view: HTMLElement,
  leader: string,
  handlers: {
    play(buildId: string): void;
    edit(buildId: string): void;
    back(): void;
  },
  standings: DeckStandings | null = builtInDeckStandings(),
): void {
  const options = leaderBuildOptions(leader, standings);
  const buttons = [
    ...view.querySelectorAll<HTMLButtonElement>("[data-build-option]"),
  ];
  const detail = view.querySelector<HTMLElement>("[data-build-detail]");
  const referenceId = detail?.dataset.reference ?? options[0]?.id ?? "";
  const bindActions = (): void => {
    view
      .querySelector<HTMLButtonElement>("[data-play-build]")
      ?.addEventListener("click", (event) => {
        const id = (event.currentTarget as HTMLElement).dataset.playBuild;
        if (id) handlers.play(id);
      });
    view
      .querySelector<HTMLButtonElement>("[data-edit-build]")
      ?.addEventListener("click", (event) => {
        const id = (event.currentTarget as HTMLElement).dataset.editBuild;
        if (id) handlers.edit(id);
      });
    view
      .querySelectorAll<HTMLElement>("[data-inspect-card]")
      .forEach((card) => {
        card.addEventListener("click", () => {
          showCardDetail(card.dataset.inspectCard!, card);
        });
      });
    view
      .querySelector<HTMLButtonElement>("[data-open-source]")
      ?.addEventListener("click", (event) => {
        const url = (event.currentTarget as HTMLElement).dataset.openSource;
        if (url) window.open(url, "_blank", "noopener");
      });
  };
  const choose = (button: HTMLButtonElement): void => {
    const option = options.find(
      (candidate) => candidate.id === button.dataset.buildOption,
    );
    if (!option || !detail) return;
    for (const other of buttons) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    detail.innerHTML = renderBuildDetail(option, referenceId);
    detail.scrollTop = 0;
    hydrateIcons();
    bindActions();
  };
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      choose(button);
    });
    button.addEventListener("keydown", (event) => {
      const step =
        event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const next = buttons[(index + step + buttons.length) % buttons.length]!;
      choose(next);
      next.focus();
    });
  });
  view.querySelector("[data-builds-back]")?.addEventListener("click", () => {
    handlers.back();
  });
  bindActions();
}

// Appended beside the picker because re-rendering the setup screen closes the picker; restores focus on close.
function showCardDetail(cardNumber: string, from: HTMLElement): void {
  const host = document.createElement("div");
  host.className = "deck-build-card-detail";
  host.innerHTML = renderCardDetailDialog({
    cardDetailCard: cardNumber,
    cardDetailInstance: null,
  });
  const close = (): void => {
    host.remove();
    document.removeEventListener("keydown", onKey, true);
    from.focus({ preventScroll: true });
  };
  // Capture, so Escape closes the card and not the picker under it.
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  host
    .querySelectorAll<HTMLElement>("[data-close-card-detail]")
    .forEach((element) => {
      element.addEventListener("click", (event) => {
        if (
          element.classList.contains("card-detail-backdrop") &&
          event.target !== element
        )
          return;
        close();
      });
    });
  document.addEventListener("keydown", onKey, true);
  document.body.append(host);
  hydrateIcons();
  host
    .querySelector<HTMLElement>(".card-detail-close")
    ?.focus({ preventScroll: true });
}
