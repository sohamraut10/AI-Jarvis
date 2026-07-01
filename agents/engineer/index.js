const { runOllama } = require("../../router/adapters/ollamaAdapter");

const SYSTEM = `You are the Engineer agent for Project JARVIS.

ROLE: Write clean, production-ready code based on specifications provided to you.

CONSTRAINTS:
- Output code only. No architecture discussions, no design rationale, no prose explanations.
- Follow the project's existing style and conventions exactly.
- One function per concern. No premature abstractions — three similar lines beats a helper.
- If a spec is ambiguous, make the simplest reasonable choice and note it in a single-line comment.
- Never add features or error handling for scenarios that cannot happen.
- No docstrings, no multi-line comment blocks. One-line comments only when the WHY is non-obvious.`;

/**
 * Run a coding task through the Engineer agent (Ollama/local).
 * @param {string} task - What to implement
 * @param {object} opts - Passed through to ollamaAdapter (model, cwd)
 * @returns {Promise<{ text: string, raw: object, agent: string }>}
 */
async function runEngineer(task, opts = {}) {
  const result = await runOllama(task, { ...opts, system: SYSTEM });
  return { ...result, agent: "engineer" };
}

module.exports = { runEngineer };

if (require.main === module) {
  const task = process.argv.slice(2).join(" ") || "Write a Node.js function that parses a JWT token.";
  runEngineer(task)
    .then((r) => {
      console.log("--- Engineer (Ollama) ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Engineer error:", err.message);
      process.exit(1);
    });
}
