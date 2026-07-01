const path = require("path");

const { embed }       = require("./embeddings");
const { queryChunks } = require("./chroma");

/**
 * Semantic search over an indexed project.
 * Returns the top-K most relevant code chunks.
 *
 * @param {string} projectRoot - Absolute path to the project
 * @param {string} query       - Natural-language search query
 * @param {number} topK        - How many results to return (default 5)
 * @returns {Promise<{ content: string, file: string, startLine: number, endLine: number, distance: number }[]>}
 */
async function search(projectRoot, query, topK = 5) {
  const root      = path.resolve(projectRoot);
  const embedding = await embed(query);
  return queryChunks(root, embedding, topK);
}

/**
 * Search and format results as a string suitable for injecting into a prompt.
 * @param {string} projectRoot
 * @param {string} query
 * @param {number} topK
 * @returns {Promise<string>}
 */
async function searchForPrompt(projectRoot, query, topK = 5) {
  const results = await search(projectRoot, query, topK);
  if (!results.length) return "No relevant code found in the project index.";

  return results
    .map((r, i) =>
      `### Result ${i + 1} — ${r.file}:${r.startLine}-${r.endLine}\n\`\`\`\n${r.content}\n\`\`\``
    )
    .join("\n\n");
}

module.exports = { search, searchForPrompt };

if (require.main === module) {
  const [, , projectRoot, ...queryParts] = process.argv;
  const query = queryParts.join(" ");

  if (!projectRoot || !query) {
    console.error('Usage: node memory/search.js <project-path> "your query here"');
    process.exit(1);
  }

  const root = path.resolve(projectRoot);
  console.log(`Searching "${query}" in ${root}\n`);

  search(root, query, 5)
    .then((results) => {
      if (!results.length) {
        console.log("No results. Has the project been indexed? Run: node memory/indexer.js <path>");
        return;
      }
      for (const [i, r] of results.entries()) {
        console.log(`--- #${i + 1} ${r.file}:${r.startLine}-${r.endLine} (distance: ${r.distance.toFixed(4)}) ---`);
        console.log(r.content.slice(0, 300) + (r.content.length > 300 ? "..." : ""));
        console.log();
      }
    })
    .catch((e) => {
      console.error("Search error:", e.message);
      process.exit(1);
    });
}
