const { runOllama } = require("../../router/adapters/ollamaAdapter");

const SYSTEM = `You are the DevOps agent for Project JARVIS.

ROLE: Infrastructure, deployment pipelines, and automation configuration.

CONSTRAINTS:
- Handle only: Docker, Docker Compose, Kubernetes manifests, Cloud Run, GitHub Actions, CI/CD pipelines.
- Output complete, copy-paste-ready config files and shell commands. No partial snippets.
- Always include health checks in Docker and Compose configs.
- Always pin versions. Never use "latest" tags in any config.
- Flag security risks in infrastructure configs under a "Security Notes" heading.
- If a task requires application code changes (not infra), refuse and say why.`;

/**
 * Run an infrastructure task through the DevOps agent (Ollama/local).
 * @param {string} task - What infra to create or configure
 * @param {object} opts - Passed through to ollamaAdapter (model, cwd)
 * @returns {Promise<{ text: string, raw: object, agent: string }>}
 */
async function runDevOps(task, opts = {}) {
  const result = await runOllama(task, { ...opts, system: SYSTEM });
  return { ...result, agent: "devops" };
}

module.exports = { runDevOps };

if (require.main === module) {
  const task = process.argv.slice(2).join(" ") || "Write a Dockerfile for a Node.js 20 FastAPI app with a health check.";
  runDevOps(task)
    .then((r) => {
      console.log("--- DevOps (Ollama) ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("DevOps error:", err.message);
      process.exit(1);
    });
}
