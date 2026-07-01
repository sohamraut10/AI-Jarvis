const fs = require("fs");
const path = require("path");
const { runCli } = require("../../cliRunner");
const { runOllama } = require("../../router/adapters/ollamaAdapter");

const DIAGNOSIS_SYSTEM = `You are the Tester agent for Project JARVIS.

ROLE: Diagnose test failures and produce the minimal fix needed to make tests pass.

CONSTRAINTS:
- Output only: what failed, the root cause (one sentence), and the exact change needed.
- Never suggest rewrites. Identify the smallest fix.
- If the failure is environmental (missing dep, wrong env var), say so explicitly.`;

// Map of sentinel files to test commands
const TEST_RUNNERS = [
  { sentinel: "pytest.ini",      cmd: ["pytest", []] },
  { sentinel: "pyproject.toml",  cmd: ["pytest", []] },
  { sentinel: "setup.py",        cmd: ["pytest", []] },
  { sentinel: "go.mod",          cmd: ["go", ["test", "./..."]] },
  { sentinel: "Cargo.toml",      cmd: ["cargo", ["test"]] },
  { sentinel: "package.json",    cmd: ["npm", ["test", "--", "--passWithNoTests"]] },
];

function detectRunner(cwd) {
  for (const { sentinel, cmd } of TEST_RUNNERS) {
    if (fs.existsSync(path.join(cwd, sentinel))) return cmd;
  }
  return null;
}

/**
 * Run tests, retrying up to maxRetries times.
 * Between failures, asks Ollama to diagnose so the caller can act on it.
 * @param {string} task - Context about what was just built (used in diagnosis prompt)
 * @param {object} opts - { cwd, command: [cmd, args], maxRetries, timeoutMs }
 * @returns {Promise<{ text: string, raw: object, agent: string }>}
 */
async function runTester(task, opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const runner = opts.command || detectRunner(cwd);

  if (!runner) {
    return {
      text: "No test runner detected. Pass opts.command as [cmd, args] or add pytest.ini / package.json / go.mod / Cargo.toml.",
      raw: { passed: false, attempts: 0 },
      agent: "tester",
    };
  }

  const [cmd, args] = runner;
  const maxRetries = opts.maxRetries ?? 3;
  const timeoutMs = opts.timeoutMs ?? 120000;
  let lastOutput = "";

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    console.log(`[tester] Attempt ${attempt}/${maxRetries}: ${cmd} ${args.join(" ")}`);
    const { stdout, stderr, code } = await runCli(cmd, args, { cwd, timeoutMs });
    lastOutput = [stdout, stderr ? `STDERR:\n${stderr}` : ""].filter(Boolean).join("\n");

    if (code === 0) {
      return {
        text: `Tests passed on attempt ${attempt}.\n\n${lastOutput}`,
        raw: { passed: true, attempts: attempt },
        agent: "tester",
      };
    }

    console.log(`[tester] Failed (exit ${code}):\n${lastOutput}`);

    if (attempt < maxRetries) {
      const diagPrompt =
        `Test run failed (attempt ${attempt}/${maxRetries}).\n\n` +
        `Task context: ${task}\n\nTest output:\n${lastOutput}\n\nWhat is the minimal fix?`;
      const diagnosis = await runOllama(diagPrompt, { system: DIAGNOSIS_SYSTEM });
      console.log(`[tester] Diagnosis:\n${diagnosis.text.trim()}\n`);
    }
  }

  return {
    text: `Tests failed after ${maxRetries} attempts.\n\nLast output:\n${lastOutput}`,
    raw: { passed: false, attempts: maxRetries },
    agent: "tester",
  };
}

module.exports = { runTester, detectRunner };

if (require.main === module) {
  const cwd = process.argv[2] || process.cwd();
  runTester("Manual test run", { cwd })
    .then((r) => {
      console.log("--- Tester result ---");
      console.log(r.text.trim());
      process.exit(r.raw.passed ? 0 : 1);
    })
    .catch((err) => {
      console.error("Tester error:", err.message);
      process.exit(1);
    });
}
