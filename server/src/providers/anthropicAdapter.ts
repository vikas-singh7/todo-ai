/**
 * Anthropic adapter
 *
 * Thin wrapper — Anthropic's native format matches our internal types almost 1:1,
 * so there's very little conversion needed here.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { LLMAdapter, Message, ToolDefinition, CompletionResult, ProviderName } from "./types";

export class AnthropicAdapter implements LLMAdapter {
  readonly provider: ProviderName = "anthropic";
  readonly model: string;

  private client: Anthropic;

  constructor(model: string) {
    this.client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
    this.model = model;
  }

  async complete({ system, messages, maxTokens = 512 }: Parameters<LLMAdapter["complete"]>[0]): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      system,
      messages: messages as Anthropic.MessageParam[], // types are compatible
    });
    const block = response.content[0];
    return block.type === "text" ? block.text : "";
  }

  async stream({
    system,
    messages,
    maxTokens = 1024,
    onChunk,
    onDone,
    onError,
  }: Parameters<LLMAdapter["stream"]>[0]): Promise<void> {
    try {
      const s = this.client.messages.stream({
        model: this.model,
        max_tokens: maxTokens,
        system,
        messages: messages as Anthropic.MessageParam[],
      });

      for await (const chunk of s) {
        if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
          onChunk(chunk.delta.text);
        }
      }
      onDone();
    } catch (err) {
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  async completeWithTools({
    system,
    messages,
    tools,
    maxTokens = 4096,
  }: Parameters<LLMAdapter["completeWithTools"]>[0]): Promise<CompletionResult> {
    // Convert our ToolDefinition[] to Anthropic.Tool[]
    const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema as Anthropic.Tool["input_schema"],
    }));

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      system,
      tools: anthropicTools,
      messages: messages as Anthropic.MessageParam[],
    });

    // Anthropic's content blocks map directly to our ContentBlock union
    const content = response.content.map((block) => {
      if (block.type === "text") return { type: "text" as const, text: block.text };
      if (block.type === "tool_use")
        return {
          type: "tool_use" as const,
          id: block.id,
          name: block.name,
          input: block.input as Record<string, unknown>,
        };
      throw new Error(`Unexpected block type: ${(block as { type: string }).type}`);
    });

    const stop_reason = response.stop_reason === "tool_use" ? "tool_use" : "end_turn";
    return { content, stop_reason };
  }
}
