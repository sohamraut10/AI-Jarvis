/**
 * ollamaAdapter.js
 * Talks to a locally running Ollama instance (same Windows machine).
 * Ollama must already be running: `ollama serve` (usually auto-starts).
 * Default endpoint: http://localhost:11434
 */

const _host = process.env.OLLAMA_HOST || "http://localhost:11434";
const OLLAMA_HOST = /^https?:\/\//.test(_host) ? _host : `http://${_host}`;
const DEFAULT_MODEL = process.env.OLLAMA_MODEL || "qwen2.5-coder:14b";

/**
 * Send a prompt to Ollama and get back the full text response.
 * @param {string} prompt
 * @param {object} opts - { model, system, stream }
 * @returns {Promise<{ text: string, raw: object }>}
 */
async function runOllama(prompt, opts = {}) {
  const model = opts.model || DEFAULT_MODEL;
  const body = {
    model,
    prompt,
    stream: false,
  };
  if (opts.system) body.system = opts.system;

  const res = await fetch(`${OLLAMA_HOST}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Ollama request failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return { text: data.response ?? "", raw: data };
}

/**
 * Quick health check - confirms Ollama is reachable and lists models.
 */
async function checkOllama() {
  const res = await fetch(`${OLLAMA_HOST}/api/tags`);
  if (!res.ok) throw new Error(`Ollama not reachable at ${OLLAMA_HOST}`);
  const data = await res.json();
  return (data.models || []).map((m) => m.name);
}

module.exports = { runOllama, checkOllama };

// Allow running directly: `node ollamaAdapter.js "your prompt"`
if (require.main === module) {
  const prompt = process.argv.slice(2).join(" ") || "Say hello in one sentence.";
  runOllama(prompt)
    .then((r) => {
      console.log("--- Ollama response ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Ollama adapter error:", err.message);
      process.exit(1);
    });
}
