/**
 * The player's own Anthropic API key, for the Claude seat. It stays in this
 * browser's storage and goes only to the Claude API, straight from the page.
 */
const STORAGE_KEY = "open-optcg:anthropic-api-key";

export function claudeApiKey(storage: Storage = localStorage): string | null {
  const key = storage.getItem(STORAGE_KEY)?.trim();
  return key ? key : null;
}

export function saveClaudeApiKey(
  key: string,
  storage: Storage = localStorage,
): void {
  const trimmed = key.trim();
  if (trimmed) storage.setItem(STORAGE_KEY, trimmed);
  else storage.removeItem(STORAGE_KEY);
}
