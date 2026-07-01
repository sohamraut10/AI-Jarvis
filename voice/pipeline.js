const readline = require("readline");
const { Recorder }  = require("./recorder");
const { speak }     = require("./tts");
const { route }     = require("../router");

const RECORD_SECS   = parseInt(process.env.RECORD_SECS  ?? "6",  10);
const TTS_ENABLED   = process.env.TTS !== "0"; // set TTS=0 to disable speech output
const SHOW_THINKING = process.env.VERBOSE === "1";

// ── Helpers ─────────────────────────────────────────────────────────────────

function hr() { console.log("─".repeat(60)); }

function printResponse(result) {
  hr();
  console.log(`[${result.target}${result.agent ? "/" + result.agent : ""}]\n`);
  console.log(result.text);
  hr();
}

// ── Main loop ────────────────────────────────────────────────────────────────

async function main() {
  console.log("\n╔══════════════════════════════════╗");
  console.log("║       JARVIS Voice Interface      ║");
  console.log("╚══════════════════════════════════╝");
  console.log(`  Record duration : ${RECORD_SECS}s`);
  console.log(`  TTS output      : ${TTS_ENABLED ? "on" : "off"}`);
  console.log(`  Mic device      : ${process.env.MIC_DEVICE ?? "default"}`);
  console.log(`  Whisper model   : ${process.env.WHISPER_MODEL ?? "small"}\n`);

  const recorder = new Recorder();

  console.log("Loading Whisper model (first run downloads ~240MB)...");
  await recorder.start();
  console.log("Whisper ready.\n");

  if (TTS_ENABLED) await speak("JARVIS voice interface is online.");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  rl.on("close", () => {
    console.log("\nShutting down...");
    recorder.stop();
    process.exit(0);
  });

  // Push-to-talk loop
  const askAndRun = () => {
    rl.question("Press ENTER to speak (Ctrl+C to quit)... ", async () => {
      console.log(`Recording ${RECORD_SECS}s — speak now!`);

      let transcription;
      try {
        transcription = await recorder.record(RECORD_SECS);
      } catch (err) {
        console.error("[recorder]", err.message);
        return askAndRun();
      }

      if (!transcription) {
        console.log("(nothing heard — try again)\n");
        return askAndRun();
      }

      console.log(`\nYou said: "${transcription}"\n`);

      if (TTS_ENABLED) speak(`You said: ${transcription}`).catch(() => {});

      console.log("Routing...");
      let result;
      try {
        result = await route(transcription);
      } catch (err) {
        console.error("[router]", err.message);
        if (TTS_ENABLED) speak("Sorry, the router returned an error.").catch(() => {});
        return askAndRun();
      }

      printResponse(result);

      if (TTS_ENABLED) {
        // Speak only the first 400 chars to keep TTS duration reasonable
        const excerpt = result.text.slice(0, 400).replace(/```[\s\S]*?```/g, "code block omitted");
        speak(excerpt).catch(() => {});
      }

      askAndRun(); // next iteration
    });
  };

  askAndRun();
}

main().catch((err) => {
  console.error("Pipeline error:", err.message);
  process.exit(1);
});
