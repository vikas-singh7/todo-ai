import { useState, useEffect } from "react";

interface ProviderInfo {
  name: string;
  model: string;
  available: boolean;
}

interface ProviderStatus {
  current: ProviderInfo;
  available: ProviderInfo[];
}

export function ProviderSwitcher() {
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [switching, setSwitching] = useState(false);

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/ai/provider");
      setStatus(await res.json());
    } catch { /* server may not be up yet */ }
  };

  useEffect(() => { fetchStatus(); }, []);

  const switchProvider = async (name: string) => {
    setSwitching(true);
    try {
      const res = await fetch("/api/ai/provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: name }),
      });
      if (res.ok) await fetchStatus();
    } finally {
      setSwitching(false);
    }
  };

  if (!status) return null;

  return (
    <div className="provider-switcher">
      <span className="provider-label">LLM:</span>
      {status.available.map((p) => (
        <button
          key={p.name}
          onClick={() => p.available && p.name !== status.current.name && switchProvider(p.name)}
          disabled={switching || !p.available || p.name === status.current.name}
          className={`provider-btn ${p.name === status.current.name ? "active" : ""} ${!p.available ? "unavailable" : ""}`}
          title={!p.available ? `${p.name} API key not set` : p.model}
        >
          {p.name === "anthropic" ? "Claude" : "OpenAI"}
          {p.name === status.current.name && <span className="provider-model"> · {p.model}</span>}
          {!p.available && <span className="provider-no-key"> (no key)</span>}
        </button>
      ))}
    </div>
  );
}
