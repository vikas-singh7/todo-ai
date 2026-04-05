import { Router, Request, Response } from "express";
import { getDb } from "../db/database";
import { categorizeTodo } from "../services/categorizer";

const router = Router();

// GET /api/todos — list all todos with their subtasks
router.get("/", (req: Request, res: Response) => {
  const db = getDb();
  const { completed, category } = req.query;

  let query = "SELECT * FROM todos WHERE parent_id IS NULL";
  const params: unknown[] = [];

  if (completed !== undefined) {
    query += " AND completed = ?";
    params.push(completed === "true" ? 1 : 0);
  }
  if (category) {
    query += " AND category = ?";
    params.push(category);
  }

  query += " ORDER BY created_at DESC";

  const todos = db.prepare(query).all(...params) as Todo[];

  // Attach subtasks to each parent
  const withSubtasks = todos.map((todo) => ({
    ...todo,
    completed: Boolean(todo.completed),
    subtasks: db
      .prepare("SELECT * FROM todos WHERE parent_id = ? ORDER BY created_at ASC")
      .all(todo.id)
      .map((s: unknown) => ({ ...(s as Todo), completed: Boolean((s as Todo).completed) })),
  }));

  res.json(withSubtasks);
});

// GET /api/todos/:id — single todo with subtasks
router.get("/:id", (req: Request, res: Response) => {
  const db = getDb();
  const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id) as Todo | undefined;

  if (!todo) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  const subtasks = db
    .prepare("SELECT * FROM todos WHERE parent_id = ? ORDER BY created_at ASC")
    .all(todo.id)
    .map((s: unknown) => ({ ...(s as Todo), completed: Boolean((s as Todo).completed) }));

  res.json({ ...todo, completed: Boolean(todo.completed), subtasks });
});

// POST /api/todos — create a todo (with optional AI auto-categorize)
router.post("/", async (req: Request, res: Response) => {
  const db = getDb();
  const { title, description, priority, category, parent_id, due_date, ai_categorize } = req.body;

  if (!title?.trim()) {
    res.status(400).json({ error: "Title is required" });
    return;
  }

  // If ai_categorize=true and no priority/category provided, ask Claude to classify
  // This runs in the background after the initial insert so the UI feels instant
  let finalPriority = priority || "medium";
  let finalCategory = category || "other";

  const result = db
    .prepare(
      `INSERT INTO todos (title, description, priority, category, parent_id, due_date)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(title.trim(), description || null, finalPriority, finalCategory, parent_id || null, due_date || null);

  const created = db.prepare("SELECT * FROM todos WHERE id = ?").get(result.lastInsertRowid) as Todo;
  res.status(201).json({ ...created, completed: Boolean(created.completed) });

  // Fire-and-forget: update category/priority with AI after responding
  // The client will see the update on next refresh or via the chat agent
  if (ai_categorize && !priority && !category) {
    categorizeTodo(title.trim(), description).then((aiResult) => {
      db.prepare(
        "UPDATE todos SET priority=?, category=?, updated_at=datetime('now') WHERE id=?"
      ).run(aiResult.priority, aiResult.category, result.lastInsertRowid);
    }).catch(() => { /* silently skip if AI call fails */ });
  }
});

// PUT /api/todos/:id — update a todo (partial update)
router.put("/:id", (req: Request, res: Response) => {
  const db = getDb();
  const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id) as Todo | undefined;

  if (!todo) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  const { title, description, priority, category, due_date } = req.body;

  db.prepare(
    `UPDATE todos
     SET title = ?, description = ?, priority = ?, category = ?, due_date = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    title ?? todo.title,
    description !== undefined ? description : todo.description,
    priority ?? todo.priority,
    category ?? todo.category,
    due_date !== undefined ? due_date : todo.due_date,
    req.params.id
  );

  const updated = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id) as Todo;
  res.json({ ...updated, completed: Boolean(updated.completed) });
});

// PATCH /api/todos/:id/complete — toggle completed
router.patch("/:id/complete", (req: Request, res: Response) => {
  const db = getDb();
  const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id) as Todo | undefined;

  if (!todo) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  const completed = req.body.completed !== undefined ? req.body.completed : !todo.completed;

  db.prepare(
    "UPDATE todos SET completed = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(completed ? 1 : 0, req.params.id);

  const updated = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id) as Todo;
  res.json({ ...updated, completed: Boolean(updated.completed) });
});

// DELETE /api/todos/:id
router.delete("/:id", (req: Request, res: Response) => {
  const db = getDb();
  const todo = db.prepare("SELECT * FROM todos WHERE id = ?").get(req.params.id);

  if (!todo) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  db.prepare("DELETE FROM todos WHERE id = ?").run(req.params.id);
  res.status(204).send();
});

interface Todo {
  id: number;
  title: string;
  description: string | null;
  completed: number | boolean;
  priority: string;
  category: string;
  parent_id: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export default router;
