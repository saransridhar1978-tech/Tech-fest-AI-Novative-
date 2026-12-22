"use client";

import { useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  BellRing,
  Clock,
  Volume2,
} from "lucide-react";
import { SyncedCountdown } from "@/components/SyncedCountdown";
import type { Round } from "@/lib/types";

export function AdminTimerControl({
  rounds,
  serverNow,
  onActionDone,
}: {
  rounds: Round[];
  serverNow: string;
  onActionDone: () => void;
}) {
  const activeOrFirst =
    rounds.find((r) => r.is_active) ?? rounds[0] ?? null;
  const [selectedRoundId, setSelectedRoundId] = useState<string>(
    activeOrFirst?.id || ""
  );
  const [customMinutes, setCustomMinutes] = useState<string>("30");
  const [buzzerMsg, setBuzzerMsg] = useState<string>(
    "ARENA BUZZER: Wrap up and prepare to submit!"
  );
  const [busy, setBusy] = useState(false);

  const selectedRound =
    rounds.find((r) => r.id === selectedRoundId) ?? activeOrFirst;

  const runTimerAction = async (
    action: string,
    extra: Record<string, unknown> = {}
  ) => {
    if (!selectedRound) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/timer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: selectedRound.id,
          action,
          ...extra,
        }),
      });
      if (res.ok) {
        onActionDone();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!selectedRound) return null;

  const timer = selectedRound.timer;

  return (
    <div className="glass-card rounded-3xl border border-[#F38C2B]/40 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F38C2B]">
            <Clock className="h-4 w-4 text-[#F38C2B]" />
            Global Synchronized Timer & Buzzer Controller
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {rounds.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setSelectedRoundId(r.id);
                  setCustomMinutes(String(Math.round(r.duration_seconds / 60)));
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  selectedRound.id === r.id
                    ? "bg-[#F38C2B] text-white shadow-md shadow-[#1B274A]/35"
                    : "border border-[#E7D7BA]/25 bg-[#1B274A] text-slate-300 hover:border-[#F38C2B]/40"
                }`}
              >
                R{r.round_number}: {r.title}
                {r.is_active ? " ●" : ""}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-[260px]">
          <SyncedCountdown
            timer={timer}
            serverNow={serverNow}
            size="md"
            label={`Round ${selectedRound.round_number} Live Clock`}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-end">
        <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runTimerAction("start")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Start Round & Timer
          </button>

          {timer?.status === "running" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTimerAction("pause")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-amber-500 transition disabled:opacity-50"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || timer?.status !== "paused"}
              onClick={() => runTimerAction("resume")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F38C2B] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#F38C2B]/20 transition disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => runTimerAction("reset")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => runTimerAction("end")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-rose-600 transition disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" />
            End & Close
          </button>
        </div>

        <div className="lg:col-span-3 flex items-center gap-2">
          <div className="flex-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Duration (Minutes)
            </label>
            <input
              type="number"
              min={1}
              max={240}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(e.target.value)}
              className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs font-mono-tech text-white focus:border-[#F38C2B]/40 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runTimerAction("set_duration", {
                durationSeconds: Math.max(1, Number(customMinutes || 30)) * 60,
              })
            }
            className="mt-4 rounded-xl border border-[#F38C2B]/40 bg-[#F38C2B]/15 px-3 py-2 text-xs font-semibold text-[#E7D7BA] hover:bg-[#F38C2B]/25 transition"
          >
            Set Time
          </button>
        </div>

        <div className="lg:col-span-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
          <div className="flex-1">
            <label className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              <span>Buzzer Alert Message</span>
              <button
                type="button"
                onClick={() =>
                  runTimerAction("toggle_auto_buzzer", {
                    autoBuzzer: !timer?.auto_buzzer,
                  })
                }
                className={`inline-flex items-center gap-1 text-[10px] ${
                  timer?.auto_buzzer ? "text-emerald-300" : "text-slate-400"
                }`}
              >
                <Volume2 className="h-3 w-3" />
                Auto-Buzzer: {timer?.auto_buzzer ? "ON" : "OFF"}
              </button>
            </label>
            <input
              type="text"
              value={buzzerMsg}
              onChange={(e) => setBuzzerMsg(e.target.value)}
              className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white focus:border-rose-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runTimerAction("trigger_buzzer", { buzzerMessage: buzzerMsg })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-rose-600/25 hover:brightness-110 transition"
          >
            <BellRing className="h-3.5 w-3.5" />
            Trigger Buzzer
          </button>
        </div>
      </div>
    </div>
  );
}
