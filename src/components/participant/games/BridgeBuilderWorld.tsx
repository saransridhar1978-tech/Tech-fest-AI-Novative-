"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Flag, Sparkles } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import { playBonkSound, playSnapSound, playSuccessSound } from "@/lib/sound";

type CarPhase =
  | "travelling"
  | "waiting"
  | "resolving"
  | "crossing"
  | "failed_shake";

interface Waypoint {
  s: number;
  x: number;
  y: number;
}

// Single continuous winding mountain highway from valley river gorge up switchback bends to the summit plaza (3600x460 world)
const ROAD_WAYPOINTS: Waypoint[] = [
  { s: 0, x: 40, y: 365 },
  { s: 80, x: 250, y: 345 }, // Stop 1: Before Broken Bridge (x=250)
  { s: 185, x: 560, y: 345 }, // Across Bridge
  { s: 255, x: 780, y: 370 }, // Valley dip curve
  { s: 330, x: 1030, y: 300 }, // Climb up toward Police Plateau
  { s: 380, x: 1180, y: 292 }, // Stop 2: Police Checkpoint (x=1180)
  { s: 470, x: 1470, y: 295 }, // Past gate
  { s: 540, x: 1650, y: 338 }, // Winding bend
  { s: 610, x: 1860, y: 252 }, // Stop 3: Cliffside Rockslide (x=1860)
  { s: 700, x: 2150, y: 255 }, // Past rockslide pass
  { s: 765, x: 2350, y: 298 }, // Autumn bend
  { s: 825, x: 2530, y: 272 }, // Stop 4: Deer Crossing (x=2530)
  { s: 905, x: 2800, y: 272 }, // Past meadow
  { s: 955, x: 2980, y: 235 }, // Final mountain ascent
  { s: 1000, x: 3180, y: 222 }, // Stop 5: Summit Finish Approach (x=3180)
  { s: 1080, x: 3440, y: 222 }, // Crossed Finish Line!
];

const STOP_DISTANCES: Record<number, number> = {
  1: 80,
  2: 380,
  3: 610,
  4: 825,
  5: 1000,
};

const PASS_TARGET_DISTANCES: Record<number, number> = {
  1: 230,
  2: 495,
  3: 725,
  4: 920,
  5: 1075,
};

const OBSTACLE_LABELS: Record<
  number,
  { name: string; waitBadge: string; clearBadge: string }
> = {
  1: {
    name: "Obstacle 1 • Broken River Bridge",
    waitBadge: "BROKEN BRIDGE AHEAD — SOLVE PYTHON TO REPAIR!",
    clearBadge: "ENGINEERS REPAIRED BRIDGE! CROSSING RIVER!",
  },
  2: {
    name: "Obstacle 2 • Mountain Police Checkpoint",
    waitBadge: "TOLL GATE CLOSED — SOLVE PYTHON INSPECTION!",
    clearBadge: "OFFICER APPROVED! GATE LIFTING!",
  },
  3: {
    name: "Obstacle 3 • Cliffside Rockslide",
    waitBadge: "ROCKSLIDE BLOCKING PASS — SOLVE PYTHON TO CLEAR!",
    clearBadge: "RESCUE CREW CLEARED BOULDERS! CLIMBING!",
  },
  4: {
    name: "Obstacle 4 • Alpine Wildlife Crossing",
    waitBadge: "DEER CROSSING ROAD — SOLVE PYTHON SAFELY!",
    clearBadge: "ANIMALS CROSSED SAFELY! CONTINUING!",
  },
  5: {
    name: "Obstacle 5 • Mountain Summit Finish",
    waitBadge: "FINAL FINISH ARCH — SOLVE PYTHON TO WIN!",
    clearBadge: "DESTINATION REACHED! ROUND 1 COMPLETE!",
  },
};

function sampleRoad(s: number): { x: number; y: number; angle: number } {
  const clamped = Math.max(0, Math.min(1080, s));
  for (let i = 0; i < ROAD_WAYPOINTS.length - 1; i++) {
    const a = ROAD_WAYPOINTS[i];
    const b = ROAD_WAYPOINTS[i + 1];
    if (clamped >= a.s && clamped <= b.s) {
      const span = Math.max(1, b.s - a.s);
      const t = (clamped - a.s) / span;
      // Smoothstep easing on slopes feels silky without sudden pitch jerks
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      return { x, y, angle };
    }
  }
  const last = ROAD_WAYPOINTS[ROAD_WAYPOINTS.length - 1];
  return { x: last.x, y: last.y, angle: 0 };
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
    question_closed?: boolean;
    message?: string;
    round_completed?: boolean;
  }>;
  onUseHint: (questionId: string) => Promise<{ ok: boolean; message?: string }>;
  onCompletedExit: () => void;
}) {
  const { config, state, questions } = bundle;
  const activeQuestion =
    questions.find((q) => q.question_order === state.current_question_order) ??
    questions[questions.length - 1];

  const currentOrder = Math.max(1, Math.min(5, activeQuestion?.question_order || 1));

  // Track which obstacles have visually resolved (persisted across renders & from server solved/closed state)
  const solvedOrders = useMemo(() => {
    const set = new Set<number>();
    for (const q of questions) {
      if (q.is_solved || q.question_closed) set.add(q.question_order);
    }
    return set;
  }, [questions]);

  const initialS =
    state.status === "completed"
      ? 1075
      : currentOrder === 1
      ? 10
      : STOP_DISTANCES[currentOrder] - 85;

  const [carS, setCarS] = useState<number>(initialS);
  const [carPhase, setCarPhase] = useState<CarPhase>("travelling");
  const [resolvingOrder, setResolvingOrder] = useState<number | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const carSRef = useRef(carS);
  carSRef.current = carS;
  const inFlightRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(920);

  useEffect(() => {
    const measure = () => {
      if (viewportRef.current) {
        setViewportWidth(viewportRef.current.clientWidth);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const animateCarTo = (targetS: number, durationMs: number, onDone?: () => void) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const startS = carSRef.current;
    if (Math.abs(targetS - startS) < 1) {
      setCarS(targetS);
      onDone?.();
      return;
    }
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / durationMs);
      // Smooth cubic in-out easing for natural braking & acceleration
      const eased =
        rawT < 0.5
          ? 4 * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      const next = startS + (targetS - startS) * eased;
      carSRef.current = next;
      setCarS(next);
      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        onDone?.();
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Drive the SAME car smoothly up to the active obstacle checkpoint whenever order changes
  useEffect(() => {
    if (state.status === "completed") return;
    setSelectedOption(null);
    const targetStop = STOP_DISTANCES[currentOrder] ?? 80;
    const distance = Math.abs(targetStop - carSRef.current);
    if (distance < 3) {
      setCarPhase("waiting");
      return;
    }
    setCarPhase("travelling");
    const dur = Math.min(1500, Math.max(650, distance * 4.2));
    animateCarTo(targetStop, dur, () => {
      setCarPhase("waiting");
    });
    // Track continuous journey stop targets
  }, [activeQuestion?.id, currentOrder, state.status]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || inFlightRef.current || !activeQuestion || carPhase !== "waiting") {
      return;
    }
    inFlightRef.current = true;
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
        setResolvingOrder(currentOrder);
        setCarPhase("resolving");
        setFeedback({
          ok: true,
          text: res.message || OBSTACLE_LABELS[currentOrder].clearBadge,
        });

        setTimeout(() => {
          playSuccessSound();
          setCarPhase("crossing");
          const passDist = PASS_TARGET_DISTANCES[currentOrder] ?? 1075;
          animateCarTo(passDist, 820, () => {
            setResolvingOrder(null);
          });
        }, 520);
      } else if (res.question_closed) {
        // 3 wrong attempts: close this question and drive past obstacle cleanly
        playBonkSound();
        setResolvingOrder(currentOrder);
        setCarPhase("crossing");
        setFeedback({
          ok: false,
          text: res.message || "3 wrong attempts — advancing past obstacle (0 pts).",
        });
        const passDist = PASS_TARGET_DISTANCES[currentOrder] ?? 1075;
        animateCarTo(passDist, 820, () => {
          setResolvingOrder(null);
        });
      } else {
        playBonkSound();
        setCarPhase("failed_shake");
        setFeedback({
          ok: false,
          text: res.message || "Incorrect! Check the Python code carefully.",
        });
        setTimeout(() => {
          setCarPhase("waiting");
          setSelectedOption(null);
        }, 620);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  if (state.status === "completed") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400 animate-bounce" />
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          Mountain Journey Complete! Bridge Builder Conquered!
        </h2>
        <p className="text-sm text-slate-300">
          Your car drove smoothly from the valley river all the way to AI NOVATIVE Summit!
        </p>
        <p className="text-base text-slate-200">
          Round 1 Score:{" "}
          <span className="font-mono-tech font-extrabold text-emerald-300">
            {state.score_points} / {state.max_points} pts
          </span>
        </p>
        <button
          type="button"
          onClick={onCompletedExit}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-xl hover:brightness-110"
        >
          <Sparkles className="h-4 w-4" /> Continue to Round 2: Snakes & Ladders
        </button>
      </div>
    );
  }

  const carPose = sampleRoad(carS);
  const wheelAngle = carS * 14;
  const worldPixelWidth = 2650;
  const maxCameraOffset = Math.max(0, worldPixelWidth - viewportWidth);
  const carSvgRatioX = carPose.x / 3600;
  const desiredCameraX = carSvgRatioX * worldPixelWidth - viewportWidth * 0.34;
  const cameraTranslateX = Math.max(0, Math.min(maxCameraOffset, desiredCameraX));

  const isCleared = (order: number) =>
    solvedOrders.has(order) || resolvingOrder === order;

  const activeMeta = OBSTACLE_LABELS[currentOrder] || OBSTACLE_LABELS[1];
  const currentResolvingOrCleared =
    carPhase === "resolving" || carPhase === "crossing" || isCleared(currentOrder);

  // Full continuous mountain road SVG path matching waypoints smoothly
  const roadPathD = ROAD_WAYPOINTS.map((w, idx) =>
    `${idx === 0 ? "M" : "L"} ${w.x} ${w.y}`
  ).join(" ");

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Continuous Mountain Journey Progress Bar */}
      <div className="rounded-2xl border border-amber-400/35 bg-slate-950/85 p-3 shadow-xl">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-300">
            <Flag className="h-3.5 w-3.5" />
            Continuous Mountain Highway • Checkpoint {currentOrder} of {questions.length}
          </span>
          <span className="font-mono-tech font-bold text-emerald-300">
            Score: {state.score_points} / {state.max_points} pts
          </span>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {questions.map((q) => {
            const cur = q.question_order === currentOrder;
            return (
              <div
                key={q.id}
                className={`flex-1 min-w-[78px] rounded-xl border px-2 py-1.5 text-center font-mono-tech text-[10px] font-bold transition ${
                  q.is_solved
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                    : q.question_closed
                    ? "border-slate-600 bg-slate-800/80 text-slate-400"
                    : cur
                    ? "border-amber-400 bg-amber-500/25 text-white ring-1 ring-amber-400/60"
                    : "border-slate-800 bg-slate-900/70 text-slate-500"
                }`}
              >
                {q.is_solved
                  ? `Stop ${q.question_order} (+${q.points_awarded})`
                  : q.question_closed
                  ? `Stop ${q.question_order} (0)`
                  : `Stop ${q.question_order}`}
              </div>
            );
          })}
        </div>
      </div>

      {/* SINGLE CONTINUOUS PANORAMIC MOUNTAIN-ROAD CAMERA VIEWPORT */}
      <div
        ref={viewportRef}
        className="relative overflow-hidden rounded-3xl border-2 border-amber-400/45 bg-gradient-to-b from-[#0b1332] via-[#1b295e] to-[#23325b] shadow-2xl h-[290px] sm:h-[360px]"
      >
        {/* Top Overlay HUD Badges (Stay Fixed in Camera Window) */}
        <div className="absolute top-3 left-3 z-30 rounded-full border border-white/20 bg-slate-950/85 px-3.5 py-1 text-[11px] sm:text-xs font-bold text-amber-200 backdrop-blur-md">
          {activeMeta.name}
        </div>
        <div
          className={`absolute top-3 right-3 z-30 max-w-[60%] truncate rounded-full border px-3.5 py-1 text-[11px] sm:text-xs font-bold backdrop-blur-md transition ${
            currentResolvingOrCleared
              ? "border-emerald-400/60 bg-emerald-950/90 text-emerald-200"
              : "border-amber-400/50 bg-slate-950/85 text-amber-200"
          }`}
        >
          {currentResolvingOrCleared ? activeMeta.clearBadge : activeMeta.waitBadge}
        </div>

        {/* Continuous Panning World Track (NEVER swaps images or resets!) */}
        <div
          className="relative h-full will-change-transform"
          style={{
            width: `${worldPixelWidth}px`,
            transform: `translate3d(-${cameraTranslateX}px, 0, 0)`,
          }}
        >
          <svg
            viewBox="0 0 3600 460"
            preserveAspectRatio="none"
            className="h-full w-full block select-none"
            aria-label="Continuous Mountain Road Adventure World"
          >
            <defs>
              <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="48%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#312e81" />
              </linearGradient>
              <linearGradient id="farMtGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>
              <linearGradient id="midHillGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e3a5f" />
                <stop offset="100%" stopColor="#0f293a" />
              </linearGradient>
              <linearGradient id="valleyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#14532d" />
                <stop offset="100%" stopColor="#052e16" />
              </linearGradient>
              <linearGradient id="riverGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0284c7" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0369a1" />
              </linearGradient>
              <linearGradient id="carBodyGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="55%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>

            {/* Continuous Sky & Golden Mountain Sun */}
            <rect width="3600" height="460" fill="url(#skyGrad)" />
            <circle cx="520" cy="86" r="34" fill="#fde68a" opacity="0.22" />
            <circle cx="520" cy="86" r="22" fill="#fef08a" opacity="0.9" />
            <circle cx="2980" cy="78" r="42" fill="#a855f7" opacity="0.16" />

            {/* Soft Drifting Clouds */}
            {[260, 740, 1320, 1980, 2580, 3160].map((cx, idx) => (
              <g key={cx} opacity="0.35">
                <ellipse cx={cx} cy={62 + (idx % 2) * 24} rx="62" ry="16" fill="#e0f2fe" />
                <ellipse cx={cx + 28} cy={55 + (idx % 2) * 24} rx="40" ry="14" fill="#f8fafc" />
              </g>
            ))}

            {/* Continuous Far Himalayan Mountain Range */}
            <path
              d="M0 320 L180 175 L360 250 L580 130 L820 235 L1060 110 L1320 220 L1580 95 L1860 190 L2120 88 L2420 195 L2700 105 L2980 165 L3280 78 L3600 185 L3600 460 L0 460 Z"
              fill="url(#farMtGrad)"
            />
            {/* Snow Caps */}
            {[
              "M580 130 L535 162 L580 156 L622 165 Z",
              "M1060 110 L1010 148 L1060 140 L1108 150 Z",
              "M1580 95 L1522 138 L1582 128 L1636 140 Z",
              "M2120 88 L2062 132 L2122 124 L2178 134 Z",
              "M2700 105 L2646 144 L2700 138 L2752 146 Z",
              "M3280 78 L3220 120 L3282 112 L3338 122 Z",
            ].map((d, i) => (
              <path key={i} d={d} fill="#e2e8f0" opacity="0.82" />
            ))}

            {/* Mid-ground Winding Ridge */}
            <path
              d="M0 365 Q280 280 560 325 T1140 272 T1740 245 T2380 265 T3020 205 L3600 220 L3600 460 L0 460 Z"
              fill="url(#midHillGrad)"
            />

            {/* Foreground Mountain Slope & Forest Floor */}
            <path
              d="M0 365 L290 345 L335 450 L545 450 L590 345 L780 370 L1030 300 L1470 295 L1650 338 L1860 252 L2150 255 L2350 298 L2800 272 L2980 235 L3600 222 L3600 460 L0 460 Z"
              fill="url(#valleyGrad)"
            />

            {/* Winding Background Trees Across Entire Highway */}
            {[
              110, 170, 680, 740, 890, 960, 1380, 1520, 1730, 2240, 2320, 2670, 2740, 2890, 3040, 3490,
            ].map((tx, idx) => {
              const pt = sampleRoad((tx / 3600) * 1080);
              const ty = pt.y - 18;
              const isAutumn = tx > 2200 && tx < 2900;
              return (
                <g key={tx} transform={`translate(${tx}, ${ty})`}>
                  <rect x="-4" y="-6" width="8" height="22" fill="#451a03" />
                  <polygon
                    points={`0,-54 -20,-12 20,-12`}
                    fill={isAutumn ? (idx % 2 === 0 ? "#d97706" : "#b45309") : "#15803d"}
                  />
                  <polygon
                    points={`0,-70 -14,-32 14,-32`}
                    fill={isAutumn ? "#f59e0b" : "#16a34a"}
                  />
                </g>
              );
            })}

            {/* ======== ZONE 1: RIVER GORGE & BROKEN/REPAIRED BRIDGE ======== */}
            <path
              d="M320 355 Q440 385 570 355 L610 460 L290 460 Z"
              fill="url(#riverGrad)"
            />
            <path
              d="M340 412 Q445 398 550 418"
              fill="none"
              stroke="#bae6fd"
              strokeWidth="4"
              strokeDasharray="16 12"
              opacity="0.7"
            />
            {/* Bridge Piers */}
            <rect x="330" y="346" width="16" height="82" fill="#64748b" />
            <rect x="525" y="346" width="16" height="82" fill="#64748b" />
            <path d="M295 345 L360 345" stroke="#475569" strokeWidth="14" />
            <path d="M510 345 L575 345" stroke="#475569" strokeWidth="14" />

            {/* Continuous Mountain Asphalt Road (Skipping the broken gap until Obstacle 1 clears!) */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#1e293b"
              strokeWidth="36"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d={roadPathD}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.5"
              strokeDasharray="18 16"
              opacity="0.75"
            />

            {/* Broken Bridge Overlay Mask OR Glowing Repaired Span */}
            {!isCleared(1) ? (
              <g>
                {/* Open Water Gap Mask */}
                <rect x="362" y="324" width="146" height="44" fill="url(#riverGrad)" opacity="0.92" />
                <path d="M362 345 L385 338 L378 352" stroke="#94a3b8" strokeWidth="5" fill="none" />
                <path d="M508 345 L485 339 L492 353" stroke="#94a3b8" strokeWidth="5" fill="none" />
                {/* Construction Workers on Left Abutment */}
                <g transform="translate(310, 308)">
                  <rect x="-5" y="8" width="10" height="16" rx="2" fill="#eab308" />
                  <circle cx="0" cy="2" r="5.5" fill="#fde68a" />
                  <path d="M-7 0 Q0 -9 7 0 Z" fill="#f97316" />
                </g>
                <g transform="translate(435, 316)">
                  <rect x="-38" y="0" width="76" height="18" rx="9" fill="#9f1239" stroke="#fda4af" strokeWidth="1.5" />
                  <text x="0" y="12" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="bold">
                    BROKEN SPAN
                  </text>
                </g>
              </g>
            ) : (
              <g>
                <rect
                  x="358"
                  y="327"
                  width="154"
                  height="26"
                  rx="4"
                  fill="#0f172a"
                  stroke="#38bdf8"
                  strokeWidth="3"
                />
                <path d="M364 345 L506 345" stroke="#fbbf24" strokeWidth="3" strokeDasharray="14 10" />
                {/* Bridge Cable Truss */}
                <path d="M358 328 L435 285 L512 328" fill="none" stroke="#38bdf8" strokeWidth="3" />
                <line x1="435" y1="285" x2="435" y2="328" stroke="#fbbf24" strokeWidth="3" />
              </g>
            )}

            {/* ======== ZONE 2: POLICE CHECKPOINT & LIFTING TOLL BARRIER ======== */}
            <g transform="translate(1285, 212)">
              {/* Guard Booth */}
              <rect x="20" y="18" width="54" height="58" rx="6" fill="#1e3a8a" stroke="#93c5fd" strokeWidth="2.5" />
              <rect x="28" y="28" width="38" height="22" rx="3" fill="#bae6fd" />
              <rect x="14" y="12" width="66" height="9" rx="3" fill="#2563eb" />
              {/* Traffic Light */}
              <rect x="-12" y="12" width="16" height="36" rx="4" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <circle cx="-4" cy="23" r="4.5" fill={isCleared(2) ? "#334155" : "#ef4444"} />
              <circle cx="-4" cy="37" r="4.5" fill={isCleared(2) ? "#10b981" : "#334155"} />
              {/* Police Officer */}
              <g transform="translate(-32, 34)">
                <rect x="-6" y="14" width="12" height="22" rx="3" fill="#1d4ed8" />
                <circle cx="0" cy="6" r="6" fill="#fde68a" />
                <rect x="-7" y="-2" width="14" height="5" rx="2" fill="#1e293b" />
                {/* Waving Arm */}
                <line
                  x1="6"
                  y1="18"
                  x2={isCleared(2) ? 16 : 12}
                  y2={isCleared(2) ? 4 : 20}
                  stroke="#93c5fd"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </g>
              {/* Animated Pivoting Toll Gate Arm */}
              <rect x="-4" y="54" width="14" height="24" rx="3" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
              <g
                transform={`translate(3, 56) rotate(${isCleared(2) ? -75 : 0})`}
                style={{ transition: "transform 0.65s ease-out" }}
              >
                <rect x="-110" y="-4" width="110" height="8" rx="4" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
                <rect x="-92" y="-3" width="16" height="6" fill="#ffffff" />
                <rect x="-56" y="-3" width="16" height="6" fill="#ffffff" />
                <rect x="-22" y="-3" width="14" height="6" fill="#ffffff" />
              </g>
            </g>

            {/* ======== ZONE 3: CLIFFSIDE ROCKSLIDE & RESCUE CREW ======== */}
            <path d="M1880 120 L2080 120 L2130 250 L1850 250 Z" fill="#475569" opacity="0.6" />
            <g
              transform={isCleared(3) ? "translate(20, -45)" : "translate(0, 0)"}
              opacity={isCleared(3) ? 0.12 : 1}
              style={{ transition: "all 0.6s ease-out" }}
            >
              <polygon points="1930,262 1958,216 1994,264" fill="#78716c" stroke="#d6d3d1" strokeWidth="2" />
              <polygon points="1968,266 2002,226 2036,266" fill="#57534e" stroke="#a8a29e" strokeWidth="2" />
              <circle cx="1950" cy="252" r="16" fill="#64748b" stroke="#cbd5e1" strokeWidth="2" />
            </g>
            {/* Rescue Crew in Orange Safety Gear */}
            <g transform="translate(2048, 206)">
              <rect x="-6" y="14" width="12" height="22" rx="3" fill="#ea580c" />
              <circle cx="0" cy="6" r="6" fill="#fde68a" />
              <path d="M-7 2 Q0 -7 7 2 Z" fill="#facc15" />
            </g>

            {/* ======== ZONE 4: ALPINE ANIMAL CROSSING (DEER FAMILY) ======== */}
            <g transform="translate(2635, 224)">
              {/* Crossing Sign */}
              <rect x="65" y="-10" width="4" height="36" fill="#94a3b8" />
              <polygon points="67,-34 83,-18 67,-2 51,-18" fill="#fbbf24" stroke="#0f172a" strokeWidth="2" />
              {/* Deer Family Moving Off Road on Solve */}
              <g
                transform={isCleared(4) ? "translate(78, -42)" : "translate(0, 0)"}
                opacity={isCleared(4) ? 0.72 : 1}
                style={{ transition: "all 0.7s ease-out" }}
              >
                {/* Stag */}
                <ellipse cx="0" cy="24" rx="16" ry="8" fill="#b45309" />
                <line x1="-8" y1="30" x2="-10" y2="44" stroke="#92400e" strokeWidth="3" />
                <line x1="8" y1="30" x2="10" y2="44" stroke="#92400e" strokeWidth="3" />
                <circle cx="15" cy="12" r="5" fill="#d97706" />
                <path d="M15 7 L19 0 M16 5 L12 0" stroke="#fef3c7" strokeWidth="1.6" />
                {/* Fawn */}
                <ellipse cx="32" cy="29" rx="10" ry="6" fill="#d97706" />
                <line x1="27" y1="34" x2="26" y2="44" stroke="#b45309" strokeWidth="2.5" />
                <line x1="36" y1="34" x2="37" y2="44" stroke="#b45309" strokeWidth="2.5" />
                <circle cx="40" cy="21" r="4" fill="#f59e0b" />
              </g>
            </g>

            {/* ======== ZONE 5: SUMMIT FINISH LINE ARCH & CELEBRATION ======== */}
            <g transform="translate(3335, 118)">
              <rect x="-52" y="18" width="10" height="88" fill="#fbbf24" />
              <rect x="42" y="18" width="10" height="88" fill="#fbbf24" />
              <rect
                x="-64"
                y="0"
                width="128"
                height="28"
                rx="8"
                fill={isCleared(5) ? "#10b981" : "#1e1b4b"}
                stroke="#fde047"
                strokeWidth="3"
              />
              <text
                x="0"
                y="18"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="12"
                fontWeight="bold"
              >
                FINISH LINE
              </text>
              {/* Confetti Sparks when Solved */}
              {isCleared(5) && (
                <g>
                  <circle cx="-40" cy="-22" r="5" fill="#fde047" />
                  <circle cx="0" cy="-32" r="6" fill="#38bdf8" />
                  <circle cx="44" cy="-20" r="5" fill="#f43f5e" />
                </g>
              )}
            </g>

            {/* ======== THE ONE PERSISTENT ANIMATED ADVENTURE CAR ======== */}
            <g
              transform={`translate(${carPose.x}, ${carPose.y - 26}) rotate(${carPose.angle})`}
              className={carPhase === "failed_shake" ? "animate-bounce" : ""}
            >
              <g transform="translate(-56, -24)">
                {/* Subtle road shadow */}
                <ellipse cx="58" cy="48" rx="48" ry="6" fill="#000000" opacity="0.45" />
                {/* Sleek car chassis */}
                <path
                  d="M10 34 L20 18 C24 11 34 8 46 8 L82 8 C94 8 104 14 112 22 L126 26 C131 27 133 31 133 36 L133 41 L8 41 Z"
                  fill="url(#carBodyGrad)"
                  stroke="#e0f2fe"
                  strokeWidth="2"
                />
                {/* Windshield & Roof Glass */}
                <path d="M40 12 L78 12 L94 23 L32 23 Z" fill="#bae6fd" opacity="0.92" />
                <rect x="18" y="28" width="100" height="4" rx="2" fill="#fbbf24" />
                {/* Headlight Beam when Stopped at Obstacle */}
                <circle cx="128" cy="32" r="4" fill="#fef08a" />
                {carPhase === "waiting" && (
                  <polygon points="131,30 175,20 175,44" fill="#fef08a" opacity="0.25" />
                )}
                {/* Brake Light */}
                <circle
                  cx="11"
                  cy="33"
                  r="3.5"
                  fill={carPhase === "waiting" ? "#ef4444" : "#f97316"}
                />
                {/* Rear Wheel with Rotating Spoke Cross */}
                <g transform={`translate(34, 42) rotate(${wheelAngle})`}>
                  <circle cx="0" cy="0" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
                  <circle cx="0" cy="0" r="4.5" fill="#38bdf8" />
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#cbd5e1" strokeWidth="1.5" />
                  <line x1="0" y1="-8" x2="0" y2="8" stroke="#cbd5e1" strokeWidth="1.5" />
                </g>
                {/* Front Wheel with Rotating Spoke Cross */}
                <g transform={`translate(102, 42) rotate(${wheelAngle})`}>
                  <circle cx="0" cy="0" r="11" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
                  <circle cx="0" cy="0" r="4.5" fill="#38bdf8" />
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#cbd5e1" strokeWidth="1.5" />
                  <line x1="0" y1="-8" x2="0" y2="8" stroke="#cbd5e1" strokeWidth="1.5" />
                </g>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Python Question Panel (NO TIMER in Bridge Builder!) */}
      {activeQuestion && (
        <CodingQuestionPanel
          question={activeQuestion}
          hintCost={config.hint_cost}
          busy={busy || carPhase !== "waiting"}
          lockedMessage={
            carPhase === "travelling"
              ? "Driving along the mountain road to the next obstacle..."
              : carPhase === "resolving" || carPhase === "crossing"
              ? "Obstacle cleared! Continuing mountain journey..."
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
