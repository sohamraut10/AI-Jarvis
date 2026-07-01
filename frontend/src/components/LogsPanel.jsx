"use client";
import { useRef, useEffect } from "react";

function fmt(ts) {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function LogsPanel({ logs }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  return (
    <aside className="w-60 border-l border-gray-800 flex flex-col shrink-0">
      <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between">
        <span className="text-[10px] text-gray-500 tracking-widest uppercase">Logs</span>
        <span className="text-[10px] text-gray-700">{logs.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {logs.length === 0 && (
          <div className="text-[10px] text-gray-700 text-center mt-4">No events yet</div>
        )}
        {logs.map((log, i) => (
          <div
            key={i}
            className={`text-[11px] leading-snug ${
              log.level === "error" ? "text-red-400" : "text-gray-500"
            }`}
          >
            <span className="text-gray-700 mr-1.5">{fmt(log.ts)}</span>
            <span>{log.msg}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </aside>
  );
}
