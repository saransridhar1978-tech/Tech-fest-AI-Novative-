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
      className={`rounded-3xl border transition-all shadow-lg ${
        prominent ? "px-6 py-5 sm:px-8 sm:py-6" : "px-4 py-3"
      } ${
        isEnded
          ? "border-rose-500/80 bg-[#2A1420] text-[#F5ECE0]"
          : isFinalTwoMin
          ? "border-rose-500/80 bg-[#2B1722] text-[#F5ECE0]"
          : isLowHighlight
          ? "border-[#F38C2B] bg-[#262135] text-[#F5ECE0]"
          : timer?.status === "running"
          ? "border-[#F38C2B] bg-[#1B274A] text-[#F5ECE0]"
          : "border-[#F38C2B]/40 bg-[#1B274A] text-[#F5ECE0]"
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
              : "text-[#E7D7BA]"
          }`}
        >
          {isEnded ? (
            <TimerOff className="h-4 w-4 text-rose-400" />
          ) : isFinalTwoMin ? (
            <AlertTriangle className="h-4 w-4 text-rose-400 animate-bounce" />
          ) : (
            <Clock className="h-4 w-4 text-[#F38C2B]" />
          )}
          {label || "ROUND TIMER"}
        </span>

        <span
          className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold tracking-widest ${
            statusBadge === "LIVE"
              ? isFinalTwoMin
                ? "bg-rose-500/25 text-rose-200 border border-rose-400/60 animate-pulse"
                : "bg-[#F38C2B] text-[#1B274A]"
              : statusBadge === "PAUSED"
              ? "bg-[#E7D7BA]/20 text-[#E7D7BA] border border-[#E7D7BA]/50"
              : statusBadge === "TIME'S UP!"
              ? "bg-rose-600 text-white"
              : "bg-[#121B36] text-[#E7D7BA] border border-[#E7D7BA]/30"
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
            ? "text-[#F38C2B]"
            : "text-[#F38C2B]"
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
          className={`mt-1 text-xs font-medium text-[#E7D7BA] ${
            prominent ? "text-center" : ""
          }`}
        >
          Under 5 minutes left — prepare and verify your submission.
        </p>
      )}
    </div>
  );
}
