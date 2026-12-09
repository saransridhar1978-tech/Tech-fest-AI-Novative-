"use client";

import { useState } from "react";
import {
  Lock,
  Unlock,
  CheckCircle2,
  Lightbulb,
  Send,
  Sparkles,
  Trophy,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { RiddleStagePublic, Round } from "@/lib/types";

export function EscapeRoomPanel({
  round,
  stages,
  escapeCompletedAt,
  onProgressUpdated,
}: {
  round: Round;
  stages: RiddleStagePublic[];
  escapeCompletedAt: string | null;
  serverNow?: string;
  onProgressUpdated: () => void;
}) {
  const firstActiveIdx = stages.findIndex(
    (s) =>
      s.progress_status === "unlocked" ||
      s.progress_status === "awaiting_approval"
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(
    firstActiveIdx >= 0 ? firstActiveIdx : 0
  );
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const currentStage = stages[selectedIdx] ?? stages[0];
  const completedCount = stages.filter(
    (s) => s.progress_status === "completed"
  ).length;
  const allCompleted =
    Boolean(escapeCompletedAt) ||
    (stages.length > 0 && completedCount === stages.length);
  const totalEarned = stages.reduce((sum, s) => sum + s.points_earned, 0);

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStage) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/participant/escape/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_answer",
          stageId: currentStage.id,
          answer:
            currentStage.requires_admin_approval ||
            currentStage.activity_type === "physical_activity" ||
            currentStage.activity_type === "comedy_challenge"
              ? note || "Team is ready for live verification"
              : answer,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Submission failed" });
        return;
      }

      if (json.awaiting_approval) {
        setFeedback({ ok: true, text: json.message });
      } else if (json.correct) {
        setFeedback({
          ok: true,
          text: `${json.message} (+${json.points_earned ?? 0} pts)`,
        });
        setAnswer("");
        if (json.next_stage_id) {
          const nextIdx = stages.findIndex((s) => s.id === json.next_stage_id);
          if (nextIdx >= 0) setSelectedIdx(nextIdx);
        }
      } else {
        setFeedback({ ok: false, text: json.message || "Incorrect answer!" });
      }
      onProgressUpdated();
    } finally {
      setBusy(false);
    }
  };

  const revealHint = async () => {
    if (!currentStage) return;
    setBusy(true);
    try {
      const res = await fetch("/api/participant/escape/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "hint", stageId: currentStage.id }),
      });
      if (res.ok) {
        onProgressUpdated();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!round.is_enabled) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-3">
        <Lock className="mx-auto h-10 w-10 text-purple-400" />
        <h2 className="text-2xl font-bold text-white">
          Round 4: AI Riddle Escape Room Locked
        </h2>
        <p className="text-sm text-slate-400">
          The Escape Room will open once enabled by the AI ARENA Administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Victory Screen when all gates are cleared */}
      {allCompleted && (
        <div className="glass-card animate-unlock rounded-3xl border-2 border-emerald-400/60 bg-gradient-to-br from-emerald-950/60 via-purple-950/50 to-cyan-950/60 p-8 text-center space-y-4 shadow-2xl shadow-emerald-500/20">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-xl shadow-emerald-400/30 animate-bounce">
            <Trophy className="h-10 w-10" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1 text-xs font-bold uppercase tracking-widest text-emerald-300">
            <Sparkles className="h-4 w-4" />
            All {stages.length} Cyber Gates Decrypted
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-wider bg-gradient-to-r from-emerald-300 via-cyan-200 to-purple-300 bg-clip-text text-transparent">
            MISSION COMPLETED!
          </h2>
          <p className="max-w-xl mx-auto text-sm sm:text-base text-slate-200">
            Congratulations! Your team successfully conquered the AI ARENA Escape Room with{" "}
            <strong className="text-cyan-300 font-mono-tech">
              {totalEarned} points
            </strong>
            .
          </p>
        </div>
      )}

      {/* Escape Room Header + Global Timer */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-300">
              Final Gauntlet • Round 4
            </span>
            <span className="font-mono-tech text-xs font-bold text-purple-200">
              {completedCount} / {stages.length} Gates Cleared • {totalEarned} pts
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            {round.title}
          </h2>
          <p className="text-sm text-slate-300">{round.description}</p>

          {/* Animated Progress Bar */}
          <div className="pt-2">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900 border border-slate-800">
              <div
                className="h-full bg-gradient-to-r from-purple-600 via-cyan-400 to-emerald-400 transition-all duration-500"
                style={{
                  width: `${
                    stages.length > 0
                      ? Math.round((completedCount / stages.length) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-300">
              <ShieldCheck className="h-4 w-4 text-purple-400" />
              NEXUS Protocol Status
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                round.timer?.status === "ended"
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                  : round.timer?.status === "paused"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
              }`}
            >
              {round.timer?.status === "ended"
                ? "Lockdown Ended"
                : round.timer?.status === "paused"
                ? "Paused"
                : "Protocol Active"}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {round.timer?.ends_at && round.timer.status === "running" ? (
              <>
                Escape Window Closes:{" "}
                <strong className="text-white font-mono-tech">
                  {formatISTDateTime(round.timer.ends_at)}
                </strong>
              </>
            ) : (
              "Solve all 4 connected security layers in sequence. Each cleared layer reveals a clue fragment for the Final AI Core."
            )}
          </p>
        </div>
      </div>

      {/* Collected Clue Fragments Banner */}
      {stages.some((s) => s.revealed_clue) && (
        <div className="glass-card rounded-2xl border border-cyan-500/35 bg-cyan-950/20 p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
            Decrypted Security Clues (Required for Final AI Core)
          </p>
          <div className="flex flex-wrap gap-2">
            {stages
              .filter((s) => s.revealed_clue)
              .map((s) => (
                <span
                  key={s.id}
                  className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-xs font-mono-tech font-bold text-emerald-200"
                >
                  Gate {s.stage_order}: {s.revealed_clue}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Animated Progress Path / Gate Nodes */}
      <div
        className={`grid gap-3 grid-cols-2 ${
          stages.length <= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-5"
        }`}
      >
        {stages.map((st, idx) => {
          const isSelected = idx === selectedIdx;
          const status = st.progress_status;
          const isLocked = status === "locked";
          const isDone = status === "completed";
          const isAwaiting = status === "awaiting_approval";

          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                setFeedback(null);
              }}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? "ring-2 ring-cyan-400 border-cyan-400 bg-slate-900/90"
                  : isDone
                  ? "border-emerald-500/40 bg-emerald-950/25 hover:border-emerald-400"
                  : isAwaiting
                  ? "border-amber-400/60 bg-amber-950/25"
                  : isLocked
                  ? "border-slate-800 bg-slate-950/60 opacity-65"
                  : "border-purple-500/40 bg-purple-950/25 hover:border-purple-400"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-tech text-xs font-bold text-slate-300">
                  GATE 0{st.stage_order}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : isAwaiting ? (
                  <Clock className="h-4 w-4 text-amber-400 animate-spin" />
                ) : isLocked ? (
                  <Lock className="h-4 w-4 text-slate-500" />
                ) : (
                  <Unlock className="h-4 w-4 text-cyan-400" />
                )}
              </div>
              <p className="text-xs font-bold text-white line-clamp-2">
                {st.title}
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">
                {st.activity_type.replace("_", " ")} • {st.points} pts
              </p>
            </button>
          );
        })}
      </div>

      {/* Active Gate Mission Card & Riddle Panel */}
      {currentStage && (
        <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-purple-300">
                Gate {currentStage.stage_order} •{" "}
                {currentStage.activity_type.replace("_", " ")}
              </span>
              <h3 className="mt-1 text-xl sm:text-2xl font-bold text-white">
                {currentStage.title}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 font-mono-tech text-xs font-bold text-cyan-200">
                Reward: {currentStage.points} pts
              </span>
              <span className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono-tech text-xs text-slate-300">
                Attempts: {currentStage.attempts}
              </span>
            </div>
          </div>

          {currentStage.progress_status === "locked" ? (
            <div className="py-10 text-center space-y-3">
              <Lock className="mx-auto h-12 w-12 text-slate-500" />
              <h4 className="text-lg font-bold text-slate-200">
                Gate Locked & Encrypted
              </h4>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                {currentStage.is_locked_by_admin
                  ? "This gate has been manually locked by an Administrator."
                  : "Solve the preceding gate to unlock this mission stage."}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-sm text-slate-300">
                {currentStage.description}
              </p>

              <div className="rounded-2xl border border-purple-500/35 bg-slate-950/80 p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                  Mission Challenge
                </p>
                <p className="whitespace-pre-line text-base sm:text-lg font-medium text-white leading-relaxed">
                  {currentStage.prompt}
                </p>
              </div>

              {/* Hint Panel */}
              {currentStage.hint_enabled && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-950/15 p-4">
                  {currentStage.hint_used && currentStage.hint_text ? (
                    <div className="flex items-start gap-2 text-xs sm:text-sm text-amber-200">
                      <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                      <span>
                        <strong>Hint:</strong> {currentStage.hint_text}
                      </span>
                    </div>
                  ) : (
                    <>
                      <span className="text-xs text-amber-200/80">
                        Need help? Revealing the hint deducts{" "}
                        {currentStage.hint_penalty} pts from this gate.
                      </span>
                      {currentStage.progress_status === "unlocked" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={revealHint}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
                        >
                          <Lightbulb className="h-3.5 w-3.5" />
                          Reveal Hint (-{currentStage.hint_penalty} pts)
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {feedback && (
                <div
                  className={`flex items-center gap-2 rounded-2xl border p-4 text-sm font-medium ${
                    feedback.ok
                      ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                      : "border-rose-500/40 bg-rose-950/50 text-rose-200"
                  }`}
                >
                  {feedback.ok ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {currentStage.progress_status === "completed" ? (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                    <div>
                      <p className="font-bold text-white">Security Layer Cleared!</p>
                      <p className="text-xs text-emerald-200">
                        Earned {currentStage.points_earned} points
                      </p>
                    </div>
                  </div>
                  {currentStage.revealed_clue && (
                    <span className="rounded-xl border border-cyan-400/40 bg-cyan-950/50 px-3 py-1.5 font-mono-tech text-xs font-bold text-cyan-200">
                      {currentStage.revealed_clue}
                    </span>
                  )}
                </div>
              ) : currentStage.progress_status === "awaiting_approval" ? (
                <div className="rounded-2xl border border-amber-400/50 bg-amber-950/30 p-5 flex items-center gap-3">
                  <ShieldCheck className="h-7 w-7 text-amber-300 animate-pulse shrink-0" />
                  <div>
                    <p className="font-bold text-amber-200">
                      Awaiting Room Moderator Verification
                    </p>
                    <p className="text-xs text-slate-300">
                      Perform the challenge for your Room Moderator. Once they click Approve in the Admin Portal, your next gate unlocks automatically!
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAnswerSubmit} className="space-y-4">
                  {currentStage.activity_type === "technical_quiz" &&
                  currentStage.options.length > 0 ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {currentStage.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswer(opt)}
                          className={`rounded-xl border p-3.5 text-left text-sm transition ${
                            answer === opt
                              ? "border-cyan-400 bg-cyan-500/20 text-white font-semibold"
                              : "border-slate-700 bg-slate-950/70 text-slate-300 hover:border-purple-400"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : currentStage.requires_admin_approval ||
                    currentStage.activity_type === "physical_activity" ||
                    currentStage.activity_type === "comedy_challenge" ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Optional Team Note for Room Moderator
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="e.g. Ready at Desk #4 in LAB-101!"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-2.5 text-sm text-white"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                        Enter Decryption Answer
                      </label>
                      <input
                        type="text"
                        required
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="Type your answer..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm font-mono-tech text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-purple-600/25 hover:brightness-110 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {currentStage.requires_admin_approval ||
                    currentStage.activity_type === "physical_activity" ||
                    currentStage.activity_type === "comedy_challenge"
                      ? "Request Moderator Verification"
                      : "Decrypt & Unlock Gate"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
