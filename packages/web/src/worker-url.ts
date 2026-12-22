/**
 * A worker's script: the shared core (core-bundle.ts), which the page has
 * already run from the `#optcg-core` script element, then the worker's own
 * code. Reading the core back from the page is what lets it be shipped once.
 */
export function workerScriptUrl(source: string): string {
  const core = document.querySelector("#optcg-core")?.textContent ?? "";
  return URL.createObjectURL(
    new Blob([core, "\n;\n", source], { type: "text/javascript" }),
  );
}
