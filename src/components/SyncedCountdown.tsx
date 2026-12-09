"use client";

import { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import type { TimerState } from "@/lib/types";

export function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SyncedCountdown({
  timer,
  serverNow,
  size = "lg",
  label,
  onZero,
}: {
  timer: TimerState | null | undefined;
  serverNow?: string;
  size?: "sm" | "md" | "lg";
  label?: string;
  onZero?: () => void;
}) {
  const [remaining, setRemaining] = useState<number>(
    timer?.computed_remaining_seconds ?? timer?.duration_seconds ?? 0
  );
  const [firedZero, setFiredZero] = useState(false);

  useEffect(() => {
    setFiredZero(false);
    if (!timer) {
      setRemaining(0);
      return;
    }

    // Offset between server clock and local browser clock prevents device-time tampering
    const refServerMs = new Date(serverNow || timer.server_now).getTime();
    const offsetMs = refServerMs - Date.now();

    const compute = () => {
      if (timer.status === "running" && timer.ends_at) {
        const endsMs = new Date(timer.ends_at).getTime();
        const syncedNow = Date.now() + offsetMs;
        const sec = Math.max(0, Math.ceil((endsMs - syncedNow) / 1000));
        setRemaining(sec);
        if (sec === 0 && !firedZero) {
          setFiredZero(true);
          onZero?.();
        }
      } else if (timer.status === "ended") {
        setRemaining(0);
      } else {
        setRemaining(timer.computed_remaining_seconds ?? timer.remaining_seconds);
      }
    };

    compute();
    if (timer.status !== "running") return;

    const interval = setInterval(compute, 250);
    return () => clearInterval(interval);
  }, [timer, serverNow, firedZero, onZero]);

  const isWarning =
    timer?.status === "running" && remaining > 0 && remaining <= 60;
  const isCritical =
    timer?.status === "running" && remaining > 0 && remaining <= 15;
  const isEnded = timer?.status === "ended" || (timer?.status === "running" && remaining === 0);

  const statusBadge = !timer
    ? "NO TIMER"
    : timer.status === "running" && !isEnded
    ? "LIVE"
    : timer.status === "paused"
    ? "PAUSED"
    : isEnded
    ? "ENDED"
    : "STANDBY";

  const sizeClasses =
    size === "sm"
      ? "text-xl sm:text-2xl"
      : size === "md"
      ? "text-3xl sm:text-4xl"
      : "text-4xl sm:text-5xl md:text-6xl";

  return (
    <div
      className={`rounded-2xl border px-4 py-3 transition-all ${
        isCritical
          ? "border-rose-500/70 bg-rose-950/40 shadow-lg shadow-rose-500/20"
          : isWarning
          ? "border-amber-500/60 bg-amber-950/30 shadow-lg shadow-amber-500/15"
          : isEnded
          ? "border-slate-700/70 bg-slate-900/70"
          : "border-purple-500/30 bg-slate-900/60"
      }`}
    >
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-300">
          {isWarning ? (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 animate-bounce" />
          ) : (
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
          )}
          {label || "Synchronized Arena Timer"}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-widest ${
            statusBadge === "LIVE"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : statusBadge === "PAUSED"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : statusBadge === "ENDED"
              ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
              : "bg-slate-700/40 text-slate-300 border border-slate-600/50"
          }`}
        >
          {statusBadge}
        </span>
      </div>

      <div
        className={`font-mono-tech font-bold tracking-tight ${sizeClasses} ${
          isCritical
            ? "text-rose-400 animate-pulse"
            : isWarning
            ? "text-amber-300"
            : isEnded
            ? "text-rose-300"
            : "bg-gradient-to-r from-white via-cyan-200 to-purple-300 bg-clip-text text-transparent"
        }`}
      >
        {formatSeconds(remaining)}
      </div>

      {isWarning && !isEnded && (
        <p className="mt-1 text-xs font-medium text-amber-300">
          Final minute! Save and upload your submission before the buzzer!
        </p>
      )}
    </div>
  );
}
