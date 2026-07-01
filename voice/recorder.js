const path  = require("path");
const spawn = require("cross-spawn");

// Resolve the Python executable: prefer explicit env var, then platform candidates
const PYTHON_CANDIDATES = [
  process.env.PYTHON_PATH,
  "python3",   // Mac/Linux standard
  "python",    // Windows venv / PATH
  "py",        // Windows py launcher
  // Windows fallback — only tried if the above all fail
  "C:\\Users\\Napster\\AppData\\Local\\Programs\\Python\\Python311\\python.exe",
].filter(Boolean);

const SCRIPT = path.join(__dirname, "transcribe.py");

function findPython() {
  for (const p of PYTHON_CANDIDATES) {
    try {
      const result = require("child_process").spawnSync(p, ["--version"], { encoding: "utf8" });
      if (result.status === 0) return p;
    } catch { /* try next */ }
  }
  throw new Error("No Python found. Set PYTHON_PATH env var.");
}

/**
 * Persistent Whisper recorder.
 * Loads the model once, then records + transcribes on demand.
 *
 * Usage:
 *   const r = new Recorder();
 *   await r.start();                        // loads Whisper (~3s on GPU)
 *   const text = await r.record(5);        // record 5s, returns transcription
 *   r.stop();
 */
class Recorder {
  constructor(opts = {}) {
    this.device  = opts.device ?? null;  // null = OS default mic
    this.python  = opts.python ?? findPython();
    this._proc   = null;
    this._ready  = false;
    this._buf    = "";
    this._pending = null; // { resolve, reject } for in-flight record call
  }

  /** Spawn transcribe.py and wait for "READY" signal. */
  start() {
    return new Promise((resolve, reject) => {
      const env = { ...process.env };
      if (process.env.WHISPER_MODEL) env.WHISPER_MODEL = process.env.WHISPER_MODEL;
      if (this.device !== null)       env.MIC_DEVICE    = String(this.device);

      this._proc = spawn(this.python, [SCRIPT], {
        env,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });

      this._proc.stderr.on("data", (chunk) => {
        process.stderr.write(`[whisper] ${chunk}`);
      });

      this._proc.stdout.on("data", (chunk) => {
        this._buf += chunk.toString();
        const lines = this._buf.split("\n");
        this._buf = lines.pop(); // keep incomplete last line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed === "READY" && !this._ready) {
            this._ready = true;
            resolve();
          } else if (trimmed.startsWith("TEXT:") && this._pending) {
            const text = trimmed.slice(5).trim();
            const { resolve: res } = this._pending;
            this._pending = null;
            res(text);
          } else if (trimmed.startsWith("ERROR:") && this._pending) {
            const msg = trimmed.slice(6);
            const { reject: rej } = this._pending;
            this._pending = null;
            rej(new Error(msg));
          }
        }
      });

      this._proc.on("error", (err) => {
        reject(new Error(`Failed to start transcribe.py: ${err.message}`));
      });

      this._proc.on("close", (code) => {
        if (!this._ready) {
          reject(new Error(`transcribe.py exited (code ${code}) before sending READY`));
        }
        if (this._pending) {
          this._pending.reject(new Error(`transcribe.py exited unexpectedly (code ${code})`));
          this._pending = null;
        }
      });
    });
  }

  /**
   * Record audio for `seconds` and return the transcription.
   * @param {number} seconds
   * @param {number|null} device - sounddevice index override
   * @returns {Promise<string>}
   */
  record(seconds = 5, device = null) {
    return new Promise((resolve, reject) => {
      if (!this._ready) return reject(new Error("Recorder not started. Call start() first."));
      if (this._pending) return reject(new Error("Already recording."));

      this._pending = { resolve, reject };
      const dev = device ?? this.device;
      const cmd = dev !== null ? `RECORD ${seconds} ${dev}` : `RECORD ${seconds}`;
      this._proc.stdin.write(cmd + "\n");
    });
  }

  /** Gracefully shut down the Python process. */
  stop() {
    if (this._proc) {
      try {
        this._proc.stdin.write("QUIT\n");
        this._proc.stdin.end();
      } catch { /* already closed */ }
      this._proc = null;
      this._ready = false;
    }
  }
}

module.exports = { Recorder };

// CLI smoke test: node voice/recorder.js [seconds]
if (require.main === module) {
  const secs = parseInt(process.argv[2] ?? "5", 10);
  const rec  = new Recorder();

  console.log("Starting Whisper (first run downloads model ~140MB)...");
  rec.start()
    .then(() => {
      console.log(`Whisper ready. Recording ${secs}s — speak now!`);
      return rec.record(secs);
    })
    .then((text) => {
      console.log(`\nTranscription: "${text}"`);
      rec.stop();
    })
    .catch((err) => {
      console.error("Recorder error:", err.message);
      rec.stop();
      process.exit(1);
    });
}
