"use client";
import { useState, useEffect } from "react";
import AgentSidebar from "../components/AgentSidebar";
import ChatPanel from "../components/ChatPanel";
import LogsPanel from "../components/LogsPanel";

const API = process.env.NEXT_PUBLIC_JARVIS_API || "http://localhost:3001";

const DEFAULT_AGENTS = {
  architect: { state: "idle", lastUsed: null },
  engineer:  { state: "idle", lastUsed: null },
  tester:    { state: "idle", lastUsed: null },
  reviewer:  { state: "idle", lastUsed: null },
  devops:    { state: "idle", lastUsed: null },
};

export default function Dashboard() {
  const [agents, setAgents]   = useState(DEFAULT_AGENTS);
  const [logs, setLogs]       = useState([]);
  const [online, setOnline]   = useState(false);
  const [uptime, setUptime]   = useState(null);
  const [ttsEnabled, setTts]  = useState(false);

  // Poll agent status every 2 s
  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const res = await fetch(`${API}/api/health`, { signal: AbortSignal.timeout(2000) });
        if (!res.ok) throw new Error("not ok");
        const { ts } = await res.json();
        if (!active) return;
        setOnline(true);
        setUptime(ts);

        const ar = await fetch(`${API}/api/agents`);
        if (ar.ok && active) setAgents(await ar.json());
      } catch {
        if (active) setOnline(false);
      }
    }
    poll();
    const id = setInterval(poll, 2000);
    return () => { active = false; clearInterval(id); };
  }, []);

  // SSE log stream
  useEffect(() => {
    let es;
    function connect() {
      es = new EventSource(`${API}/api/logs/stream`);
      es.onmessage = (e) => {
        try {
          const entry = JSON.parse(e.data);
          setLogs(prev => [...prev.slice(-199), entry]);
        } catch {}
      };
      es.onerror = () => {
        setOnline(false);
        es.close();
        setTimeout(connect, 3000);
      };
    }
    connect();
    return () => es?.close();
  }, []);

  async function sendPrompt(prompt) {
    const res = await fetch(`${API}/api/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || res.statusText);
    }
    return res.json();
  }

  async function searchMemory(q) {
    const res = await fetch(`${API}/api/search?q=${encodeURIComponent(q)}&root=${encodeURIComponent(process.cwd?.() || ".")}`);
    if (!res.ok) throw new Error("Search failed");
    const { results } = await res.json();
    return results;
  }

  const activeCount = Object.values(agents).filter(a => a.state === "active").length;

  return (
    <div className="h-screen flex flex-col bg-gray-950 text-gray-100 font-mono overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="flex items-center justify-between px-5 py-2.5 border-b border-gray-800 bg-gray-950/90 backdrop-blur shrink-0">
        <div className="flex items-center gap-4">
          <span className="text-green-400 font-bold tracking-[0.3em] text-lg">JARVIS</span>
          <span className="text-gray-700 text-[10px] tracking-widest uppercase hidden sm:block">
            AI Coding Assistant
          </span>
        </div>

        <div className="flex items-center gap-5">
          {activeCount > 0 && (
            <span className="text-[10px] text-green-400 tracking-widest animate-pulse">
              {activeCount} AGENT{activeCount > 1 ? "S" : ""} ACTIVE
            </span>
          )}
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                online ? "bg-green-400 shadow-[0_0_6px_#4ade80]" : "bg-red-500"
              }`}
            />
            <span className={`text-[11px] tracking-widest ${online ? "text-green-400" : "text-red-400"}`}>
              {online ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
          <span className="text-[10px] text-gray-700 hidden md:block">
            api :3001 · ui :3000
          </span>
        </div>
      </header>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        <AgentSidebar agents={agents} onSearch={searchMemory} />
        <ChatPanel onSend={sendPrompt} ttsEnabled={ttsEnabled} onTtsToggle={() => setTts(v => !v)} />
        <LogsPanel logs={logs} />
      </div>
    </div>
  );
}
