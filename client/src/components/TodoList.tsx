import { useState } from "react";
import type { Todo } from "../types";
import { TodoItem } from "./TodoItem";

interface Props {
  todos: Todo[];
  loading: boolean;
  error: string | null;
  onToggle: (id: number, completed: boolean) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

type FilterStatus = "all" | "active" | "completed";

export function TodoList({ todos, loading, error, onToggle, onDelete }: Props) {
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  if (loading) return <div className="state-msg">Loading tasks...</div>;
  if (error) return <div className="state-msg error">Error: {error}</div>;

  const categories = ["all", ...Array.from(new Set(todos.map((t) => t.category)))];

  const filtered = todos.filter((t) => {
    const statusOk =
      filter === "all" || (filter === "active" ? !t.completed : t.completed);
    const catOk = categoryFilter === "all" || t.category === categoryFilter;
    return statusOk && catOk;
  });

  const activeCount = todos.filter((t) => !t.completed).length;

  return (
    <div className="todo-list-container">
      <div className="filters">
        <div className="filter-group">
          {(["all", "active", "completed"] as FilterStatus[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`filter-btn ${filter === f ? "active" : ""}`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="select"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="todo-count">{activeCount} task{activeCount !== 1 ? "s" : ""} remaining</div>

      {filtered.length === 0 ? (
        <div className="state-msg">
          {filter === "completed" ? "No completed tasks yet." : "No tasks here. Add one above!"}
        </div>
      ) : (
        <div className="todo-list">
          {filtered.map((todo) => (
            <TodoItem key={todo.id} todo={todo} onToggle={onToggle} onDelete={onDelete} />
          ))}
        </div>
      )}
    </div>
  );
}
