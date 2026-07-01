const crypto = require("crypto");

const _rawHost = process.env.CHROMA_HOST || "http://localhost:8000";

// Parse host/port/ssl from the env var or default
function parseChromaHost(raw) {
  try {
    const url = new URL(raw.includes("://") ? raw : `http://${raw}`);
    return { host: url.hostname, port: parseInt(url.port || "8000", 10), ssl: url.protocol === "https:" };
  } catch {
    return { host: "localhost", port: 8000, ssl: false };
  }
}

const CHROMA_CONN = parseChromaHost(_rawHost);

let _client = null;

function getClient() {
  if (_client) return _client;
  try {
    const { ChromaClient } = require("chromadb");
    _client = new ChromaClient(CHROMA_CONN);
    return _client;
  } catch (e) {
    throw new Error(
      'chromadb package not found. Run: npm install chromadb\n' +
      'Also ensure the ChromaDB server is running: chroma run --host localhost --port 8000'
    );
  }
}

/**
 * Derive a stable ChromaDB collection name from an absolute project path.
 * ChromaDB names must be 3-63 chars, start with a letter, alphanumeric+dash+underscore only.
 */
function collectionName(projectRoot) {
  const base = require("path").basename(projectRoot).replace(/[^a-zA-Z0-9]/g, "_").slice(0, 30);
  const hash = crypto.createHash("sha1").update(projectRoot).digest("hex").slice(0, 8);
  const name = `${base}_${hash}`;
  return name.match(/^[a-zA-Z]/) ? name : `p_${name}`;
}

// Passed to ChromaDB so it doesn't try to load @chroma-core/default-embed.
// generate() is never called — we always supply explicit embeddings to upsert/query.
const NO_OP_EMBED = { generate: async () => [] };

/**
 * Get or create the ChromaDB collection for a project.
 */
async function getCollection(projectRoot) {
  const client = getClient();
  const name = collectionName(projectRoot);
  return client.getOrCreateCollection({ name, embeddingFunction: NO_OP_EMBED });
}

/**
 * Upsert an array of embedded chunks into the project's collection.
 * @param {string} projectRoot
 * @param {{ id: string, content: string, file: string, startLine: number, endLine: number, embedding: number[] }[]} chunks
 */
async function upsertChunks(projectRoot, chunks) {
  if (!chunks.length) return;
  const collection = await getCollection(projectRoot);
  await collection.upsert({
    ids:        chunks.map((c) => c.id),
    embeddings: chunks.map((c) => c.embedding),
    documents:  chunks.map((c) => c.content),
    metadatas:  chunks.map((c) => ({ file: c.file, startLine: c.startLine, endLine: c.endLine })),
  });
}

/**
 * Semantic search: find the top-K chunks closest to the query embedding.
 * @param {string} projectRoot
 * @param {number[]} queryEmbedding
 * @param {number} topK
 * @returns {Promise<{ content: string, file: string, startLine: number, endLine: number, distance: number }[]>}
 */
async function queryChunks(projectRoot, queryEmbedding, topK = 5) {
  const collection = await getCollection(projectRoot);
  const res = await collection.query({
    queryEmbeddings: [queryEmbedding],
    nResults: topK,
  });

  const docs      = res.documents?.[0] ?? [];
  const metas     = res.metadatas?.[0] ?? [];
  const distances = res.distances?.[0] ?? [];

  return docs.map((content, i) => ({
    content,
    file:      metas[i]?.file ?? "",
    startLine: metas[i]?.startLine ?? 0,
    endLine:   metas[i]?.endLine ?? 0,
    distance:  distances[i] ?? 0,
  }));
}

/**
 * Delete all vectors for a project (full re-index).
 */
async function deleteProject(projectRoot) {
  const client = getClient();
  const name = collectionName(projectRoot);
  try {
    await client.deleteCollection({ name });
  } catch {
    // collection didn't exist — fine
  }
}

/**
 * Quick health check — throws if ChromaDB server is unreachable.
 */
async function checkChroma() {
  const client = getClient();
  const collections = await client.listCollections();
  return collections;
}

module.exports = { upsertChunks, queryChunks, deleteProject, checkChroma, collectionName };

if (require.main === module) {
  checkChroma()
    .then((cols) => console.log(`ChromaDB OK — ${cols.length} collections`))
    .catch((e)  => { console.error(`ChromaDB FAILED: ${e.message}`); process.exit(1); });
}
