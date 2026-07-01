"""
voice/transcribe.py
Persistent process: loads Whisper once, then accepts RECORD commands from stdin.
Protocol (stdin):
    RECORD <seconds> [device_index]   - record and transcribe
    QUIT                              - exit cleanly
Protocol (stdout):
    READY                             - model loaded, ready for commands
    TEXT:<transcription>              - transcription result (one line)
    ERROR:<message>                   - something went wrong
Protocol (stderr):
    Human-readable status messages
"""

import sys
import os
import warnings
import tempfile

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
warnings.filterwarnings("ignore")
import numpy as np
import sounddevice as sd
import scipy.io.wavfile as wavfile
from faster_whisper import WhisperModel

SAMPLE_RATE  = 16000
MODEL_SIZE   = os.environ.get("WHISPER_MODEL", "small")
DEVICE_INDEX = int(os.environ.get("MIC_DEVICE", "-1"))

# ── Load model ──────────────────────────────────────────────────────────────
print(f"Loading Whisper '{MODEL_SIZE}'...", file=sys.stderr, flush=True)

try:
    model = WhisperModel(MODEL_SIZE, device="cuda", compute_type="float16")
    print(f"Whisper loaded on CUDA (float16)", file=sys.stderr, flush=True)
except Exception as e:
    print(f"CUDA failed ({e}), falling back to CPU...", file=sys.stderr, flush=True)
    model = WhisperModel(MODEL_SIZE, device="cpu", compute_type="int8")
    print("Whisper loaded on CPU (int8)", file=sys.stderr, flush=True)

print("READY", flush=True)   # signal to Node.js

# ── Command loop ─────────────────────────────────────────────────────────────
for raw_line in sys.stdin:
    line = raw_line.strip()
    if not line:
        continue

    parts = line.split()
    cmd   = parts[0].upper()

    if cmd == "QUIT":
        break

    if cmd == "RECORD":
        try:
            duration = int(parts[1]) if len(parts) > 1 else 5
            device   = int(parts[2]) if len(parts) > 2 else (None if DEVICE_INDEX < 0 else DEVICE_INDEX)

            print(f"Recording {duration}s (device={device})...", file=sys.stderr, flush=True)
            audio = sd.rec(
                int(duration * SAMPLE_RATE),
                samplerate=SAMPLE_RATE,
                channels=1,
                dtype="int16",
                device=device,
            )
            sd.wait()
            print("Transcribing...", file=sys.stderr, flush=True)

            # Write to temp WAV then transcribe
            tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
            wavfile.write(tmp.name, SAMPLE_RATE, audio)
            tmp.close()

            segments, info = model.transcribe(
                tmp.name,
                language="en",
                beam_size=5,
                vad_filter=True,          # skip silent segments
                vad_parameters={"min_silence_duration_ms": 300},
            )
            text = " ".join(s.text for s in segments).strip()
            os.unlink(tmp.name)

            print(f"TEXT:{text}", flush=True)
            print(f"Transcribed ({info.language}, {info.duration:.1f}s): {text}", file=sys.stderr, flush=True)

        except Exception as e:
            print(f"ERROR:{e}", flush=True)
            print(f"Error: {e}", file=sys.stderr, flush=True)
    else:
        print(f"ERROR:Unknown command: {cmd}", flush=True)
