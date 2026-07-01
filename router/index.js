/**
 * router/index.js
 * Keyword-based task router. Routes to agent personas first, falls back to
 * raw adapters for meta-tasks (compare, second-opinion) or forced targets.
 *
 * Agent → adapter mapping:
 *   architect  → Claude   (cloud, planning/design)
 *   engineer   → Ollama   (local, code writing)
 *   tester     → shell+Ollama (runs tests, diagnoses failures)
 *   reviewer   → Claude   (cloud, code review)
 *   devops     → Ollama   (local, infra/CI configs)
 *   gemini     → Gemini   (direct, for second-opinion tasks)
 */

const { runOllama } = require("./adapters/ollamaAdapter");
const { runClaude } = require("./adapters/claudeAdapter");
const { runGemini } = require("./adapters/geminiAdapter");
const { runCodex } = require("./adapters/codexAdapter");

const { runArchitect } = require("../agents/architect");
const { runEngineer } = require("../agents/engineer");
const { runTester } = require("../agents/tester");
const { runReviewer } = require("../agents/reviewer");
const { runDevOps } = require("../agents/devops");

// Order matters — first match wins.
const RULES = [
  // Agent routes
  { target: "architect", keywords: ["architecture", "design", "plan", "diagram", "uml", "spec", "blueprint"] },
  { target: "reviewer",  keywords: ["review", "audit", "pr", "pull request", "security check"] },
  { target: "tester",    keywords: ["test", "run tests", "pytest", "failing", "npm test"] },
  { target: "devops",    keywords: ["docker", "compose", "kubernetes", "k8s", "deploy", "ci/cd", "github actions", "pipeline", "cloud run", "dockerfile"] },
  { target: "engineer",  keywords: ["implement", "build", "write", "add feature", "fix", "refactor", "debug", "rename", "format", "lint", "typo", "boilerplate"] },
  // Direct adapter routes (bypass agent persona)
  { target: "gemini",    keywords: ["alternative", "second opinion", "compare", "debate"] },
];

const DEFAULT_TARGET = "engineer"; // local model, cheapest, fastest

function classify(taskDescription) {
  const lower = taskDescription.toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.target;
    }
  }
  return DEFAULT_TARGET;
}

/**
 * Route a task to the right agent or adapter and run it.
 * @param {string} prompt
 * @param {object} opts - { forceTarget, cwd, ...adapterOpts }
 * @returns {Promise<{ target: string, agent?: string, text: string, raw: object }>}
 */
async function route(prompt, opts = {}) {
  const target = opts.forceTarget || classify(prompt);
  console.log(`[router] -> ${target}`);

  switch (target) {
    case "architect": return { target, ...(await runArchitect(prompt, opts)) };
    case "engineer":  return { target, ...(await runEngineer(prompt, opts)) };
    case "tester":    return { target, ...(await runTester(prompt, opts)) };
    case "reviewer":  return { target, ...(await runReviewer(prompt, opts)) };
    case "devops":    return { target, ...(await runDevOps(prompt, opts)) };
    case "gemini":    return { target, ...(await runGemini(prompt, opts)) };
    case "claude":    return { target, ...(await runClaude(prompt, opts)) };
    case "codex":     return { target, ...(await runCodex(prompt, opts)) };
    case "ollama":
    default:          return { target, ...(await runOllama(prompt, opts)) };
  }
}

module.exports = { route, classify };

if (require.main === module) {
  const prompt = process.argv.slice(2).join(" ");
  if (!prompt) {
    console.error('Usage: node router/index.js "your task here"');
    process.exit(1);
  }
  route(prompt)
    .then((r) => {
      console.log(`\n--- Response (via ${r.target}${r.agent ? "/" + r.agent : ""}) ---`);
      console.log(r.text);
    })
    .catch((err) => {
      console.error("Router error:", err.message);
      process.exit(1);
    });
}
