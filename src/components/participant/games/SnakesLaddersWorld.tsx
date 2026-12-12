"use client";

import { useEffect, useState } from "react";
import { Sparkles, CheckCircle2, ShieldAlert } from "lucide-react";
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

// Boustrophedon board display rows (top row: 30..25, bottom row: 1..6)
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

const SNAKES: Array<{ head: number; tail: number; color: string }> = [
  { head: 12, tail: 6, color: "#ec4899" },
  { head: 25, tail: 18, color: "#a855f7" },
];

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

  const [displayTile, setDisplayTile] = useState<number>(state.board_tile || 1);
  const [diceFace, setDiceFace] = useState<number>(4);
  const [phase, setPhase] = useState<BoardPhase>("rolling");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Automatic dice roll & tile-by-tile movement up to the next checkpoint!
  useEffect(() => {
    if (state.status === "completed" || state.status === "out_of_credits") return;
    let cancelled = false;
    setSelectedOption(null);

    const runAutoAdvance = async () => {
      const startTile = Math.min(state.board_tile || 1, checkpointTile);
      setDisplayTile(startTile);
      if (startTile < checkpointTile) {
        setPhase("rolling");
        const neededRoll = Math.min(6, Math.max(1, checkpointTile - startTile));
        for (let f = 0; f < 5; f++) {
          if (cancelled) return;
          setDiceFace(((f * 2) % 6) + 1);
          await new Promise((r) => setTimeout(r, 110));
        }
        if (cancelled) return;
        setDiceFace(neededRoll);
        setPhase("moving");
        for (let t = startTile + 1; t <= checkpointTile; t++) {
          if (cancelled) return;
          playStepSound(t);
          setDisplayTile(t);
          await new Promise((r) => setTimeout(r, 220));
        }
      }
      if (!cancelled) {
        setPhase("at_checkpoint");
      }
    };

    runAutoAdvance();
    return () => {
      cancelled = true;
    };
  }, [activeQuestion?.id, state.status, checkpointTile]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (busy || !activeQuestion || phase !== "at_checkpoint") return;
    setSelectedOption(opt);
    setFeedback(null);

    const res = await onSubmitAnswer(activeQuestion.id, opt);
    if (!res.ok) {
      playBonkSound();
      setFeedback({ ok: false, text: res.message || "Could not submit Java answer." });
      return;
    }

    if (res.correct) {
      playSuccessSound();
      if (checkpointType === "ladder") {
        setPhase("climbing_ladder");
        setFeedback({
          ok: true,
          text: `JAVA CHECK PASSED! Climbing Ladder from Tile ${checkpointTile} to Tile ${passTile}!`,
        });
        setTimeout(() => setDisplayTile(passTile), 420);
      } else {
        setPhase("passing_snake");
        setFeedback({
          ok: true,
          text: `SAFE! Your Java logic charmed the snake at Tile ${checkpointTile}!`,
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
          `CHOMP! Snake bite pushed your explorer back to Tile ${failTile} (-1 credit)!`,
      });
      setTimeout(() => setDisplayTile(failTile), 250);
      setTimeout(async () => {
        setSelectedOption(null);
        // Auto-roll back up to checkpoint if team still has credits
        if (state.remaining_credits > 1) {
          setPhase("moving");
          for (let t = failTile + 1; t <= checkpointTile; t++) {
            playStepSound(t);
            setDisplayTile(t);
            await new Promise((r) => setTimeout(r, 170));
          }
          setPhase("at_checkpoint");
        }
      }, 1050);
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
            ? "Round 2 Complete! Jungle Trophy Claimed!"
            : "Out of Credits in Round 2"}
        </h2>
        <p className="text-sm text-slate-300">
          Final Round 2 Score:{" "}
          <span className="font-bold text-emerald-300">{state.score_points} pts</span>{" "}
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
      {/* Left: Colorful Jungle Snakes & Ladders Adventure Board */}
      <div className="lg:col-span-6 relative overflow-hidden rounded-3xl border-2 border-emerald-400/45 p-3 sm:p-5 shadow-2xl">
        {/* Custom Generated Jungle Background */}
        <img
          src="/games/snakes-jungle-bg.jpg"
          alt="Colorful adventure jungle board backdrop"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-slate-950/55" />

        {/* Board Top Status & Animated Dice */}
        <div className="relative z-20 flex items-center justify-between gap-3 mb-3 rounded-2xl border border-emerald-400/35 bg-slate-950/85 px-4 py-2.5 backdrop-blur-md">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              Jungle Adventure Board • Tile {displayTile} / 30
            </p>
            <p className="text-xs font-bold text-white">
              {phase === "rolling"
                ? "Rolling Adventure Dice..."
                : phase === "moving"
                ? "Explorer hopping along trail..."
                : phase === "climbing_ladder"
                ? "Climbing Bamboo Ladder!"
                : phase === "snake_bite"
                ? "Snake Bite! Sliding Back!"
                : checkpointType === "ladder"
                ? `Ladder Checkpoint (Tile ${checkpointTile} → ${passTile})`
                : `Snake Checkpoint (Tile ${checkpointTile})`}
            </p>
          </div>

          {/* Animated Visual Dice */}
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 to-orange-500 font-mono-tech text-xl font-black text-slate-950 shadow-lg ${
              phase === "rolling" ? "animate-spin" : ""
            }`}
            title={`Auto Dice Roll: ${diceFace}`}
          >
            {diceFace}
          </div>
        </div>

        {/* 6x5 Numbered Game Board + SVG Snakes & Ladders Overlay */}
        <div className="relative z-10 aspect-[6/5] w-full rounded-2xl border-2 border-amber-400/50 bg-slate-950/75 p-1.5 backdrop-blur-sm">
          <div className="grid grid-cols-6 grid-rows-5 h-full w-full gap-1">
            {BOARD_TILES_TOP_TO_BOTTOM.map((tileNum) => {
              const isFinish = tileNum === 30;
              const isStart = tileNum === 1;
              const isCurCheckpoint = tileNum === checkpointTile;
              const paletteIdx = tileNum % 4;
              const tileColor = isFinish
                ? "border-amber-300 bg-gradient-to-br from-amber-500/50 to-orange-600/50 text-amber-100"
                : paletteIdx === 0
                ? "border-emerald-500/40 bg-emerald-950/65 text-emerald-100"
                : paletteIdx === 1
                ? "border-cyan-500/40 bg-cyan-950/65 text-cyan-100"
                : paletteIdx === 2
                ? "border-purple-500/40 bg-purple-950/65 text-purple-100"
                : "border-amber-500/40 bg-amber-950/60 text-amber-100";

              return (
                <div
                  key={tileNum}
                  className={`relative rounded-lg border flex flex-col justify-between p-1 text-[10px] sm:text-xs font-mono-tech font-bold ${tileColor} ${
                    isCurCheckpoint ? "ring-2 ring-white shadow-lg" : ""
                  }`}
                >
                  <span>{tileNum}</span>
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

          {/* Vector Ladders & Snakes SVG Overlay */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-1.5 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)]"
          >
            {/* Wooden / Golden Ladders */}
            {LADDERS.map((lad) => {
              const a = tileCenterPct(lad.from);
              const b = tileCenterPct(lad.to);
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.hypot(dx, dy) || 1;
              const nx = (-dy / len) * 1.4;
              const ny = (dx / len) * 1.4;
              return (
                <g key={`lad-${lad.from}`} opacity="0.88">
                  <line
                    x1={a.x + nx}
                    y1={a.y + ny}
                    x2={b.x + nx}
                    y2={b.y + ny}
                    stroke={lad.color}
                    strokeWidth="1.2"
                  />
                  <line
                    x1={a.x - nx}
                    y1={a.y - ny}
                    x2={b.x - nx}
                    y2={b.y - ny}
                    stroke={lad.color}
                    strokeWidth="1.2"
                  />
                  {[0.2, 0.4, 0.6, 0.8].map((t) => {
                    const rx = a.x + dx * t;
                    const ry = a.y + dy * t;
                    return (
                      <line
                        key={t}
                        x1={rx - nx}
                        y1={ry - ny}
                        x2={rx + nx}
                        y2={ry + ny}
                        stroke={lad.color}
                        strokeWidth="1"
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Colorful Curved Jungle Snakes */}
            {SNAKES.map((sn) => {
              const h = tileCenterPct(sn.head);
              const t = tileCenterPct(sn.tail);
              const mx = (h.x + t.x) / 2 + 8;
              const my = (h.y + t.y) / 2 - 4;
              return (
                <g
                  key={`sn-${sn.head}`}
                  className={phase === "snake_bite" && checkpointTile === sn.head ? "animate-pulse" : ""}
                >
                  <path
                    d={`M ${h.x} ${h.y} Q ${mx} ${my}, ${t.x} ${t.y}`}
                    fill="none"
                    stroke={sn.color}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${h.x} ${h.y} Q ${mx} ${my}, ${t.x} ${t.y}`}
                    fill="none"
                    stroke="#fef08a"
                    strokeWidth="0.7"
                    strokeDasharray="1.5 2.5"
                    strokeLinecap="round"
                  />
                  {/* Snake Head */}
                  <circle cx={h.x} cy={h.y} r="2.7" fill={sn.color} stroke="#fff" strokeWidth="0.6" />
                  <circle cx={h.x - 0.8} cy={h.y - 0.6} r="0.55" fill="#fff" />
                  <circle cx={h.x + 0.8} cy={h.y - 0.6} r="0.55" fill="#fff" />
                </g>
              );
            })}
          </svg>

          {/* Animated Explorer Character Token */}
          <div
            className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ${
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
              {/* Custom SVG Explorer Character Icon */}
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

      {/* Right: Java Checkpoint Question Panel */}
      <div className="lg:col-span-6">
        {activeQuestion && (
          <CodingQuestionPanel
            question={activeQuestion}
            hintCost={config.hint_cost}
            remainingCredits={state.remaining_credits}
            busy={busy || phase !== "at_checkpoint"}
            lockedMessage={
              phase === "rolling" || phase === "moving"
                ? "Rolling dice & moving explorer to next checkpoint..."
                : phase === "climbing_ladder"
                ? "Awesome! Climbing the ladder..."
                : phase === "passing_snake"
                ? "Safe passage past the snake!"
                : phase === "snake_bite"
                ? "Oops! Snake bite moved explorer backwards..."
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
