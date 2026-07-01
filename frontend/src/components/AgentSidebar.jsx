import { useState } from "react";

const AGENTS = [
  { id: "architect", label: "Architect", desc: "Design & Planning" },
  { id: "engineer",  label: "Engineer",  desc: "Code Implementation" },
  { id: "tester",    label: "Tester",    desc: "Test Execution" },
  { id: "reviewer",  label: "Reviewer",  desc: "Code Review" },
  { id: "devops",    label: "DevOps",    desc: "Infrastructure" },
];

function StateColor(state) {
  if (state === "active") return "bg-green-400";
  if (state === "error")  return "bg-red-400";
  return "bg-gray-600";
}

function CardBorder(state) {
  if (state === "active") return "border-green-500/50 bg-green-950/20";
  if (state === "error")  return "border-red-500/50 bg-red-950/20";
  return "border-gray-800 bg-gray-900/40";
}

export default function AgentSidebar({ agents, onSearch }) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchResult(null);
    try {
      const r = await onSearch(query);
      setSearchResult(r || "(no results)");
    } catch (err) {
      setSearchResult(`Error: ${err.message}`);
    } finally {
      setSearching(false);
    }
  }

  return (
    <aside className="w-52 border-r border-gray-800 flex flex-col shrink-0">
      {/* Agents */}
      <div className="px-3 pt-3 pb-1">
        <span className="text-[10px] text-gray-500 tracking-widest uppercase">Agents</span>
      </div>

      <div className="px-2 space-y-1.5 pb-3">
        {AGENTS.map(({ id, label, desc }) => {
          const info = agents[id] || { state: "idle" };
          return (
            <div
              key={id}
              className={`rounded border px-2.5 py-2 transition-colors ${CardBorder(info.state)}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${StateColor(info.state)} ${
                    info.state === "active" ? "animate-pulse" : ""
                  }`}
                />
                <span className="text-sm text-gray-200 font-medium">{label}</span>
              </div>
              <div className="text-[10px] text-gray-500 mt-0.5 pl-3.5">{desc}</div>
              <div
                className={`text-[10px] mt-0.5 pl-3.5 font-medium tracking-wider ${
                  info.state === "active" ? "text-green-400" :
                  info.state === "error"  ? "text-red-400" :
                  "text-gray-600"
                }`}
              >
                {info.state.toUpperCase()}
              </div>
            </div>
          );
        })}
      </div>

      {/* Memory Search */}
      <div className="border-t border-gray-800 px-3 pt-3 flex flex-col gap-2 flex-1 min-h-0">
        <span className="text-[10px] text-gray-500 tracking-widest uppercase">Memory Search</span>
        <form onSubmit={handleSearch} className="flex gap-1">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="search codebase…"
            className="flex-1 min-w-0 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-green-600"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-2 py-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 rounded text-xs text-gray-400 border border-gray-700 transition-colors"
          >
            {searching ? "…" : "↵"}
          </button>
        </form>

        {searchResult && (
          <div className="flex-1 overflow-y-auto rounded border border-gray-800 bg-gray-900/60 p-2 text-[10px] text-gray-400 leading-relaxed">
            <pre className="whitespace-pre-wrap">{searchResult}</pre>
          </div>
        )}
      </div>
    </aside>
  );
}
