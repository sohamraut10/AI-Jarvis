# JARVIS — Local AI Coding Assistant

A modular, local-first AI coding platform with 5 agent personas, semantic code search, voice interface, and a real-time dashboard.

## Architecture

```
                        ┌─────────────────────────────┐
                        │  Next.js Dashboard  :3000   │
                        │  Express API        :3001   │
  MacBook / any machine │  Claude CLI  → Anthropic ☁️ │
                        │  ChromaDB   → localhost      │
                        └──────────┬──────────────────┘
                                   │ OLLAMA_HOST
                        ┌──────────▼──────────────────┐
                        │  Ollama :11434  (GPU)        │
  Windows PC (RTX 3080) │  qwen2.5-coder:14b           │
                        │  nomic-embed-text            │
                        └─────────────────────────────┘
```

**Option A (recommended):** Run JARVIS on your MacBook, point Ollama at your Windows GPU over the local network. Codebase stays on Mac, only inference goes to Windows.

---

## Agents

| Agent | Model | Role |
|-------|-------|------|
| Architect | Claude | Design, planning, UML — never writes code |
| Engineer | Ollama | Code implementation only |
| Tester | Ollama + shell | Runs pytest/npm test, retries until green |
| Reviewer | Claude | Security → Performance → Correctness → Style |
| DevOps | Ollama | Docker, K8s, CI/CD, cloud infra |

Routing is keyword-based — prompts containing "design", "review", "docker" etc. are dispatched automatically.

---

## Setup

### Prerequisites

| Tool | Install |
|------|---------|
| Node 18+ | [nodejs.org](https://nodejs.org) |
| Ollama | [ollama.com](https://ollama.com) |
| Claude CLI | `npm install -g @anthropic-ai/claude-code` |
| ChromaDB (optional) | `pip3 install chromadb` |
| Python 3.9+ (optional, for Whisper voice) | [python.org](https://python.org) |

### 1. Clone and install

```bash
git clone https://github.com/sohamraut10/AI-Jarvis
cd AI-Jarvis
npm install
npm run dashboard:install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
# Local Ollama (default):
OLLAMA_HOST=http://localhost:11434

# Remote Windows GPU from MacBook (Option A):
# OLLAMA_HOST=http://192.168.x.x:11434

OLLAMA_MODEL=qwen2.5-coder:14b
OLLAMA_EMBED_MODEL=nomic-embed-text
CHROMA_HOST=http://localhost:8000
JARVIS_PORT=3001
```

Create `frontend/.env.local`:

```env
# Same machine:
NEXT_PUBLIC_JARVIS_API=http://localhost:3001

# Accessing from another machine (e.g. Mac → Windows):
# NEXT_PUBLIC_JARVIS_API=http://192.168.x.x:3001
```

### 3. Pull Ollama models

```bash
ollama pull qwen2.5-coder:14b
ollama pull nomic-embed-text
```

### 4. Run

```bash
# Terminal 1 — API server
npm run server:start

# Terminal 2 — Dashboard
npm run dashboard:dev

# Open http://localhost:3000
```

---

## Option A: MacBook UI + Windows GPU

1. **On Windows** — bind Ollama to all interfaces (set in System Environment Variables, then restart Ollama):
   ```
   OLLAMA_HOST = 0.0.0.0:11434
   ```

2. **On Windows** — open firewall (admin PowerShell):
   ```powershell
   netsh advfirewall firewall add rule name="Ollama" dir=in action=allow protocol=TCP localport=11434
   netsh advfirewall firewall add rule name="JARVIS Dashboard" dir=in action=allow protocol=TCP localport=3000
   netsh advfirewall firewall add rule name="JARVIS API" dir=in action=allow protocol=TCP localport=3001
   ```

3. **On MacBook** — set `.env`:
   ```env
   OLLAMA_HOST=http://<windows-ip>:11434
   ```

4. **On MacBook** — set `frontend/.env.local`:
   ```env
   NEXT_PUBLIC_JARVIS_API=http://localhost:3001
   ```

5. Run `npm run server:start` and `npm run dashboard:dev` on MacBook, open `http://localhost:3000`.

---

## Voice Interface

### Browser voice (zero setup)
The dashboard has a 🎤 mic button using the browser's Web Speech API (Chrome/Edge). Click it, speak, transcription fills the prompt automatically. Toggle 🔊 to hear responses spoken back.

### CLI voice pipeline (Windows, CUDA)

```bash
pip install faster-whisper sounddevice scipy
npm run voice:start
```

Press Enter to record, Ctrl+C to quit. Uses your RTX 3080 for fast transcription.

---

## Memory & Semantic Search

```bash
# Start ChromaDB
chroma run --host 0.0.0.0 --port 8000

# Initialize per-project memory files
npm run memory:init

# Index your codebase (Tree-sitter chunks → embeddings → ChromaDB)
npm run memory:index

# Search
npm run memory:search
```

---

## Project Structure

```
jarvis/
├── agents/           # 5 agent personas
│   ├── architect/    # Claude — design & planning
│   ├── engineer/     # Ollama — code only
│   ├── tester/       # Ollama + shell — run & retry tests
│   ├── reviewer/     # Claude — security/perf/correctness
│   └── devops/       # Ollama — infra & CI/CD
├── router/           # Keyword router + model adapters
│   └── adapters/     # claude / ollama / gemini / codex
├── memory/           # ChromaDB, embeddings, Tree-sitter chunker
├── voice/            # Whisper STT, cross-platform TTS, pipeline
├── server/           # Express API server (port 3001)
├── frontend/         # Next.js dashboard (port 3000)
├── cliRunner.js      # cross-spawn CLI wrapper (Windows .cmd fix)
├── .env.example      # copy to .env and fill in your values
└── package.json
```

---

## npm Scripts

```bash
# Servers
npm run server:start        # Express API on :3001
npm run dashboard:dev       # Next.js dev on :3000
npm run dashboard:build     # production build
npm run dashboard:start     # production start

# Test adapters
npm run test:ollama
npm run test:claude
npm run test:all

# Test agents
npm run test:architect
npm run test:engineer
npm run test:reviewer
npm run test:devops

# Memory
npm run memory:init         # create .ai/ for current project
npm run memory:index        # index codebase into ChromaDB
npm run memory:search       # semantic search CLI

# Voice (CLI)
npm run voice:tts           # test TTS
npm run voice:record        # test Whisper STT
npm run voice:start         # push-to-talk pipeline
```

---

## Windows Notes

npm-installed CLIs on Windows are `.cmd` shims, not raw `.exe` files. `cliRunner.js` uses [`cross-spawn`](https://npmjs.com/package/cross-spawn) to resolve them correctly without `shell: true` — which would corrupt prompts containing quotes/pipes and break `kill()` on timeouts.

## Claude CLI permission mode

All Claude-based agents use `--permission-mode bypassPermissions` so they don't hang waiting for interactive approval when called from the API server. This is safe because Architect and Reviewer only read/output text — they never write files.
