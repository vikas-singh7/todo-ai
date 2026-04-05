/**
 * OpenAI adapter
 *
 * Converts between our internal unified types and OpenAI's API format.
 * This is where all the "impedance mismatch" between the two providers lives.
 *
 * Key differences handled here:
 *
 * 1. Tool definitions:
 *    Our format:  { name, description, input_schema: { type, properties, required } }
 *    OpenAI:      { type: "function", function: { name, description, parameters: {...} } }
 *
 * 2. Tool calls in response:
 *    Our format:  content block { type: "tool_use", id, name, input }
 *    OpenAI:      message.tool_calls[i] = { id, type: "function", function: { name, arguments: string } }
 *
 * 3. Tool results:
 *    Our format:  user message content block { type: "tool_result", tool_use_id, content }
 *    OpenAI:      separate message { role: "tool", tool_call_id, content }
 *
 * 4. System message:
 *    Our format:  separate `system` param
 *    OpenAI:      first message in array with role "system"
 */
import OpenAI from "openai";
import type {
  LLMAdapter,
  Message,
  ToolDefinition,
  CompletionResult,
  ContentBlock,
  ProviderName,
} from "./types";

export class OpenAIAdapter implements LLMAdapter {
  readonly provider: ProviderName = "openai";
  readonly model: string;

  private client: OpenAI;

  constructor(model: string) {
    this.client = new OpenAI(); // reads OPENAI_API_KEY from env
    this.model = model;
  }

  async complete({ system, messages, maxTokens = 512 }: Parameters<LLMAdapter["complete"]>[0]): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: maxTokens,
      messages: toOpenAIMessages(system, messages),
    });
    return response.choices[0].message.content ?? "";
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
      const stream = await this.client.chat.completions.create({
        model: this.model,
        max_tokens: maxTokens,
        messages: toOpenAIMessages(system, messages),
        stream: true,
      });

      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content;
        if (text) onChunk(text);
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
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: maxTokens,
      messages: toOpenAIMessages(system, messages),
      tools: toOpenAITools(tools),
    });

    return fromOpenAIResponse(response);
  }
}

// ── Conversion helpers ────────────────────────────────────────────────────────

/**
 * Converts our unified messages + system prompt → OpenAI message array.
 *
 * The tricky case: tool_result blocks in our format are user-role content blocks,
 * but OpenAI wants them as separate messages with role "tool".
 */
function toOpenAIMessages(
  system: string,
  messages: Message[]
): OpenAI.ChatCompletionMessageParam[] {
  const result: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: system },
  ];

  for (const msg of messages) {
    // Simple string content
    if (typeof msg.content === "string") {
      result.push({ role: msg.role, content: msg.content });
      continue;
    }

    const textBlocks = msg.content.filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text");
    const toolUseBlocks = msg.content.filter((b): b is Extract<ContentBlock, { type: "tool_use" }> => b.type === "tool_use");
    const toolResultBlocks = msg.content.filter((b): b is Extract<ContentBlock, { type: "tool_result" }> => b.type === "tool_result");

    // Tool results: becomes separate "tool" role messages in OpenAI
    if (toolResultBlocks.length > 0) {
      for (const block of toolResultBlocks) {
        result.push({
          role: "tool",
          tool_call_id: block.tool_use_id,
          content: block.content,
        });
      }
      continue;
    }

    // Assistant message with tool calls
    if (msg.role === "assistant" && toolUseBlocks.length > 0) {
      result.push({
        role: "assistant",
        content: textBlocks.length > 0 ? textBlocks.map((b) => b.text).join("") : null,
        tool_calls: toolUseBlocks.map((block) => ({
          id: block.id,
          type: "function" as const,
          function: {
            name: block.name,
            arguments: JSON.stringify(block.input),
          },
        })),
      });
      continue;
    }

    // Regular user or assistant message
    result.push({
      role: msg.role,
      content: textBlocks.map((b) => b.text).join(""),
    });
  }

  return result;
}

/** Converts our ToolDefinition[] → OpenAI tool format */
function toOpenAITools(tools: ToolDefinition[]): OpenAI.ChatCompletionTool[] {
  return tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.input_schema, // same JSON Schema shape
    },
  }));
}

/** Converts OpenAI completion response → our unified CompletionResult */
function fromOpenAIResponse(response: OpenAI.ChatCompletion): CompletionResult {
  const message = response.choices[0].message;
  const content: ContentBlock[] = [];

  if (message.content) {
    content.push({ type: "text", text: message.content });
  }

  if (message.tool_calls) {
    for (const tc of message.tool_calls) {
      // ChatCompletionMessageToolCall is a union; only function calls have .function
      if (!("function" in tc)) continue;
      const ftc = tc as OpenAI.ChatCompletionMessageFunctionToolCall;
      content.push({
        type: "tool_use",
        id: ftc.id,
        name: ftc.function.name,
        input: JSON.parse(ftc.function.arguments) as Record<string, unknown>,
      });
    }
  }

  const stop_reason: CompletionResult["stop_reason"] =
    response.choices[0].finish_reason === "tool_calls" ? "tool_use" : "end_turn";

  return { content, stop_reason };
}
