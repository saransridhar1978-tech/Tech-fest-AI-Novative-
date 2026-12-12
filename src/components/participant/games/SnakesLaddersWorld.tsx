"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, CheckCircle2, ShieldAlert, Coins, Gem } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import { playBonkSound, playStepSound, playSuccessSound } from "@/lib/sound";

function tileCenterPct(tileNum: number): { x: number; y: number } {
  const t = Math.max(1, Math.min(30, tileNum));
  const rowFromBottom = Math.floor((t - 1) / 6);
  const rowFromTop = 4 - rowFromBottom;
  const rawCol = (t - 1) % 6;
  const col = rowFromBottom % 2 === 1 ? 5 - rawCol : rawCol;
  return {
    x: ((col + 0.5) / 6) * 100,
    y: ((rowFromTop + 0.5) / 5) * 100,
  };
}

const BOARD_TILES_TOP_TO_BOTTOM: number[] = (() => {
  const list: number[] = [];
  for (let rowTop = 0; rowTop < 5; rowTop++) {
    const rowBottom = 4 - rowTop;
    const base = rowBottom * 6 + 1;
    for (let col = 0; col < 6; col++) {
      const tile = rowBottom % 2 === 1 ? base + (5 - col) : base + col;
      list.push(tile);
    }
  }
  return list;
})();

const LADDERS: Array<{ from: number; to: number; color: string }> = [
  { from: 4, to: 9, color: "#fbbf24" },
  { from: 15, to: 22, color: "#22d3ee" },
  { from: 27, to: 30, color: "#facc15" },
];

// Realistic Jungle Serpents with anatomical curve points & scale palettes
const REALISTIC_SNAKES: Array<{
  head: number;
  tail: number;
  bodyColor: string;
  bellyColor: string;
  spotColor: string;
  curveOffset: number;
  name: string;
}> = [
  {
    head: 12,
    tail: 6,
    bodyColor: "#166534", // Deep forest python emerald
    bellyColor: "#86efac",
    spotColor: "#14532d",
    curveOffset: 11,
    name: "Emerald Tree Viper",
  },
  {
    head: 25,
    tail: 18,
    bodyColor: "#9a3412", // Copperband jungle cobra
    bellyColor: "#fdba74",
    spotColor: "#451a03",
    curveOffset: -12,
    name: "Copper Jungle Cobra",
  },
];

// Decorative adventure elements between checkpoints (never affect scoring)
const DECOR_TILES: Record<number, { type: "coin" | "chest" | "leaf"; label: string }> = {
  2: { type: "coin", label: "Gold Coin" },
  7: { type: "leaf", label: "Jungle Fern" },
  10: { type: "chest", label: "Treasure Chest" },
  14: { type: "coin", label: "Gold Coin" },
  20: { type: "chest", label: "Treasure Chest" },
  23: { type: "leaf", label: "Jungle Vine" },
  28: { type: "coin", label: "Victory Coin" },
};

type BoardPhase =
  | "rolling"
  | "moving"
  | "at_checkpoint"
  | "climbing_ladder"
  | "passing_snake"
  | "snake_bite";

export function SnakesLaddersWorld({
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
    board_tile?: number;
    message?: string;
  }>;
  onUseHint: (questionId: string) => Promise<{ ok: boolean; message?: string }>;
  onCompletedExit: () => void;
}) {
  const { config, state, questions } = bundle;
  const activeQuestion =
    questions.find((q) => q.question_order === state.current_question_order) ??
    questions[questions.length - 1];

  const meta = (activeQuestion?.checkpoint_meta || {}) as Record<string, unknown>;
  const checkpointType = String(meta.checkpoint_type || "ladder");
  const checkpointTile = Number(meta.checkpoint_tile || 4);
  const passTile = Number(meta.pass_tile || checkpointTile);
  const failTile = Number(meta.fail_tile || Math.max(1, checkpointTile - 4));

  const [displayTile, setDisplayTile] = useState<number>(
    Math.max(1, state.board_tile || 1)
  );
  const [diceFace, setDiceFace] = useState<number>(4);
  const [phase, setPhase] = useState<BoardPhase>("at_checkpoint");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [adventureBanner, setAdventureBanner] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const animSeqRef = useRef(0);
  const displayTileRef = useRef(displayTile);
  displayTileRef.current = displayTile;

  // Deterministic, non-freezing automatic dice roll & hop to the next checkpoint
  useEffect(() => {
    if (state.status === "completed" || state.status === "out_of_credits") return;
    const seqId = ++animSeqRef.current;
    let cancelled = false;
    setSelectedOption(null);

    const runStep = async () => {
      const startFrom = Math.min(Math.max(1, state.board_tile || displayTileRef.current), checkpointTile);
      if (startFrom >= checkpointTile) {
        setDisplayTile(checkpointTile);
        setPhase("at_checkpoint");
        return;
      }

      setDisplayTile(startFrom);
      setPhase("rolling");
      const neededRoll = Math.min(6, Math.max(1, checkpointTile - startFrom));
      for (let f = 0; f < 4; f++) {
        if (cancelled || animSeqRef.current !== seqId) return;
        setDiceFace(((f * 2) % 6) + 1);
        await new Promise((r) => setTimeout(r, 70));
      }
      if (cancelled || animSeqRef.current !== seqId) return;
      setDiceFace(neededRoll);
      setPhase("moving");

      for (let t = startFrom + 1; t <= checkpointTile; t++) {
        if (cancelled || animSeqRef.current !== seqId) return;
        playStepSound(t);
        setDisplayTile(t);
        if (DECOR_TILES[t]) {
          setAdventureBanner(`Found ${DECOR_TILES[t].label} on Tile ${t}!`);
        }
        await new Promise((r) => setTimeout(r, 145));
      }
      if (!cancelled && animSeqRef.current === seqId) {
        setAdventureBanner(null);
        setPhase("at_checkpoint");
      }
    };

    runStep();
    return () => {
      cancelled = true;
    };
  }, [activeQuestion?.id, state.status, checkpointTile]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || inFlightRef.current || !activeQuestion || phase !== "at_checkpoint") {
      return;
    }
    inFlightRef.current = true;
    const seqId = ++animSeqRef.current;
    setSelectedOption(opt);
    setFeedback(null);

    try {
      const res = await onSubmitAnswer(activeQuestion.id, opt);
      if (!res.ok) {
        playBonkSound();
        setFeedback({ ok: false, text: res.message || "Could not submit Java answer." });
        setSelectedOption(null);
        return;
      }

      if (res.correct) {
        playSuccessSound();
        if (checkpointType === "ladder") {
          setPhase("climbing_ladder");
          setFeedback({
            ok: true,
            text: `JAVA CHECK PASSED! Climbing Ladder from Tile ${checkpointTile} → Tile ${passTile}!`,
          });
          setTimeout(() => {
            if (animSeqRef.current === seqId) setDisplayTile(passTile);
          }, 260);
        } else {
          setPhase("passing_snake");
          setFeedback({
            ok: true,
            text: `SAFE! Your Java logic safely bypassed the snake at Tile ${checkpointTile}!`,
          });
          setDisplayTile(passTile);
        }
      } else {
        playBonkSound();
        setPhase("snake_bite");
        setFeedback({
          ok: false,
          text:
            res.message ||
            `SNAKE BITE! Explorer pushed back to Tile ${failTile} (-1 credit)!`,
        });
        setDisplayTile(failTile);

        setTimeout(async () => {
          if (animSeqRef.current !== seqId) return;
          setSelectedOption(null);
          if (state.remaining_credits > 1) {
            setPhase("moving");
            for (let t = failTile + 1; t <= checkpointTile; t++) {
              if (animSeqRef.current !== seqId) return;
              playStepSound(t);
              setDisplayTile(t);
              await new Promise((r) => setTimeout(r, 120));
            }
            if (animSeqRef.current === seqId) {
              setPhase("at_checkpoint");
            }
          }
        }, 700);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  if (state.status === "completed" || state.status === "out_of_credits") {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-emerald-400/50 bg-slate-950/90 p-8 text-center space-y-5 shadow-2xl">
        {state.status === "completed" ? (
          <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400 animate-bounce" />
        ) : (
          <ShieldAlert className="mx-auto h-16 w-16 text-amber-400" />
        )}
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {state.status === "completed"
            ? "Round 2 Complete! Jungle Adventure Conquered!"
            : "Out of Credits in Round 2"}
        </h2>
        <p className="text-sm text-slate-300">
          Round 2 Score:{" "}
          <span className="font-bold text-emerald-300">
            {state.score_points} / 10 pts
          </span>{" "}
          • Credits Remaining:{" "}
          <span className="font-bold text-amber-300">{state.remaining_credits}</span>
        </p>
        <button
          type="button"
          onClick={onCompletedExit}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 px-6 py-3 text-sm font-extrabold text-white shadow-xl"
        >
          <Sparkles className="h-4 w-4" /> Enter Final Round 3: Bomb Defuse
        </button>
      </div>
    );
  }

  const playerCoord = tileCenterPct(displayTile);

  return (
    <div className="mx-auto max-w-6xl grid gap-5 lg:grid-cols-12 items-start">
      {/* Left: Jungle Adventure Snakes & Ladders Board */}
      <div className="lg:col-span-6 relative overflow-hidden rounded-3xl border-2 border-emerald-400/45 p-3 sm:p-5 shadow-2xl">
        <img
          src="/games/snakes-jungle-bg.jpg"
          alt="Jungle adventure Snakes & Ladders backdrop"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-slate-950/55" />

        {/* Subtle drifting jungle leaves overlay */}
        <div className="pointer-events-none absolute top-4 right-14 h-3 w-5 rounded-full bg-emerald-400/30 rotate-45 animate-float-slow" />
        <div className="pointer-events-none absolute bottom-10 left-10 h-3 w-5 rounded-full bg-lime-300/25 -rotate-12 animate-float-slow" />

        {/* Board Status & Dice Header */}
        <div className="relative z-20 flex items-center justify-between gap-3 mb-3 rounded-2xl border border-emerald-400/35 bg-slate-950/85 px-4 py-2.5 backdrop-blur-md">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              Jungle Board • Tile {displayTile} / 30
            </p>
            <p className="text-xs font-bold text-white">
              {adventureBanner
                ? adventureBanner
                : phase === "rolling"
                ? "Rolling Adventure Dice..."
                : phase === "moving"
                ? "Explorer advancing along jungle trail..."
                : phase === "climbing_ladder"
                ? "Climbing Golden Ladder!"
                : phase === "snake_bite"
                ? "Viper Bite! Sliding Back!"
                : checkpointType === "ladder"
                ? `Ladder Checkpoint (Tile ${checkpointTile} → ${passTile})`
                : `Snake Checkpoint (Tile ${checkpointTile})`}
            </p>
          </div>

          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 to-orange-500 font-mono-tech text-xl font-black text-slate-950 shadow-lg ${
              phase === "rolling" ? "animate-spin" : ""
            }`}
            title={`Auto Dice Roll: ${diceFace}`}
          >
            {diceFace}
          </div>
        </div>

        {/* 6x5 Numbered Game Board + Realistic Vector Snakes & Ladders */}
        <div className="relative z-10 aspect-[6/5] w-full rounded-2xl border-2 border-amber-400/50 bg-slate-950/80 p-1.5 backdrop-blur-sm">
          <div className="grid grid-cols-6 grid-rows-5 h-full w-full gap-1">
            {BOARD_TILES_TOP_TO_BOTTOM.map((tileNum) => {
              const isFinish = tileNum === 30;
              const isStart = tileNum === 1;
              const isCurCheckpoint = tileNum === checkpointTile;
              const decor = DECOR_TILES[tileNum];
              const paletteIdx = tileNum % 4;
              const tileColor = isFinish
                ? "border-amber-300 bg-gradient-to-br from-amber-500/50 to-orange-600/50 text-amber-100"
                : paletteIdx === 0
                ? "border-emerald-500/40 bg-emerald-950/70 text-emerald-100"
                : paletteIdx === 1
                ? "border-cyan-500/40 bg-cyan-950/70 text-cyan-100"
                : paletteIdx === 2
                ? "border-indigo-500/40 bg-indigo-950/70 text-indigo-100"
                : "border-amber-500/40 bg-amber-950/65 text-amber-100";

              return (
                <div
                  key={tileNum}
                  className={`relative rounded-lg border flex flex-col justify-between p-1 text-[10px] sm:text-xs font-mono-tech font-bold ${tileColor} ${
                    isCurCheckpoint ? "ring-2 ring-white shadow-lg" : ""
                  }`}
                >
                  <span>{tileNum}</span>
                  {decor && !isFinish && !isStart && (
                    <span className="self-end opacity-75">
                      {decor.type === "coin" ? (
                        <Coins className="h-3 w-3 text-amber-300" />
                      ) : decor.type === "chest" ? (
                        <Gem className="h-3 w-3 text-cyan-300" />
                      ) : (
                        <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                      )}
                    </span>
                  )}
                  {isFinish && (
                    <span className="self-end text-[9px] font-extrabold text-amber-200">
                      FINISH
                    </span>
                  )}
                  {isStart && (
                    <span className="self-end text-[9px] font-extrabold text-emerald-300">
                      START
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Realistic Serpents + Wooden Ladders SVG Overlay */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-1.5 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)]"
          >
            <defs>
              <filter id="snakeShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0.6" dy="0.9" stdDeviation="0.8" floodColor="#000" floodOpacity="0.7" />
              </filter>
            </defs>

            {/* Detailed Bamboo & Gold Ladders */}
            {LADDERS.map((lad) => {
              const a = tileCenterPct(lad.from);
              const b = tileCenterPct(lad.to);
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.hypot(dx, dy) || 1;
              const nx = (-dy / len) * 1.6;
              const ny = (dx / len) * 1.6;
              return (
                <g key={`lad-${lad.from}`} opacity="0.92" filter="url(#snakeShadow)">
                  <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} stroke={lad.color} strokeWidth="1.35" strokeLinecap="round" />
                  <line x1={a.x - nx} y1={a.y - ny} x2={b.x - nx} y2={b.y - ny} stroke={lad.color} strokeWidth="1.35" strokeLinecap="round" />
                  {[0.18, 0.34, 0.5, 0.66, 0.82].map((t) => (
                    <line
                      key={t}
                      x1={a.x + dx * t - nx}
                      y1={a.y + dy * t - ny}
                      x2={a.x + dx * t + nx}
                      y2={a.y + dy * t + ny}
                      stroke="#fef3c7"
                      strokeWidth="0.95"
                    />
                  ))}
                </g>
              );
            })}

            {/* Multi-Layered Realistic Python & Cobra Serpents */}
            {REALISTIC_SNAKES.map((sn) => {
              const h = tileCenterPct(sn.head);
              const t = tileCenterPct(sn.tail);
              const mx1 = (h.x * 2 + t.x) / 3 + sn.curveOffset;
              const my1 = (h.y * 2 + t.y) / 3 - 6;
              const mx2 = (h.x + t.x * 2) / 3 - sn.curveOffset * 0.85;
              const my2 = (h.y + t.y * 2) / 3 + 5;
              const pathD = `M ${h.x} ${h.y} C ${mx1} ${my1}, ${mx2} ${my2}, ${t.x} ${t.y}`;
              const angleRad = Math.atan2(my1 - h.y, mx1 - h.x);
              const deg = (angleRad * 180) / Math.PI;
              const striking = phase === "snake_bite" && checkpointTile === sn.head;

              return (
                <g
                  key={`sn-${sn.head}`}
                  filter="url(#snakeShadow)"
                  className={striking ? "animate-pulse" : ""}
                >
                  {/* Dark outer natural contour */}
                  <path d={pathD} fill="none" stroke={sn.spotColor} strokeWidth="4.2" strokeLinecap="round" />
                  {/* Muscular scaled body */}
                  <path d={pathD} fill="none" stroke={sn.bodyColor} strokeWidth="3.2" strokeLinecap="round" />
                  {/* Dorsal diamond scale pattern */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={sn.spotColor}
                    strokeWidth="2.1"
                    strokeDasharray="1.6 2.1"
                    strokeLinecap="butt"
                  />
                  {/* Belly scale glint */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={sn.bellyColor}
                    strokeWidth="0.85"
                    strokeDasharray="0.9 3.0"
                    opacity="0.7"
                  />

                  {/* Realistic Tapered Triangular Viper Head */}
                  <g transform={`translate(${h.x}, ${h.y}) rotate(${deg})`}>
                    <polygon
                      points="-3.5,0 1.2,-2.6 4.2,-1.1 4.2,1.1 1.2,2.6"
                      fill={sn.bodyColor}
                      stroke={sn.spotColor}
                      strokeWidth="0.45"
                    />
                    {/* Amber slit-pupil eyes */}
                    <ellipse cx="0.6" cy="-1.25" rx="0.65" ry="0.45" fill="#fbbf24" />
                    <ellipse cx="0.6" cy="1.25" rx="0.65" ry="0.45" fill="#fbbf24" />
                    <line x1="0.3" y1="-1.25" x2="0.9" y2="-1.25" stroke="#000" strokeWidth="0.25" />
                    <line x1="0.3" y1="1.25" x2="0.9" y2="1.25" stroke="#000" strokeWidth="0.25" />
                    {/* Subtle forked tongue */}
                    <path d="M-3.5 0 L-5.2 0 L-6 -0.6 M-5.2 0 L-6 0.6" fill="none" stroke="#f43f5e" strokeWidth="0.32" />
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Player Explorer Token */}
          <div
            className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-all duration-200 ${
              phase === "snake_bite" ? "scale-125" : ""
            }`}
            style={{
              left: `${playerCoord.x}%`,
              top: `${playerCoord.y}%`,
            }}
          >
            <div
              className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 shadow-xl ${
                phase === "snake_bite"
                  ? "border-rose-300 bg-rose-600 animate-ping"
                  : phase === "climbing_ladder"
                  ? "border-emerald-200 bg-emerald-500 animate-bounce"
                  : "border-white bg-gradient-to-br from-cyan-400 to-blue-600"
              }`}
            >
              <svg viewBox="0 0 32 32" className="h-6 w-6" aria-label="Explorer Player">
                <circle cx="16" cy="11" r="6" fill="#fef08a" />
                <path d="M9 10 C10 4, 22 4, 23 10 Z" fill="#f97316" />
                <circle cx="14" cy="11" r="1.1" fill="#0f172a" />
                <circle cx="18" cy="11" r="1.1" fill="#0f172a" />
                <path d="M8 26 C8 20, 24 20, 24 26 Z" fill="#ec4899" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Java Checkpoint Question Panel (NO TIMER in Snakes & Ladders!) */}
      <div className="lg:col-span-6">
        {activeQuestion && (
          <CodingQuestionPanel
            question={activeQuestion}
            hintCost={config.hint_cost}
            remainingCredits={state.remaining_credits}
            busy={busy || phase !== "at_checkpoint"}
            lockedMessage={
              phase === "rolling" || phase === "moving"
                ? "Rolling dice & moving explorer..."
                : phase === "climbing_ladder"
                ? "Awesome! Climbing the ladder..."
                : phase === "passing_snake"
                ? "Safe passage past the snake!"
                : phase === "snake_bite"
                ? "Snake bite! Sliding explorer back..."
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
