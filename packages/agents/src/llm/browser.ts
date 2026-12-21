// The browser-safe slice of the LLM agent: the agent, its match context and the
// Claude client. The other clients and the env-reading factory stay Node-only.
export { LlmAgent } from "./agent.js";
export { llmMatchContext } from "./dossiers/index.js";
export { ClaudeChatClient, DEFAULT_CLAUDE_MODEL } from "./clients/claude.js";
