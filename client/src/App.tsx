import { useState } from "react";
import { useTodos } from "./hooks/useTodos";
import { AddTask } from "./components/AddTask";
import { TodoList } from "./components/TodoList";
import { SmartAdd } from "./components/SmartAdd";
import { DigestPanel } from "./components/DigestPanel";
import { ChatPanel } from "./components/ChatPanel";
import { ProviderSwitcher } from "./components/ProviderSwitcher";
import type { Category, Priority, SubtaskSuggestion } from "./types";
import "./App.css";

type Tab = "tasks" | "smart" | "chat";

export default function App() {
  const { todos, loading, error, createTodo, toggleComplete, deleteTodo, refresh } = useTodos();
  const [tab, setTab] = useState<Tab>("tasks");

  const handleAdd = async (body: { title: string; priority: Priority; category: Category }) => {
    await createTodo(body);
  };

  const handleSmartCreate = async (tasks: SubtaskSuggestion[]) => {
    for (const task of tasks) {
      await createTodo({ title: task.title, priority: task.priority, category: "other" });
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>AI Todo List</h1>
        <p className="subtitle">React · Express · SQLite · Claude / OpenAI</p>
        <ProviderSwitcher />
      </header>

      <main className="app-main">
        {/* ── Digest banner ── */}
        <DigestPanel />

        {/* ── Tab nav ── */}
        <div className="tab-nav">
          <button onClick={() => setTab("tasks")} className={`tab-btn ${tab === "tasks" ? "active" : ""}`}>
            Tasks
          </button>
          <button onClick={() => setTab("smart")} className={`tab-btn ${tab === "smart" ? "active" : ""}`}>
            AI Breakdown
          </button>
          <button onClick={() => setTab("chat")} className={`tab-btn ${tab === "chat" ? "active" : ""}`}>
            AI Agent
          </button>
        </div>

        {/* ── Tab: Tasks ── */}
        {tab === "tasks" && (
          <>
            <section className="section">
              <h2>Add Task</h2>
              <AddTask onAdd={handleAdd} />
            </section>
            <section className="section">
              <h2>Tasks</h2>
              <TodoList
                todos={todos}
                loading={loading}
                error={error}
                onToggle={toggleComplete}
                onDelete={deleteTodo}
              />
            </section>
          </>
        )}

        {/* ── Tab: Smart Add (Level 1 AI) ── */}
        {tab === "smart" && (
          <section className="section">
            <h2>AI Goal Breakdown</h2>
            <p className="section-hint">
              Describe a goal → Claude breaks it into subtasks → pick what to create
            </p>
            <SmartAdd onCreateTasks={handleSmartCreate} />
            {/* Show current tasks below so user can see what was added */}
            <div style={{ marginTop: "1.5rem" }}>
              <TodoList
                todos={todos}
                loading={loading}
                error={error}
                onToggle={toggleComplete}
                onDelete={deleteTodo}
              />
            </div>
          </section>
        )}

        {/* ── Tab: AI Agent (Level 2+3) ── */}
        {tab === "chat" && (
          <section className="section">
            <h2>AI Agent</h2>
            <p className="section-hint">
              Chat naturally — the agent can create, complete, update and delete your todos
            </p>
            <ChatPanel onTodosChanged={refresh} />
          </section>
        )}
      </main>
    </div>
  );
}
