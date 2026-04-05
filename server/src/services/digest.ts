import { Response } from "express";
import { getProvider } from "../providers/factory";
import { getDb } from "../db/database";

interface Todo {
  id: number;
  title: string;
  completed: number;
  priority: string;
  category: string;
  due_date: string | null;
}

export async function streamDailyDigest(res: Response): Promise<void> {
  const db = getDb();
  const todos = db.prepare("SELECT * FROM todos WHERE parent_id IS NULL ORDER BY priority DESC").all() as Todo[];

  const completed = todos.filter((t) => t.completed).length;
  const pending = todos.filter((t) => !t.completed);

  const todoText =
    todos.length === 0
      ? "No tasks yet."
      : todos
          .map(
            (t) =>
              `- [${t.completed ? "DONE" : "TODO"}] ${t.title} (${t.priority} priority, ${t.category}${t.due_date ? `, due ${t.due_date}` : ""})`
          )
          .join("\n");

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  await getProvider().stream({
    maxTokens: 512,
    system: "You are an encouraging productivity coach. Write a concise, motivating daily summary. Be specific. Under 150 words.",
    messages: [
      {
        role: "user",
        content: `Tasks (${completed} done, ${pending.length} remaining):\n\n${todoText}\n\nWrite my daily digest.`,
      },
    ],
    onChunk: (text) => send({ type: "text", text }),
    onDone: () => {
      send({ type: "done" });
      res.end();
    },
    onError: (err) => {
      send({ type: "error", message: err.message });
      res.end();
    },
  });
}
