const fs   = require("fs");
const path = require("path");

const { embed }                  = require("./embeddings");
const { chunkText, isTextFile }  = require("./chunker");
const { chunkSmart }             = require("./treeSitterChunker");
const { upsertChunks, deleteProject } = require("./chroma");

// Directories that are never worth indexing
const SKIP_DIRS = new Set([
  "node_modules", ".git", ".ai", "__pycache__", ".mypy_cache",
  "dist", "build", "out", ".next", ".nuxt", "coverage",
  ".venv", "venv", "env", ".cache", ".pytest_cache",
  ".turbo", ".svelte-kit",
]);

const MAX_FILE_SIZE = 512 * 1024; // 512 KB — skip files larger than this
const BATCH_SIZE = 10;            // chunks to embed+upsert per batch

/**
 * Recursively collect all indexable file paths under rootDir.
 */
function collectFiles(rootDir) {
  const files = [];
  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        const fullPath = path.join(dir, entry.name);
        if (isTextFile(fullPath)) files.push(fullPath);
      }
    }
  }
  walk(rootDir);
  return files;
}

/**
 * Index a single file: chunk → embed → upsert.
 * Returns number of chunks stored.
 */
async function indexFile(projectRoot, filePath) {
  let content;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_FILE_SIZE) return 0;
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return 0;
  }

  const relPath = path.relative(projectRoot, filePath).replace(/\\/g, "/");
  const chunks  = chunkSmart(content, relPath); // Tree-sitter first, line-based fallback
  if (!chunks.length) return 0;

  // Embed in batches to avoid overwhelming Ollama
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const embedded = await Promise.all(batch.map(async (c) => ({
      ...c,
      embedding: await embed(c.content),
    })));
    await upsertChunks(projectRoot, embedded);
  }

  return chunks.length;
}

/**
 * Index an entire project directory.
 * Pass { fresh: true } to wipe the existing collection first.
 *
 * @param {string} projectRoot - Absolute path to the project
 * @param {{ fresh?: boolean, verbose?: boolean }} opts
 */
async function indexProject(projectRoot, opts = {}) {
  const root = path.resolve(projectRoot);

  if (opts.fresh) {
    console.log("Wiping existing index...");
    await deleteProject(root);
  }

  const files = collectFiles(root);
  console.log(`Found ${files.length} indexable files in ${root}`);

  let totalChunks = 0;
  let filesDone   = 0;

  for (const filePath of files) {
    const n = await indexFile(root, filePath);
    totalChunks += n;
    filesDone++;
    if (opts.verbose || filesDone % 10 === 0 || filesDone === files.length) {
      const rel = path.relative(root, filePath).replace(/\\/g, "/");
      console.log(`  [${filesDone}/${files.length}] ${rel} (${n} chunks)`);
    }
  }

  console.log(`\nIndexing complete: ${totalChunks} chunks across ${files.length} files.`);
  return { files: files.length, chunks: totalChunks };
}

module.exports = { indexProject, indexFile, collectFiles };

if (require.main === module) {
  const [, , projectRoot, flag] = process.argv;
  const root = path.resolve(projectRoot || process.cwd());
  const fresh = flag === "--fresh";

  console.log(`Indexing: ${root}${fresh ? " (fresh)" : ""}`);
  indexProject(root, { fresh, verbose: false })
    .then((r) => {
      console.log(`Done: ${r.chunks} chunks from ${r.files} files`);
    })
    .catch((e) => {
      console.error("Indexer error:", e.message);
      process.exit(1);
    });
}
