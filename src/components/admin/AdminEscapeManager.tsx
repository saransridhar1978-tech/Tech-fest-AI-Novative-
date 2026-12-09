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
} from "lucide-react";
import type { EscapeActivityType, RiddleStageAdmin, Team } from "@/lib/types";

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
  onUpdated,
}: {
  stages: RiddleStageAdmin[];
  teamProgress: TeamProgressRow[];
  teams: Team[];
  onUpdated: () => void;
}) {
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [activityType, setActivityType] =
    useState<EscapeActivityType>("logical_riddle");
  const [description, setDescription] = useState("");
  const [prompt, setPrompt] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [hintText, setHintText] = useState("");
  const [points, setPoints] = useState("25");
  const [stageOrder, setStageOrder] = useState(String(stages.length + 1));

  const startEdit = (st: RiddleStageAdmin) => {
    setEditingStageId(st.id);
    setTitle(st.title);
    setActivityType(st.activity_type);
    setDescription(st.description);
    setPrompt(st.prompt || "");
    setOptionsText((st.options || []).join("\n"));
    setCorrectAnswer(st.correct_answer || "");
    setHintText(st.hint_text || "");
    setPoints(String(st.points));
    setStageOrder(String(st.stage_order));
  };

  const resetForm = () => {
    setEditingStageId(null);
    setTitle("");
    setActivityType("logical_riddle");
    setDescription("");
    setPrompt("");
    setOptionsText("");
    setCorrectAnswer("");
    setHintText("");
    setPoints("25");
    setStageOrder(String(stages.length + 1));
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      activity_type: activityType,
      description,
      prompt,
      options: optionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      correct_answer: correctAnswer,
      hint_text: hintText,
      points: Number(points || 25),
      stage_order: Number(stageOrder || stages.length + 1),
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

  const awaitingApprovals = teamProgress.filter(
    (p) => p.status === "awaiting_approval"
  );

  return (
    <div className="space-y-6">
      {/* Pending Physical / Comedy Challenge Approvals */}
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
                    {p.team_code} • Room {p.room_number || "TBA"}
                  </p>
                  <p className="font-bold text-white">{p.team_name}</p>
                  <p className="text-xs text-amber-200">
                    Gate {p.stage_order}: {p.stage_title}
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
        {/* Stage Editor / Creator */}
        <form
          onSubmit={handleSaveStage}
          className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">
              {editingStageId ? "Edit Escape Stage" : "Add Escape Room Stage"}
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
                Stage Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Gate 06: Neural Lock"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Order #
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Activity Type
              </label>
              <select
                value={activityType}
                onChange={(e) =>
                  setActivityType(e.target.value as EscapeActivityType)
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="technical_quiz">Technical Quiz (MCQ)</option>
                <option value="logical_riddle">Logical Riddle</option>
                <option value="physical_activity">Physical Activity (Admin Verify)</option>
                <option value="comedy_challenge">Comedy Challenge (Admin Verify)</option>
                <option value="final_mystery">Final Mystery</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Points
              </label>
              <input
                type="number"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono-tech text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Mission Brief / Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short mission card summary"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Riddle / Question / Challenge Prompt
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
                rows={4}
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder="Option A&#10;Option B&#10;Option C&#10;Option D"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          )}

          {activityType !== "physical_activity" &&
            activityType !== "comedy_challenge" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Correct Answer (Backend-only; use | for multiple valid answers)
                </label>
                <input
                  type="text"
                  required
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="Exact answer or option text"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Hint Text
            </label>
            <input
              type="text"
              value={hintText}
              onChange={(e) => setHintText(e.target.value)}
              placeholder="Optional hint for teams"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white"
          >
            {editingStageId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingStageId ? "Update Stage" : "Create Stage"}
          </button>
        </form>

        {/* Configured Stages List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card rounded-3xl p-6 space-y-3">
            <h3 className="text-lg font-bold text-white">
              Escape Room Sequence ({stages.length} Gates)
            </h3>
            <div className="space-y-3">
              {stages.map((st) => (
                <div
                  key={st.id}
                  className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-purple-600/25 px-2 py-0.5 font-mono-tech text-xs font-bold text-purple-300">
                        #{st.stage_order}
                      </span>
                      <span className="text-xs uppercase tracking-wider text-cyan-300">
                        {st.activity_type.replace("_", " ")}
                      </span>
                      <span className="text-xs text-slate-400">
                        • {st.points} pts
                      </span>
                    </div>
                    <h4 className="font-bold text-white text-sm">{st.title}</h4>
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {st.prompt}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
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

          {/* Live Team Progress Matrix */}
          <div className="glass-card rounded-3xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">
              Live Team Escape Progress & Overrides
            </h3>
            <div className="space-y-3">
              {teams.map((t) => {
                const tProg = teamProgress.filter((p) => p.team_id === t.id);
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
                        <span className="ml-2 text-xs text-slate-400">
                          Room {t.room_number || "TBA"}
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
                            <div className="font-bold">Gate #{st.stage_order}</div>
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
