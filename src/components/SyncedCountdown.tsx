"use client";

import { useEffect, useRef, useState } from "react";
import { Clock, AlertTriangle, TimerOff } from "lucide-react";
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
  prominent = false,
  onZero,
}: {
  timer: TimerState | null | undefined;
  serverNow?: string;
  size?: "sm" | "md" | "lg" | "hero";
  label?: string;
  prominent?: boolean;
  onZero?: () => void;
}) {
  const [remaining, setRemaining] = useState<number>(
    timer?.computed_remaining_seconds ?? timer?.duration_seconds ?? 0
  );
  const firedZeroRef = useRef(false);

  useEffect(() => {
    firedZeroRef.current = false;
    if (!timer) {
      setRemaining(0);
      return;
    }

    // Offset between authoritative server clock and browser clock prevents local tampering
    const refServerMs = new Date(serverNow || timer.server_now).getTime();
    const offsetMs = Number.isFinite(refServerMs) ? refServerMs - Date.now() : 0;

    const compute = () => {
      if (timer.status === "running" && timer.ends_at) {
        const endsMs = new Date(timer.ends_at).getTime();
        const syncedNow = Date.now() + offsetMs;
        const sec = Math.max(0, Math.ceil((endsMs - syncedNow) / 1000));
        setRemaining(sec);
        if (sec === 0 && !firedZeroRef.current) {
          firedZeroRef.current = true;
          onZero?.();
        }
      } else if (timer.status === "ended") {
        setRemaining(0);
      } else {
        setRemaining(
          timer.computed_remaining_seconds ??
            timer.remaining_seconds ??
            timer.duration_seconds ??
            0
        );
      }
    };

    compute();
    if (timer.status !== "running") return;

    const interval = setInterval(compute, 250);
    return () => clearInterval(interval);
  }, [timer, serverNow, onZero]);

  const isEnded =
    timer?.status === "ended" ||
    (timer?.status === "running" && remaining === 0);
  const isFinalTwoMin =
    timer?.status === "running" && remaining > 0 && remaining <= 120;
  const isLowHighlight =
    timer?.status === "running" && remaining > 120 && remaining <= 300;
  const isCritical =
    timer?.status === "running" && remaining > 0 && remaining <= 30;

  const statusBadge = !timer
    ? "STANDBY"
    : timer.status === "running" && !isEnded
    ? "LIVE"
    : timer.status === "paused"
    ? "PAUSED"
    : isEnded
    ? "TIME'S UP!"
    : "READY";

  const sizeClasses =
    size === "sm"
      ? "text-xl sm:text-2xl"
      : size === "md"
      ? "text-3xl sm:text-4xl"
      : size === "hero"
      ? "text-5xl sm:text-6xl md:text-7xl"
      : "text-4xl sm:text-5xl md:text-6xl";

  return (
    <div
      className={`rounded-3xl border transition-all ${
        prominent ? "px-6 py-5 sm:px-8 sm:py-6" : "px-4 py-3"
      } ${
        isEnded
          ? "border-rose-500/70 bg-gradient-to-br from-rose-950/60 via-slate-950/90 to-purple-950/40 shadow-xl shadow-rose-950/40"
          : isFinalTwoMin
          ? "border-rose-500/80 bg-gradient-to-br from-rose-950/55 via-slate-950/90 to-purple-950/40 shadow-xl shadow-rose-500/25"
          : isLowHighlight
          ? "border-amber-400/70 bg-gradient-to-br from-amber-950/35 via-slate-950/90 to-purple-950/40 shadow-xl shadow-amber-500/15"
          : timer?.status === "running"
          ? "border-cyan-400/50 bg-gradient-to-br from-purple-950/45 via-slate-950/90 to-cyan-950/35 shadow-xl shadow-cyan-500/15"
          : "border-purple-500/35 bg-slate-950/80"
      }`}
    >
      <div
        className={`flex flex-wrap items-center gap-3 ${
          prominent ? "justify-center sm:justify-between mb-2" : "justify-between mb-1"
        }`}
      >
        <span
          className={`inline-flex items-center gap-2 uppercase tracking-widest font-bold ${
            prominent ? "text-xs sm:text-sm" : "text-xs"
          } ${
            isFinalTwoMin || isEnded
              ? "text-rose-300"
              : isLowHighlight
              ? "text-amber-300"
              : "text-cyan-300"
          }`}
        >
          {isEnded ? (
            <TimerOff className="h-4 w-4 text-rose-400" />
          ) : isFinalTwoMin ? (
            <AlertTriangle className="h-4 w-4 text-rose-400 animate-bounce" />
          ) : (
            <Clock className="h-4 w-4 text-cyan-400" />
          )}
          {label || "ROUND TIMER"}
        </span>

        <span
          className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold tracking-widest ${
            statusBadge === "LIVE"
              ? isFinalTwoMin
                ? "bg-rose-500/25 text-rose-200 border border-rose-400/50 animate-pulse"
                : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : statusBadge === "PAUSED"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : statusBadge === "TIME'S UP!"
              ? "bg-rose-600/30 text-rose-200 border border-rose-400/60"
              : "bg-purple-500/20 text-purple-200 border border-purple-400/40"
          }`}
        >
          {statusBadge}
        </span>
      </div>

      <div
        className={`font-mono-tech font-extrabold tracking-tight ${
          prominent ? "text-center py-1" : ""
        } ${sizeClasses} ${
          isEnded
            ? "text-rose-400"
            : isCritical
            ? "text-rose-400 animate-pulse"
            : isFinalTwoMin
            ? "text-rose-400"
            : isLowHighlight
            ? "text-amber-300"
            : "bg-gradient-to-r from-white via-cyan-200 to-purple-300 bg-clip-text text-transparent"
        }`}
      >
        {isEnded ? "TIME'S UP!" : formatSeconds(remaining)}
      </div>

      {isEnded && (
        <p
          className={`mt-1 text-xs sm:text-sm font-semibold text-rose-300 ${
            prominent ? "text-center" : ""
          }`}
        >
          Countdown reached 00:00. Submissions for this round are automatically closed.
        </p>
      )}

      {isFinalTwoMin && !isEnded && (
        <p
          className={`mt-1 text-xs sm:text-sm font-bold text-rose-300 ${
            prominent ? "text-center" : ""
          }`}
        >
          Final 2 minutes remaining! Submit your work before the buzzer!
        </p>
      )}

      {isLowHighlight && !isEnded && (
        <p
          className={`mt-1 text-xs font-medium text-amber-300 ${
            prominent ? "text-center" : ""
          }`}
        >
          Under 5 minutes left — prepare and verify your submission.
        </p>
      )}
    </div>
  );
}
