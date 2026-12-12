"use client";

import { useEffect, useRef, useState } from "react";
import { Trophy, ShieldAlert, Zap, AlertTriangle, PlusCircle } from "lucide-react";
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
    round_timed_out?: boolean;
    question_closed?: boolean;
    bonus_seconds_added?: number;
    deadline_at?: string | null;
    shared_remaining_seconds?: number | null;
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

  const [deadlineMs, setDeadlineMs] = useState<number>(() =>
    state.deadline_at
      ? new Date(state.deadline_at).getTime()
      : Date.now() + (state.shared_remaining_seconds ?? limitSec) * 1000
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(
    state.shared_remaining_seconds ?? limitSec
  );
  const [animState, setAnimState] = useState<BombAnimState>("armed");
  const [bonusToast, setBonusToast] = useState<boolean>(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const timeoutFiredRef = useRef<boolean>(false);
  const inFlightRef = useRef(false);
  const prevSecRef = useRef<number>(secondsLeft);

  // Synchronize authoritative server deadline whenever backend updates (start or +5s bonus)
  useEffect(() => {
    if (state.deadline_at) {
      const parsed = new Date(state.deadline_at).getTime();
      setDeadlineMs(parsed);
      const rem = Math.max(0, Math.ceil((parsed - Date.now()) / 1000));
      setSecondsLeft(rem);
    } else if (state.shared_remaining_seconds !== null) {
      setSecondsLeft(state.shared_remaining_seconds);
    }
  }, [state.deadline_at, state.shared_remaining_seconds]);

  // Clear selection smoothly when advancing to a new question (NEVER resets or pauses timer!)
  useEffect(() => {
    setSelectedOption(null);
  }, [activeQuestion?.id]);

  // Single continuous shared countdown for the ENTIRE Bomb Defuse game (never pauses on wrong or hint!)
  useEffect(() => {
    if (
      state.status === "completed" ||
      state.status === "timed_out" ||
      state.status === "out_of_credits" ||
      !activeQuestion
    ) {
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(rem);

      if (rem !== prevSecRef.current) {
        prevSecRef.current = rem;
        if (rem > 0 && rem <= 6) {
          playClickSound(880);
        }
      }

      if (rem <= 0 && !timeoutFiredRef.current) {
        timeoutFiredRef.current = true;
        playBonkSound();
        setAnimState("harmless_boom");
        onTimeout(activeQuestion.id).then((res) => {
          setFeedback({
            ok: false,
            text:
              res.message ||
              "TIME'S UP! Shared 30-second countdown reached 00:00 — final score saved.",
          });
        });
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [deadlineMs, state.status, activeQuestion, onTimeout]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (
      busy ||
      inFlightRef.current ||
      !activeQuestion ||
      state.status === "completed" ||
      state.status === "timed_out" ||
      secondsLeft <= 0
    ) {
      return;
    }
    inFlightRef.current = true;
    setSelectedOption(opt);
    setFeedback(null);

    try {
      const res = await onSubmitAnswer(activeQuestion.id, opt);
      if (!res.ok) {
        playBonkSound();
        setSelectedOption(null);
        setFeedback({ ok: false, text: res.message || "Submission failed." });
        return;
      }

      if (res.deadline_at) {
        setDeadlineMs(new Date(res.deadline_at).getTime());
      }

      if (res.round_timed_out || res.is_timeout) {
        playBonkSound();
        setAnimState("harmless_boom");
        setFeedback({
          ok: false,
          text: res.message || "Countdown reached 00:00! Game ended cleanly.",
        });
        return;
      }

      if (res.correct) {
        playVictoryFanfare();
        setAnimState("defused_green");
        setBonusToast(true);
        setFeedback({
          ok: true,
          text: res.message || "Circuit unlocked! +5 seconds added!",
        });
        setTimeout(() => {
          setAnimState("armed");
          setBonusToast(false);
        }, 650);
      } else {
        playBonkSound();
        setAnimState("harmless_boom");
        setFeedback({
          ok: false,
          text: res.message || "Incorrect! Timer keeps running — try again!",
        });
        setTimeout(() => {
          setAnimState("armed");
          setSelectedOption(null);
        }, 520);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  if (
    state.status === "completed" ||
    state.status === "timed_out" ||
    state.status === "out_of_credits"
  ) {
    const timedOut = state.status === "timed_out";
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-rose-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        {!timedOut ? (
          <Trophy className="mx-auto h-16 w-16 text-amber-300 animate-bounce" />
        ) : (
          <ShieldAlert className="mx-auto h-16 w-16 text-rose-400 animate-pulse" />
        )}
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {!timedOut
            ? "ALL CIRCUITS DEFUSED! ARENA CHAMPION!"
            : "00:00 — BOMB DEFUSE COUNTDOWN ENDED"}
        </h2>
        <p className="text-sm text-slate-300">
          {timedOut
            ? "The shared countdown hit zero and ended Bomb Defuse. Every point you earned before timeout has been safely saved!"
            : `Solved all locks with +${state.bonus_seconds}s bonus time earned!`}
        </p>
        <p className="text-base text-slate-200">
          Final Bomb Defuse Score:{" "}
          <span className="font-mono-tech font-extrabold text-emerald-300">
            {state.score_points} / {state.max_points} pts
          </span>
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
      {/* Left: Futuristic Fictional Glitter-Bomb Console & ONE Shared 30s Countdown */}
      <div className="lg:col-span-5 relative overflow-hidden rounded-3xl border-2 border-purple-500/50 p-5 space-y-5 shadow-2xl">
        <img
          src="/games/bomb-lab-bg.jpg"
          alt="Futuristic AI vault game background"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-slate-950/68" />

        <div className="relative z-10 space-y-4">
          {/* Harmless Toy Puzzle Banner */}
          <div className="flex items-center justify-between rounded-xl border border-amber-400/40 bg-slate-950/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
            <span>SHARED TIMER • +5s PER SOLVE</span>
            <span>FICTIONAL PUZZLE</span>
          </div>

          {/* Giant Continuous Digital Countdown */}
          <div
            className={`relative rounded-2xl border-2 px-5 py-4 text-center transition-all ${
              animState === "defused_green"
                ? "border-emerald-400 bg-emerald-950/80"
                : animState === "harmless_boom"
                ? "border-rose-500 bg-rose-950/90"
                : secondsLeft <= 6
                ? "border-rose-500 bg-rose-950/85 animate-pulse"
                : secondsLeft <= 12
                ? "border-amber-400 bg-amber-950/80"
                : "border-cyan-400/60 bg-slate-950/90"
            }`}
          >
            {bonusToast && (
              <div className="absolute -top-3 right-3 inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-500 px-3 py-0.5 text-xs font-black text-slate-950 shadow-xl animate-bounce">
                <PlusCircle className="h-3.5 w-3.5" /> +5s ADDED!
              </div>
            )}
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
              SHARED BOMB DEFUSE COUNTDOWN (NO RESET)
            </p>
            <div
              className={`mt-1 font-mono-tech text-5xl sm:text-6xl font-black tracking-widest ${
                animState === "defused_green"
                  ? "text-emerald-300"
                  : secondsLeft <= 6
                  ? "text-rose-400"
                  : secondsLeft <= 12
                  ? "text-amber-300"
                  : "text-cyan-300"
              }`}
            >
              00:{String(secondsLeft).padStart(2, "0")}
            </div>
            <p className="mt-1 text-[11px] font-semibold text-slate-400">
              Bonus Earned: +{state.bonus_seconds}s • Wrong answers deduct pts without pausing clock
            </p>
          </div>

          {/* Illustrated Cartoon Defusal Core SVG */}
          <div className="relative flex items-center justify-center py-2">
            {animState === "harmless_boom" && (
              <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-rose-600/35 backdrop-blur-[2px]">
                <AlertTriangle className="h-12 w-12 text-amber-300 animate-bounce" />
                <span className="mt-2 rounded-full bg-rose-600 px-4 py-1 font-mono-tech text-xs font-black text-white shadow-xl">
                  ZAP! CIRCUIT SPARK! TIMER TICKING!
                </span>
              </div>
            )}

            <svg viewBox="0 0 280 210" className="w-full max-w-[280px] drop-shadow-2xl">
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
              <path d="M 45 55 C 90 35, 190 35, 235 55" fill="none" stroke="#22d3ee" strokeWidth="6" strokeLinecap="round" />
              <path d="M 45 85 C 95 105, 185 105, 235 85" fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" />
              <path d="M 45 140 C 90 120, 190 120, 235 140" fill="none" stroke="#a855f7" strokeWidth="6" strokeLinecap="round" />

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
                  : q.question_closed
                  ? "#64748b"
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
            busy={busy || animState === "defused_green"}
            lockedMessage={
              animState === "defused_green"
                ? "Circuit disarmed! +5s added — advancing to next lock..."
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
