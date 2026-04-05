/**
 * Unified LLM provider types
 *
 * Services only ever import from here — never from Anthropic or OpenAI SDKs directly.
 * Adapters translate between these types and whatever the provider's API expects.
 *
 * Java analogy:
 *   LLMAdapter      = interface (the contract)
 *   AnthropicAdapter = implements LLMAdapter
 *   OpenAIAdapter    = implements LLMAdapter
 *   getProvider()    = a factory method
 */

// ── Message types ─────────────────────────────────────────────────────────────
// Modeled after Anthropic's format (more expressive).
// OpenAI adapter converts these to/from OpenAI's format internally.

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string };

export interface Message {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

// ── Tool definition ───────────────────────────────────────────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
}

// ── Response types ────────────────────────────────────────────────────────────

export type StopReason = "end_turn" | "tool_use";

export interface CompletionResult {
  content: ContentBlock[];
  stop_reason: StopReason;
}

// ── Provider names & config ───────────────────────────────────────────────────

export type ProviderName = "anthropic" | "openai";

export interface ProviderInfo {
  name: ProviderName;
  model: string;
  available: boolean; // false if the API key is missing
}

// ── The adapter interface ─────────────────────────────────────────────────────

export interface LLMAdapter {
  /** The provider identifier */
  readonly provider: ProviderName;

  /** The model being used */
  readonly model: string;

  /**
   * Simple one-shot text completion.
   * Used by: categorizer, subtaskBreaker
   */
  complete(params: {
    system: string;
    messages: Message[];
    maxTokens?: number;
  }): Promise<string>;

  /**
   * Streaming text completion — calls onChunk for each text token.
   * Used by: digest
   */
  stream(params: {
    system: string;
    messages: Message[];
    maxTokens?: number;
    onChunk: (text: string) => void;
    onDone: () => void;
    onError: (err: Error) => void;
  }): Promise<void>;

  /**
   * Tool-use completion — returns full response including tool_use blocks.
   * Used by: chatAgent (the agent loop)
   */
  completeWithTools(params: {
    system: string;
    messages: Message[];
    tools: ToolDefinition[];
    maxTokens?: number;
  }): Promise<CompletionResult>;
}
