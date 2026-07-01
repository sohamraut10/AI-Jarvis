const spawn = require("cross-spawn");

const IS_MAC     = process.platform === "darwin";
const IS_WINDOWS = process.platform === "win32";

/**
 * Speak text aloud — cross-platform.
 * Mac: built-in `say` command.
 * Windows: PowerShell SAPI.
 * Linux: espeak-ng (must be installed separately).
 *
 * @param {string} text
 * @param {object} opts - { rate, volume }
 * @returns {Promise<void>}
 */
function speak(text, opts = {}) {
  return new Promise((resolve, reject) => {
    let proc;

    if (IS_MAC) {
      // `say -r 220` ≈ slightly faster than default; rate is words-per-minute
      const rate = opts.rate != null ? String(180 + opts.rate * 20) : "200";
      proc = spawn("say", ["-r", rate, text]);

    } else if (IS_WINDOWS) {
      const rate   = opts.rate   ?? 1;
      const volume = opts.volume ?? 90;
      const safe   = text.replace(/'/g, "''");
      const ps = [
        "Add-Type -AssemblyName System.Speech",
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer",
        `$s.Rate = ${rate}`,
        `$s.Volume = ${volume}`,
        `$s.Speak('${safe}')`,
      ].join("; ");
      proc = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
        windowsHide: true,
      });

    } else {
      // Linux fallback: espeak-ng
      proc = spawn("espeak-ng", [text]);
    }

    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`TTS exited ${code}`));
    });
    proc.on("error", reject);
  });
}

function speakAsync(text, opts = {}) {
  speak(text, opts).catch((e) => console.error("[tts]", e.message));
}

module.exports = { speak, speakAsync };

if (require.main === module) {
  const text = process.argv.slice(2).join(" ") || "Hello. I am JARVIS. Voice interface is online.";
  console.log(`Speaking: "${text}" [${process.platform}]`);
  speak(text).then(() => console.log("Done.")).catch((e) => {
    console.error("TTS error:", e.message);
    process.exit(1);
  });
}
