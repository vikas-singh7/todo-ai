/**
 * Provider factory
 *
 * Reads LLM_PROVIDER from environment to pick which adapter to use.
 * Supports runtime switching via setProvider() — so the UI can toggle
 * between OpenAI and Anthropic without restarting the server.
 *
 * Default models (overridable via env):
 *   Anthropic → claude-opus-4-6
 *   OpenAI    → gpt-4o
 */
import { AnthropicAdapter } from "./anthropicAdapter";
import { OpenAIAdapter } from "./openaiAdapter";
import type { LLMAdapter, ProviderName, ProviderInfo } from "./types";

// Default models per provider
// Using Haiku — cheapest Claude model, lowest token cost
const DEFAULT_MODELS: Record<ProviderName, string> = {
  anthropic: "claude-haiku-4-5-20251001",
  openai: "gpt-4o",
};

function buildAdapter(provider: ProviderName): LLMAdapter {
  const model = process.env.LLM_MODEL || DEFAULT_MODELS[provider];
  if (provider === "openai") return new OpenAIAdapter(model);
  return new AnthropicAdapter(model);
}

// Runtime state — which provider is active right now
let currentProvider: ProviderName =
  (process.env.LLM_PROVIDER as ProviderName | undefined) || "anthropic";

let activeAdapter: LLMAdapter = buildAdapter(currentProvider);

/** Returns the currently active adapter. All services call this. */
export function getProvider(): LLMAdapter {
  return activeAdapter;
}

/** Switch provider at runtime (called from the /api/ai/provider route) */
export function setProvider(provider: ProviderName): LLMAdapter {
  currentProvider = provider;
  activeAdapter = buildAdapter(provider);
  console.log(`LLM provider switched to: ${provider} (${activeAdapter.model})`);
  return activeAdapter;
}

/** Returns info about all available providers and which is active */
export function getProviderStatus(): { current: ProviderInfo; available: ProviderInfo[] } {
  const providers: ProviderInfo[] = [
    {
      name: "anthropic",
      model: process.env.LLM_MODEL && currentProvider === "anthropic"
        ? process.env.LLM_MODEL
        : DEFAULT_MODELS.anthropic,
      available: Boolean(process.env.ANTHROPIC_API_KEY),
    },
    {
      name: "openai",
      model: process.env.LLM_MODEL && currentProvider === "openai"
        ? process.env.LLM_MODEL
        : DEFAULT_MODELS.openai,
      available: Boolean(process.env.OPENAI_API_KEY),
    },
  ];

  return {
    current: providers.find((p) => p.name === currentProvider)!,
    available: providers,
  };
}
