import { escapeHtml } from "../card-text.js";
import { bindAppDialogDismissal } from "../dialogs.js";
import { icon } from "../icons.js";
import * as footer from "./footer.js";

export interface HomeMode {
  id: string;
  icon: string;
  title: string;
  blurb: string;
  // When true, expects packages/web/src/assets/mode-<id>.<ext>, inlined as --art-mode-<id> by the build.
  art?: boolean;
  open(): void;
}

export interface HomeContext {
  modes: readonly HomeMode[];
  resumable: () => {
    turn: number;
    p1Deck: string;
    p2Deck: string;
  } | null;
  resume: () => void;
  resumeNotice: () => string | null;
}

let dismissedResume: string | null = null;

let currentResume: string | null = null;

function renderResume(ctx: HomeContext): string {
  const notice = ctx.resumeNotice();
  const match = notice ? null : ctx.resumable();
  if (!notice && !match) return "";
  currentResume = notice
    ? `notice:${notice}`
    : `${match!.p1Deck}|${match!.p2Deck}`;
  if (dismissedResume === currentResume) return "";
  const what = notice
    ? `<p class="home-resume-notice" role="status">${escapeHtml(notice)}</p>`
    : `<p class="home-resume-decks">${escapeHtml(`${match!.p1Deck} vs ${match!.p2Deck}`)}</p>`;
  return `<div class="app-dialog-backdrop resume-backdrop" id="resume-dialog">
    <div class="app-dialog resume-dialog" role="dialog" aria-modal="true" aria-label="Match in progress">
      <div class="app-dialog-head">
        <h2>${notice ? "Could not resume" : "Resume match"}</h2>
        <button class="text-button" type="button" data-close-dialog="resume-dialog" data-dismiss-resume>${icon("x", "Close")}Close</button>
      </div>
      ${notice ? "" : `<p class="home-resume-eyebrow">Match in progress · Turn ${String(match!.turn)}</p>`}
      ${what}
      ${
        notice
          ? ""
          : `<div class="app-dialog-actions">
        <button class="primary" type="button" data-home-resume>${icon("play", "Resume match")}Resume</button>
        <button class="text-button" type="button" data-close-dialog="resume-dialog" data-dismiss-resume>Not now</button>
      </div>`
      }
    </div>
  </div>`;
}

function renderMode(mode: HomeMode): string {
  const anchor = /^[a-z0-9-]+$/.test(mode.id) ? `--art-mode-${mode.id}` : "";
  const open = `<button class="home-mode" type="button" data-home-mode="${escapeHtml(mode.id)}"`;
  if (mode.art && anchor)
    return `${open} data-mode-art="${anchor}">
    <img class="home-mode-card" alt="${escapeHtml(mode.title)}" />
  </button>`;
  return `${open} data-composed="">
    <span class="home-mode-art">${icon(mode.icon, mode.title)}</span>
    <span class="home-mode-text">${escapeHtml(mode.blurb)}</span>
    <span class="home-mode-name">${escapeHtml(mode.title)}</span>
  </button>`;
}

function renderSurfaces(): string {
  return `<section class="home-surfaces" aria-label="Where to play against the AI">
    <p class="home-surfaces-label">Play against the Open OPTCG AI</p>
    <div class="home-surfaces-grid">
      <button class="home-surface" type="button" data-external-url="https://github.com/daavoo/open-optcg/blob/main/tools/optcgsim/README.md">
        <span class="home-surface-title">OPTCGSim</span>
        <span class="home-surface-note">Local bridge for the desktop sim</span>
      </button>
      <div class="home-surface current" aria-current="page">
        <span class="home-surface-title">Open OPTCG <span class="home-surface-tag">Open source</span></span>
        <span class="home-surface-note">Rules engine &amp; browser app — you are here</span>
      </div>
    </div>
  </section>`;
}

export function renderLanding(ctx: HomeContext): {
  above: string;
  below: string;
} {
  return { above: renderResume(ctx), below: renderSurfaces() };
}

export function render(ctx: HomeContext): string {
  return `
    <main class="setup-shell home-shell">
      <header class="setup-topbar">
        <span class="home-brand">
          <svg class="brand-mark small"><use href="#brand-hex" /></svg>
          <span class="setup-wordmark">Open OPTCG</span>
        </span>
        <p class="home-tagline">An open-source project that lets you practice the One Piece Card Game.</p>
      </header>
      <div class="home-main">
        ${renderResume(ctx)}
        <div class="home-modes">
          ${ctx.modes.map(renderMode).join("")}
        </div>
      </div>
      ${footer.render()}
    </main>`;
}

function paintCards(ctx: HomeContext): void {
  const styles = getComputedStyle(document.documentElement);
  document
    .querySelectorAll<HTMLImageElement>(".home-mode[data-mode-art] img")
    .forEach((image) => {
      const button = image.closest<HTMLElement>(".home-mode");
      const anchor = button?.dataset.modeArt ?? "";
      const url = /^url\((["']?)(.+)\1\)$/.exec(
        styles.getPropertyValue(anchor).trim(),
      )?.[2];
      if (url) {
        image.src = url;
        return;
      }
      const mode = ctx.modes.find(
        (entry) => entry.id === button?.dataset.homeMode,
      );
      if (button && mode)
        button.outerHTML = renderMode({ ...mode, art: false });
    });
}

export function bindLanding(ctx: HomeContext): void {
  bindResumeOffer(ctx);
  // External URLs open via script because the web build rejects external href attributes in the bundled HTML.
  document
    .querySelectorAll<HTMLElement>("[data-external-url]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const url = button.dataset.externalUrl;
        if (url) window.open(url, "_blank", "noopener");
      });
    });
}

function bindResumeOffer(ctx: HomeContext): void {
  document
    .querySelector<HTMLElement>("[data-home-resume]")
    ?.addEventListener("click", () => {
      ctx.resume();
    });
  const backdrop = document.querySelector<HTMLElement>("#resume-dialog");
  if (!backdrop) return;
  // Mode fan host wires no dialogs; helper uses named listeners so calling it here is idempotent.
  bindAppDialogDismissal();
  backdrop.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (target === backdrop || target?.closest("[data-dismiss-resume]"))
      dismissedResume = currentResume;
  });
  document.addEventListener("keydown", dismissResumeOnEscape);
  const first =
    backdrop.querySelector<HTMLElement>("[data-home-resume]") ??
    backdrop.querySelector<HTMLElement>("button");
  first?.focus({ preventScroll: true });
}

// Named function reference so document.addEventListener deduplicates across re-renders.
function dismissResumeOnEscape(event: KeyboardEvent): void {
  if (event.key === "Escape") dismissedResume = currentResume;
}

export function bind(ctx: HomeContext): void {
  paintCards(ctx);
  bindLanding(ctx);
  document
    .querySelectorAll<HTMLElement>("[data-home-mode]")
    .forEach((button) => {
      const mode = ctx.modes.find(
        (entry) => entry.id === button.dataset.homeMode,
      );
      if (mode)
        button.addEventListener("click", () => {
          mode.open();
        });
    });
  footer.bind();
}
