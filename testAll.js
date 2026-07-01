/**
 * testAll.js
 * Sanity-checks that Ollama and all three CLIs are reachable and working.
 * Run: npm run test:all
 */

const { checkOllama, runOllama } = require("./router/adapters/ollamaAdapter");
const { runClaude } = require("./router/adapters/claudeAdapter");
const { runGemini } = require("./router/adapters/geminiAdapter");
const { runCodex } = require("./router/adapters/codexAdapter");

const TEST_PROMPT = "Reply with exactly: OK";

async function testOne(name, fn) {
  process.stdout.write(`Testing ${name}... `);
  try {
    const result = await fn();
    console.log(`OK -> "${result.text.slice(0, 60).trim()}"`);
    return true;
  } catch (err) {
    console.log(`FAILED -> ${err.message}`);
    return false;
  }
}

async function main() {
  console.log("=== JARVIS Adapter Health Check ===\n");

  process.stdout.write("Checking Ollama connection... ");
  try {
    const models = await checkOllama();
    console.log(`OK -> models: ${models.join(", ") || "(none installed)"}`);
  } catch (err) {
    console.log(`FAILED -> ${err.message}`);
  }

  const results = {};
  results.ollama = await testOne("ollama", () => runOllama(TEST_PROMPT));
  results.claude = await testOne("claude", () => runClaude(TEST_PROMPT));
  results.gemini = await testOne("gemini", () => runGemini(TEST_PROMPT));
  results.codex  = await testOne("codex",  () => runCodex(TEST_PROMPT, { skipGitCheck: true }));

  console.log("\n=== Summary ===");
  for (const [name, ok] of Object.entries(results)) {
    console.log(`${ok ? "✓" : "✗"} ${name}`);
  }

  const allOk = Object.values(results).every(Boolean);
  process.exit(allOk ? 0 : 1);
}

main();
