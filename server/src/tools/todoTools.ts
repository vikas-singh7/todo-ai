/**
 * LEVEL 2 — Tool definitions + executor
 *
 * Two halves of the tool use protocol:
 *
 * 1. DEFINITIONS: JSON schemas that tell Claude what tools exist and what inputs they take.
 *    Claude reads these and decides which to call — you never call them directly.
 *
 * 2. EXECUTOR: Your code that actually runs when Claude requests a tool call.
 *    Claude can't touch your DB — it asks you to do it via tool_use blocks.
 *
 * Java analogy: definitions = interface, executor = implementation
 */
import type Database from "better-sqlite3";
import type { ToolDefinition } from "../providers/types";

// ── Tool Definitions ─────────────────────────────────────────────────────────
// Typed as our unified ToolDefinition[] — adapters convert to provider-specific format

export const TODO_TOOLS: ToolDefinition[] = [
  {
    name: "list_todos",
    description:
      "List todos from the database. Use this to answer questions about tasks, find todos to update, or show the user their list. Supports filtering by completion status and category.",
    input_schema: {
      type: "object",
      properties: {
        completed: {
          type: "boolean",
          description: "Filter by completion. Omit to return all todos.",
        },
        category: {
          type: "string",
          description: "Filter by category: work, personal, health, learning, finance, other",
        },
      },
      required: [],
    },
  },
  {
    name: "create_todo",
    description:
      "Create a new todo. Use when user asks to add, create, or remember a task. Infer priority and category from context rather than asking the user.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Clear, actionable task title" },
        description: { type: "string", description: "Optional additional details" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high"],
          description: "Default to medium if unclear",
        },
        category: {
          type: "string",
          enum: ["work", "personal", "health", "learning", "finance", "other"],
          description: "Infer from context if possible",
        },
        due_date: {
          type: "string",
          description: "ISO date (YYYY-MM-DD). Only set if user specifies a date.",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "update_todo",
    description:
      "Update an existing todo's title, priority, category, due date, or description. Call list_todos first if you don't know the todo's ID.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "number", description: "ID of the todo to update" },
        title: { type: "string" },
        description: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        category: {
          type: "string",
          enum: ["work", "personal", "health", "learning", "finance", "other"],
        },
        due_date: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "complete_todo",
    description:
      "Mark a todo as completed or uncompleted. Use when user says they finished, completed, or done with a task.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "number", description: "ID of the todo" },
        completed: { type: "boolean", description: "true = complete, false = incomplete" },
      },
      required: ["id", "completed"],
    },
  },
  {
    name: "delete_todo",
    description:
      "Permanently delete a todo. ONLY use when user explicitly says delete or remove — NOT when they complete a task. Completing != deleting.",
    input_schema: {
      type: "object",
      properties: {
        id: { type: "number", description: "ID of the todo to delete" },
      },
      required: ["id"],
    },
  },
  {
    name: "get_stats",
    description:
      "Get statistics: total count, completed count, breakdown by category and priority. Use for 'how many tasks', 'give me a summary', 'what's my progress' questions.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];

// ── Tool Executor ─────────────────────────────────────────────────────────────
// Called by the agent loop for each tool_use block Claude returns

interface Todo {
  id: number;
  title: string;
  description: string | null;
  completed: number;
  priority: string;
  category: string;
  parent_id: number | null;
  due_date: string | null;
  created_at: string;
}

export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  db: Database.Database
): Promise<unknown> {
  switch (name) {
    case "list_todos": {
      let query = "SELECT * FROM todos WHERE parent_id IS NULL";
      const params: unknown[] = [];
      if (input.completed !== undefined) {
        query += " AND completed = ?";
        params.push(input.completed ? 1 : 0);
      }
      if (input.category) {
        query += " AND category = ?";
        params.push(input.category);
      }
      query += " ORDER BY created_at DESC";
      const todos = db.prepare(query).all(...params) as Todo[];
      return todos.map((t) => ({ ...t, completed: Boolean(t.completed) }));
    }

    case "create_todo": {
      const result = db
        .prepare(
          `INSERT INTO todos (title, description, priority, category, due_date)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          input.title,
          input.description || null,
          input.priority || "medium",
          input.category || "other",
          input.due_date || null
        );
      const created = db.prepare("SELECT * FROM todos WHERE id = ?").get(result.lastInsertRowid) as Todo;
      return { ...created, completed: Boolean(created.completed) };
    }

    case "update_todo": {
      const existing = db.prepare("SELECT * FROM todos WHERE id = ?").get(input.id) as Todo | undefined;
      if (!existing) return { error: `Todo with id ${input.id} not found` };
      db.prepare(
        `UPDATE todos SET title=?, description=?, priority=?, category=?, due_date=?, updated_at=datetime('now') WHERE id=?`
      ).run(
        input.title ?? existing.title,
        input.description !== undefined ? input.description : existing.description,
        input.priority ?? existing.priority,
        input.category ?? existing.category,
        input.due_date !== undefined ? input.due_date : existing.due_date,
        input.id
      );
      const updated = db.prepare("SELECT * FROM todos WHERE id = ?").get(input.id) as Todo;
      return { ...updated, completed: Boolean(updated.completed) };
    }

    case "complete_todo": {
      const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(input.id) as Todo | undefined;
      if (!todo) return { error: `Todo with id ${input.id} not found` };
      db.prepare("UPDATE todos SET completed=?, updated_at=datetime('now') WHERE id=?").run(
        input.completed ? 1 : 0,
        input.id
      );
      return { success: true, id: input.id, completed: input.completed };
    }

    case "delete_todo": {
      const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(input.id) as Todo | undefined;
      if (!todo) return { error: `Todo with id ${input.id} not found` };
      db.prepare("DELETE FROM todos WHERE id = ?").run(input.id);
      return { success: true, deleted_id: input.id };
    }

    case "get_stats": {
      const total = (db.prepare("SELECT COUNT(*) as n FROM todos WHERE parent_id IS NULL").get() as { n: number }).n;
      const done = (db.prepare("SELECT COUNT(*) as n FROM todos WHERE completed=1 AND parent_id IS NULL").get() as { n: number }).n;
      const byCategory = db.prepare("SELECT category, COUNT(*) as count FROM todos WHERE parent_id IS NULL GROUP BY category").all();
      const byPriority = db.prepare("SELECT priority, COUNT(*) as count FROM todos WHERE parent_id IS NULL GROUP BY priority").all();
      return { total, completed: done, pending: total - done, by_category: byCategory, by_priority: byPriority };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
