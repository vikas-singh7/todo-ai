import { useState } from "react";
import type { Category, Priority } from "../types";

interface Props {
  onAdd: (body: { title: string; priority: Priority; category: Category }) => Promise<void>;
}

export function AddTask({ onAdd }: Props) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [category, setCategory] = useState<Category>("other");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    try {
      await onAdd({ title: title.trim(), priority, category });
      setTitle("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="add-task-form">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add a task..."
        disabled={loading}
        className="task-input"
      />
      <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="select">
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </select>
      <select value={category} onChange={(e) => setCategory(e.target.value as Category)} className="select">
        <option value="work">Work</option>
        <option value="personal">Personal</option>
        <option value="health">Health</option>
        <option value="learning">Learning</option>
        <option value="finance">Finance</option>
        <option value="other">Other</option>
      </select>
      <button type="submit" disabled={loading || !title.trim()} className="btn btn-primary">
        {loading ? "Adding..." : "Add"}
      </button>
    </form>
  );
}
