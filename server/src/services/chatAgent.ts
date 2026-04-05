/**
 * The Agent Loop — now provider-agnostic
 *
 * Uses getProvider() instead of the Anthropic SDK directly.
 * The loop logic is identical regardless of which provider is active:
 *   while (stop_reason === "tool_use") → execute tools → repeat
 */
import { Response } from "express";
import { getProvider } from "../providers/factory";
import { getDb } from "../db/database";
import { TODO_TOOLS, executeTool } from "../tools/todoTools";
import type { Message, ContentBlock } from "../providers/types";

const SYSTEM_PROMPT = `You are a helpful todo assistant with access to the user's task database.
You can create, read, update, complete, and delete todos on their behalf.

Guidelines:
- Call list_todos before update/complete/delete so you have the correct IDs
- Infer category and priority from context — don't ask unless truly unclear
- After making changes, briefly confirm what you did
- Be concise — the user can see the updated list in the UI`;

// ── History helpers ───────────────────────────────────────────────────────────

interface DbRow { role: string; content: string; }

function loadHistory(sessionId: string): Message[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC")
    .all(sessionId) as DbRow[];
  return rows.map((row) => ({ role: row.role as "user" | "assistant", content: JSON.parse(row.content) }));
}

function saveMessages(sessionId: string, messages: Message[]): void {
  const db = getDb();
  const existingCount = (
    db.prepare("SELECT COUNT(*) as n FROM chat_messages WHERE session_id = ?").get(sessionId) as { n: number }
  ).n;
  const insert = db.prepare("INSERT INTO chat_messages (session_id, role, content) VALUES (?, ?, ?)");
  for (const msg of messages.slice(existingCount)) {
    insert.run(sessionId, msg.role, JSON.stringify(msg.content));
  }
}

// ── The Agent Loop ────────────────────────────────────────────────────────────

export async function runChatAgent(
  userMessage: string,
  sessionId: string,
  res: Response
): Promise<void> {
  const db = getDb();

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  const messages: Message[] = loadHistory(sessionId);
  messages.push({ role: "user", content: userMessage });

  try {
    while (true) {
      const response = await getProvider().completeWithTools({
        system: SYSTEM_PROMPT,
        tools: TODO_TOOLS,
        messages,
      });

      // Append full assistant response (preserves tool_use blocks — required for context coherence)
      messages.push({ role: "assistant", content: response.content });

      // ── Done ──────────────────────────────────────────────────────────────
      if (response.stop_reason === "end_turn") {
        for (const block of response.content) {
          if (block.type === "text") send({ type: "text", text: block.text });
        }
        saveMessages(sessionId, messages);
        send({ type: "done" });
        break;
      }

      // ── Tool calls ────────────────────────────────────────────────────────
      if (response.stop_reason === "tool_use") {
        const toolResults: ContentBlock[] = [];

        for (const block of response.content) {
          if (block.type === "tool_use") {
            send({ type: "tool_call", name: block.name, input: block.input });

            const result = await executeTool(block.name, block.input, db);

            send({ type: "tool_result", name: block.name, result });

            toolResults.push({
              type: "tool_result",
              tool_use_id: block.id,
              content: JSON.stringify(result),
            });
          }
        }

        messages.push({ role: "user", content: toolResults });
        // loop continues
      }
    }
  } catch (err) {
    send({ type: "error", message: err instanceof Error ? err.message : "Agent failed" });
  } finally {
    res.end();
  }
}

// ── Sessions ──────────────────────────────────────────────────────────────────

export function listSessions(): { session_id: string; preview: string; created_at: string }[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT session_id, substr(content, 1, 80) as preview, MIN(created_at) as created_at
       FROM chat_messages WHERE role = 'user'
       GROUP BY session_id ORDER BY created_at DESC`
    )
    .all() as { session_id: string; preview: string; created_at: string }[];
}
