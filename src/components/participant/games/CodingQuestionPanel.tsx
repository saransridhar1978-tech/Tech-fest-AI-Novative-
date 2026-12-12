"use client";

import { Lightbulb, CheckCircle2, AlertTriangle, Code2, Sparkles } from "lucide-react";
import type { GameQuestionPublic } from "@/lib/coding-games-service";

export function CodingQuestionPanel({
  question,
  hintCost,
  busy,
  lockedMessage,
  selectedOption,
  lastFeedback,
  onSelectOption,
  onUseHint,
}: {
  question: GameQuestionPublic;
  hintCost: number;
  busy: boolean;
  lockedMessage?: string | null;
  selectedOption: string | null;
  lastFeedback: { ok: boolean; text: string } | null;
  onSelectOption: (key: "A" | "B" | "C" | "D") => void;
  onUseHint: () => void;
}) {
  const hintDisabled =
    busy || question.hint_used || question.is_solved || question.question_closed;

  return (
    <div className="rounded-3xl border border-purple-500/35 bg-slate-950/90 backdrop-blur-xl p-4 sm:p-6 space-y-4 shadow-2xl">
      {/* Question Header, Points Available & Single-Use Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider border ${
              question.language === "python"
                ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                : "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            {question.language === "python" ? "Python" : "Java"}
          </span>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-emerald-300">
            Available: {question.available_points} / {question.points} pts
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-slate-300">
            Attempts: {question.attempts}/{question.max_attempts}
          </span>
        </div>

        {/* Single-Use Hint (-1 pt from this question's available points) */}
        <button
          type="button"
          disabled={hintDisabled}
          onClick={onUseHint}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
            question.hint_used
              ? "border-amber-400/40 bg-amber-500/10 text-amber-200 cursor-default"
              : !hintDisabled
              ? "border-amber-400/60 bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-200 hover:brightness-125"
              : "border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed"
          }`}
        >
          <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
          {question.hint_used
            ? `Hint Unlocked (-${hintCost} pt)`
            : `Use Hint (-${hintCost} pt)`}
        </button>
      </div>

      {/* Question Prompt */}
      <div>
        <h3 className="text-base sm:text-lg font-extrabold text-white">
          {question.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-200 mt-1">{question.prompt}</p>
      </div>

      {/* Readable Code Snippet Box */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-[#070b16] shadow-inner">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-1.5 text-[10px] font-mono-tech text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
            <span className="ml-2 uppercase tracking-wider">
              {question.language === "python" ? "challenge.py" : "Challenge.java"}
            </span>
          </div>
          <span>READ OUTPUT CAREFULLY</span>
        </div>
        <pre className="overflow-x-auto p-4 font-mono-tech text-xs sm:text-sm leading-relaxed text-cyan-200">
          <code>{question.code_snippet}</code>
        </pre>
      </div>

      {/* Unlocked Hint Reveal (ONLY rendered if hint_used === true on server!) */}
      {question.hint_used && question.hint_text && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/45 bg-amber-950/40 p-3 text-xs sm:text-sm text-amber-100">
          <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
          <div>
            <span className="font-bold text-amber-300">Clue: </span>
            {question.hint_text}
          </div>
        </div>
      )}

      {/* Lock Banner (e.g. while car approaches bridge or dice is rolling) */}
      {lockedMessage ? (
        <div className="rounded-2xl border border-cyan-500/35 bg-cyan-950/30 p-4 text-center text-xs sm:text-sm font-semibold text-cyan-200 animate-pulse">
          {lockedMessage}
        </div>
      ) : (
        /* 4 Multiple Choice Options */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.options.map((opt) => {
            const isPicked = selectedOption === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={busy}
                onClick={() => onSelectOption(opt.key)}
                className={`group flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition active:scale-[0.98] disabled:opacity-60 ${
                  isPicked
                    ? "border-cyan-400 bg-cyan-500/20 text-white ring-2 ring-cyan-400/40"
                    : "border-slate-700/90 bg-slate-900/90 text-slate-100 hover:border-purple-400 hover:bg-purple-500/15"
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600/40 to-cyan-500/40 border border-white/15 font-mono-tech text-xs font-extrabold text-white group-hover:from-purple-500 group-hover:to-cyan-500">
                  {opt.key}
                </span>
                <span className="font-mono-tech text-xs sm:text-sm font-semibold">
                  {opt.text}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Attempt Feedback */}
      {lastFeedback && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs sm:text-sm font-semibold ${
            lastFeedback.ok
              ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200"
              : "border-rose-400/50 bg-rose-950/60 text-rose-200"
          }`}
        >
          {lastFeedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span>{lastFeedback.text}</span>
        </div>
      )}
    </div>
  );
}
