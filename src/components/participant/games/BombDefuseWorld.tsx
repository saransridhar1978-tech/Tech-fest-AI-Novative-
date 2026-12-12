"use client";

import { useEffect, useRef, useState } from "react";
import { Trophy, ShieldAlert, Zap, AlertTriangle } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import { playBonkSound, playClickSound, playVictoryFanfare } from "@/lib/sound";

type BombAnimState = "armed" | "defused_green" | "harmless_boom";

export function BombDefuseWorld({
  bundle,
  busy,
  onSubmitAnswer,
  onTimeout,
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
    is_timeout?: boolean;
    message?: string;
  }>;
  onTimeout: (questionId: string) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  onUseHint: (questionId: string) => Promise<{ ok: boolean; message?: string }>;
  onCompletedExit: () => void;
}) {
  const { config, state, questions } = bundle;
  const limitSec = config.question_time_limit_sec || 30;
  const activeQuestion =
    questions.find((q) => q.question_order === state.current_question_order) ??
    questions[questions.length - 1];

  const [secondsLeft, setSecondsLeft] = useState<number>(
    state.question_remaining_seconds ?? limitSec
  );
  const [animState, setAnimState] = useState<BombAnimState>("armed");
  const [timerPausedOnClick, setTimerPausedOnClick] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const timeoutFiredRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  // Sync strict 30-second countdown from server anchor whenever active question resets
  useEffect(() => {
    if (state.status === "completed" || state.status === "out_of_credits") return;
    setAnimState("armed");
    setTimerPausedOnClick(false);
    setSelectedOption(null);
    timeoutFiredRef.current = null;

    if (state.active_question_started_at) {
      const elapsed = Math.floor(
        (Date.now() - new Date(state.active_question_started_at).getTime()) / 1000
      );
      setSecondsLeft(Math.max(0, limitSec - elapsed));
    } else {
      setSecondsLeft(limitSec);
    }
  }, [
    activeQuestion?.id,
    state.active_question_started_at,
    state.wrong_attempts,
    state.timeouts_count,
    state.status,
    limitSec,
  ]);

  useEffect(() => {
    if (
      state.status === "completed" ||
      state.status === "out_of_credits" ||
      animState !== "armed" ||
      timerPausedOnClick ||
      !activeQuestion
    ) {
      return;
    }

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          const lockKey = `${activeQuestion.id}:${state.timeouts_count}:${state.wrong_attempts}`;
          if (timeoutFiredRef.current !== lockKey) {
            timeoutFiredRef.current = lockKey;
            playBonkSound();
            setAnimState("harmless_boom");
            onTimeout(activeQuestion.id).then((res) => {
              setFeedback({
                ok: false,
                text:
                  res.message ||
                  "TIME'S UP! Harmless neon glitter explosion! (-1 credit)",
              });
              setTimeout(() => {
                setAnimState("armed");
                setTimerPausedOnClick(false);
              }, 900);
            });
          }
          return 0;
        }
        if (prev <= 6) {
          playClickSound(880);
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [
    animState,
    timerPausedOnClick,
    activeQuestion,
    limitSec,
    onTimeout,
    state.status,
    state.timeouts_count,
    state.wrong_attempts,
  ]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || inFlightRef.current || !activeQuestion || animState !== "armed") return;
    inFlightRef.current = true;
    // Immediately pause 30s countdown and show optimistic click at 0ms
    setTimerPausedOnClick(true);
    setSelectedOption(opt);
    setFeedback(null);

    try {
      const res = await onSubmitAnswer(activeQuestion.id, opt);
      if (!res.ok) {
        playBonkSound();
        setTimerPausedOnClick(false);
        setSelectedOption(null);
        setFeedback({ ok: false, text: res.message || "Submission failed." });
        return;
      }

      if (res.correct) {
        playVictoryFanfare();
        setAnimState("defused_green");
        setFeedback({
          ok: true,
          text: res.message || "CIRCUIT DEFUSED! Safety lights green!",
        });
      } else {
        playBonkSound();
        setAnimState("harmless_boom");
        setFeedback({
          ok: false,
          text:
            res.message ||
            "WHOOPS! Harmless cartoon glitter blast! (-1 credit). Try again!",
        });
        setTimeout(() => {
          setAnimState("armed");
          setTimerPausedOnClick(false);
          setSelectedOption(null);
        }, 850);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  if (state.status === "completed" || state.status === "out_of_credits") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-rose-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        {state.status === "completed" ? (
          <Trophy className="mx-auto h-16 w-16 text-amber-300 animate-bounce" />
        ) : (
          <ShieldAlert className="mx-auto h-16 w-16 text-rose-400" />
        )}
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {state.status === "completed"
            ? "ALL CIRCUITS DEFUSED! ARENA CHAMPION!"
            : "Out of Credits in Round 3"}
        </h2>
        <p className="text-sm text-slate-300">
          Final Round 3 Score:{" "}
          <span className="font-bold text-emerald-300">{state.score_points} / 20 pts</span>{" "}
          • Credits Remaining:{" "}
          <span className="font-bold text-amber-300">{state.remaining_credits}</span>
        </p>
        <button
          type="button"
          onClick={onCompletedExit}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-500 px-6 py-3 text-sm font-extrabold text-white shadow-xl"
        >
          Return to Arena Overview & Leaderboard
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl grid gap-5 lg:grid-cols-12 items-start">
      {/* Left: Futuristic Cartoon Glitter-Bomb Device & Prominent 30s Timer */}
      <div className="lg:col-span-5 relative overflow-hidden rounded-3xl border-2 border-purple-500/50 p-5 space-y-5 shadow-2xl">
        {/* Custom Sci-Fi Vault Artwork */}
        <img
          src="/games/bomb-lab-bg.jpg"
          alt="Futuristic AI vault game background"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-slate-950/65" />

        <div className="relative z-10 space-y-4">
          {/* Harmless Toy Puzzle Banner */}
          <div className="flex items-center justify-between rounded-xl border border-amber-400/40 bg-slate-950/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
            <span>VIRTUAL GLITTER-CORE PUZZLE</span>
            <span>FICTIONAL GAME DEVICE</span>
          </div>

          {/* Giant 30-Second Digital Countdown */}
          <div
            className={`rounded-2xl border-2 px-5 py-4 text-center transition-all ${
              animState === "defused_green"
                ? "border-emerald-400 bg-emerald-950/80"
                : animState === "harmless_boom"
                ? "border-rose-500 bg-rose-950/90 animate-ping"
                : secondsLeft <= 5
                ? "border-rose-500 bg-rose-950/85 animate-pulse"
                : secondsLeft <= 10
                ? "border-amber-400 bg-amber-950/80"
                : "border-cyan-400/60 bg-slate-950/90"
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
              {animState === "defused_green"
                ? "TIMER HALTED — LOCK DISARMED"
                : "STRICT 30-SECOND CIRCUIT COUNTDOWN"}
            </p>
            <div
              className={`mt-1 font-mono-tech text-5xl sm:text-6xl font-black tracking-widest ${
                animState === "defused_green"
                  ? "text-emerald-300"
                  : secondsLeft <= 5
                  ? "text-rose-400"
                  : secondsLeft <= 10
                  ? "text-amber-300"
                  : "text-cyan-300"
              }`}
            >
              00:{String(secondsLeft).padStart(2, "0")}
            </div>
          </div>

          {/* Illustrated Cartoon Defusal Core SVG */}
          <div className="relative flex items-center justify-center py-2">
            {animState === "harmless_boom" && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-rose-600/35 backdrop-blur-sm animate-unlock">
                <AlertTriangle className="h-14 w-14 text-amber-300 animate-bounce" />
                <span className="mt-2 rounded-full bg-rose-600 px-4 py-1 font-mono-tech text-sm font-black text-white shadow-xl">
                  POOF! GLITTER SHOCKWAVE! (-1 CREDIT)
                </span>
              </div>
            )}

            <svg viewBox="0 0 280 210" className="w-full max-w-[280px] drop-shadow-2xl">
              {/* Outer Metal Console */}
              <rect
                x="20"
                y="22"
                width="240"
                height="168"
                rx="26"
                fill="#0f172a"
                stroke={animState === "defused_green" ? "#34d399" : "#64748b"}
                strokeWidth="4"
              />
              {/* Colored Circuit Wires */}
              <path d="M 45 55 C 90 35, 190 35, 235 55" fill="none" stroke="#22d3ee" strokeWidth="6" strokeLinecap="round" />
              <path d="M 45 85 C 95 105, 185 105, 235 85" fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" />
              <path d="M 45 140 C 90 120, 190 120, 235 140" fill="none" stroke="#a855f7" strokeWidth="6" strokeLinecap="round" />

              {/* Center Energy Dome */}
              <circle
                cx="140"
                cy="106"
                r="42"
                fill={animState === "defused_green" ? "#064e3b" : "#1e1b4b"}
                stroke={animState === "defused_green" ? "#34d399" : secondsLeft <= 10 ? "#f43f5e" : "#38bdf8"}
                strokeWidth="5"
              />
              <circle
                cx="140"
                cy="106"
                r="24"
                fill={animState === "defused_green" ? "#10b981" : secondsLeft <= 10 ? "#fb7185" : "#818cf8"}
                opacity="0.85"
              />

              {/* 5 Circuit Status LEDs */}
              {questions.map((q, idx) => {
                const cx = 64 + idx * 38;
                const fill = q.is_solved
                  ? "#10b981"
                  : q.question_order === state.current_question_order
                  ? animState === "defused_green"
                    ? "#10b981"
                    : "#f43f5e"
                  : "#334155";
                return (
                  <g key={q.id}>
                    <circle cx={cx} cy="172" r="9" fill={fill} stroke="#94a3b8" strokeWidth="2" />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-300 rounded-xl border border-slate-800 bg-slate-950/85 px-3.5 py-2">
            <span className="flex items-center gap-1.5 font-semibold">
              <Zap className="h-4 w-4 text-cyan-400" />
              {String(activeQuestion?.checkpoint_meta?.circuit_name || "Core Wire")}
            </span>
            <span className="font-mono-tech text-emerald-300 font-bold">
              Locks Cleared: {questions.filter((q) => q.is_solved).length}/{questions.length}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Mixed Python / Java Question */}
      <div className="lg:col-span-7">
        {activeQuestion && (
          <CodingQuestionPanel
            question={activeQuestion}
            hintCost={config.hint_cost}
            remainingCredits={state.remaining_credits}
            busy={busy || animState !== "armed"}
            lockedMessage={
              animState === "defused_green"
                ? "Circuit unlocked! Loading next lock with fresh 30s timer..."
                : animState === "harmless_boom"
                ? "Glitter shockwave resetting console..."
                : null
            }
            selectedOption={selectedOption}
            lastFeedback={feedback}
            onSelectOption={handleSelectOption}
            onUseHint={() => onUseHint(activeQuestion.id)}
          />
        )}
      </div>
    </div>
  );
}
