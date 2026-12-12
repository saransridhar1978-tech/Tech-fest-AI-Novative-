"use client";

import { useEffect, useState } from "react";
import { Sparkles, CheckCircle2, ShieldAlert } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import { playBonkSound, playSnapSound, playSuccessSound } from "@/lib/sound";

type CarPhase = "approaching" | "stopped_at_gap" | "repairing" | "crossing" | "broken_shake";

export function BridgeBuilderWorld({
  bundle,
  busy,
  onSubmitAnswer,
  onUseHint,
  onCompletedExit,
}: {
  bundle: CodingGameRoundBundle;
  busy: boolean;
  onSubmitAnswer: (
    questionId: string,
    selectedOption: "A" | "B" | "C" | "D"
  ) => Promise<{
    ok: boolean;
    correct?: boolean;
    message?: string;
    round_completed?: boolean;
    out_of_credits?: boolean;
  }>;
  onUseHint: (questionId: string) => Promise<{ ok: boolean; message?: string }>;
  onCompletedExit: () => void;
}) {
  const { config, state, questions } = bundle;
  const activeQuestion =
    questions.find((q) => q.question_order === state.current_question_order) ??
    questions[questions.length - 1];

  const [carPhase, setCarPhase] = useState<CarPhase>("approaching");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Trigger car approaching the broken bridge cleanly whenever a new challenge loads
  useEffect(() => {
    if (state.status === "completed" || state.status === "out_of_credits") return;
    setSelectedOption(null);
    setCarPhase("approaching");
    const t = setTimeout(() => {
      setCarPhase("stopped_at_gap");
    }, 900);
    return () => clearTimeout(t);
  }, [activeQuestion?.id, state.status]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || !activeQuestion || carPhase !== "stopped_at_gap") return;
    setSelectedOption(opt);
    setFeedback(null);

    const res = await onSubmitAnswer(activeQuestion.id, opt);
    if (!res.ok) {
      playBonkSound();
      setFeedback({ ok: false, text: res.message || "Could not submit answer." });
      return;
    }

    if (res.correct) {
      playSnapSound();
      setCarPhase("repairing");
      setFeedback({
        ok: true,
        text: "PYTHON CODE VERIFIED! Bridge girders locking into place...",
      });

      setTimeout(() => {
        playSuccessSound();
        setCarPhase("crossing");
        setFeedback({
          ok: true,
          text: res.message || "Bridge repaired! Car zooming across to safety!",
        });
      }, 700);
    } else {
      playBonkSound();
      setCarPhase("broken_shake");
      setFeedback({
        ok: false,
        text:
          res.message ||
          "Incorrect Python output! The bridge stayed broken (-1 credit).",
      });
      setTimeout(() => {
        setCarPhase("stopped_at_gap");
        setSelectedOption(null);
      }, 950);
    }
  };

  const bridgeRepaired = carPhase === "repairing" || carPhase === "crossing" || state.status === "completed";
  const carLeftPct =
    carPhase === "approaching"
      ? 5
      : carPhase === "stopped_at_gap" || carPhase === "broken_shake" || carPhase === "repairing"
      ? 23
      : 78;

  if (state.status === "completed" || state.status === "out_of_credits") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        {state.status === "completed" ? (
          <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400 animate-bounce" />
        ) : (
          <ShieldAlert className="mx-auto h-16 w-16 text-amber-400" />
        )}
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {state.status === "completed"
            ? "Round 1 Complete! All Bridges Crossed!"
            : "Out of Credits in Round 1"}
        </h2>
        <p className="text-sm text-slate-300">
          Final Round 1 Score:{" "}
          <span className="font-bold text-emerald-300">{state.score_points} pts</span>{" "}
          • Credits Remaining:{" "}
          <span className="font-bold text-amber-300">{state.remaining_credits}</span>
        </p>
        <button
          type="button"
          onClick={onCompletedExit}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-xl"
        >
          <Sparkles className="h-4 w-4" /> Continue to Round 2: Snakes & Ladders
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Large Illustrated Game Environment */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-amber-400/40 shadow-2xl h-[260px] sm:h-[330px]">
        {/* Custom Generated 2D Adventure Landscape Artwork */}
        <img
          src="/games/bridge-valley-bg.jpg"
          alt="Scenic canyon river bridge valley backdrop"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/40" />

        {/* Bridge Nameplate Badge */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/80 px-3.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-md">
          <span>🌉 {String(activeQuestion?.checkpoint_meta?.bridge_name || "Bridge Sector")}</span>
          <span className="text-cyan-300">({state.current_question_order}/5)</span>
        </div>

        {/* Status Sign on Right Cliff */}
        <div className="absolute top-3 right-3 z-20 rounded-full border border-emerald-400/40 bg-emerald-950/85 px-3.5 py-1 text-xs font-bold text-emerald-200 backdrop-blur-md">
          {bridgeRepaired ? "BRIDGE REPAIRED! GREEN LIGHT" : "BROKEN BRIDGE AHEAD — SOLVE PYTHON!"}
        </div>

        {/* Left Stone Cliff & Roadway */}
        <div
          className="absolute bottom-0 left-0 w-[34%] h-[36%] border-t-4 border-slate-600 bg-gradient-to-b from-slate-700 via-slate-800 to-stone-900"
        >
          <div className="h-3 w-full bg-slate-900/90 border-b border-dashed border-amber-300/60" />
        </div>

        {/* Right Stone Cliff & Destination Flag */}
        <div
          className="absolute bottom-0 right-0 w-[34%] h-[36%] border-t-4 border-slate-600 bg-gradient-to-b from-slate-700 via-slate-800 to-stone-900"
        >
          <div className="h-3 w-full bg-slate-900/90 border-b border-dashed border-amber-300/60" />
          {/* Destination Arch */}
          <div className="absolute -top-16 right-5 sm:right-10 flex flex-col items-center">
            <div className="rounded-lg border border-amber-300 bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 shadow-lg">
              CHECKPOINT SAFE
            </div>
            <div className="h-12 w-1.5 bg-amber-300" />
          </div>
        </div>

        {/* Center Broken / Self-Repairing Suspension Bridge Span (34% -> 66%) */}
        <div className="absolute bottom-[36%] left-[33%] w-[34%] h-14 flex items-end justify-center">
          {/* Broken Stumps */}
          <div className="w-[16%] h-5 bg-amber-800 border-t-4 border-amber-500 rounded-r-sm" />

          {/* Repairable Gap */}
          <div className="relative flex-1 h-8 flex items-center justify-center">
            {!bridgeRepaired ? (
              <div
                className={`flex flex-col items-center justify-center ${
                  carPhase === "broken_shake" ? "animate-bounce" : ""
                }`}
              >
                <span className="rounded-full border border-rose-400/70 bg-rose-950/90 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200 shadow-lg">
                  {carPhase === "broken_shake" ? "STILL BROKEN!" : "GAP BROKEN"}
                </span>
              </div>
            ) : (
              /* Animated Sliding Bridge Deck Beams */
              <div className="w-full h-5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 border-t-4 border-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.6)] transition-all duration-700 animate-unlock flex items-center justify-around">
                <span className="h-2 w-2 rounded-full bg-slate-900" />
                <span className="h-2 w-2 rounded-full bg-slate-900" />
                <span className="h-2 w-2 rounded-full bg-slate-900" />
              </div>
            )}
          </div>

          <div className="w-[16%] h-5 bg-amber-800 border-t-4 border-amber-500 rounded-l-sm" />
        </div>

        {/* Flowing Animated River Highlight */}
        <div className="pointer-events-none absolute bottom-2 left-[34%] w-[32%] h-6 rounded-full bg-cyan-400/20 blur-md animate-pulse" />

        {/* Colorful Animated Sports Car SVG */}
        <div
          className={`absolute bottom-[36%] z-30 transition-all ease-in-out ${
            carPhase === "crossing" ? "duration-1000" : "duration-700"
          } ${carPhase === "broken_shake" ? "animate-bounce" : ""}`}
          style={{ left: `${carLeftPct}%` }}
        >
          <svg
            viewBox="0 0 140 62"
            className="w-24 sm:w-32 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]"
            aria-label="Cyber Adventure Car"
          >
            {/* Car Body */}
            <path
              d="M12 38 L22 22 C26 15 36 12 48 12 L84 12 C96 12 106 18 114 26 L130 30 C135 31 137 35 137 40 L137 45 L10 45 Z"
              fill="url(#carGrad)"
              stroke="#e0f2fe"
              strokeWidth="2"
            />
            <defs>
              <linearGradient id="carGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="55%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            {/* Windshield & Windows */}
            <path
              d="M42 16 L80 16 L96 27 L34 27 Z"
              fill="#bae6fd"
              opacity="0.92"
            />
            {/* Racing Stripe */}
            <rect x="20" y="32" width="102" height="4" rx="2" fill="#fbbf24" />
            {/* Headlight Beam */}
            <circle cx="132" cy="36" r="4" fill="#fef08a" />
            {carPhase === "stopped_at_gap" && (
              <polygon points="135,34 175,24 175,48" fill="#fef08a" opacity="0.28" />
            )}
            {/* Brake Light */}
            <circle
              cx="13"
              cy="37"
              r="3.5"
              fill={carPhase === "stopped_at_gap" ? "#ef4444" : "#f97316"}
            />
            {/* Wheels */}
            <circle cx="36" cy="46" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
            <circle cx="36" cy="46" r="4" fill="#38bdf8" />
            <circle cx="106" cy="46" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
            <circle cx="106" cy="46" r="4" fill="#38bdf8" />
          </svg>
        </div>
      </div>

      {/* Coding Question Panel */}
      {activeQuestion && (
        <CodingQuestionPanel
          question={activeQuestion}
          hintCost={config.hint_cost}
          remainingCredits={state.remaining_credits}
          busy={busy || carPhase !== "stopped_at_gap"}
          lockedMessage={
            carPhase === "approaching"
              ? "Car approaching the broken bridge..."
              : carPhase === "repairing" || carPhase === "crossing"
              ? "Bridge repaired! Car is driving safely across..."
              : null
          }
          selectedOption={selectedOption}
          lastFeedback={feedback}
          onSelectOption={handleSelectOption}
          onUseHint={() => onUseHint(activeQuestion.id)}
        />
      )}
    </div>
  );
}
