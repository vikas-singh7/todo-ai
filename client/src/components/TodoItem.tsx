import { useState } from "react";
import type { Todo } from "../types";

interface Props {
  todo: Todo;
  onToggle: (id: number, completed: boolean) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  isSubtask?: boolean;
}

const PRIORITY_COLORS: Record<string, string> = {
  high: "#ef4444",
  medium: "#f59e0b",
  low: "#22c55e",
};

const CATEGORY_COLORS: Record<string, string> = {
  work: "#6366f1",
  personal: "#ec4899",
  health: "#10b981",
  learning: "#3b82f6",
  finance: "#f59e0b",
  other: "#6b7280",
};

export function TodoItem({ todo, onToggle, onDelete, isSubtask = false }: Props) {
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleToggle = async () => {
    setToggling(true);
    try {
      await onToggle(todo.id, !todo.completed);
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${todo.title}"?`)) return;
    setDeleting(true);
    try {
      await onDelete(todo.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={`todo-item ${todo.completed ? "completed" : ""} ${isSubtask ? "subtask" : ""}`}>
      <div className="todo-main">
        <button
          onClick={handleToggle}
          disabled={toggling}
          className={`checkbox ${todo.completed ? "checked" : ""}`}
          aria-label={todo.completed ? "Mark incomplete" : "Mark complete"}
        >
          {todo.completed ? "✓" : ""}
        </button>

        <div className="todo-content">
          <span className="todo-title">{todo.title}</span>
          {todo.description && <p className="todo-description">{todo.description}</p>}
          <div className="todo-meta">
            <span
              className="badge priority-badge"
              style={{ backgroundColor: PRIORITY_COLORS[todo.priority] }}
            >
              {todo.priority}
            </span>
            <span
              className="badge category-badge"
              style={{ backgroundColor: CATEGORY_COLORS[todo.category] || "#6b7280" }}
            >
              {todo.category}
            </span>
            {todo.due_date && (
              <span className="badge due-badge">due {todo.due_date}</span>
            )}
          </div>
        </div>

        <button
          onClick={handleDelete}
          disabled={deleting}
          className="btn-delete"
          aria-label="Delete task"
        >
          ×
        </button>
      </div>

      {/* Render subtasks recursively */}
      {todo.subtasks && todo.subtasks.length > 0 && (
        <div className="subtasks">
          {todo.subtasks.map((sub) => (
            <TodoItem
              key={sub.id}
              todo={sub}
              onToggle={onToggle}
              onDelete={onDelete}
              isSubtask
            />
          ))}
        </div>
      )}
    </div>
  );
}
