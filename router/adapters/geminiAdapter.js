/**
 * geminiAdapter.js
 * Wraps Google's Gemini CLI in non-interactive (headless) mode.
 * Requires the `gemini` CLI installed and authenticated.
 */

const { runCli } = require("../../cliRunner");

/**
 * Run a prompt through Gemini CLI and return the text result.
 * @param {string} prompt
 * @param {object} opts - { cwd, model, yolo }
 */
async function runGemini(prompt, opts = {}) {
  const args = ["-p", prompt, "--output-format", "json"];

  if (opts.model) args.push("-m", opts.model);
  // --yolo auto-approves tool calls; leave off by default for safety.
  if (opts.yolo) args.push("--yolo");

  const { stdout, stderr, code } = await runCli("gemini", args, {
    cwd: opts.cwd,
    timeoutMs: opts.timeoutMs || 180000,
  });

  if (code !== 0) {
    throw new Error(`gemini CLI exited ${code}: ${stderr || stdout}`);
  }

  try {
    const parsed = JSON.parse(stdout);
    return { text: parsed.response ?? stdout, raw: parsed };
  } catch {
    return { text: stdout, raw: null };
  }
}

module.exports = { runGemini };

if (require.main === module) {
  const prompt = process.argv.slice(2).join(" ") || "Say hello in one sentence.";
  runGemini(prompt)
    .then((r) => {
      console.log("--- Gemini CLI response ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Gemini adapter error:", err.message);
      process.exit(1);
    });
}
