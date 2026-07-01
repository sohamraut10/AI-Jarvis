/**
 * claudeAdapter.js
 * Wraps the Claude Code CLI in non-interactive "print" mode.
 * Requires the `claude` CLI installed and authenticated
 * (native Windows installer, no WSL needed as of late 2025).
 */

const { runCli } = require("../../cliRunner");

/**
 * Run a prompt through Claude Code CLI and return the text result.
 * @param {string} prompt
 * @param {object} opts - { cwd, model, maxTurns, permissionMode }
 */
async function runClaude(prompt, opts = {}) {
  const args = ["-p", prompt, "--output-format", "json"];

  if (opts.model) args.push("--model", opts.model);
  if (opts.maxTurns) args.push("--max-turns", String(opts.maxTurns));
  // "acceptEdits" lets it apply file edits without prompting per-change;
  // use "default" if you want to stay in the loop for approvals.
  args.push("--permission-mode", opts.permissionMode || "bypassPermissions");

  const { stdout, stderr, code } = await runCli("claude", args, {
    cwd: opts.cwd,
    timeoutMs: opts.timeoutMs || 180000,
  });

  if (code !== 0) {
    throw new Error(`claude CLI exited ${code}: ${stderr || stdout}`);
  }

  try {
    const parsed = JSON.parse(stdout);
    return { text: parsed.result ?? stdout, raw: parsed };
  } catch {
    // Fallback if --output-format json wasn't honored for some reason
    return { text: stdout, raw: null };
  }
}

module.exports = { runClaude };

if (require.main === module) {
  const prompt = process.argv.slice(2).join(" ") || "Say hello in one sentence.";
  runClaude(prompt)
    .then((r) => {
      console.log("--- Claude Code response ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Claude adapter error:", err.message);
      process.exit(1);
    });
}
