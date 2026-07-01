/**
 * cliRunner.js
 * Shared helper for spawning CLI-based coding agents (claude, gemini, codex)
 * on Windows.
 *
 * WHY cross-spawn INSTEAD OF shell: true:
 * npm-installed global CLIs (claude, gemini, codex) are usually installed as
 * .cmd shim files, not raw .exe binaries. Node's child_process.spawn can't
 * resolve those without going through a shell. The naive fix is
 * `shell: true`, but that introduces two real bugs (caught by testing this
 * scaffold before deploying it):
 *   1. Prompts containing quotes, parens, &, |, etc. get re-interpreted by
 *      the shell instead of passed through as literal argument text -
 *      silent corruption or syntax errors, worse on cmd.exe than POSIX sh.
 *   2. child.kill() only kills the shell process, not the CLI running
 *      underneath it - timeouts stop "working" because the orphaned CLI
 *      process keeps running to completion regardless.
 * cross-spawn resolves .cmd/.bat shims correctly on Windows without a shell
 * in the middle, so args pass through untouched and kill() actually kills
 * the right process.
 */

const spawn = require("cross-spawn");

/**
 * Run a CLI command and capture stdout/stderr.
 * @param {string} command - e.g. "claude"
 * @param {string[]} args - CLI arguments
 * @param {object} opts - { input: string, timeoutMs: number, cwd: string }
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
function runCli(command, args = [], opts = {}) {
  const { input, timeoutMs = 120000, cwd } = opts;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: cwd || process.cwd(),
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to start "${command}": ${err.message}`));
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`"${command}" timed out after ${timeoutMs}ms`));
        return;
      }
      resolve({ stdout: stdout.trim(), stderr: stderr.trim(), code });
    });

    if (input) {
      child.stdin.write(input);
      child.stdin.end();
    }
  });
}

module.exports = { runCli };