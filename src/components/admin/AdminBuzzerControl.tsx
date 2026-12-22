"use client";

import { useState } from "react";
import { BellRing, Volume2 } from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { Round } from "@/lib/types";

export function AdminBuzzerControl({
  rounds,
  onUpdated,
}: {
  rounds: Round[];
  onUpdated: () => void;
}) {
  const [selectedRoundId, setSelectedRoundId] = useState(
    rounds.find((r) => r.is_active)?.id || rounds[0]?.id || ""
  );
  const [buzzerMessage, setBuzzerMessage] = useState(
    "ARENA BUZZER: Attention! Wrap up and finalize your round submission."
  );
  const [busy, setBusy] = useState(false);

  const selected = rounds.find((r) => r.id === selectedRoundId) ?? rounds[0];
  if (!selected) return null;

  const triggerBuzzer = async () => {
    setBusy(true);
    try {
      await fetch("/api/admin/timer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: selected.id,
          action: "trigger_buzzer",
          buzzerMessage,
        }),
      });
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const toggleAuto = async () => {
    setBusy(true);
    try {
      await fetch("/api/admin/timer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: selected.id,
          action: "toggle_auto_buzzer",
          autoBuzzer: !selected.timer?.auto_buzzer,
        }),
      });
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl border border-amber-500/35 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-amber-400" />
            <h3 className="text-lg font-bold text-white">
              Arena Buzzer Broadcast Console
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {rounds.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoundId(r.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  selected.id === r.id
                    ? "bg-amber-600 text-white"
                    : "border border-[#E7D7BA]/25 bg-[#1B274A] text-slate-300"
                }`}
              >
                R{r.round_number} {r.is_active ? "●" : ""}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-12 items-end">
          <div className="sm:col-span-8">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Live Buzzer Announcement Message
            </label>
            <input
              type="text"
              value={buzzerMessage}
              onChange={(e) => setBuzzerMessage(e.target.value)}
              className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={triggerBuzzer}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              <Volume2 className="h-4 w-4" />
              Trigger Buzzer
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7D7BA]/25 bg-[#121B36] p-4 text-xs">
          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(selected.timer?.auto_buzzer)}
              onChange={toggleAuto}
              className="rounded border-slate-600"
            />
            Auto-trigger Buzzer automatically when Round {selected.round_number} timer expires
          </label>
          <span className="font-mono-tech text-amber-300">
            Triggers: {selected.timer?.buzzer_count ?? 0}
            {selected.timer?.buzzer_triggered_at
              ? ` • Last: ${formatISTDateTime(selected.timer.buzzer_triggered_at)}`
              : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
