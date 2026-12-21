import { requireKnownCard } from "@one-piece-sim/cards";
import {
  deckDisplayName,
  findDeckManifest,
  isDeckBuildId,
  SELECTABLE_DECK_IDS,
} from "@one-piece-sim/decks";
import { assetUrl } from "./assets.js";
import { defaultDeckFor } from "./deck-builds-view.js";
import {
  builtInDeckStandings,
  orderByWinRate,
  type DeckStandings,
} from "./deck-standings.js";
import { escapeHtml } from "./card-text.js";
import { icon } from "./icons.js";
import { deckManifestFor, type SavedDeck } from "./deck-labels.js";

export function renderDeckLeaderPreview(
  savedDecks: Record<string, SavedDeck>,
  deck: string,
): string {
  const manifest = deckManifestFor(deck, savedDecks);
  if (!manifest) return `<div class="deck-select-preview empty"></div>`;
  const leader = requireKnownCard(manifest.leader);
  const art = assetUrl(leader.cardNumber);
  const color = leader.colors?.[0]?.toLowerCase() ?? "neutral";
  return `<div class="deck-select-preview" title="${escapeHtml(leader.name)}"><div class="game-card deck-select-leader-card ${art ? "has-art" : ""}" style="--card-color:var(--${color})${art ? `;--card-art:url('${art}')` : ""}" role="img" aria-label="${escapeHtml(leader.name)} leader card"><span class="card-top"><b>L</b><small>${leader.cardNumber}</small></span><strong>${escapeHtml(leader.name)}</strong></div></div>`;
}

function compact(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function namesLeader(name: string, leaderName: string): boolean {
  const haystack = compact(name);
  const withoutNickname = leaderName.replace(/["'“”][^"'“”]*["'“”]/g, "");
  return (
    haystack.includes(compact(leaderName)) ||
    haystack.includes(compact(withoutNickname))
  );
}

export function pickerDeckLabel(
  savedDecks: Record<string, SavedDeck>,
  deckId: string,
): string {
  const saved = savedDecks[deckId];
  if (!saved && isDeckBuildId(deckId)) {
    return leaderTitle(findDeckManifest(deckId)!.leader);
  }
  const name = saved ? saved.name : deckDisplayName(deckId);
  const manifest = deckManifestFor(deckId, savedDecks);
  if (!manifest) return name;
  const leaderName = requireKnownCard(manifest.leader).name;
  return namesLeader(name, leaderName) ? name : `${name} · ${leaderName}`;
}

export function deckChoiceButton(
  savedDecks: Record<string, SavedDeck>,
  seat: string,
  selected: string,
): string {
  return `<div class="deck-choice">
    <input type="hidden" id="${seat}-deck" value="${escapeHtml(selected)}" />
    <button class="deck-choice-button" type="button" data-open-picker="${seat}" title="${escapeHtml(pickerDeckLabel(savedDecks, selected))}">
      <span class="deck-choice-card">
        ${renderDeckLeaderPreview(savedDecks, selected)}
        <span class="deck-choice-change">Change deck</span>
      </span>
      <strong id="${seat}-deck-label" class="sr-only">${escapeHtml(pickerDeckLabel(savedDecks, selected))}</strong>
    </button>
  </div>`;
}

export function leaderTitle(leader: string): string {
  const card = requireKnownCard(leader);
  return `${card.name} (${card.colors?.join("/") ?? "No colour"})`;
}

export interface DeckGroup {
  key: "saved" | "leaders";
  label: string;
  deckIds: string[];
}

export function deckGroups(
  saved: readonly string[],
  standings: DeckStandings | null = builtInDeckStandings(),
): DeckGroup[] {
  const leaders = [
    ...new Set(
      SELECTABLE_DECK_IDS.map((deckId) => findDeckManifest(deckId)!.leader),
    ),
  ];
  const defaults = leaders.map(
    (leader) => defaultDeckFor(leader, standings) ?? leader,
  );
  return [
    { key: "saved", label: "Your decks", deckIds: [...saved] },
    {
      key: "leaders",
      label: "Leaders",
      deckIds: orderByWinRate(defaults, {
        model: standings?.model ?? "",
        decks: standings?.builds ?? {},
      }),
    },
  ];
}

function deckFilterText(label: string, leader: string | undefined): string {
  const card = leader ? requireKnownCard(leader) : undefined;
  return [
    label,
    card?.name ?? "",
    card?.cardNumber ?? "",
    ...(card?.colors ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

export function playsLeader(selected: string, leader: string): boolean {
  return findDeckManifest(selected)?.leader === leader;
}

export function deckPickerDialog(
  savedDecks: Record<string, SavedDeck>,
  seat: string,
  title: string,
  selected: string,
): string {
  const [own, leaders] = deckGroups(Object.keys(savedDecks));
  const savedTile = (deckId: string): string => {
    const label = pickerDeckLabel(savedDecks, deckId);
    return `<div class="deck-tile-wrap" data-deck-filter="${escapeHtml(deckFilterText(label, deckManifestFor(deckId, savedDecks)?.leader))}">
        <button class="deck-tile ${deckId === selected ? "picked" : ""}" type="button" data-pick-deck="${seat}" data-deck-id="${escapeHtml(deckId)}" aria-pressed="${deckId === selected}">
          ${renderDeckLeaderPreview(savedDecks, deckId)}
          <span class="deck-tile-name">${escapeHtml(label)}</span>
        </button>
        <button class="deck-tile-edit" type="button" data-edit-deck="${seat}" data-deck-id="${escapeHtml(deckId)}" title="Open ${escapeHtml(label)} in the deck editor">${icon("settings", `Open ${label} in the deck editor`)}</button>
        <button class="deck-tile-delete" type="button" data-delete-deck="${escapeHtml(deckId)}" title="Delete ${escapeHtml(label)}">${icon("trash-2", `Delete ${label}`)}</button>
      </div>`;
  };
  const leaderTile = (deckId: string): string => {
    const leader = findDeckManifest(deckId)!.leader;
    const label = leaderTitle(leader);
    const picked = playsLeader(selected, leader);
    return `<div class="deck-tile-wrap" data-deck-filter="${escapeHtml(deckFilterText(label, leader))}">
        <button class="deck-tile ${picked ? "picked" : ""}" type="button" data-pick-deck="${seat}" data-deck-id="${escapeHtml(deckId)}" data-leader="${escapeHtml(leader)}" aria-pressed="${picked}">
          ${renderDeckLeaderPreview(savedDecks, deckId)}
          <span class="deck-tile-name">${escapeHtml(label)}</span>
        </button>
        <button class="deck-tile-builds" type="button" data-builds-deck="${seat}" data-leader="${escapeHtml(leader)}" title="${escapeHtml(`Builds of ${label}`)}">${icon("layers", `Builds of ${label}`)}</button>
      </div>`;
  };
  const builder = `<button class="deck-tile deck-tile-builder" type="button" data-edit-deck="${seat}">
        <span class="deck-tile-slot" aria-hidden="true">+</span>
        <span class="deck-tile-name">Build and save your own deck</span>
      </button>`;
  const ownShelf = `<section class="deck-picker-group"><h3>${escapeHtml(own!.label)}</h3><div class="deck-picker-grid">${builder}${own!.deckIds.map(savedTile).join("")}</div></section>`;
  const leaderShelf = `<section class="deck-picker-group">
      <div class="deck-picker-group-head"><h3>${escapeHtml(leaders!.label)}</h3><label class="deck-picker-filter"><span class="sr-only">Filter Leaders</span><input type="search" data-deck-filter-input placeholder="Filter by name, number or colour" autocomplete="off" /></label></div>
      <div class="deck-picker-grid">${leaders!.deckIds.map(leaderTile).join("")}</div>
      <p class="deck-picker-empty muted small" hidden>No Leader matches.</p>
    </section>`;
  return `<div class="app-dialog-backdrop" id="${seat}-deck-picker" hidden>
    <div class="app-dialog deck-picker" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="app-dialog-head">
        <h2>${escapeHtml(title)}</h2>
        <button class="text-button" type="button" data-close-dialog="${seat}-deck-picker">${icon("x", "Close")}Close</button>
      </div>
      <div class="deck-picker-shelves">${ownShelf}${leaderShelf}</div>
      <div class="deck-builds" id="${seat}-deck-builds" hidden></div>
    </div>
  </div>`;
}

export function bindDeckPickerFilter(picker: Element): void {
  picker
    .querySelectorAll<HTMLInputElement>("[data-deck-filter-input]")
    .forEach((input) => {
      const panel = input.closest(".deck-picker-group");
      if (!panel) return;
      input.addEventListener("input", () => {
        const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
        let shown = 0;
        panel
          .querySelectorAll<HTMLElement>(".deck-tile-wrap")
          .forEach((wrap) => {
            const text = wrap.dataset.deckFilter ?? "";
            const match = terms.every((term) => text.includes(term));
            wrap.hidden = !match;
            if (match) shown += 1;
          });
        panel
          .querySelector(".deck-picker-empty")
          ?.toggleAttribute("hidden", shown > 0);
      });
    });
}
