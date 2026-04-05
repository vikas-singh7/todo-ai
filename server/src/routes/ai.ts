import { Router, Request, Response } from "express";
import { breakGoalIntoSubtasks } from "../services/subtaskBreaker";
import { categorizeTodo } from "../services/categorizer";
import { streamDailyDigest } from "../services/digest";
import { runChatAgent, listSessions } from "../services/chatAgent";
import { getProviderStatus, setProvider } from "../providers/factory";
import type { ProviderName } from "../providers/types";

const router = Router();

// ── POST /api/ai/breakdown — Level 1: goal → subtasks ────────────────────────
router.post("/breakdown", async (req: Request, res: Response) => {
  const { goal } = req.body;
  if (!goal?.trim()) {
    res.status(400).json({ error: "goal is required" });
    return;
  }
  try {
    const subtasks = await breakGoalIntoSubtasks(goal.trim());
    res.json({ subtasks });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed" });
  }
});

// ── POST /api/ai/categorize — Level 1: classify a task ───────────────────────
router.post("/categorize", async (req: Request, res: Response) => {
  const { title, description } = req.body;
  if (!title?.trim()) {
    res.status(400).json({ error: "title is required" });
    return;
  }
  try {
    const result = await categorizeTodo(title.trim(), description);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed" });
  }
});

// ── GET /api/ai/digest — Level 1: streaming daily summary ────────────────────
router.get("/digest", async (_req: Request, res: Response) => {
  await streamDailyDigest(res);
});

// ── POST /api/ai/chat — Level 2+3: agent chat with tool use + memory ─────────
router.post("/chat", async (req: Request, res: Response) => {
  const { message, session_id } = req.body;
  if (!message?.trim()) {
    res.status(400).json({ error: "message is required" });
    return;
  }
  const sessionId = session_id || `session_${Date.now()}`;
  await runChatAgent(message.trim(), sessionId, res);
});

// ── GET /api/ai/sessions — Level 3: list chat sessions ───────────────────────
router.get("/sessions", (_req: Request, res: Response) => {
  try {
    res.json(listSessions());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed" });
  }
});

// ── GET /api/ai/provider — which provider is active + what's available ────────
router.get("/provider", (_req: Request, res: Response) => {
  res.json(getProviderStatus());
});

// ── POST /api/ai/provider — switch provider at runtime ───────────────────────
router.post("/provider", (req: Request, res: Response) => {
  const { provider } = req.body as { provider: ProviderName };
  if (!["anthropic", "openai"].includes(provider)) {
    res.status(400).json({ error: "provider must be 'anthropic' or 'openai'" });
    return;
  }
  const adapter = setProvider(provider);
  res.json({ provider: adapter.provider, model: adapter.model });
});

export default router;
