# JARVIS Router (Windows, local-first)

Step 1-3 scaffold: a CLI-based multi-model router. No OpenHands, no Docker,
no browser automation — everything shells out to official CLIs or hits
Ollama directly on localhost.

## Prerequisites

Install these on the Windows PC and confirm each works from a plain
PowerShell or CMD terminal before touching this code:

```powershell
# Ollama - should already be running
ollama list

# Claude Code CLI (native Windows installer, no WSL needed)
irm https://claude.ai/install.ps1 | iex
claude --version

# Gemini CLI
npm install -g @google/gemini-cli
gemini --version

# Codex CLI
npm install -g @openai/codex
codex --version
```

Authenticate each CLI once interactively (`claude`, `gemini`, `codex` — just
run them bare and follow the login flow) before trying to use them
headlessly from this router.

## Install

```powershell
cd C:\jarvis
npm install
```

No dependencies needed yet — this uses Node 18+'s built-in `fetch` for
Ollama and `child_process` for the CLIs. Confirm your Node version:

```powershell
node --version   # must be >= 18
```

## Test each adapter individually

```powershell
npm run test:ollama
npm run test:claude
npm run test:gemini
npm run test:codex
```

Or run all four at once:

```powershell
npm run test:all
```

## Use the router

```powershell
node router/index.js "fix the typo in README.md"
# -> routes to Ollama (local, matches "fix" keyword)

node router/index.js "design the API architecture for the auth module"
# -> routes to Claude (matches "architecture"/"design")
```

Force a specific target:

```javascript
const { route } = require("./router");
await route("some task", { forceTarget: "gemini" });
```

## The Windows gotcha (already fixed, but worth knowing)

npm-installed CLIs on Windows are `.cmd` shim files, not raw `.exe` binaries.
Node's plain `child_process.spawn` can't resolve them without going through
a shell — but naively adding `shell: true` breaks in two ways that testing
caught before this ever touched your machine:

1. Prompts with quotes, parens, `&`, `|`, etc. get re-interpreted by the
   shell instead of passed through as literal text — silent corruption.
2. `child.kill()` only kills the shell wrapper, not the CLI running inside
   it — timeouts stop actually working, orphaned processes run to completion.

`cliRunner.js` uses [`cross-spawn`](https://www.npmjs.com/package/cross-spawn)
instead, which resolves `.cmd`/`.bat` shims correctly without a shell in the
middle. Run `npm install` before first use to pull it in.

## What's NOT here yet (later steps)

- Agent personas (Architect/Engineer/Tester/Reviewer/DevOps) — Step 4
- ChromaDB memory + Tree-sitter semantic search — Step 5
- Whisper voice input (CUDA-accelerated via your RTX 3080) — Step 6
- Tray UI / dashboard — Step 7
- Autonomous end-to-end mode — Step 8

## Known gaps / things to verify on your machine

- `claudeAdapter.js` assumes `--output-format json` returns a `.result`
  field — confirmed against current docs, but CLI output shapes change
  between versions, so if parsing fails it'll fall back to raw stdout.
- `codexAdapter.js` defaults to `--sandbox read-only --ask-for-approval never`
  for safety. To let Codex actually edit files, pass
  `{ sandbox: "workspace-write", approval: "on-request" }` — but then it'll
  pause for your approval, which defeats headless automation. Decide your
  risk tolerance here before wiring this into autonomous mode.
- `geminiAdapter.js` leaves `--yolo` off by default for the same reason.