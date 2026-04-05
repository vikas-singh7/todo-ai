const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  todos: {
    list: (params?: { completed?: boolean; category?: string }) => {
      const qs = new URLSearchParams();
      if (params?.completed !== undefined) qs.set("completed", String(params.completed));
      if (params?.category) qs.set("category", params.category);
      const q = qs.toString();
      return request<import("../types").Todo[]>(`/todos${q ? "?" + q : ""}`);
    },
    create: (body: { title: string; description?: string; priority?: string; category?: string; parent_id?: number }) =>
      request<import("../types").Todo>("/todos", { method: "POST", body: JSON.stringify(body) }),
    update: (id: number, body: Partial<import("../types").Todo>) =>
      request<import("../types").Todo>(`/todos/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    complete: (id: number, completed: boolean) =>
      request<import("../types").Todo>(`/todos/${id}/complete`, {
        method: "PATCH",
        body: JSON.stringify({ completed }),
      }),
    delete: (id: number) => request<void>(`/todos/${id}`, { method: "DELETE" }),
  },
};
