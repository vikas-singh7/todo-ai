/**
 * ChatPanel — Level 2+3 AI feature (agent + memory)
 *
 * Shows:
 * - Chat messages (user + assistant)
 * - Tool call activity log — so user can see the agent "thinking"
 *   e.g. "Calling list_todos..." → "Called create_todo with {title: '...'}"
 * - Session selector for persistent memory (Level 3)
 */
import { useState, useRef, useEffect } from "react";

interface Message {
  role: "user" | "assistant";
  text: string;
}

interface ToolActivity {
  name: string;
  input?: unknown;
  result?: unknown;
}

interface Props {
  onTodosChanged: () => void; // callback to refresh todo list after agent makes changes
}

export function ChatPanel({ onTodosChanged }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [toolLog, setToolLog] = useState<ToolActivity[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId] = useState(() => `session_${Date.now()}`);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, toolLog]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userText = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userText }]);
    setToolLog([]);
    setLoading(true);

    let assistantText = "";

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText, session_id: sessionId }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || "Request failed");
      }
      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // Add placeholder assistant message for streaming text
      setMessages((prev) => [...prev, { role: "assistant", text: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === "text") {
              // Stream text into the last assistant message
              assistantText += event.text;
              setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = { role: "assistant", text: assistantText };
                return next;
              });
            }

            if (event.type === "tool_call") {
              // Agent is calling a tool — show it in the activity log
              setToolLog((prev) => [...prev, { name: event.name, input: event.input }]);
            }

            if (event.type === "tool_result") {
              // Tool executed — update log entry with the result
              setToolLog((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last?.name === event.name) last.result = event.result;
                return next;
              });
              // Agent modified todos — refresh the list
              onTodosChanged();
            }

            if (event.type === "done") {
              setLoading(false);
            }

            if (event.type === "error") {
              setMessages((prev) => [
                ...prev.slice(0, -1),
                { role: "assistant", text: `Error: ${event.message}` },
              ]);
              setLoading(false);
            }
          } catch { /* skip malformed lines */ }
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Network error: ${err instanceof Error ? err.message : "unknown"}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-empty">
            Try: "Add a high priority task to review my resume" or "Show me all my work tasks"
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`chat-msg chat-msg-${msg.role}`}>
            <span className="chat-role">{msg.role === "user" ? "You" : "AI"}</span>
            <span className="chat-text">{msg.text}</span>
          </div>
        ))}

        {/* Tool activity log — visible while agent is working */}
        {toolLog.length > 0 && (
          <div className="tool-log">
            {toolLog.map((t, i) => (
              <div key={i} className="tool-log-item">
                <span className="tool-name">{t.name}</span>
                {t.result === undefined ? (
                  <span className="tool-status running">running...</span>
                ) : (
                  <span className="tool-status done">done</span>
                )}
              </div>
            ))}
          </div>
        )}

        {loading && (
          <div className="chat-msg chat-msg-assistant">
            <span className="chat-role">AI</span>
            <span className="chat-thinking">thinking...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={sendMessage} className="chat-input-form">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI to manage your todos..."
          disabled={loading}
          className="task-input"
        />
        <button type="submit" disabled={loading || !input.trim()} className="btn btn-ai">
          Send
        </button>
      </form>
    </div>
  );
}
