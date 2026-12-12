"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, CheckCircle2, ShieldAlert, Flag } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import { playBonkSound, playSnapSound, playSuccessSound } from "@/lib/sound";

type SceneType =
  | "broken_bridge"
  | "police_checkpoint"
  | "rockslide_rescue"
  | "animal_crossing"
  | "destination_reached";

type CarPhase =
  | "approaching"
  | "waiting"
  | "solving"
  | "passing"
  | "failed_shake";

const SCENE_ASSETS: Record<
  SceneType,
  { img: string; label: string; waitBadge: string; passBadge: string; failText: string }
> = {
  broken_bridge: {
    img: "/games/bridge-valley-bg.jpg",
    label: "Scene 1 • Broken River Bridge",
    waitBadge: "BROKEN BRIDGE AHEAD — SOLVE PYTHON TO REPAIR!",
    passBadge: "BRIDGE REPAIRED! CAR CROSSING SAFELY!",
    failText: "Bridge stayed broken! Check your Python output (-1 credit).",
  },
  police_checkpoint: {
    img: "/games/bridge-scene-2-police.jpg",
    label: "Scene 2 • Mountain Police Checkpoint",
    waitBadge: "CHECKPOINT BARRIER CLOSED — PASS PYTHON INSPECTION!",
    passBadge: "OFFICER APPROVED! TOLL BARRIER LIFTING!",
    failText: "Barrier stayed locked! Review the Python code (-1 credit).",
  },
  rockslide_rescue: {
    img: "/games/bridge-scene-3-rockslide.jpg",
    label: "Scene 3 • Rockslide Rescue Pass",
    waitBadge: "ROAD BLOCKED BY ROCKSLIDE — SOLVE PYTHON TO CLEAR!",
    passBadge: "RESCUE CREW CLEARED BOULDERS! ROAD OPEN!",
    failText: "Rocks still blocking the pass! Try again (-1 credit).",
  },
  animal_crossing: {
    img: "/games/bridge-scene-4-wildlife.jpg",
    label: "Scene 4 • Autumn Deer Crossing",
    waitBadge: "WILDLIFE CROSSING ROAD — SOLVE PYTHON SAFELY!",
    passBadge: "DEER CROSSED SAFELY! JOURNEY CONTINUING!",
    failText: "Wait safely! Wildlife still on road (-1 credit).",
  },
  destination_reached: {
    img: "/games/bridge-scene-5-finish.jpg",
    label: "Scene 5 • Tech Fest Destination Plaza",
    waitBadge: "FINAL FINISH ARCH — SOLVE PYTHON TO WIN ROUND 1!",
    passBadge: "DESTINATION REACHED!! ROUND 1 COMPLETE!",
    failText: "Finish gate locked! Solve the final Python loop (-1 credit).",
  },
};

function getSceneType(order: number, meta?: Record<string, unknown>): SceneType {
  const raw = String(meta?.scene_type || "");
  if (
    raw === "broken_bridge" ||
    raw === "police_checkpoint" ||
    raw === "rockslide_rescue" ||
    raw === "animal_crossing" ||
    raw === "destination_reached"
  ) {
    return raw;
  }
  const byOrder: SceneType[] = [
    "broken_bridge",
    "police_checkpoint",
    "rockslide_rescue",
    "animal_crossing",
    "destination_reached",
  ];
  return byOrder[(Math.max(1, order) - 1) % 5];
}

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

  const sceneType = getSceneType(
    activeQuestion?.question_order || 1,
    activeQuestion?.checkpoint_meta
  );
  const sceneMeta = SCENE_ASSETS[sceneType];

  const [carPhase, setCarPhase] = useState<CarPhase>("approaching");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const inFlightRef = useRef(false);

  // Smoothly drive car in from left whenever scene/question changes
  useEffect(() => {
    if (state.status === "completed" || state.status === "out_of_credits") return;
    setSelectedOption(null);
    setCarPhase("approaching");
    const t = setTimeout(() => {
      setCarPhase("waiting");
    }, 650);
    return () => clearTimeout(t);
  }, [activeQuestion?.id, state.status]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || inFlightRef.current || !activeQuestion || carPhase !== "waiting") {
      return;
    }
    inFlightRef.current = true;
    // Instant tactile optimistic selection at 0ms
    setSelectedOption(opt);
    setFeedback(null);

    try {
      const res = await onSubmitAnswer(activeQuestion.id, opt);
      if (!res.ok) {
        playBonkSound();
        setFeedback({ ok: false, text: res.message || "Could not submit answer." });
        setSelectedOption(null);
        return;
      }

      if (res.correct) {
        playSnapSound();
        setCarPhase("solving");
        setFeedback({
          ok: true,
          text: sceneMeta.passBadge,
        });

        setTimeout(() => {
          playSuccessSound();
          setCarPhase("passing");
        }, 480);
      } else {
        playBonkSound();
        setCarPhase("failed_shake");
        setFeedback({
          ok: false,
          text: res.message || sceneMeta.failText,
        });
        setTimeout(() => {
          setCarPhase("waiting");
          setSelectedOption(null);
        }, 650);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  const obstacleCleared =
    carPhase === "solving" || carPhase === "passing" || state.status === "completed";

  const carLeftPct =
    carPhase === "approaching"
      ? 2
      : carPhase === "waiting" || carPhase === "failed_shake" || carPhase === "solving"
      ? 22
      : sceneType === "destination_reached"
      ? 68
      : 85;

  if (state.status === "completed" || state.status === "out_of_credits") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        {state.status === "completed" ? (
          <div className="space-y-3">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400 animate-bounce" />
            <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 h-44">
              <img
                src="/games/bridge-scene-5-finish.jpg"
                alt="Destination Plaza Celebration"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end justify-center pb-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1 text-xs font-black text-slate-950 shadow-lg">
                  <Flag className="h-3.5 w-3.5" /> DESTINATION REACHED — ROUND 1 COMPLETE!
                </span>
              </div>
            </div>
          </div>
        ) : (
          <ShieldAlert className="mx-auto h-16 w-16 text-amber-400" />
        )}
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {state.status === "completed"
            ? "Round 1 Complete! Full Road Journey Conquered!"
            : "Out of Credits in Round 1"}
        </h2>
        <p className="text-sm text-slate-300">
          Round 1 Score:{" "}
          <span className="font-bold text-emerald-300">
            {state.score_points} / 10 pts
          </span>{" "}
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
      {/* 5-Stage Continuous Journey Map Strip */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-slate-950/85 px-4 py-2.5 text-xs">
        <span className="font-bold text-amber-300">Journey Map:</span>
        <div className="flex flex-1 items-center gap-1.5 sm:gap-2 overflow-x-auto">
          {questions.map((q) => {
            const cur = q.question_order === state.current_question_order;
            const done = q.is_solved;
            return (
              <div
                key={q.id}
                className={`flex-1 min-w-[60px] rounded-xl border px-2 py-1 text-center font-mono-tech text-[10px] font-bold transition ${
                  done
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                    : cur
                    ? "border-amber-400 bg-amber-500/25 text-white ring-1 ring-amber-400/60"
                    : "border-slate-800 bg-slate-900/70 text-slate-500"
                }`}
              >
                {done ? `S${q.question_order} ✓` : `Scene ${q.question_order}`}
              </div>
            );
          })}
        </div>
      </div>

      {/* Large Unique Scene Environment */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-amber-400/45 shadow-2xl h-[270px] sm:h-[340px]">
        <img
          key={sceneType}
          src={sceneMeta.img}
          alt={sceneMeta.label}
          className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/35" />

        {/* Scene Label */}
        <div className="absolute top-3 left-3 z-20 rounded-full border border-white/25 bg-slate-950/85 px-3.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-md">
          {sceneMeta.label} ({state.current_question_order}/5)
        </div>

        {/* Dynamic Status Sign */}
        <div
          className={`absolute top-3 right-3 z-20 rounded-full border px-3.5 py-1 text-xs font-bold backdrop-blur-md transition ${
            obstacleCleared
              ? "border-emerald-400/60 bg-emerald-950/90 text-emerald-200"
              : "border-amber-400/50 bg-slate-950/85 text-amber-200"
          }`}
        >
          {obstacleCleared ? sceneMeta.passBadge : sceneMeta.waitBadge}
        </div>

        {/* ========= SCENE 1: BROKEN BRIDGE & RIVER ========= */}
        {sceneType === "broken_bridge" && (
          <>
            <div className="absolute bottom-0 left-0 w-[34%] h-[34%] border-t-4 border-slate-500 bg-gradient-to-b from-slate-700 to-stone-900">
              <div className="h-3 w-full bg-slate-900 border-b border-dashed border-amber-300/60" />
            </div>
            <div className="absolute bottom-0 right-0 w-[34%] h-[34%] border-t-4 border-slate-500 bg-gradient-to-b from-slate-700 to-stone-900">
              <div className="h-3 w-full bg-slate-900 border-b border-dashed border-amber-300/60" />
            </div>
            <div className="absolute bottom-[34%] left-[33%] w-[34%] h-12 flex items-end justify-center">
              <div className="w-[15%] h-5 bg-amber-800 border-t-4 border-amber-500" />
              <div className="relative flex-1 h-7 flex items-center justify-center">
                {!obstacleCleared ? (
                  <span
                    className={`rounded-full border border-rose-400/70 bg-rose-950/90 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200 ${
                      carPhase === "failed_shake" ? "animate-bounce" : ""
                    }`}
                  >
                    DAMAGED GAP
                  </span>
                ) : (
                  <div className="w-full h-5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 border-t-4 border-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.8)] animate-unlock flex items-center justify-around">
                    <span className="h-2 w-2 rounded-full bg-slate-900" />
                    <span className="h-2 w-2 rounded-full bg-slate-900" />
                    <span className="h-2 w-2 rounded-full bg-slate-900" />
                  </div>
                )}
              </div>
              <div className="w-[15%] h-5 bg-amber-800 border-t-4 border-amber-500" />
            </div>
            <div className="pointer-events-none absolute bottom-2 left-[34%] w-[32%] h-6 rounded-full bg-cyan-400/25 blur-md animate-pulse" />
          </>
        )}

        {/* ========= SCENE 2: POLICE CHECKPOINT & LIFTING TOLL BARRIER ========= */}
        {sceneType === "police_checkpoint" && (
          <>
            <div className="absolute bottom-0 inset-x-0 h-[28%] border-t-4 border-slate-500 bg-gradient-to-b from-slate-800 to-slate-950">
              <div className="mt-4 h-1.5 w-full border-t-2 border-dashed border-amber-300/75" />
            </div>
            {/* Police Officer SVG + Traffic Light + Animated Boom Gate */}
            <div className="absolute bottom-[28%] left-[52%] z-20 flex items-end gap-4">
              {/* Guard Post Pedestal & Pivoting Barrier Arm */}
              <div className="relative flex flex-col items-center">
                <div
                  className={`mb-1 h-4 w-4 rounded-full border-2 border-white shadow-lg ${
                    obstacleCleared ? "bg-emerald-400" : "bg-rose-500 animate-pulse"
                  }`}
                />
                <div className="h-14 w-5 rounded-t-lg bg-amber-500 border-2 border-slate-900" />
                {/* Animated Rotating Toll Barrier Arm */}
                <div
                  className="absolute top-5 left-2.5 h-3 w-36 sm:w-44 origin-left rounded-full border border-slate-900 transition-transform duration-700"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, #ef4444 0 14px, #ffffff 14px 28px)",
                    transform: obstacleCleared ? "rotate(-78deg)" : "rotate(0deg)",
                  }}
                />
              </div>

              {/* Police Officer Character Vector */}
              <svg viewBox="0 0 60 85" className="h-20 w-14 drop-shadow-lg" aria-label="Checkpoint Officer">
                <ellipse cx="30" cy="14" rx="13" ry="6" fill="#1e3a8a" />
                <rect x="20" y="7" width="20" height="8" rx="3" fill="#1d4ed8" />
                <circle cx="30" cy="24" r="10" fill="#fed7aa" />
                <circle cx="27" cy="23" r="1.3" fill="#0f172a" />
                <circle cx="33" cy="23" r="1.3" fill="#0f172a" />
                <rect x="19" y="34" width="22" height="28" rx="6" fill="#1e40af" />
                <rect x="27" y="38" width="6" height="6" rx="1" fill="#facc15" />
                <path
                  d={obstacleCleared ? "M41 38 L56 20" : "M41 40 L56 40"}
                  stroke="#fed7aa"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <rect x="21" y="62" width="7" height="18" fill="#0f172a" />
                <rect x="32" y="62" width="7" height="18" fill="#0f172a" />
              </svg>
            </div>
          </>
        )}

        {/* ========= SCENE 3: ROCKSLIDE RESCUE ========= */}
        {sceneType === "rockslide_rescue" && (
          <>
            <div className="absolute bottom-0 inset-x-0 h-[28%] border-t-4 border-stone-500 bg-gradient-to-b from-slate-800 to-stone-950">
              <div className="mt-4 h-1.5 w-full border-t-2 border-dashed border-amber-300/70" />
            </div>
            {/* Animated Boulders + Rescue Crew SVG */}
            <div className="absolute bottom-[28%] left-[48%] z-20 flex items-end gap-3">
              <div
                className={`flex items-end -space-x-3 transition-all duration-700 ${
                  obstacleCleared
                    ? "translate-x-24 -translate-y-4 scale-50 opacity-0"
                    : carPhase === "failed_shake"
                    ? "animate-bounce"
                    : ""
                }`}
              >
                <svg viewBox="0 0 120 75" className="h-20 w-32 drop-shadow-xl" aria-label="Rockslide Boulders">
                  <polygon points="10,72 28,25 58,28 70,72" fill="#78716c" stroke="#44403c" strokeWidth="3" />
                  <polygon points="48,72 68,14 98,22 112,72" fill="#57534e" stroke="#292524" strokeWidth="3" />
                  <polygon points="28,72 44,45 78,48 86,72" fill="#a8a29e" stroke="#44403c" strokeWidth="2.5" />
                </svg>
              </div>
              {/* Rescue Crew Worker */}
              <svg viewBox="0 0 60 85" className="h-20 w-14 drop-shadow-lg" aria-label="Rescue Engineer">
                <path d="M18 18 C18 8, 42 8, 42 18 Z" fill="#facc15" />
                <circle cx="30" cy="24" r="9.5" fill="#fed7aa" />
                <rect x="19" y="34" width="22" height="28" rx="5" fill="#ea580c" />
                <rect x="20" y="42" width="20" height="5" fill="#fde047" />
                <rect x="21" y="62" width="7" height="18" fill="#1e293b" />
                <rect x="32" y="62" width="7" height="18" fill="#1e293b" />
              </svg>
            </div>
          </>
        )}

        {/* ========= SCENE 4: ANIMAL CROSSING ========= */}
        {sceneType === "animal_crossing" && (
          <>
            <div className="absolute bottom-0 inset-x-0 h-[28%] border-t-4 border-amber-700/70 bg-gradient-to-b from-slate-800 to-slate-950">
              <div className="mt-4 h-1.5 w-full border-t-2 border-dashed border-amber-300/75" />
            </div>
            {/* Animated Crossing Deer Herd + Forest Sign */}
            <div className="absolute bottom-[28%] left-[48%] z-20 flex items-end gap-4">
              <div
                className={`flex items-end gap-2 transition-all duration-700 ${
                  obstacleCleared
                    ? "translate-x-28 -translate-y-12 scale-75 opacity-0"
                    : "animate-pulse"
                }`}
              >
                {/* Illustrated Stag + Fawn */}
                <svg viewBox="0 0 95 75" className="h-20 w-24 drop-shadow-xl" aria-label="Crossing Deer">
                  {/* Body */}
                  <ellipse cx="45" cy="44" rx="22" ry="12" fill="#b45309" />
                  {/* Neck & Head */}
                  <path d="M58 40 L68 18 L76 20 L67 44 Z" fill="#b45309" />
                  <ellipse cx="74" cy="20" rx="8" ry="5" fill="#d97706" />
                  {/* Antlers */}
                  <path d="M68 15 L63 4 M66 10 L71 6 M72 15 L77 5" stroke="#fde68a" strokeWidth="2.5" strokeLinecap="round" />
                  {/* Legs */}
                  <rect x="29" y="52" width="4" height="20" fill="#92400e" />
                  <rect x="38" y="52" width="4" height="20" fill="#78350f" />
                  <rect x="52" y="52" width="4" height="20" fill="#92400e" />
                  <rect x="60" y="52" width="4" height="20" fill="#78350f" />
                </svg>
              </div>
              <div className="rounded-lg border-2 border-amber-400 bg-amber-300 px-2 py-1 text-[10px] font-black text-slate-950 shadow">
                DEER XING
              </div>
            </div>
          </>
        )}

        {/* ========= SCENE 5: DESTINATION PLAZA FINISH LINE ========= */}
        {sceneType === "destination_reached" && (
          <>
            <div className="absolute bottom-0 inset-x-0 h-[28%] border-t-4 border-cyan-400/70 bg-gradient-to-b from-slate-800 to-slate-950">
              <div className="mt-4 h-1.5 w-full border-t-2 border-dashed border-amber-300/80" />
            </div>
            {/* Finish Arch Gate */}
            <div className="absolute bottom-[28%] right-[12%] z-20 flex flex-col items-center">
              <div
                className={`rounded-xl border-2 px-4 py-1.5 text-xs font-black shadow-xl transition-all ${
                  obstacleCleared
                    ? "border-emerald-300 bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 scale-110"
                    : "border-amber-300 bg-slate-950/90 text-amber-200"
                }`}
              >
                FINISH LINE
              </div>
              <div className="flex justify-between w-28">
                <div className="h-24 w-2.5 bg-gradient-to-b from-amber-400 to-purple-600" />
                <div className="h-24 w-2.5 bg-gradient-to-b from-amber-400 to-purple-600" />
              </div>
            </div>
          </>
        )}

        {/* Colourful Animated Adventure Sports Car */}
        <div
          className={`absolute z-30 transition-all ease-in-out ${
            carPhase === "passing" ? "duration-700" : "duration-500"
          } ${carPhase === "failed_shake" ? "animate-bounce" : ""}`}
          style={{
            bottom: sceneType === "broken_bridge" ? "34%" : "28%",
            left: `${carLeftPct}%`,
          }}
        >
          <svg
            viewBox="0 0 140 62"
            className="w-24 sm:w-32 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
            aria-label="Adventure Sports Car"
          >
            <path
              d="M12 38 L22 22 C26 15 36 12 48 12 L84 12 C96 12 106 18 114 26 L130 30 C135 31 137 35 137 40 L137 45 L10 45 Z"
              fill="url(#journeyCarGrad)"
              stroke="#e0f2fe"
              strokeWidth="2"
            />
            <defs>
              <linearGradient id="journeyCarGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="55%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <path d="M42 16 L80 16 L96 27 L34 27 Z" fill="#bae6fd" opacity="0.92" />
            <rect x="20" y="32" width="102" height="4" rx="2" fill="#fbbf24" />
            <circle cx="132" cy="36" r="4" fill="#fef08a" />
            {carPhase === "waiting" && (
              <polygon points="135,34 175,24 175,48" fill="#fef08a" opacity="0.28" />
            )}
            <circle
              cx="13"
              cy="37"
              r="3.5"
              fill={carPhase === "waiting" ? "#ef4444" : "#f97316"}
            />
            <circle cx="36" cy="46" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
            <circle cx="36" cy="46" r="4" fill="#38bdf8" />
            <circle cx="106" cy="46" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
            <circle cx="106" cy="46" r="4" fill="#38bdf8" />
          </svg>
        </div>
      </div>

      {/* Python Question Panel (NO TIMER in Bridge Builder!) */}
      {activeQuestion && (
        <CodingQuestionPanel
          question={activeQuestion}
          hintCost={config.hint_cost}
          remainingCredits={state.remaining_credits}
          busy={busy || carPhase === "approaching" || carPhase === "solving" || carPhase === "passing"}
          lockedMessage={
            carPhase === "approaching"
              ? "Driving into next landscape scene..."
              : carPhase === "solving" || carPhase === "passing"
              ? "Path cleared! Driving onward to next checkpoint..."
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
