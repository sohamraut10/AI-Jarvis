const _host = process.env.OLLAMA_HOST || "http://localhost:11434";
const OLLAMA_HOST = /^https?:\/\//.test(_host) ? _host : `http://${_host}`;
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";

/**
 * Embed a string using Ollama's nomic-embed-text model.
 * Returns a 768-dimensional float array.
 * @param {string} text
 * @returns {Promise<number[]>}
 */
async function embed(text) {
  const res = await fetch(`${OLLAMA_HOST}/api/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: EMBED_MODEL, prompt: text }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Ollama embeddings failed (${res.status}): ${err}`);
  }

  const data = await res.json();
  if (!Array.isArray(data.embedding)) {
    throw new Error(`Unexpected embedding response shape: ${JSON.stringify(data).slice(0, 200)}`);
  }
  return data.embedding;
}

/**
 * Embed multiple strings with a small delay between calls to avoid
 * overwhelming Ollama. Returns embeddings in the same order as inputs.
 * @param {string[]} texts
 * @param {{ delayMs?: number }} opts
 * @returns {Promise<number[][]>}
 */
async function embedBatch(texts, opts = {}) {
  const delayMs = opts.delayMs ?? 50;
  const results = [];
  for (const text of texts) {
    results.push(await embed(text));
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  }
  return results;
}

module.exports = { embed, embedBatch };

if (require.main === module) {
  embed("Hello, JARVIS.")
    .then((v) => console.log(`Embedding OK — ${v.length} dims, first value: ${v[0].toFixed(4)}`))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
