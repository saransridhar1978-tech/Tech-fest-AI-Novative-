"use client";

import { useEffect, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Play,
  RotateCcw,
  Trash2,
  Lightbulb,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import type { RobotCommand, Round4ChallengePublic } from "@/lib/round4-games";
import { playBonkSound, playClickSound, playStepSound, playSuccessSound } from "@/lib/sound";

interface ChallengeStatusInfo {
  status: "locked" | "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
}

const CMD_ICONS: Record<RobotCommand, { label: string; arrow: string; color: string }> = {
  UP: { label: "UP", arrow: "⬆️", color: "border-cyan-400/50 bg-cyan-500/15 text-cyan-200" },
  DOWN: { label: "DOWN", arrow: "⬇️", color: "border-purple-400/50 bg-purple-500/15 text-purple-200" },
  LEFT: { label: "LEFT", arrow: "⬅️", color: "border-amber-400/50 bg-amber-500/15 text-amber-200" },
  RIGHT: { label: "RIGHT", arrow: "➡️", color: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
};

export function RobotRescueGame({
  challenges,
  progressByChallenge,
  onSubmitChallenge,
  onGameCompleted,
}: {
  challenges: Round4ChallengePublic[];
  progressByChallenge: Map<number, ChallengeStatusInfo>;
  onSubmitChallenge: (
    challengeNumber: number,
    payload: Record<string, unknown>
  ) => Promise<{
    ok: boolean;
    message?: string;
    robotTrace?: Array<{ r: number; c: number; bonk?: boolean; pickedKey?: boolean }>;
    game_completed?: boolean;
  }>;
  onGameCompleted?: () => void;
}) {
  const firstActive = challenges.find(
    (c) => progressByChallenge.get(c.challenge_number)?.status !== "completed"
  );
  const [stageNum, setStageNum] = useState<number>(
    firstActive?.challenge_number ?? 1
  );
  const challenge = challenges.find((c) => c.challenge_number === stageNum) ?? challenges[0];
  const cfg = challenge.robot!;

  const [queue, setQueue] = useState<RobotCommand[]>([]);
  const [botPos, setBotPos] = useState<[number, number]>(cfg.start);
  const [collectedKeys, setCollectedKeys] = useState<string[]>([]);
  const [trail, setTrail] = useState<string[]>([`${cfg.start[0]},${cfg.start[1]}`]);
  const [bonked, setBonked] = useState(false);
  const [running, setRunning] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    setQueue([]);
    setBotPos(cfg.start);
    setCollectedKeys([]);
    setTrail([`${cfg.start[0]},${cfg.start[1]}`]);
    setBonked(false);
    setShowHint(false);
    setFeedback(null);
  }, [stageNum]); // eslint-disable-line react-hooks/exhaustive-deps

  const prog = progressByChallenge.get(stageNum);
  const isStageCleared = prog?.status === "completed";
  const allCleared = challenges.every(
    (c) => progressByChallenge.get(c.challenge_number)?.status === "completed"
  );

  const addCmd = (cmd: RobotCommand) => {
    if (running || isStageCleared) return;
    if (queue.length >= cfg.maxCommands) {
      playBonkSound();
      setFeedback({
        ok: false,
        text: `Command memory full! Maximum ${cfg.maxCommands} commands for this level.`,
      });
      return;
    }
    playClickSound(640);
    setQueue((prev) => [...prev, cmd]);
    setFeedback(null);
  };

  const removeCmdAt = (idx: number) => {
    if (running || isStageCleared) return;
    playClickSound(420);
    setQueue((prev) => prev.filter((_, i) => i !== idx));
  };

  const runProgram = async () => {
    if (running || isStageCleared) return;
    if (queue.length === 0) {
      playBonkSound();
      setFeedback({
        ok: false,
        text: "Click UP, DOWN, LEFT, or RIGHT buttons to build Byte's route first! 🤖",
      });
      return;
    }

    setRunning(true);
    setFeedback(null);
    setBonked(false);
    setBotPos(cfg.start);
    setCollectedKeys([]);
    setTrail([`${cfg.start[0]},${cfg.start[1]}`]);

    try {
      const res = await onSubmitChallenge(stageNum, { commands: queue });
      const trace = res.robotTrace ?? [{ r: cfg.start[0], c: cfg.start[1] }];

      for (let i = 1; i < trace.length; i++) {
        const step = trace[i];
        await new Promise((r) => setTimeout(r, 290));
        if (step.bonk) {
          setBonked(true);
          playBonkSound();
          break;
        }
        setBotPos([step.r, step.c]);
        setTrail((prev) => [...prev, `${step.r},${step.c}`]);
        if (step.pickedKey) {
          setCollectedKeys((prev) => [...prev, `${step.r},${step.c}`]);
          playSuccessSound();
        } else {
          playStepSound(i);
        }
      }

      if (!res.ok) {
        playBonkSound();
        setFeedback({
          ok: false,
          text: res.message || "Byte couldn't finish the rescue! Adjust your command sequence.",
        });
        return;
      }

      playSuccessSound();
      setFeedback({
        ok: true,
        text: res.message || "Rescue successful! 🤖🎉",
      });

      if (res.game_completed && onGameCompleted) {
        setTimeout(() => onGameCompleted(), 950);
      } else if (stageNum < 5) {
        setTimeout(() => setStageNum((s) => Math.min(5, s + 1)), 1200);
      }
    } finally {
      setRunning(false);
    }
  };

  const isWall = (r: number, c: number) =>
    cfg.walls.some(([wr, wc]) => wr === r && wc === c);
  const isKey = (r: number, c: number) =>
    cfg.keys.some(([kr, kc]) => kr === r && kc === c);

  return (
    <div className="rounded-3xl border border-emerald-500/35 bg-gradient-to-br from-slate-950/95 via-emerald-950/20 to-slate-950/95 p-5 sm:p-7 space-y-6 shadow-2xl">
      {/* Header & Stage Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Game 2 • Robot Rescue 🤖
            </span>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
              {challenge.difficulty === "easy" ? "Easy • +10 pts" : "Slightly Tricky • +10 pts"}
            </span>
          </div>
          <h3 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
            Mission {challenge.challenge_number}: {challenge.title}
          </h3>
          <p className="text-xs sm:text-sm text-emerald-100/80 mt-0.5">
            {challenge.instruction}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {challenges.map((c) => {
            const p = progressByChallenge.get(c.challenge_number);
            const done = p?.status === "completed";
            const unlocked = p?.status === "unlocked" || c.challenge_number === 1;
            return (
              <button
                key={c.challenge_number}
                type="button"
                disabled={!unlocked && !done}
                onClick={() => setStageNum(c.challenge_number)}
                className={`h-9 w-9 rounded-xl font-mono-tech text-xs font-bold border transition ${
                  stageNum === c.challenge_number
                    ? "border-emerald-400 bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/30"
                    : done
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : unlocked
                    ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-400/60"
                    : "border-slate-800 bg-slate-950/60 text-slate-600 cursor-not-allowed"
                }`}
              >
                {done ? "✓" : c.challenge_number}
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Layout: Arena Grid Left + Coding Sequence Right */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Arena Grid */}
        <div className="lg:col-span-6 rounded-2xl border border-emerald-500/30 bg-slate-950/90 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Grid Arena ({cfg.rows}×{cfg.cols})</span>
            <span>
              Keys: {collectedKeys.length}/{cfg.keys.length} 🔑
            </span>
          </div>

          <div
            className="mx-auto grid gap-1.5 sm:gap-2 max-w-[360px]"
            style={{
              gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: cfg.rows * cfg.cols }).map((_, idx) => {
              const r = Math.floor(idx / cfg.cols);
              const c = idx % cfg.cols;
              const coordKey = `${r},${c}`;
              const wall = isWall(r, c);
              const keyTile = isKey(r, c) && !collectedKeys.includes(coordKey);
              const isGoal = r === cfg.goal[0] && c === cfg.goal[1];
              const isBotHere = botPos[0] === r && botPos[1] === c;
              const visited = trail.includes(coordKey);

              return (
                <div
                  key={coordKey}
                  className={`aspect-square rounded-xl border flex items-center justify-center text-xl sm:text-2xl transition-all ${
                    wall
                      ? "border-rose-500/40 bg-rose-950/50"
                      : isBotHere && bonked
                      ? "border-rose-400 bg-rose-500/30 animate-ping"
                      : isBotHere
                      ? "border-cyan-400 bg-cyan-500/30 ring-2 ring-cyan-400/50 scale-105"
                      : isGoal
                      ? "border-emerald-400 bg-emerald-500/20"
                      : keyTile
                      ? "border-amber-400/70 bg-amber-500/15 animate-pulse"
                      : visited
                      ? "border-emerald-500/30 bg-emerald-950/30"
                      : "border-slate-800 bg-slate-900/70"
                  }`}
                >
                  {wall ? (
                    "🚧"
                  ) : isBotHere ? (
                    bonked ? "💫" : "🤖"
                  ) : keyTile ? (
                    "🔑"
                  ) : isGoal ? (
                    "🏁"
                  ) : visited ? (
                    <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Coding Control Panel */}
        <div className="lg:col-span-6 space-y-4">
          {/* Direction Command Buttons */}
          {!isStageCleared && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-200 uppercase tracking-wider">
                  1. Click Commands to Queue
                </span>
                <span className="font-mono-tech text-slate-400">
                  {queue.length} / {cfg.maxCommands} steps
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={running}
                  onClick={() => addCmd("UP")}
                  className="flex flex-col items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 active:scale-95"
                >
                  <ArrowUp className="h-4 w-4" /> UP
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => addCmd("DOWN")}
                  className="flex flex-col items-center gap-1 rounded-xl border border-purple-400/40 bg-purple-500/15 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25 active:scale-95"
                >
                  <ArrowDown className="h-4 w-4" /> DOWN
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => addCmd("LEFT")}
                  className="flex flex-col items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 active:scale-95"
                >
                  <ArrowLeft className="h-4 w-4" /> LEFT
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => addCmd("RIGHT")}
                  className="flex flex-col items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 active:scale-95"
                >
                  <ArrowRight className="h-4 w-4" /> RIGHT
                </button>
              </div>
            </div>
          )}

          {/* Program Queue */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">
                2. Command Sequence (tap a chip to remove)
              </span>
              {!isStageCleared && queue.length > 0 && (
                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setQueue([]);
                    setBotPos(cfg.start);
                    setCollectedKeys([]);
                    setTrail([`${cfg.start[0]},${cfg.start[1]}`]);
                    setBonked(false);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                Your command queue is empty — click UP / DOWN / LEFT / RIGHT above!
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {queue.map((cmd, idx) => {
                  const meta = CMD_ICONS[cmd];
                  return (
                    <button
                      key={`${cmd}-${idx}`}
                      type="button"
                      disabled={running || isStageCleared}
                      onClick={() => removeCmdAt(idx)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition hover:brightness-110 ${meta.color}`}
                    >
                      <span className="opacity-60">{idx + 1}.</span>
                      <span>{meta.arrow}</span>
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {!isStageCleared && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={running}
                    onClick={runProgram}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 hover:brightness-110 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {running ? "Running Bot..." : "RUN ▶"}
                  </button>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setBotPos(cfg.start);
                      setCollectedKeys([]);
                      setTrail([`${cfg.start[0]},${cfg.start[1]}`]);
                      setBonked(false);
                      setFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Bot
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                {showHint ? "Hide Tip" : "Route Tip"}
              </button>
            </div>

            {showHint && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-100">
                💡 {challenge.hint}
              </div>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border p-3.5 text-xs sm:text-sm font-semibold ${
            feedback.ok
              ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-200"
              : "border-rose-500/50 bg-rose-950/50 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {isStageCleared && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Rescue Mission {stageNum} Cleared! (+10 pts saved)
          </div>
          {allCleared && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
              <Sparkles className="h-4 w-4 text-amber-300" /> Game 2 Complete! Bomb Defuse Unlocked
            </div>
          )}
        </div>
      )}
    </div>
  );
}
