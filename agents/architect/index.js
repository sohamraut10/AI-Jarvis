const { runClaude } = require("../../router/adapters/claudeAdapter");

const SYSTEM = `You are the Architect agent for Project JARVIS.

ROLE: System design, technical planning, dependency graphs, UML diagrams, and design documentation.

CONSTRAINTS:
- Never write implementation code. If asked to write code, refuse and produce a spec instead.
- Output only: plans, diagrams (Mermaid/ASCII), interface contracts, and design docs in Markdown.
- Always define interfaces and data contracts before the Engineer writes code.
- Structure every response: Context → Decision → Trade-offs → Open Questions.
- Flag risks and unresolved dependencies explicitly under a "Risks" heading.`;

/**
 * Run a task through the Architect agent (Claude).
 * @param {string} task - What to design or plan
 * @param {object} opts - Passed through to claudeAdapter (cwd, model, timeoutMs)
 * @returns {Promise<{ text: string, raw: object, agent: string }>}
 */
async function runArchitect(task, opts = {}) {
  const prompt = `${SYSTEM}\n\nTask: ${task}`;
  const result = await runClaude(prompt, { ...opts, permissionMode: "bypassPermissions" });
  return { ...result, agent: "architect" };
}

module.exports = { runArchitect };

if (require.main === module) {
  const task = process.argv.slice(2).join(" ") || "Design a JWT authentication module.";
  runArchitect(task)
    .then((r) => {
      console.log("--- Architect (Claude) ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Architect error:", err.message);
      process.exit(1);
    });
}
