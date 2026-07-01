require("dotenv").config(); // load .env from repo root before anything else

const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.JARVIS_PORT || 3001;

app.use(cors());
app.use(express.json());

// ── In-memory state ──────────────────────────────────────────────────────────

const agentStatus = {
  architect: { state: "idle", lastUsed: null },
  engineer:  { state: "idle", lastUsed: null },
  tester:    { state: "idle", lastUsed: null },
  reviewer:  { state: "idle", lastUsed: null },
  devops:    { state: "idle", lastUsed: null },
};

const logs = [];
const logSubscribers = new Set();

function addLog(level, msg) {
  const entry = { ts: Date.now(), level, msg };
  logs.push(entry);
  if (logs.length > 300) logs.shift();
  for (const fn of logSubscribers) {
    try { fn(entry); } catch {}
  }
}

// Lazy-load router so startup doesn't fail if optional deps are missing
let _route = null;
function getRoute() {
  if (!_route) _route = require("../router").route;
  return _route;
}

// Mirror router classify rules for pre-flight agent status update
const CLASSIFY_RULES = [
  { target: "architect", keywords: ["architecture", "design", "plan", "diagram", "uml", "spec", "blueprint"] },
  { target: "reviewer",  keywords: ["review", "audit", "pr", "pull request", "security check"] },
  { target: "tester",    keywords: ["test", "run tests", "pytest", "failing", "npm test"] },
  { target: "devops",    keywords: ["docker", "compose", "kubernetes", "k8s", "deploy", "ci/cd", "github actions", "pipeline", "cloud run", "dockerfile"] },
  { target: "engineer",  keywords: ["implement", "build", "write", "add feature", "fix", "refactor", "debug", "rename", "format", "lint", "typo", "boilerplate"] },
];

function preClassify(prompt) {
  const lower = prompt.toLowerCase();
  const match = CLASSIFY_RULES.find(r => r.keywords.some(k => lower.includes(k)));
  return (match ? match.target : "engineer");
}

// ── Routes ───────────────────────────────────────────────────────────────────

app.get("/api/health", (_req, res) => res.json({ ok: true, ts: Date.now() }));

app.get("/api/agents", (_req, res) => res.json(agentStatus));

app.get("/api/logs", (_req, res) => res.json(logs.slice(-100)));

// Server-sent events stream for real-time logs
app.get("/api/logs/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  // Replay last 50 entries for new subscribers
  for (const entry of logs.slice(-50)) {
    res.write(`data: ${JSON.stringify(entry)}\n\n`);
  }

  const push = (entry) => {
    try { res.write(`data: ${JSON.stringify(entry)}\n\n`); } catch {}
  };
  logSubscribers.add(push);
  req.on("close", () => logSubscribers.delete(push));
});

// Memory search (requires ChromaDB + Ollama running)
app.get("/api/search", async (req, res) => {
  const { q, root = process.cwd() } = req.query;
  if (!q) return res.json({ results: "" });
  try {
    const { searchForPrompt } = require("../memory/search");
    const results = await searchForPrompt(root, q.toString(), 5);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Main routing endpoint
app.post("/api/route", async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt?.trim()) return res.status(400).json({ error: "prompt required" });

  const predicted = preClassify(prompt);
  const snippet = prompt.slice(0, 60) + (prompt.length > 60 ? "…" : "");
  addLog("info", `→ [${predicted}] ${snippet}`);

  if (agentStatus[predicted]) {
    agentStatus[predicted].state = "active";
    agentStatus[predicted].lastUsed = Date.now();
  }

  try {
    const route = getRoute();
    const result = await route(prompt);

    const actual = result.target || predicted;
    if (agentStatus[actual])   agentStatus[actual].state = "idle";
    if (actual !== predicted && agentStatus[predicted]) agentStatus[predicted].state = "idle";

    addLog("info", `✓ [${actual}] ${(result.text || "").length} chars`);
    res.json(result);
  } catch (err) {
    if (agentStatus[predicted]) agentStatus[predicted].state = "error";
    addLog("error", `✗ [${predicted}] ${err.message}`);
    res.status(500).json({ error: err.message });
  }
});

// ── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  addLog("info", `JARVIS API ready on :${PORT}`);
  console.log(`\nJARVIS API  →  http://localhost:${PORT}\n`);
});
