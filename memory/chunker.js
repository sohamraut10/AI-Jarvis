const path = require("path");

const CHUNK_SIZE = 1500;   // target chars per chunk
const CHUNK_OVERLAP = 200; // chars carried into the next chunk

// Extensions we can meaningfully embed; everything else is skipped.
const TEXT_EXTENSIONS = new Set([
  ".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs",
  ".py", ".rb", ".go", ".rs", ".java", ".kt", ".swift", ".cs",
  ".c", ".cpp", ".h", ".hpp",
  ".sh", ".bash", ".zsh", ".ps1",
  ".html", ".css", ".scss", ".less",
  ".json", ".yaml", ".yml", ".toml", ".env",
  ".md", ".txt", ".rst", ".xml", ".sql",
  ".dockerfile", ".gitignore", ".editorconfig",
]);

function isTextFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;
  // Files with no extension but common names
  const base = path.basename(filePath).toLowerCase();
  return ["dockerfile", "makefile", "procfile", "readme", "license", "changelog"].includes(base);
}

/**
 * Split text into overlapping chunks, tracking line numbers.
 * Prefers splitting on paragraph/blank-line boundaries.
 *
 * @param {string} text - Full file content
 * @param {string} filePath - Used only for metadata in returned chunks
 * @param {{ chunkSize?: number, overlap?: number }} opts
 * @returns {{ id: string, content: string, file: string, startLine: number, endLine: number }[]}
 */
function chunkText(text, filePath, opts = {}) {
  const chunkSize = opts.chunkSize ?? CHUNK_SIZE;
  const overlap = opts.overlap ?? CHUNK_OVERLAP;

  if (!text || !text.trim()) return [];

  const lines = text.split("\n");
  const chunks = [];
  let chunkIndex = 0;

  let start = 0; // line index

  while (start < lines.length) {
    let end = start;
    let charCount = 0;

    // Grow until we hit chunkSize
    while (end < lines.length && charCount < chunkSize) {
      charCount += lines[end].length + 1; // +1 for \n
      end++;
    }

    // Try to extend to the next blank line (natural boundary) — up to 20% more
    const softLimit = chunkSize * 1.2;
    while (end < lines.length && charCount < softLimit && lines[end].trim() !== "") {
      charCount += lines[end].length + 1;
      end++;
    }

    const content = lines.slice(start, end).join("\n").trim();

    if (content) {
      chunks.push({
        id: `${filePath}::${chunkIndex}`,
        content,
        file: filePath,
        startLine: start + 1, // 1-indexed for display
        endLine: end,
      });
      chunkIndex++;
    }

    if (end >= lines.length) break;

    // Back up by overlap amount for the next chunk
    let overlapChars = 0;
    let backtrack = end;
    while (backtrack > start + 1 && overlapChars < overlap) {
      backtrack--;
      overlapChars += lines[backtrack].length + 1;
    }
    start = Math.max(backtrack, start + 1); // always advance
  }

  return chunks;
}

module.exports = { chunkText, isTextFile, TEXT_EXTENSIONS };

if (require.main === module) {
  const sample = Array.from({ length: 200 }, (_, i) => `Line ${i + 1}: some code here`).join("\n");
  const chunks = chunkText(sample, "test.js");
  console.log(`${chunks.length} chunks from 200-line file`);
  console.log(`Chunk 0: lines ${chunks[0].startLine}-${chunks[0].endLine}, ${chunks[0].content.length} chars`);
  if (chunks.length > 1)
    console.log(`Chunk 1: lines ${chunks[1].startLine}-${chunks[1].endLine}`);
}
