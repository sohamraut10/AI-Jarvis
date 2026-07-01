/**
 * codexAdapter.js
 * Wraps OpenAI's Codex CLI using the `codex exec` non-interactive subcommand.
 * Requires the `codex` CLI installed and authenticated (ChatGPT login or
 * OPENAI_API_KEY). Codex requires running inside a git repo by default -
 * pass { skipGitCheck: true } if your cwd isn't one.
 */

const { runCli } = require("../../cliRunner");

/**
 * Run a prompt through Codex CLI (exec/non-interactive) and return the text.
 * @param {string} prompt
 * @param {object} opts - { cwd, sandbox, approval, skipGitCheck }
 */
async function runCodex(prompt, opts = {}) {
  const args = ["exec", "--json"];

  // Safe defaults: read-only sandbox, never ask for approval (headless).
  // Override via opts for tasks that actually need to write files.
  args.push("--sandbox", opts.sandbox || "read-only");
  args.push("--ask-for-approval", opts.approval || "never");

  if (opts.skipGitCheck) args.push("--skip-git-repo-check");

  args.push(prompt);

  const { stdout, stderr, code } = await runCli("codex", args, {
    cwd: opts.cwd,
    timeoutMs: opts.timeoutMs || 180000,
  });

  if (code !== 0) {
    throw new Error(`codex CLI exited ${code}: ${stderr || stdout}`);
  }

  // codex exec --json streams JSONL events; the final agent message is
  // what we care about here. Take the last parseable line with a message.
  const lines = stdout.split("\n").filter(Boolean);
  let finalText = stdout;
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const evt = JSON.parse(lines[i]);
      if (evt.msg || evt.text || evt.message) {
        finalText = evt.msg || evt.text || evt.message;
        break;
      }
    } catch {
      // not JSON, ignore
    }
  }

  return { text: finalText.trim(), raw: stdout };
}

module.exports = { runCodex };

if (require.main === module) {
  const prompt = process.argv.slice(2).join(" ") || "Say hello in one sentence.";
  runCodex(prompt, { skipGitCheck: true })
    .then((r) => {
      console.log("--- Codex CLI response ---");
      console.log(r.text);
    })
    .catch((err) => {
      console.error("Codex adapter error:", err.message);
      process.exit(1);
    });
}
