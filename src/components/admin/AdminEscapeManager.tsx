"use client";

import { useState } from "react";
import {
  Plus,
  Lock,
  Unlock,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Edit3,
  Save,
  ShieldAlert,
  Eye,
  EyeOff,
  Compass,
  Gem,
} from "lucide-react";
import type {
  EscapeActivityType,
  EscapeGameConfig,
  RiddleStageAdmin,
  Team,
} from "@/lib/types";
import type { Round4GameMeta } from "@/lib/round4-games";

export interface AdminRound4ProgressRow {
  team_id: string;
  team_name: string;
  team_code: string;
  room_number: string | null;
  game_number: number;
  game_key: string;
  challenge_number: number;
  status: "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
  completed_at: string | null;
}

interface TeamProgressRow {
  id: string;
  team_id: string;
  team_name: string;
  team_code: string;
  room_number: string | null;
  stage_id: string;
  stage_order: number;
  stage_title: string;
  activity_type: string;
  status: "locked" | "unlocked" | "awaiting_approval" | "completed";
  attempts: number;
  points_earned: number;
  submitted_answer: string | null;
}

export function AdminEscapeManager({
  stages,
  teamProgress,
  teams,
  round4Games = [],
  round4Progress = [],
  onUpdated,
}: {
  stages: RiddleStageAdmin[];
  teamProgress: TeamProgressRow[];
  teams: Team[];
  round4Games?: Round4GameMeta[];
  round4Progress?: AdminRound4ProgressRow[];
  onUpdated: () => void;
}) {
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [activityType, setActivityType] =
    useState<EscapeActivityType>("route_finder");
  const [difficulty, setDifficulty] = useState<
    "easy" | "medium" | "hard" | "expert"
  >("medium");
  const [description, setDescription] = useState("");
  const [prompt, setPrompt] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [hintText, setHintText] = useState("");
  const [explanationText, setExplanationText] = useState("");
  const [points, setPoints] = useState("35");
  const [stageOrder, setStageOrder] = useState(String(stages.length + 1));

  // Interactive Grid Builder state (for route_finder / treasure_hunter)
  const [gridRows, setGridRows] = useState("5");
  const [gridCols, setGridCols] = useState("5");
  const [startCoord, setStartCoord] = useState<[number, number]>([0, 0]);
  const [doorCoord, setDoorCoord] = useState<[number, number]>([4, 4]);
  const [treasureCoord, setTreasureCoord] = useState<[number, number]>([3, 2]);
  const [blockedCells, setBlockedCells] = useState<[number, number][]>([
    [1, 1],
    [2, 2],
  ]);
  const [landmarksJson, setLandmarksJson] = useState("[]");

  const startEdit = (st: RiddleStageAdmin) => {
    setEditingStageId(st.id);
    setTitle(st.title);
    setActivityType(st.activity_type);
    setDifficulty(st.difficulty || "medium");
    setDescription(st.description);
    setPrompt(st.prompt || "");
    setOptionsText((st.options || []).join("\n"));
    setCorrectAnswer(st.correct_answer || "");
    setHintText(st.hint_text || "");
    setExplanationText(st.explanation || "");
    setPoints(String(st.points));
    setStageOrder(String(st.stage_order));

    const cfg: EscapeGameConfig = st.game_config || {};
    setGridRows(String(cfg.rows ?? 5));
    setGridCols(String(cfg.cols ?? 5));
    setStartCoord(cfg.start ?? [0, 0]);
    setDoorCoord(cfg.door ?? [4, 4]);
    setTreasureCoord(cfg.treasure_pos ?? [3, 2]);
    setBlockedCells(cfg.blocked ?? []);
    setLandmarksJson(JSON.stringify(cfg.landmarks ?? [], null, 2));
  };

  const resetForm = () => {
    setEditingStageId(null);
    setTitle("");
    setActivityType("route_finder");
    setDifficulty("medium");
    setDescription("");
    setPrompt("");
    setOptionsText("");
    setCorrectAnswer("");
    setHintText("");
    setExplanationText("");
    setPoints("35");
    setStageOrder(String(stages.length + 1));
    setGridRows("5");
    setGridCols("5");
    setStartCoord([0, 0]);
    setDoorCoord([4, 4]);
    setTreasureCoord([3, 2]);
    setBlockedCells([]);
    setLandmarksJson("[]");
  };

  const toggleBlockedCell = (r: number, c: number) => {
    if (
      (r === startCoord[0] && c === startCoord[1]) ||
      (r === doorCoord[0] && c === doorCoord[1]) ||
      (activityType === "treasure_hunter" &&
        r === treasureCoord[0] &&
        c === treasureCoord[1])
    ) {
      return;
    }
    setBlockedCells((prev) =>
      prev.some(([br, bc]) => br === r && bc === c)
        ? prev.filter(([br, bc]) => !(br === r && bc === c))
        : [...prev, [r, c]]
    );
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsedLandmarks = [];
    try {
      const parsed = JSON.parse(landmarksJson || "[]");
      if (Array.isArray(parsed)) parsedLandmarks = parsed;
    } catch {
      parsedLandmarks = [];
    }

    const isGridMode =
      activityType === "route_finder" || activityType === "treasure_hunter";

    const gameConfig: EscapeGameConfig = isGridMode
      ? {
          rows: Math.max(3, Math.min(8, Number(gridRows || 5))),
          cols: Math.max(3, Math.min(8, Number(gridCols || 5))),
          start: startCoord,
          door: doorCoord,
          blocked: blockedCells,
          ...(activityType === "treasure_hunter"
            ? { treasure_pos: treasureCoord }
            : {}),
          landmarks: parsedLandmarks,
        }
      : {};

    const payload = {
      title,
      activity_type: activityType,
      difficulty,
      description,
      prompt,
      options: optionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      correct_answer: correctAnswer,
      hint_text: hintText,
      explanation: explanationText || null,
      points: Number(points || 25),
      stage_order: Number(stageOrder || stages.length + 1),
      game_config: gameConfig,
    };

    const url = editingStageId
      ? `/api/admin/escape/stages/${editingStageId}`
      : "/api/admin/escape/stages";
    const method = editingStageId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      resetForm();
      onUpdated();
    }
  };

  const toggleStageLock = async (st: RiddleStageAdmin) => {
    await fetch(`/api/admin/escape/stages/${st.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_locked_by_admin: !st.is_locked_by_admin }),
    });
    onUpdated();
  };

  const toggleStageEnabled = async (st: RiddleStageAdmin) => {
    await fetch(`/api/admin/escape/stages/${st.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_enabled: !st.is_enabled }),
    });
    onUpdated();
  };

  const deleteStage = async (id: string) => {
    await fetch(`/api/admin/escape/stages/${id}`, { method: "DELETE" });
    onUpdated();
  };

  const runTeamAction = async (
    action: "approve_stage" | "unlock_stage" | "reset_team",
    teamId: string,
    stageId?: string
  ) => {
    await fetch("/api/admin/escape/team-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, teamId, stageId }),
    });
    onUpdated();
  };

  const runRound4Action = async (
    action: "reset_team" | "unlock_game" | "complete_challenge",
    teamId: string,
    gameNumber?: number,
    challengeNumber?: number
  ) => {
    await fetch("/api/admin/round4/team-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, teamId, gameNumber, challengeNumber }),
    });
    onUpdated();
  };

  const formatDuration = (startIso: string | null, endIso: string | null) => {
    if (!startIso) return "Not Started";
    const endMs = endIso ? new Date(endIso).getTime() : Date.now();
    const sec = Math.max(
      0,
      Math.round((endMs - new Date(startIso).getTime()) / 1000)
    );
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${
      endIso ? "" : " (live)"
    }`;
  };

  const awaitingApprovals = teamProgress.filter(
    (p) => p.status === "awaiting_approval"
  );
  const previewRows = Math.max(3, Math.min(8, Number(gridRows || 5)));
  const previewCols = Math.max(3, Math.min(8, Number(gridCols || 5)));

  return (
    <div className="space-y-6">
      {/* Round 4 Four-Game Live Monitor */}
      <div className="glass-card rounded-3xl border border-cyan-500/35 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg sm:text-xl font-extrabold text-white">
              Round 4 Live Four-Game Monitor (20 Challenges)
            </h3>
            <p className="text-xs text-slate-400">
              Monitor each team across Bridge Builder 🧱, Robot Rescue 🤖, Bomb Defuse 💣, and Final Boss 🏆 — including challenge-wise scores, total points, and completion times.
            </p>
          </div>
          <span className="rounded-full bg-cyan-500/15 border border-cyan-400/40 px-3 py-1 text-xs font-bold text-cyan-200">
            {teams.length} Registered Teams
          </span>
        </div>

        <div className="space-y-4">
          {teams.map((t) => {
            const rows = round4Progress.filter((r) => r.team_id === t.id);
            const totalR4Score = rows.reduce(
              (sum, r) => sum + Number(r.score_awarded || 0),
              0
            );
            const completedTotal = rows.filter(
              (r) => r.status === "completed"
            ).length;
            const timeLabel = formatDuration(
              t.escape_started_at,
              t.escape_completed_at
            );

            return (
              <div
                key={t.id}
                className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-xs font-bold text-cyan-300">
                      {t.team_code}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {t.team_name}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      {completedTotal} / 20 Challenges • {totalR4Score} / 200 pts
                    </span>
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-mono-tech text-amber-200">
                      Time: {timeLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => runRound4Action("reset_team", t.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/60"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset 4-Game Progress
                  </button>
                </div>

                {/* 4 Games Breakdown + Challenge-Wise Score Cells */}
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {round4Games.map((g) => {
                    const gRows = rows.filter(
                      (r) => r.game_number === g.game_number
                    );
                    const gCleared = gRows.filter(
                      (r) => r.status === "completed"
                    ).length;
                    const gScore = gRows.reduce(
                      (s, r) => s + Number(r.score_awarded || 0),
                      0
                    );
                    const gUnlocked =
                      g.game_number === 1 ||
                      gRows.length > 0 ||
                      rows.filter(
                        (r) =>
                          r.game_number === g.game_number - 1 &&
                          r.status === "completed"
                      ).length >= 5;

                    return (
                      <div
                        key={g.game_key}
                        className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            {g.emoji} {g.title}
                          </span>
                          <span className="font-mono-tech text-cyan-300 font-bold">
                            {gCleared}/5 ({gScore} pts)
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1">
                          {[1, 2, 3, 4, 5].map((ch) => {
                            const cell = gRows.find(
                              (r) => r.challenge_number === ch
                            );
                            const done = cell?.status === "completed";
                            return (
                              <button
                                key={ch}
                                type="button"
                                title={
                                  done
                                    ? `Challenge ${ch}: +${cell?.score_awarded} pts`
                                    : `Click to mark Challenge ${ch} complete`
                                }
                                onClick={() =>
                                  !done &&
                                  runRound4Action(
                                    "complete_challenge",
                                    t.id,
                                    g.game_number,
                                    ch
                                  )
                                }
                                className={`rounded-md py-1 text-[10px] font-mono-tech font-bold border ${
                                  done
                                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                                    : cell?.status === "unlocked"
                                    ? "border-cyan-500/40 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/60"
                                    : "border-slate-800 bg-slate-950 text-slate-500 hover:border-purple-400/40"
                                }`}
                              >
                                {done ? `+${cell?.score_awarded}` : `C${ch}`}
                              </button>
                            );
                          })}
                        </div>

                        {!gUnlocked && (
                          <button
                            type="button"
                            onClick={() =>
                              runRound4Action("unlock_game", t.id, g.game_number)
                            }
                            className="w-full rounded-lg border border-purple-500/40 bg-purple-600/20 py-1 text-[10px] font-bold text-purple-200 hover:bg-purple-600/35"
                          >
                            Unlock {g.title}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {awaitingApprovals.length > 0 && (
        <div className="glass-card rounded-3xl border-2 border-amber-500/60 bg-amber-950/20 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-sm uppercase tracking-wider">
            <ShieldAlert className="h-5 w-5 animate-pulse" />
            Pending Physical / Comedy Verifications ({awaitingApprovals.length})
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {awaitingApprovals.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-slate-950/80 p-4"
              >
                <div>
                  <p className="text-xs font-mono-tech text-cyan-300">
                    {p.team_code}
                  </p>
                  <p className="font-bold text-white">{p.team_name}</p>
                  <p className="text-xs text-amber-200">
                    Level {p.stage_order}: {p.stage_title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runTeamAction("approve_stage", p.team_id, p.stage_id)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-lg"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve & Unlock Next
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Level & Riddle Creator / Editor */}
        <form
          onSubmit={handleSaveStage}
          className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">
              {editingStageId ? "Edit Game Level / Riddle" : "Add Round 4 Level"}
            </h3>
            {editingStageId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-400 underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Level Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Level 6 – Neural Maze"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Level #
              </label>
              <input
                type="number"
                min={1}
                value={stageOrder}
                onChange={(e) => setStageOrder(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono-tech text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Game Mode
              </label>
              <select
                value={activityType}
                onChange={(e) =>
                  setActivityType(e.target.value as EscapeActivityType)
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="route_finder">Route Finder</option>
                <option value="treasure_hunter">Treasure Hunter</option>
                <option value="logical_riddle">Logical Riddle</option>
                <option value="technical_quiz">Technical Quiz</option>
                <option value="final_mystery">Final Challenge</option>
                <option value="physical_activity">Physical Activity</option>
                <option value="comedy_challenge">Comedy Challenge</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(
                    e.target.value as "easy" | "medium" | "hard" | "expert"
                  )
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="expert">Expert</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Score Pts
              </label>
              <input
                type="number"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono-tech text-white"
              />
            </div>
          </div>

          {(activityType === "route_finder" ||
            activityType === "treasure_hunter") && (
            <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-cyan-300 uppercase">
                <span className="inline-flex items-center gap-1">
                  {activityType === "route_finder" ? (
                    <Compass className="h-3.5 w-3.5" />
                  ) : (
                    <Gem className="h-3.5 w-3.5" />
                  )}
                  Grid Layout ({previewRows}x{previewCols})
                </span>
                <span className="text-[10px] text-slate-400">
                  Click cells to toggle Walls
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-[10px]">
                <div>
                  <label className="text-slate-400 block">Rows</label>
                  <input
                    type="number"
                    min={3}
                    max={8}
                    value={gridRows}
                    onChange={(e) => setGridRows(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block">Cols</label>
                  <input
                    type="number"
                    min={3}
                    max={8}
                    value={gridCols}
                    onChange={(e) => setGridCols(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block">Start (r,c)</label>
                  <input
                    type="text"
                    value={`${startCoord[0]},${startCoord[1]}`}
                    onChange={(e) => {
                      const [r, c] = e.target.value.split(",").map(Number);
                      if (!Number.isNaN(r) && !Number.isNaN(c)) setStartCoord([r, c]);
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block">
                    {activityType === "treasure_hunter"
                      ? "Treasure (r,c)"
                      : "Door (r,c)"}
                  </label>
                  <input
                    type="text"
                    value={
                      activityType === "treasure_hunter"
                        ? `${treasureCoord[0]},${treasureCoord[1]}`
                        : `${doorCoord[0]},${doorCoord[1]}`
                    }
                    onChange={(e) => {
                      const [r, c] = e.target.value.split(",").map(Number);
                      if (!Number.isNaN(r) && !Number.isNaN(c)) {
                        if (activityType === "treasure_hunter") {
                          setTreasureCoord([r, c]);
                        } else {
                          setDoorCoord([r, c]);
                        }
                      }
                    }}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                  />
                </div>
              </div>

              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${previewCols}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: previewRows }).map((_, r) =>
                  Array.from({ length: previewCols }).map((__, c) => {
                    const isStart = r === startCoord[0] && c === startCoord[1];
                    const isDoor =
                      activityType === "route_finder" &&
                      r === doorCoord[0] &&
                      c === doorCoord[1];
                    const isTreas =
                      activityType === "treasure_hunter" &&
                      r === treasureCoord[0] &&
                      c === treasureCoord[1];
                    const isWall = blockedCells.some(
                      ([br, bc]) => br === r && bc === c
                    );
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => toggleBlockedCell(r, c)}
                        className={`rounded py-1 text-[9px] font-mono-tech font-bold border ${
                          isStart
                            ? "border-cyan-400 bg-cyan-500/30 text-white"
                            : isDoor
                            ? "border-purple-400 bg-purple-500/30 text-white"
                            : isTreas
                            ? "border-amber-400 bg-amber-500/30 text-amber-200"
                            : isWall
                            ? "border-rose-500 bg-rose-600/40 text-rose-200"
                            : "border-slate-800 bg-slate-900 text-slate-400"
                        }`}
                      >
                        {isStart
                          ? "S"
                          : isDoor
                          ? "D"
                          : isTreas
                          ? "T"
                          : isWall
                          ? "X"
                          : `${r},${c}`}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Level Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short level briefing"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Riddle / Question / Prompt *
            </label>
            <textarea
              rows={3}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          {activityType === "technical_quiz" && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                MCQ Options (one per line)
              </label>
              <textarea
                rows={3}
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          )}

          {activityType !== "physical_activity" &&
            activityType !== "comedy_challenge" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Correct Answer (Backend-only; use | for variants)
                </label>
                <input
                  type="text"
                  required={
                    activityType !== "route_finder" &&
                    activityType !== "treasure_hunter"
                  }
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="Exact answer or door code"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Hint Text
              </label>
              <input
                type="text"
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder="Optional hint"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Revealed Clue on Solve
              </label>
              <input
                type="text"
                value={explanationText}
                onChange={(e) => setExplanationText(e.target.value)}
                placeholder="e.g. CLUE 4 REVEALED: ..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white"
          >
            {editingStageId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingStageId ? "Update Level" : "Create Level"}
          </button>
        </form>

        {/* Configured Levels List & Live Team Matrix */}
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card rounded-3xl p-6 space-y-3">
            <h3 className="text-lg font-bold text-white">
              Round 4 Game Levels ({stages.length})
            </h3>
            <div className="space-y-3">
              {stages.map((st) => (
                <div
                  key={st.id}
                  className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-purple-600/25 px-2 py-0.5 font-mono-tech text-xs font-bold text-purple-300">
                        Level {st.stage_order}
                      </span>
                      <span className="text-xs uppercase tracking-wider text-cyan-300">
                        {st.activity_type.replace("_", " ")}
                      </span>
                      {st.difficulty && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                          {st.difficulty}
                        </span>
                      )}
                      <span className="text-xs text-emerald-300">
                        • {st.points} pts
                      </span>
                    </div>
                    <h4 className="font-bold text-white text-sm">{st.title}</h4>
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {st.prompt}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleStageEnabled(st)}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                        st.is_enabled
                          ? "bg-cyan-600/20 text-cyan-200 border border-cyan-500/40"
                          : "bg-slate-800 text-slate-400 border border-slate-700"
                      }`}
                    >
                      {st.is_enabled ? (
                        <>
                          <Eye className="h-3.5 w-3.5" /> Active
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> Disabled
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStageLock(st)}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                        st.is_locked_by_admin
                          ? "bg-rose-600/25 text-rose-300 border border-rose-500/40"
                          : "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                      }`}
                    >
                      {st.is_locked_by_admin ? (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Locked
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Open
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(st)}
                      className="rounded-xl border border-slate-700 p-2 text-slate-300 hover:border-cyan-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteStage(st.id)}
                      className="rounded-xl border border-slate-700 p-2 text-rose-400 hover:border-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-3xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">
              Live Team Level Progress & Scores
            </h3>
            <div className="space-y-3">
              {teams.map((t) => {
                const tProg = teamProgress.filter((p) => p.team_id === t.id);
                const teamGameScore = tProg.reduce(
                  (sum, p) => sum + (p.points_earned || 0),
                  0
                );
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-tech text-xs font-bold text-cyan-300">
                          {t.team_code}
                        </span>{" "}
                        <span className="font-bold text-white text-sm">
                          {t.team_name}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-emerald-300">
                          ({teamGameScore} pts)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => runTeamAction("reset_team", t.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/60"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset Progress
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {stages.map((st) => {
                        const row = tProg.find((p) => p.stage_id === st.id);
                        const status = row?.status || "locked";
                        return (
                          <div
                            key={st.id}
                            className={`rounded-xl border p-2 text-[11px] ${
                              status === "completed"
                                ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                                : status === "awaiting_approval"
                                ? "border-amber-400/70 bg-amber-950/40 text-amber-200"
                                : status === "unlocked"
                                ? "border-cyan-500/40 bg-cyan-950/30 text-cyan-200"
                                : "border-slate-800 bg-slate-900/60 text-slate-500"
                            }`}
                          >
                            <div className="font-bold">Level {st.stage_order}</div>
                            <div className="capitalize">
                              {status.replace("_", " ")}
                            </div>
                            {status !== "completed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  runTeamAction(
                                    status === "awaiting_approval"
                                      ? "approve_stage"
                                      : "unlock_stage",
                                    t.id,
                                    st.id
                                  )
                                }
                                className="mt-1.5 w-full rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-purple-600"
                              >
                                {status === "awaiting_approval"
                                  ? "Approve"
                                  : status === "locked"
                                  ? "Unlock"
                                  : "Complete"}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
