export type CardKeywordKind =
  "timing" | "counter" | "limit" | "ability" | "cost" | "trigger";

const TIMING_KEYWORDS = new Set([
  "activate: main",
  "activate:main",
  "main",
  "on play",
  "on k.o.",
  "on k.o",
  "on block",
  "when attacking",
  "when blocking",
  "on your opponent's attack",
  "on opponent's attack",
  "your turn",
  "opponent's turn",
  "during your turn",
  "end of your turn",
  "end of your opponent's turn",
]);

const ABILITY_KEYWORDS = new Set([
  "blocker",
  "rush",
  "double attack",
  "banish",
]);

const LIMIT_KEYWORDS = new Set(["once per turn", "once per deck"]);

const DON_REQUIREMENT = /^don!!\s*[x×]\s*(\d+)$/;

export function cardKeywordKind(keyword: string): CardKeywordKind | null {
  const normalized = keyword.trim().toLowerCase();
  if (DON_REQUIREMENT.test(normalized)) return "cost";
  if (normalized === "trigger") return "trigger";
  if (normalized === "counter") return "counter";
  if (LIMIT_KEYWORDS.has(normalized)) return "limit";
  if (TIMING_KEYWORDS.has(normalized)) return "timing";
  if (ABILITY_KEYWORDS.has(normalized)) return "ability";
  const base = normalized.split(":")[0]!.trim();
  if (base !== normalized && ABILITY_KEYWORDS.has(base)) return "ability";
  return null;
}

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>'"]/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      })[character]!,
  );
}

function keywordLabel(keyword: string): string {
  const don = DON_REQUIREMENT.exec(keyword.trim().toLowerCase());
  return don ? `DON!!×${don[1]}` : keyword.trim();
}

const TOKEN = /\[([^[\]]*)\]|\(([^()]*)\)/g;

export function renderCardText(text: string): string {
  let html = "";
  let cursor = 0;
  let prevEnd = 0;
  let prevWasGatingCost = false;
  for (const match of text.matchAll(TOKEN)) {
    html += escapeHtml(text.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    const [, keyword, reminder] = match;
    if (reminder !== undefined) {
      html += `<i class="card-reminder">(${escapeHtml(reminder)})</i>`;
      prevWasGatingCost = false;
      prevEnd = cursor;
      continue;
    }
    const kind = cardKeywordKind(keyword!);
    const restAfter = text.slice(match.index + match[0].length);
    const nextClause = restAfter.match(/^\s*\[([^[\]]*)\]/);
    const nextKind = nextClause ? cardKeywordKind(nextClause[1]!) : null;
    const gatesClause =
      kind === "cost" &&
      (nextKind === "timing" ||
        nextKind === "counter" ||
        nextKind === "trigger");
    const clauseStarter =
      kind === "timing" ||
      kind === "counter" ||
      kind === "trigger" ||
      gatesClause;
    const followsBoundary = /[.:)\]]\s*$/.test(text.slice(0, match.index));
    const directlyAfterGatingCost =
      prevWasGatingCost && /^\s*$/.test(text.slice(prevEnd, match.index));
    if (
      clauseStarter &&
      html.length > 0 &&
      followsBoundary &&
      !directlyAfterGatingCost
    ) {
      html += "<br>";
    }
    prevWasGatingCost = gatesClause;
    prevEnd = cursor;
    html += kind
      ? `<span class="card-keyword card-keyword-${kind}">${escapeHtml(keywordLabel(keyword!))}</span>`
      : escapeHtml(match[0]);
  }
  return html + escapeHtml(text.slice(cursor));
}
