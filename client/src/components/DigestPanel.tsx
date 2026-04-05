/**
 * DigestPanel — Level 1 AI feature (streaming)
 * Fetches a streaming daily summary via SSE.
 * Teaches: for-await SSE consumption, text streaming in React
 */
import { useState } from "react";

export function DigestPanel() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchDigest = async () => {
    setText("");
    setLoading(true);

    // SSE: open a fetch stream and read chunks as they arrive
    const res = await fetch("/api/ai/digest");
    if (!res.body) { setLoading(false); return; }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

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
          if (event.type === "text") setText((prev) => prev + event.text);
          if (event.type === "done") setLoading(false);
          if (event.type === "error") { setText("Error: " + event.message); setLoading(false); }
        } catch { /* skip malformed lines */ }
      }
    }
    setLoading(false);
  };

  return (
    <div className="digest-panel">
      <div className="digest-header">
        <span>Daily AI Digest</span>
        <button onClick={fetchDigest} disabled={loading} className="btn btn-ai btn-sm">
          {loading ? "Generating..." : "Generate"}
        </button>
      </div>
      {text && <div className="digest-text">{text}</div>}
    </div>
  );
}
