"use client";
import { useState, useRef, useEffect, useCallback } from "react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function MessageContent({ text }) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="text-xs leading-relaxed">
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          const inner = part.replace(/^```\w*\n?/, "").replace(/```$/, "");
          return (
            <pre key={i} className="my-2 p-2 bg-gray-800 border border-gray-700 rounded text-green-300 overflow-x-auto">
              {inner}
            </pre>
          );
        }
        return <span key={i} className="whitespace-pre-wrap">{part}</span>;
      })}
    </div>
  );
}

// Speak text via browser TTS (works everywhere, no server needed)
function browserSpeak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(
    // Strip markdown before speaking
    text.replace(/```[\s\S]*?```/g, "code block").replace(/[#*`_~]/g, "").slice(0, 400)
  );
  utt.rate = 1.1;
  utt.volume = 0.9;
  window.speechSynthesis.speak(utt);
}

// ── Voice hook ────────────────────────────────────────────────────────────────

function useSpeechRecognition(onResult) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const recRef = useRef(null);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    setSupported(!!SR);
    if (!SR) return;

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";

    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript.trim();
      if (transcript) onResult(transcript);
    };
    rec.onend  = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
  }, [onResult]);

  const toggle = useCallback(() => {
    if (!recRef.current) return;
    if (listening) {
      recRef.current.stop();
    } else {
      recRef.current.start();
      setListening(true);
    }
  }, [listening]);

  return { listening, supported, toggle };
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ChatPanel({ onSend, ttsEnabled, onTtsToggle }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState("");
  const [sending, setSending]   = useState(false);
  const bottomRef  = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Feed STT transcription into the input box
  const handleTranscript = useCallback((transcript) => {
    setInput(prev => (prev ? `${prev} ${transcript}` : transcript));
    textareaRef.current?.focus();
  }, []);

  const { listening, supported: voiceSupported, toggle: toggleMic } =
    useSpeechRecognition(handleTranscript);

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  async function handleSend() {
    const prompt = input.trim();
    if (!prompt || sending) return;
    setInput("");
    setMessages(prev => [...prev, { role: "user", text: prompt }]);
    setSending(true);
    try {
      const result = await onSend(prompt);
      const reply = result.text || "(empty response)";
      setMessages(prev => [...prev, {
        role: "assistant",
        text: reply,
        target: result.target,
        agent: result.agent,
      }]);
      if (ttsEnabled) browserSpeak(reply);
    } catch (err) {
      setMessages(prev => [...prev, { role: "error", text: err.message }]);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  return (
    <main className="flex-1 flex flex-col overflow-hidden min-w-0">

      {/* Message list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-gray-700 select-none">
            <div className="text-6xl mb-4 opacity-20">⬡</div>
            <div className="text-sm tracking-widest uppercase">Ready</div>
            <div className="text-xs mt-2 text-gray-800">
              {voiceSupported ? "🎤 Mic button available · " : ""}Press Enter to send
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-lg px-3.5 py-2.5 border ${
              msg.role === "user"
                ? "bg-blue-950/60 border-blue-800/60 text-blue-100"
                : msg.role === "error"
                ? "bg-red-950/60 border-red-800/60 text-red-200"
                : "bg-gray-900/80 border-gray-700/60 text-gray-100"
            }`}>
              {msg.role === "assistant" && (
                <div className="text-[10px] text-green-400 mb-1.5 tracking-widest uppercase font-medium">
                  [{msg.target}{msg.agent ? `/${msg.agent}` : ""}]
                </div>
              )}
              {msg.role === "error" && (
                <div className="text-[10px] text-red-400 mb-1.5 tracking-widest uppercase font-medium">[error]</div>
              )}
              <MessageContent text={msg.text} />
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-gray-900/80 border border-gray-700/60 rounded-lg px-3.5 py-3">
              <div className="flex items-center gap-1">
                {[0, 150, 300].map(d => (
                  <span key={d} className="w-1.5 h-1.5 bg-green-400 rounded-full animate-bounce"
                    style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="border-t border-gray-800 p-3 flex gap-2 items-end">

        {/* Mic button */}
        {voiceSupported && (
          <button
            onClick={toggleMic}
            title={listening ? "Stop listening" : "Start voice input"}
            className={`shrink-0 w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
              listening
                ? "bg-red-700 border-red-500 text-white animate-pulse"
                : "bg-gray-900 border-gray-700 text-gray-400 hover:border-green-600 hover:text-green-400"
            }`}
          >
            {listening ? "⬛" : "🎤"}
          </button>
        )}

        <textarea
          ref={textareaRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
          rows={2}
          placeholder={
            listening
              ? "Listening… speak now"
              : voiceSupported
              ? "Send a prompt or click 🎤 to speak…"
              : "Send a prompt to JARVIS…  (Enter to send, Shift+Enter for newline)"
          }
          className={`flex-1 resize-none bg-gray-900 border rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none transition-colors disabled:opacity-50 ${
            listening ? "border-red-500 focus:border-red-400" : "border-gray-700 focus:border-green-600"
          }`}
        />

        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            onClick={handleSend}
            disabled={sending || !input.trim()}
            className="px-4 py-2 bg-green-700 hover:bg-green-600 disabled:bg-gray-800 disabled:text-gray-600 rounded-lg text-sm font-medium tracking-wider transition-colors border border-green-600/50 disabled:border-gray-700"
          >
            SEND
          </button>
          <div className="flex gap-1">
            <button
              onClick={() => setMessages([])}
              className="flex-1 py-1 text-[10px] text-gray-600 hover:text-gray-400 transition-colors"
            >
              clear
            </button>
            {/* TTS toggle */}
            <button
              onClick={onTtsToggle}
              title={ttsEnabled ? "Disable voice responses" : "Enable voice responses"}
              className={`flex-1 py-1 text-[10px] transition-colors ${
                ttsEnabled ? "text-green-500 hover:text-green-400" : "text-gray-600 hover:text-gray-400"
              }`}
            >
              {ttsEnabled ? "🔊" : "🔇"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
