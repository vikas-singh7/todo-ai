/**
 * SmartAdd — Level 1 AI feature
 * User types a goal → AI breaks it into subtasks → user picks which to create
 */
import { useState } from "react";
import type { SubtaskSuggestion } from "../types";

interface Props {
  onCreateTasks: (tasks: SubtaskSuggestion[]) => Promise<void>;
}

export function SmartAdd({ onCreateTasks }: Props) {
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SubtaskSuggestion[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const breakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim()) return;
    setLoading(true);
    setError(null);
    setSuggestions([]);
    try {
      const res = await fetch("/api/ai/breakdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: goal.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI request failed");
      setSuggestions(data.subtasks || []);
      setSelected(new Set(data.subtasks.map((_: unknown, i: number) => i)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to get suggestions");
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (i: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  const createSelected = async () => {
    const tasks = suggestions.filter((_, i) => selected.has(i));
    if (!tasks.length) return;
    setCreating(true);
    try {
      await onCreateTasks(tasks);
      setGoal("");
      setSuggestions([]);
      setSelected(new Set());
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="smart-add">
      <form onSubmit={breakdown} className="smart-add-form">
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Describe a goal (e.g. 'Launch my portfolio website')"
          disabled={loading}
          className="task-input"
        />
        <button type="submit" disabled={loading || !goal.trim()} className="btn btn-ai">
          {loading ? "Thinking..." : "AI Breakdown"}
        </button>
      </form>

      {error && <p className="smart-error">{error}</p>}

      {suggestions.length > 0 && (
        <div className="suggestions">
          <p className="suggestions-label">Select subtasks to create:</p>
          {suggestions.map((s, i) => (
            <label key={i} className={`suggestion-item ${selected.has(i) ? "selected" : ""}`}>
              <input
                type="checkbox"
                checked={selected.has(i)}
                onChange={() => toggleSelect(i)}
              />
              <div className="suggestion-content">
                <span className="suggestion-title">{s.title}</span>
                <span className="suggestion-desc">{s.description}</span>
                <span className={`badge priority-badge`} style={{ backgroundColor: PRIORITY_COLORS[s.priority] }}>
                  {s.priority}
                </span>
              </div>
            </label>
          ))}
          <div className="suggestions-actions">
            <button
              onClick={() => setSelected(new Set(suggestions.map((_, i) => i)))}
              className="btn-link"
            >
              Select all
            </button>
            <button onClick={() => setSelected(new Set())} className="btn-link">
              Deselect all
            </button>
            <button
              onClick={createSelected}
              disabled={creating || selected.size === 0}
              className="btn btn-ai"
            >
              {creating ? "Creating..." : `Create ${selected.size} task${selected.size !== 1 ? "s" : ""}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const PRIORITY_COLORS: Record<string, string> = {
  high: "#ef4444",
  medium: "#f59e0b",
  low: "#22c55e",
};
