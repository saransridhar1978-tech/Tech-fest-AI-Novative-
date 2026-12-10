"use client";

import { useEffect, useState } from "react";
import {
  Lock,
  Unlock,
  CheckCircle2,
  Lightbulb,
  Send,
  Sparkles,
  Trophy,
  ShieldCheck,
  AlertTriangle,
  Compass,
  Gem,
  DoorOpen,
  DoorClosed,
  RotateCcw,
  Undo2,
  Flame,
  Radar,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import type { EscapeGameConfig, RiddleStagePublic, Round } from "@/lib/types";

function sameCoord(a?: [number, number] | null, b?: [number, number] | null): boolean {
  return Boolean(a && b && a[0] === b[0] && a[1] === b[1]);
}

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

  // Interactive game state per selected stage
  const currentStage = stages[selectedIdx] ?? stages[0];
  const gameCfg: EscapeGameConfig = currentStage?.game_config || {};
  const rows = Number(gameCfg.rows ?? 5);
  const cols = Number(gameCfg.cols ?? 5);
  const startCoord: [number, number] = gameCfg.start ?? [0, 0];
  const doorCoord: [number, number] = gameCfg.door ?? [rows - 1, cols - 1];
  const blockedList: [number, number][] = gameCfg.blocked ?? [];
  const landmarks = gameCfg.landmarks ?? [];

  const [path, setPath] = useState<[number, number][]>([startCoord]);
  const [selectedTile, setSelectedTile] = useState<[number, number] | null>(null);
  const [mapHint, setMapHint] = useState<string | null>(null);
  const [bumpTile, setBumpTile] = useState<string | null>(null);
  const [celebrateMode, setCelebrateMode] = useState<"door" | "treasure" | null>(null);

  useEffect(() => {
    const st = stages[selectedIdx] ?? stages[0];
    const s = st?.game_config?.start ?? [0, 0];
    setPath([[s[0], s[1]]]);
    setSelectedTile(null);
    setMapHint(null);
    setBumpTile(null);
    setFeedback(null);
    setCelebrateMode(null);
  }, [selectedIdx, currentStage?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const completedCount = stages.filter(
    (s) => s.progress_status === "completed"
  ).length;
  const allCompleted =
    Boolean(escapeCompletedAt) ||
    (stages.length > 0 && completedCount === stages.length);
  const totalEarned = stages.reduce((sum, s) => sum + s.points_earned, 0);

  const isBlocked = (r: number, c: number) =>
    blockedList.some(([br, bc]) => br === r && bc === c);

  const findLandmark = (r: number, c: number) =>
    landmarks.find((lm) => lm.row === r && lm.col === c);

  const currentPos = path[path.length - 1] ?? startCoord;
  const reachedDoor =
    currentStage?.activity_type === "route_finder" &&
    sameCoord(currentPos, doorCoord);

  const triggerBump = (r: number, c: number, msg: string) => {
    setBumpTile(`${r},${c}`);
    setMapHint(msg);
    setTimeout(() => setBumpTile(null), 500);
  };

  const tryMoveRouteFinder = (r: number, c: number) => {
    if (!currentStage || currentStage.progress_status === "completed") return;
    if (r < 0 || r >= rows || c < 0 || c >= cols) {
      triggerBump(r, c, "Boundary shield reached! Stay inside the cyber grid.");
      return;
    }
    if (isBlocked(r, c)) {
      triggerBump(r, c, "BLOCKED OBSTACLE! Firewall laser prevents stepping here.");
      return;
    }

    // Allow stepping back onto the previous tile in path
    if (path.length >= 2 && sameCoord(path[path.length - 2], [r, c])) {
      setPath((prev) => prev.slice(0, -1));
      setMapHint(null);
      return;
    }

    const dist = Math.abs(r - currentPos[0]) + Math.abs(c - currentPos[1]);
    if (dist !== 1) {
      triggerBump(r, c, "Invalid jump! Click an adjacent block (Up, Down, Left, or Right).");
      return;
    }

    const nextPath: [number, number][] = [...path, [r, c]];
    setPath(nextPath);
    const lm = findLandmark(r, c);
    if (sameCoord([r, c], doorCoord)) {
      setMapHint("DOOR REACHED! Enter the calibration code below and click Unlock Door.");
    } else if (lm) {
      setMapHint(`${lm.label}: ${lm.clue}`);
    } else {
      setMapHint(`Moved to [${r}, ${c}]. Keep navigating toward the Exit Door!`);
    }
  };

  const handleTreasureTileClick = (r: number, c: number) => {
    if (!currentStage || currentStage.progress_status === "completed") return;
    if (isBlocked(r, c)) {
      triggerBump(r, c, "Hazard Sector! Blocked obstacles never conceal the treasure chest.");
      return;
    }
    setSelectedTile([r, c]);
    const lm = findLandmark(r, c);
    if (lm) {
      setMapHint(`${lm.label} Clue: ${lm.clue}`);
    } else {
      setMapHint(`Selected Block [${r}, ${c}] for treasure scan.`);
    }
  };

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStage) return;
    setBusy(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        action: "submit_answer",
        stageId: currentStage.id,
        answer:
          currentStage.requires_admin_approval ||
          currentStage.activity_type === "physical_activity" ||
          currentStage.activity_type === "comedy_challenge"
            ? note || "Team is ready for live verification"
            : answer,
      };

      if (currentStage.activity_type === "route_finder") {
        payload.path = path;
      }
      if (currentStage.activity_type === "treasure_hunter") {
        payload.selectedTile = selectedTile;
      }

      const res = await fetch("/api/participant/escape/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Submission failed" });
        return;
      }

      if (json.awaiting_approval) {
        setFeedback({ ok: true, text: json.message });
      } else if (json.correct) {
        if (currentStage.activity_type === "treasure_hunter") {
          setCelebrateMode("treasure");
        } else if (currentStage.activity_type === "route_finder") {
          setCelebrateMode("door");
        }
        setFeedback({
          ok: true,
          text: `${json.message} (+${json.points_earned ?? 0} pts)`,
        });
        setAnswer("");
        if (json.next_stage_id) {
          setTimeout(() => {
            const nextIdx = stages.findIndex((s) => s.id === json.next_stage_id);
            if (nextIdx >= 0) setSelectedIdx(nextIdx);
          }, 1200);
        }
      } else {
        setFeedback({ ok: false, text: json.message || "Incorrect move or answer!" });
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
          Round 4: Interactive AI Game Locked
        </h2>
        <p className="text-sm text-slate-400">
          This interactive challenge will unlock once enabled by the AI ARENA Administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Victory Screen when all levels are completed */}
      {allCompleted && (
        <div className="glass-card animate-unlock rounded-3xl border-2 border-emerald-400/60 bg-gradient-to-br from-emerald-950/60 via-purple-950/50 to-cyan-950/60 p-8 text-center space-y-4 shadow-2xl shadow-emerald-500/20">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-xl shadow-emerald-400/30 animate-bounce">
            <Trophy className="h-10 w-10" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1 text-xs font-bold uppercase tracking-widest text-emerald-300">
            <Sparkles className="h-4 w-4" />
            All {stages.length} Game Levels Conquered
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-wider bg-gradient-to-r from-emerald-300 via-cyan-200 to-purple-300 bg-clip-text text-transparent">
            MISSION COMPLETED!
          </h2>
          <p className="max-w-xl mx-auto text-sm sm:text-base text-slate-200">
            Congratulations! Your team solved every Route Finder maze, Treasure Hunt, and NEXUS Riddle with{" "}
            <strong className="text-cyan-300 font-mono-tech">
              {totalEarned} points
            </strong>
            .
          </p>
        </div>
      )}

      {/* Header & Progress Bar */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-cyan-300">
              Interactive Cyber Arena • Round {round.round_number}
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
              {round.title}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-purple-500/35 bg-slate-950/70 px-4 py-2 text-right">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                Level Progress
              </span>
              <span className="font-mono-tech text-sm font-bold text-cyan-300">
                {completedCount} / {stages.length} Levels • {totalEarned} pts
              </span>
            </div>
          </div>
        </div>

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

        {/* Progressive Level Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {stages.map((st, idx) => {
            const isSelected = idx === selectedIdx;
            const locked = st.progress_status === "locked";
            const done = st.progress_status === "completed";
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => !locked && setSelectedIdx(idx)}
                disabled={locked}
                className={`rounded-2xl border p-3 text-left transition ${
                  locked
                    ? "border-slate-800/80 bg-slate-950/40 opacity-50 cursor-not-allowed"
                    : isSelected
                    ? "border-cyan-400 bg-gradient-to-br from-purple-600/30 to-cyan-500/20 shadow-lg shadow-cyan-500/15"
                    : done
                    ? "border-emerald-500/40 bg-emerald-950/25 hover:border-emerald-400"
                    : "border-purple-500/35 bg-slate-950/70 hover:border-cyan-400"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="font-mono-tech text-cyan-300">
                    LEVEL {st.stage_order}
                  </span>
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : locked ? (
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 text-cyan-400 animate-pulse" />
                  )}
                </div>
                <p className="mt-1 text-xs font-semibold text-white truncate">
                  {st.title.replace(/^Level \d+\s*[–-]\s*/i, "")}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-purple-300 mt-0.5">
                  {st.activity_type.replace("_", " ")} • {st.points} pts
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collected Clue Fragments Inventory */}
      {stages.some((s) => s.revealed_clue) && (
        <div className="glass-card rounded-2xl border border-cyan-500/35 bg-cyan-950/20 p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Recovered Clue Fragments
          </p>
          <div className="flex flex-wrap gap-2">
            {stages
              .filter((s) => s.revealed_clue)
              .map((s) => (
                <span
                  key={s.id}
                  className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-xs font-mono-tech font-bold text-emerald-200"
                >
                  Level {s.stage_order}: {s.revealed_clue}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Active Level Arena */}
      {currentStage && (
        <div className="glass-card rounded-3xl border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-purple-600/25 border border-purple-500/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-200">
                  {currentStage.activity_type.replace("_", " ")}
                </span>
                {currentStage.difficulty && (
                  <span className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                    {currentStage.difficulty}
                  </span>
                )}
                <span className="text-xs font-mono-tech text-emerald-300 font-bold">
                  +{currentStage.points} pts
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                {currentStage.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {currentStage.description}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {currentStage.progress_status === "completed" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
                  <DoorOpen className="h-4 w-4" />
                  Level Cleared
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/20 border border-purple-400/40 px-3.5 py-1.5 text-xs font-bold text-purple-200">
                  <DoorClosed className="h-4 w-4" />
                  Attempts: {currentStage.attempts}
                </span>
              )}
            </div>
          </div>

          {celebrateMode === "door" && (
            <div className="animate-unlock rounded-2xl border-2 border-emerald-400/60 bg-emerald-950/50 p-5 text-center space-y-2">
              <DoorOpen className="mx-auto h-10 w-10 text-emerald-300 animate-bounce" />
              <p className="text-base font-extrabold text-emerald-200">
                DOOR OPENED! NEXT LEVEL UNLOCKED!
              </p>
            </div>
          )}

          {celebrateMode === "treasure" && (
            <div className="animate-unlock rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-950/60 via-purple-950/60 to-cyan-950/60 p-5 text-center space-y-2">
              <Gem className="mx-auto h-10 w-10 text-amber-300 animate-bounce" />
              <p className="text-base font-extrabold text-amber-200">
                QUANTUM TREASURE CHEST UNLOCKED!
              </p>
            </div>
          )}

          {/* INTERACTIVE GAME BOARD: ROUTE FINDER or TREASURE HUNTER */}
          {(currentStage.activity_type === "route_finder" ||
            currentStage.activity_type === "treasure_hunter") && (
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-cyan-300">
                    {currentStage.activity_type === "route_finder" ? (
                      <>
                        <Compass className="h-4 w-4" /> Route Finder Maze Grid
                      </>
                    ) : (
                      <>
                        <Radar className="h-4 w-4" /> Treasure Hunter Cyber Map
                      </>
                    )}
                  </span>

                  {currentStage.activity_type === "route_finder" &&
                    currentStage.progress_status !== "completed" && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            path.length > 1 && setPath((p) => p.slice(0, -1))
                          }
                          disabled={path.length <= 1}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400 disabled:opacity-40"
                        >
                          <Undo2 className="h-3 w-3" /> Step Back
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPath([startCoord]);
                            setMapHint("Route reset to START.");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-purple-400"
                        >
                          <RotateCcw className="h-3 w-3" /> Reset
                        </button>
                      </div>
                    )}
                </div>

                {/* Interactive Glowing Grid */}
                <div
                  className="grid gap-2 rounded-2xl border border-purple-500/30 bg-slate-950/90 p-3 sm:p-4"
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: rows }).map((_, r) =>
                    Array.from({ length: cols }).map((__, c) => {
                      const coord: [number, number] = [r, c];
                      const blocked = isBlocked(r, c);
                      const isStart = sameCoord(coord, startCoord);
                      const isDoor =
                        currentStage.activity_type === "route_finder" &&
                        sameCoord(coord, doorCoord);
                      const isPlayer =
                        currentStage.activity_type === "route_finder" &&
                        sameCoord(coord, currentPos);
                      const onPath =
                        currentStage.activity_type === "route_finder" &&
                        path.some((p) => p[0] === r && p[1] === c);
                      const isSelected =
                        currentStage.activity_type === "treasure_hunter" &&
                        sameCoord(coord, selectedTile);
                      const isRevealedTreasure = sameCoord(
                        coord,
                        currentStage.revealed_treasure_pos ?? null
                      );
                      const lm = findLandmark(r, c);
                      const isBumped = bumpTile === `${r},${c}`;

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onClick={() =>
                            currentStage.activity_type === "route_finder"
                              ? tryMoveRouteFinder(r, c)
                              : handleTreasureTileClick(r, c)
                          }
                          className={`relative aspect-square rounded-xl border flex flex-col items-center justify-center p-1 text-[10px] font-bold transition-all select-none ${
                            isBumped
                              ? "border-rose-400 bg-rose-600/40 scale-95 animate-pulse"
                              : blocked
                              ? "border-rose-500/45 bg-rose-950/60 text-rose-300 hover:bg-rose-950/80"
                              : isRevealedTreasure
                              ? "border-amber-400 bg-amber-500/30 text-amber-200 shadow-lg shadow-amber-400/30 animate-bounce"
                              : isPlayer
                              ? "border-cyan-300 bg-gradient-to-br from-cyan-500/40 to-purple-600/40 text-white shadow-lg shadow-cyan-500/30 scale-[1.03]"
                              : isSelected
                              ? "border-amber-400 bg-amber-500/25 text-amber-200 shadow-md shadow-amber-500/25"
                              : isDoor
                              ? currentStage.progress_status === "completed" ||
                                celebrateMode === "door"
                                ? "border-emerald-400 bg-emerald-500/30 text-emerald-200 shadow-lg shadow-emerald-500/25"
                                : "border-purple-400 bg-purple-600/25 text-purple-200"
                              : onPath
                              ? "border-cyan-500/50 bg-cyan-500/20 text-cyan-200"
                              : lm
                              ? "border-purple-500/40 bg-purple-950/40 text-purple-200 hover:border-cyan-400"
                              : "border-slate-800 bg-slate-900/80 text-slate-400 hover:border-cyan-500/50 hover:text-white"
                          }`}
                        >
                          {blocked ? (
                            <Flame className="h-4 w-4 sm:h-5 sm:w-5 text-rose-400" />
                          ) : isRevealedTreasure ? (
                            <Gem className="h-5 w-5 text-amber-300" />
                          ) : isDoor ? (
                            currentStage.progress_status === "completed" ? (
                              <DoorOpen className="h-5 w-5 text-emerald-300" />
                            ) : (
                              <DoorClosed className="h-5 w-5 text-purple-300" />
                            )
                          ) : isPlayer ? (
                            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-cyan-200 animate-pulse" />
                          ) : lm ? (
                            <Radar className="h-4 w-4 text-purple-300" />
                          ) : null}

                          <span className="mt-0.5 font-mono-tech text-[9px] leading-none opacity-85">
                            {blocked
                              ? "WALL"
                              : isDoor
                              ? "DOOR"
                              : isStart && !onPath
                              ? "START"
                              : isPlayer
                              ? "YOU"
                              : lm
                              ? "SCAN"
                              : `${r},${c}`}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Touch / Mobile D-Pad for Route Finder */}
                {currentStage.activity_type === "route_finder" &&
                  currentStage.progress_status !== "completed" && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-2.5">
                      <span className="text-[11px] text-slate-400">
                        Click adjacent glowing blocks or use controls: Position{" "}
                        <strong className="font-mono-tech text-cyan-300">
                          [{currentPos[0]}, {currentPos[1]}]
                        </strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Move Up"
                          onClick={() =>
                            tryMoveRouteFinder(currentPos[0] - 1, currentPos[1])
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move Down"
                          onClick={() =>
                            tryMoveRouteFinder(currentPos[0] + 1, currentPos[1])
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move Left"
                          onClick={() =>
                            tryMoveRouteFinder(currentPos[0], currentPos[1] - 1)
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move Right"
                          onClick={() =>
                            tryMoveRouteFinder(currentPos[0], currentPos[1] + 1)
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-cyan-300 hover:border-cyan-400"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}

                {mapHint && (
                  <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/30 p-3 text-xs text-cyan-200">
                    {mapHint}
                  </div>
                )}
              </div>

              {/* Right Column: Mission Riddle & Submission */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-purple-300">
                    Encrypted Prompt & Clue
                  </span>
                  <p className="whitespace-pre-line text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {currentStage.prompt}
                  </p>
                </div>

                {currentStage.hint_enabled && (
                  <div className="space-y-2">
                    {currentStage.hint_text ? (
                      <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
                        <strong className="uppercase">Hint:</strong>{" "}
                        {currentStage.hint_text}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || currentStage.progress_status === "completed"}
                        onClick={revealHint}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                      >
                        <Lightbulb className="h-3.5 w-3.5" /> Reveal Hint (-
                        {currentStage.hint_penalty} pts)
                      </button>
                    )}
                  </div>
                )}

                {feedback && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs sm:text-sm font-medium flex items-start gap-2 ${
                      feedback.ok
                        ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-200"
                        : "border-rose-500/50 bg-rose-950/50 text-rose-200"
                    }`}
                  >
                    {feedback.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                {currentStage.progress_status !== "completed" && (
                  <form onSubmit={handleAnswerSubmit} className="space-y-3">
                    {currentStage.activity_type === "treasure_hunter" && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                        Selected Map Block:{" "}
                        <strong className="font-mono-tech text-amber-300">
                          {selectedTile
                            ? `[Row ${selectedTile[0]}, Col ${selectedTile[1]}]`
                            : "Click a map block on the grid"}
                        </strong>
                      </div>
                    )}

                    {currentStage.activity_type === "route_finder" && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          reachedDoor
                            ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                            : "border-slate-800 bg-slate-950/60 text-slate-300"
                        }`}
                      >
                        {reachedDoor
                          ? "Destination Door reached! Enter the calibration key to open the door."
                          : `Navigate from [${startCoord[0]}, ${startCoord[1]}] to Door [${doorCoord[0]}, ${doorCoord[1]}] (${path.length} step${path.length === 1 ? "" : "s"} placed).`}
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        {currentStage.activity_type === "treasure_hunter"
                          ? "Treasure Chest Answer *"
                          : "Door Calibration / Answer *"}
                      </label>
                      <input
                        type="text"
                        required
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="Enter passphrase or solution..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-blue-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-purple-600/30 hover:brightness-110 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      {busy
                        ? "Verifying..."
                        : currentStage.activity_type === "treasure_hunter"
                        ? "Dig & Unlock Treasure"
                        : "Verify Route & Open Door"}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* STANDARD RIDDLE / QUIZ / FINAL CHALLENGE / PHYSICAL ACTIVITY UI */}
          {currentStage.activity_type !== "route_finder" &&
            currentStage.activity_type !== "treasure_hunter" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-5 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    NEXUS Challenge Prompt
                  </span>
                  <p className="whitespace-pre-line text-sm sm:text-base text-slate-100 leading-relaxed">
                    {currentStage.prompt}
                  </p>
                </div>

                {currentStage.hint_enabled && (
                  <div>
                    {currentStage.hint_text ? (
                      <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
                        <strong className="uppercase">Hint:</strong>{" "}
                        {currentStage.hint_text}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || currentStage.progress_status === "completed"}
                        onClick={revealHint}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
                      >
                        <Lightbulb className="h-3.5 w-3.5" /> Reveal Hint (-
                        {currentStage.hint_penalty} pts)
                      </button>
                    )}
                  </div>
                )}

                {feedback && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs sm:text-sm font-medium flex items-start gap-2 ${
                      feedback.ok
                        ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-200"
                        : "border-rose-500/50 bg-rose-950/50 text-rose-200"
                    }`}
                  >
                    {feedback.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                {currentStage.progress_status !== "completed" &&
                  currentStage.progress_status !== "awaiting_approval" && (
                    <form onSubmit={handleAnswerSubmit} className="space-y-4">
                      {currentStage.activity_type === "technical_quiz" &&
                      (currentStage.options || []).length > 0 ? (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {currentStage.options.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAnswer(opt)}
                              className={`rounded-xl border p-3.5 text-left text-sm transition ${
                                answer === opt
                                  ? "border-cyan-400 bg-cyan-500/20 text-white font-semibold"
                                  : "border-slate-800 bg-slate-950/70 text-slate-300 hover:border-purple-400"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      ) : currentStage.requires_admin_approval ||
                        currentStage.activity_type === "physical_activity" ||
                        currentStage.activity_type === "comedy_challenge" ? (
                        <input
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Optional note for Administrator verification..."
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white"
                        />
                      ) : (
                        <input
                          type="text"
                          required
                          value={answer}
                          onChange={(e) => setAnswer(e.target.value)}
                          placeholder="Enter your answer..."
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white shadow-lg disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        {busy
                          ? "Checking..."
                          : currentStage.requires_admin_approval
                          ? "Request Moderator Approval"
                          : "Unlock Next Level"}
                      </button>
                    </form>
                  )}

                {currentStage.progress_status === "awaiting_approval" && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-200">
                    Waiting for Administrator verification to unlock the next level...
                  </div>
                )}
              </div>
            )}
        </div>
      )}
    </div>
  );
}
