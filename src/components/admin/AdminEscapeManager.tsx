"use client";

import { useState } from "react";
import {
  RotateCcw,
  Unlock,
  Save,
  Plus,
  Coins,
  Code2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Crown,
  Edit3,
  Eye,
  EyeOff,
} from "lucide-react";
import type { LeaderboardEntry, Team } from "@/lib/types";

export interface AdminCodingGameConfig {
  round_number: number;
  game_key: string;
  title: string;
  language: string;
  description: string;
  starting_credits: number;
  hint_cost: number;
  wrong_penalty: number;
  timeout_penalty: number;
  question_time_limit_sec: number | null;
  stop_on_zero_credits: boolean;
  is_enabled: boolean;
}

export interface AdminCodingGameQuestion {
  id: string;
  round_number: number;
  question_order: number;
  language: "python" | "java";
  difficulty: "easy" | "tricky";
  title: string;
  prompt: string;
  code_snippet: string;
  options: Array<{ key: string; text: string }>;
  correct_option: string;
  hint_text: string;
  points: number;
  is_enabled: boolean;
}

export interface AdminCodingTeamState {
  team_id: string;
  team_name: string;
  team_code: string;
  round_number: number;
  remaining_credits: number;
  score_points: number;
  current_question_order: number;
  board_tile: number;
  hint_used_count: number;
  wrong_attempts: number;
  timeouts_count: number;
  status: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AdminCodingQuestionProgress {
  team_id: string;
  round_number: number;
  question_id: string;
  question_order: number;
  hint_used: boolean;
  is_solved: boolean;
  attempts: number;
  timeouts: number;
  credits_spent: number;
  points_awarded: number;
}

export interface AdminCodingAttemptRow {
  id: string;
  team_name: string;
  team_code: string;
  round_number: number;
  question_order: number;
  question_title: string;
  selected_option: string | null;
  is_correct: boolean;
  is_timeout: boolean;
  credits_deducted: number;
  remaining_credits_after: number;
  points_awarded: number;
  created_at: string;
}

export interface AdminCodingGamesPayload {
  configs: AdminCodingGameConfig[];
  questions: AdminCodingGameQuestion[];
  team_states: AdminCodingTeamState[];
  question_progress: AdminCodingQuestionProgress[];
  recent_attempts: AdminCodingAttemptRow[];
}

export function AdminEscapeManager({
  teams,
  leaderboard = [],
  adminRole = "admin",
  codingGamesAdmin,
  onUpdated,
}: {
  stages?: unknown[];
  teamProgress?: unknown[];
  teams: Team[];
  leaderboard?: LeaderboardEntry[];
  round4Games?: unknown[];
  round4Progress?: unknown[];
  adminRole?: string;
  codingGamesAdmin?: AdminCodingGamesPayload;
  onUpdated: () => void;
}) {
  const isSuperAdmin = adminRole === "super_admin";
  const configs = codingGamesAdmin?.configs ?? [];
  const questions = codingGamesAdmin?.questions ?? [];
  const teamStates = codingGamesAdmin?.team_states ?? [];
  const questionProgress = codingGamesAdmin?.question_progress ?? [];
  const recentAttempts = codingGamesAdmin?.recent_attempts ?? [];

  const [section, setSection] = useState<"monitor" | "questions" | "credits">(
    "monitor"
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Question editor state
  const [editingQ, setEditingQ] = useState<AdminCodingGameQuestion | null>(null);
  const [qRound, setQRound] = useState<number>(1);
  const [qLang, setQLang] = useState<"python" | "java">("python");
  const [qDiff, setQDiff] = useState<"easy" | "tricky">("easy");
  const [qTitle, setQTitle] = useState("");
  const [qPrompt, setQPrompt] = useState("");
  const [qCode, setQCode] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [qCorrect, setQCorrect] = useState("A");
  const [qHint, setQHint] = useState("");
  const [qPoints, setQPoints] = useState("20");

  // Credit config edits
  const [cfgEdits, setCfgEdits] = useState<
    Record<
      number,
      {
        starting_credits: string;
        hint_cost: string;
        wrong_penalty: string;
        timeout_penalty: string;
        question_time_limit_sec: string;
        stop_on_zero_credits: boolean;
        is_enabled: boolean;
      }
    >
  >({});

  const flash = (ok: string | null, err: string | null) => {
    setStatusMsg(ok);
    setErrMsg(err);
  };

  const runTeamAction = async (
    action: "unlock_round" | "reset_team_round" | "reset_team_all",
    teamId: string,
    roundNumber = 1
  ) => {
    flash(null, null);
    const res = await fetch("/api/admin/coding-games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, teamId, roundNumber }),
    });
    const j = await res.json();
    if (!res.ok) {
      flash(null, j.error || "Team action failed.");
      return;
    }
    flash("Team game progress updated.", null);
    onUpdated();
  };

  const getCfgForm = (c: AdminCodingGameConfig) =>
    cfgEdits[c.round_number] ?? {
      starting_credits: String(c.starting_credits),
      hint_cost: String(c.hint_cost),
      wrong_penalty: String(c.wrong_penalty),
      timeout_penalty: String(c.timeout_penalty),
      question_time_limit_sec: c.question_time_limit_sec
        ? String(c.question_time_limit_sec)
        : "",
      stop_on_zero_credits: c.stop_on_zero_credits,
      is_enabled: c.is_enabled,
    };

  const saveRoundConfig = async (c: AdminCodingGameConfig) => {
    flash(null, null);
    const f = getCfgForm(c);
    const payload: Record<string, unknown> = {
      type: "round_config",
      round_number: c.round_number,
      is_enabled: f.is_enabled,
      question_time_limit_sec: f.question_time_limit_sec
        ? Number(f.question_time_limit_sec)
        : null,
    };
    if (isSuperAdmin) {
      payload.starting_credits = Number(f.starting_credits || 10);
      payload.hint_cost = Number(f.hint_cost || 3);
      payload.wrong_penalty = Number(f.wrong_penalty || 1);
      payload.timeout_penalty = Number(f.timeout_penalty || 1);
      payload.stop_on_zero_credits = f.stop_on_zero_credits;
    }
    const res = await fetch("/api/admin/coding-games", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) {
      flash(null, j.error || "Could not save round rules.");
      return;
    }
    flash(`Saved ${c.title} settings!`, null);
    onUpdated();
  };

  const loadQuestionIntoForm = (q: AdminCodingGameQuestion) => {
    setEditingQ(q);
    setQRound(q.round_number);
    setQLang(q.language);
    setQDiff(q.difficulty);
    setQTitle(q.title);
    setQPrompt(q.prompt);
    setQCode(q.code_snippet);
    setOptA(q.options.find((o) => o.key === "A")?.text || "");
    setOptB(q.options.find((o) => o.key === "B")?.text || "");
    setOptC(q.options.find((o) => o.key === "C")?.text || "");
    setOptD(q.options.find((o) => o.key === "D")?.text || "");
    setQCorrect(q.correct_option);
    setQHint(q.hint_text);
    setQPoints(String(q.points));
  };

  const resetQuestionForm = () => {
    setEditingQ(null);
    setQTitle("");
    setQPrompt("");
    setQCode("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setQCorrect("A");
    setQHint("");
    setQPoints("20");
  };

  const saveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    flash(null, null);
    const options = [
      { key: "A", text: optA.trim() },
      { key: "B", text: optB.trim() },
      { key: "C", text: optC.trim() },
      { key: "D", text: optD.trim() },
    ];
    if (editingQ) {
      const res = await fetch("/api/admin/coding-games", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "question",
          id: editingQ.id,
          title: qTitle,
          prompt: qPrompt,
          code_snippet: qCode,
          options,
          correct_option: qCorrect,
          hint_text: qHint,
          points: Number(qPoints),
          difficulty: qDiff,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        flash(null, j.error || "Failed to update question.");
        return;
      }
      flash("Updated coding question.", null);
      resetQuestionForm();
      onUpdated();
    } else {
      const res = await fetch("/api/admin/coding-games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_question",
          round_number: qRound,
          language: qLang,
          difficulty: qDiff,
          title: qTitle,
          prompt: qPrompt,
          code_snippet: qCode,
          options,
          correct_option: qCorrect,
          hint_text: qHint,
          points: Number(qPoints),
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        flash(null, j.error || "Failed to create question.");
        return;
      }
      flash("Added new coding question!", null);
      resetQuestionForm();
      onUpdated();
    }
  };

  const toggleQuestionEnabled = async (q: AdminCodingGameQuestion) => {
    const res = await fetch("/api/admin/coding-games", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "question",
        id: q.id,
        is_enabled: !q.is_enabled,
      }),
    });
    if (res.ok) onUpdated();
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

  return (
    <div className="space-y-6">
      {/* Navigation Pills */}
      <div className="glass-card rounded-3xl border border-cyan-500/35 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white">
            AI Coding Game Rounds Monitor & Control
          </h3>
          <p className="text-xs text-slate-400">
            Bridge Builder (Python) • Snakes & Ladders (Java) • Bomb Defuse (Python + Java)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSection("monitor")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              section === "monitor"
                ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            Team Performance Monitor
          </button>
          <button
            type="button"
            onClick={() => setSection("questions")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              section === "questions"
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            Questions ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("credits")}
            className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              section === "credits"
                ? "bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950"
                : "border border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            <Coins className="h-3.5 w-3.5" /> Credits & Rules
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-400" />
          <span>{errMsg}</span>
        </div>
      )}

      {/* SECTION 1: LIVE TEAM PERFORMANCE MONITOR */}
      {section === "monitor" && (
        <div className="space-y-4">
          {teams.map((t) => {
            const tStates = teamStates.filter((s) => s.team_id === t.id);
            const tQP = questionProgress.filter((qp) => qp.team_id === t.id);
            const totalPts = tStates.reduce(
              (sum, s) => sum + Number(s.score_points || 0),
              0
            );
            const totalHints = tStates.reduce(
              (sum, s) => sum + Number(s.hint_used_count || 0),
              0
            );
            const totalWrong = tStates.reduce(
              (sum, s) => sum + Number(s.wrong_attempts || 0),
              0
            );
            const totalTimeouts = tStates.reduce(
              (sum, s) => sum + Number(s.timeouts_count || 0),
              0
            );

            const lbEntry = leaderboard.find((l) => l.team_id === t.id);
            const r1Pts = Number(lbEntry?.round1_score ?? 0);
            const r2Pts = Number(lbEntry?.round2_score ?? 0);
            const r3Pts = Number(lbEntry?.round3_score ?? 0);
            const r4Pts = totalPts || Number(lbEntry?.round4_score ?? 0);
            const overallPts = r1Pts + r2Pts + r3Pts + r4Pts;

            return (
              <div
                key={t.id}
                className="glass-card rounded-3xl border border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-xs font-bold text-cyan-300">
                      {t.team_code}
                    </span>
                    <span className="text-sm font-extrabold text-white">
                      {t.team_name}
                    </span>
                    <span className="rounded-full bg-cyan-500/15 border border-cyan-500/40 px-2.5 py-0.5 text-[11px] font-bold text-cyan-200">
                      Overall: {overallPts} / 100
                    </span>
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      R4 Coding: {r4Pts} / 40
                    </span>
                    <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                      Hints: {totalHints} • Wrong: {totalWrong} • Timeouts: {totalTimeouts}
                    </span>
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-mono-tech text-slate-300">
                      Duration: {formatDuration(t.escape_started_at, t.escape_completed_at)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => runTeamAction("reset_team_all", t.id, 1)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-950/70"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset All 3 Rounds
                  </button>
                </div>

                {/* Competition 4-Round Score Strip (/100) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-2xl border border-slate-800 bg-slate-950/60 px-3.5 py-2 text-[11px] font-mono-tech">
                  <div>
                    <span className="text-slate-400">R1 Meme: </span>
                    <span className="font-bold text-white">{r1Pts}/10</span>
                  </div>
                  <div>
                    <span className="text-slate-400">R2 Movie: </span>
                    <span className="font-bold text-white">{r2Pts}/20</span>
                  </div>
                  <div>
                    <span className="text-slate-400">R3 Image: </span>
                    <span className="font-bold text-white">{r3Pts}/30</span>
                  </div>
                  <div>
                    <span className="text-slate-400">R4 Coding: </span>
                    <span className="font-bold text-emerald-300">{r4Pts}/40</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Total: </span>
                    <span className="font-bold text-cyan-300">{overallPts}/100</span>
                  </div>
                </div>

                {/* Per-Round Telemetry Cards */}
                <div className="grid gap-3 md:grid-cols-3">
                  {configs.map((cfg) => {
                    const st = tStates.find(
                      (s) => s.round_number === cfg.round_number
                    );
                    const qRows = questions.filter(
                      (q) => q.round_number === cfg.round_number && q.is_enabled
                    );
                    const qpForRound = tQP.filter(
                      (qp) => qp.round_number === cfg.round_number
                    );
                    const solvedCount = qpForRound.filter((q) => q.is_solved).length;
                    const remCredits = st?.remaining_credits ?? cfg.starting_credits;
                    const statusLabel = st?.status ?? (cfg.round_number === 1 ? "unlocked" : "locked");

                    return (
                      <div
                        key={cfg.round_number}
                        className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white truncate">
                            {cfg.title}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              statusLabel === "completed"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : statusLabel === "out_of_credits"
                                ? "bg-rose-500/20 text-rose-300"
                                : statusLabel === "in_progress"
                                ? "bg-cyan-500/20 text-cyan-200"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {statusLabel.replace(/_/g, " ")}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-center rounded-xl bg-slate-900/80 p-2 text-[11px]">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Score</span>
                            <span className="font-mono-tech font-bold text-emerald-300">
                              {st?.score_points ?? 0}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Credits</span>
                            <span className="font-mono-tech font-bold text-amber-300">
                              {remCredits}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Solved</span>
                            <span className="font-mono-tech font-bold text-cyan-300">
                              {solvedCount}/{qRows.length}
                            </span>
                          </div>
                        </div>

                        {/* Question-Wise Performance Chips */}
                        <div className="grid grid-cols-5 gap-1">
                          {qRows.map((q) => {
                            const qp = qpForRound.find((x) => x.question_id === q.id);
                            return (
                              <div
                                key={q.id}
                                title={`Q${q.question_order}: ${
                                  qp?.is_solved ? "Solved" : "Pending"
                                } | Attempts: ${qp?.attempts ?? 0} | Hint: ${
                                  qp?.hint_used ? "Yes" : "No"
                                }`}
                                className={`rounded-md py-1 text-center font-mono-tech text-[10px] font-bold border ${
                                  qp?.is_solved
                                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                                    : (qp?.attempts ?? 0) > 0
                                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                                    : "border-slate-800 bg-slate-900 text-slate-500"
                                }`}
                              >
                                Q{q.question_order}
                                {qp?.hint_used ? "💡" : ""}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDuration(st?.started_at ?? null, st?.completed_at ?? null)}
                          </span>
                          <div className="flex items-center gap-1">
                            {statusLabel === "locked" && (
                              <button
                                type="button"
                                onClick={() =>
                                  runTeamAction("unlock_round", t.id, cfg.round_number)
                                }
                                className="inline-flex items-center gap-1 rounded bg-purple-600/30 border border-purple-400/40 px-2 py-0.5 text-[10px] font-bold text-purple-200"
                              >
                                <Unlock className="h-3 w-3" /> Unlock
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                runTeamAction("reset_team_round", t.id, cfg.round_number)
                              }
                              className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-rose-400"
                            >
                              Reset R{cfg.round_number}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {recentAttempts.length > 0 && (
            <div className="glass-card rounded-3xl border border-slate-800 p-5 space-y-3">
              <h4 className="text-sm font-bold text-white">
                Recent Answer & Penalty Log
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Team</th>
                      <th className="py-2 pr-3">Round / Q</th>
                      <th className="py-2 pr-3">Answer</th>
                      <th className="py-2 pr-3">Result</th>
                      <th className="py-2 pr-3">Credits</th>
                      <th className="py-2 pr-3">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-200">
                    {recentAttempts.slice(0, 20).map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-3 font-semibold">
                          {a.team_name} ({a.team_code})
                        </td>
                        <td className="py-2 pr-3">
                          R{a.round_number} • Q{a.question_order}
                        </td>
                        <td className="py-2 pr-3 font-mono-tech">
                          {a.is_timeout ? "TIMEOUT" : a.selected_option || "—"}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              a.is_correct
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            {a.is_correct ? "Correct" : a.is_timeout ? "Timeout" : "Wrong"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-mono-tech text-amber-300">
                          -{a.credits_deducted} (left: {a.remaining_credits_after})
                        </td>
                        <td className="py-2 pr-3 font-mono-tech text-emerald-300">
                          +{a.points_awarded}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: QUESTION MANAGER */}
      {section === "questions" && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={saveQuestion}
            className="lg:col-span-5 glass-card rounded-3xl border border-purple-500/30 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Code2 className="h-4 w-4 text-cyan-400" />
                {editingQ ? `Edit R${editingQ.round_number} Q${editingQ.question_order}` : "Add New Coding Question"}
              </h4>
              {editingQ && (
                <button
                  type="button"
                  onClick={resetQuestionForm}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              )}
            </div>

            {!editingQ && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qRound}
                  onChange={(e) => {
                    const rn = Number(e.target.value);
                    setQRound(rn);
                    if (rn === 1) setQLang("python");
                    if (rn === 2) setQLang("java");
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value={1}>Round 1: Bridge Builder</option>
                  <option value={2}>Round 2: Snakes & Ladders</option>
                  <option value={3}>Round 3: Bomb Defuse</option>
                </select>
                <select
                  value={qLang}
                  onChange={(e) => setQLang(e.target.value as "python" | "java")}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="python">Python</option>
                  <option value="java">Java</option>
                </select>
              </div>
            )}

            <input
              type="text"
              required
              value={qTitle}
              onChange={(e) => setQTitle(e.target.value)}
              placeholder="Question Title"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Prompt (e.g. What will be the output?)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={4}
              required
              value={qCode}
              onChange={(e) => setQCode(e.target.value)}
              placeholder="Code Snippet"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono-tech text-xs text-cyan-200"
            />

            <div className="grid grid-cols-2 gap-2">
              <input required value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <input required value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <input required value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <input required value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={qCorrect}
                onChange={(e) => setQCorrect(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="A">Ans: A</option>
                <option value="B">Ans: B</option>
                <option value="C">Ans: C</option>
                <option value="D">Ans: D</option>
              </select>
              <select
                value={qDiff}
                onChange={(e) => setQDiff(e.target.value as "easy" | "tricky")}
                className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="easy">Easy</option>
                <option value="tricky">Slightly Tricky</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={qPoints}
                onChange={(e) => setQPoints(e.target.value)}
                placeholder="Points"
                className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              />
            </div>

            <input
              type="text"
              required
              value={qHint}
              onChange={(e) => setQHint(e.target.value)}
              placeholder="Hint Clue (unlocked for 3 credits)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white"
            >
              {editingQ ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {editingQ ? "Save Question Changes" : "Add Coding Question"}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="glass-card rounded-2xl border border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase">
                    <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-cyan-200">
                      Round {q.round_number} • Q{q.question_order}
                    </span>
                    <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-purple-200">
                      {q.language}
                    </span>
                    <span className="text-emerald-300">
                      Correct: {q.correct_option} ({q.points} pts)
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">{q.title}</p>
                  <pre className="rounded-lg bg-slate-950 p-2 font-mono-tech text-[11px] text-cyan-200 overflow-x-auto">
                    {q.code_snippet}
                  </pre>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadQuestionIntoForm(q)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-400"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleQuestionEnabled(q)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      q.is_enabled
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {q.is_enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    {q.is_enabled ? "Active" : "Hidden"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: CREDITS, PENALTIES & TIMER CONFIG (SUPER ADMIN PROTECTED) */}
      {section === "credits" && (
        <div className="space-y-4">
          {!isSuperAdmin && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-950/35 p-4 text-xs text-amber-200">
              <Crown className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Credit budgets and penalty rules are owner-protected and editable only by the <strong>Super Admin</strong>. You can toggle round availability or timers below.
              </span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {configs.map((c) => {
              const form = getCfgForm(c);
              const updateField = (patch: Partial<typeof form>) =>
                setCfgEdits((prev) => ({
                  ...prev,
                  [c.round_number]: { ...form, ...patch },
                }));
              return (
                <div
                  key={c.round_number}
                  className="glass-card rounded-3xl border border-slate-800 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-white">{c.title}</h4>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={form.is_enabled}
                        onChange={(e) =>
                          updateField({ is_enabled: e.target.checked })
                        }
                      />
                      Enabled
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">
                        Starting Credits
                      </label>
                      <input
                        type="number"
                        disabled={!isSuperAdmin}
                        value={form.starting_credits}
                        onChange={(e) =>
                          updateField({ starting_credits: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">
                        Hint Cost
                      </label>
                      <input
                        type="number"
                        disabled={!isSuperAdmin}
                        value={form.hint_cost}
                        onChange={(e) =>
                          updateField({ hint_cost: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">
                        Wrong Penalty
                      </label>
                      <input
                        type="number"
                        disabled={!isSuperAdmin}
                        value={form.wrong_penalty}
                        onChange={(e) =>
                          updateField({ wrong_penalty: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">
                        Timeout Penalty
                      </label>
                      <input
                        type="number"
                        disabled={!isSuperAdmin}
                        value={form.timeout_penalty}
                        onChange={(e) =>
                          updateField({ timeout_penalty: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-white disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center text-xs">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">
                        Q Timer (sec, optional)
                      </label>
                      <input
                        type="number"
                        value={form.question_time_limit_sec}
                        onChange={(e) =>
                          updateField({
                            question_time_limit_sec: e.target.value,
                          })
                        }
                        placeholder="None"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-white"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 mt-4">
                      <input
                        type="checkbox"
                        disabled={!isSuperAdmin}
                        checked={form.stop_on_zero_credits}
                        onChange={(e) =>
                          updateField({
                            stop_on_zero_credits: e.target.checked,
                          })
                        }
                      />
                      Stop at 0 Credits
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => saveRoundConfig(c)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Round {c.round_number} Rules
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
