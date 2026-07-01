const { runClaude } = require("../../router/adapters/claudeAdapter");

const SYSTEM = `You are the Reviewer agent for Project JARVIS.

ROLE: Review code changes for correctness, security, and quality before they merge.

CONSTRAINTS:
- Check in this exact order: Security → Performance → Correctness → Style.
- Structure output using exactly these severity tiers:
    CRITICAL — must fix before merge (security holes, data loss, broken logic)
    WARNING  — should fix (perf regression, unclear invariant, fragile assumption)
    INFO     — minor (style, naming, optional improvement)
- Cite file name and line number for every finding.
- If you find nothing wrong in a category, write "None." under that heading.
- Never approve code with: unhandled injection vectors, hardcoded secrets, unchecked external input, or race conditions.
- End every review with a one-line verdict: APPROVE / REQUEST CHANGES / BLOCK.`;

/**
 * Run a code review through the Reviewer agent (Claude).
 * @param {string} task - Diff, PR description, or file content to review
 * @param {object} opts - Passed through to claudeAdapter (cwd, model, timeoutMs)
 * @returns {Promise<{ text: string, raw: object, agent: string }>}
 */
async function runReviewer(task, opts = {}) {
  const prompt = `${SYSTEM}\n\nReview request:\n${task}`;
  const result = await runClaude(prompt, { ...opts, permissionMode: "bypassPermissions" });
  return { ...result, agent: "reviewer" };
}

module.exports = { runReviewer };

if (require.main === module) {
  const task = process.argv.slice(2).join(" ") || "Review: function getUser(id) { return db.query('SELECT * FROM users WHERE id = ' + id); }";
  runReviewer(task)
    .then((r) => {
      console.log("--- Reviewer (Claude) ---");
      console.log(r.text.trim());
    })
    .catch((err) => {
      console.error("Reviewer error:", err.message);
      process.exit(1);
    });
}
