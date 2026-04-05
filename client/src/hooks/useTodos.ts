import { useState, useEffect, useCallback } from "react";
import { api } from "../api/client";
import type { Todo } from "../types";

export function useTodos() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.todos.list();
      setTodos(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load todos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createTodo = useCallback(
    async (body: Parameters<typeof api.todos.create>[0]) => {
      const created = await api.todos.create(body);
      setTodos((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const toggleComplete = useCallback(async (id: number, completed: boolean) => {
    const updated = await api.todos.complete(id, completed);
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id === id) return updated;
        // Update inside subtasks list too
        return {
          ...t,
          subtasks: t.subtasks.map((s) => (s.id === id ? updated : s)),
        };
      })
    );
  }, []);

  const deleteTodo = useCallback(async (id: number) => {
    await api.todos.delete(id);
    setTodos((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateTodo = useCallback(async (id: number, body: Partial<Todo>) => {
    const updated = await api.todos.update(id, body);
    setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  }, []);

  return { todos, loading, error, refresh, createTodo, toggleComplete, deleteTodo, updateTodo };
}
