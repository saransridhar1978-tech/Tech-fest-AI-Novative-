"use client";

import { useState } from "react";
import {
  Download,
  CheckCircle,
  XCircle,
  Filter,
  Eye,
  FileText,
  X,
  Save,
} from "lucide-react";
import type { Round, Submission, Team } from "@/lib/types";

export function AdminSubmissionsManager({
  submissions,
  rounds,
  teams,
  onUpdated,
}: {
  submissions: Submission[];
  rounds: Round[];
  teams: Team[];
  onUpdated: () => void;
}) {
  const [roundFilter, setRoundFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);

  const [scoreInput, setScoreInput] = useState<string>("0");
  const [commentInput, setCommentInput] = useState<string>("");
  const [statusInput, setStatusInput] = useState<"pending" | "accepted" | "rejected">("accepted");
  const [marksReleased, setMarksReleased] = useState<boolean>(false);
  const [allowResubmit, setAllowResubmit] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  const openModal = (sub: Submission) => {
    setSelectedSub(sub);
    setScoreInput(String(sub.score ?? 0));
    setCommentInput(sub.evaluator_comment || "");
    setStatusInput(sub.status);
    setMarksReleased(sub.marks_released);
    setAllowResubmit(sub.allow_resubmit_override);
  };

  const filtered = submissions.filter((s) => {
    if (roundFilter !== "all" && String(s.round_number) !== roundFilter) {
      return false;
    }
    if (teamFilter !== "all" && s.team_id !== teamFilter) return false;
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    return true;
  });

  const saveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSub) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/submissions/${selectedSub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statusInput,
          score: Number(scoreInput || 0),
          evaluator_comment: commentInput,
          marks_released: marksReleased,
          allow_resubmit_override: allowResubmit,
        }),
      });
      if (res.ok) {
        setSelectedSub(null);
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300 mr-2">
          <Filter className="h-4 w-4" /> Filters
        </div>

        <select
          value={roundFilter}
          onChange={(e) => setRoundFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Submission Rounds</option>
          {rounds
            .filter((r) => r.round_type !== "escape_room" && r.round_number !== 4)
            .map((r) => (
              <option key={r.id} value={String(r.round_number)}>
                Round {r.round_number}: {r.title}
              </option>
            ))}
        </select>

        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.team_code} — {t.team_name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
        </select>

        <span className="ml-auto text-xs text-slate-400">
          Showing {filtered.length} of {submissions.length} submissions
        </span>
      </div>

      {/* Submissions Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center text-sm text-slate-400">
          No submissions match the selected filters yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((sub) => (
            <div
              key={sub.id}
              className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="relative h-48 bg-slate-950 flex items-center justify-center overflow-hidden">
                  {sub.mime_type.startsWith("video/") ? (
                    <video
                      src={`/api/files/${sub.file_path}`}
                      controls
                      className="h-full w-full object-contain bg-black"
                    />
                  ) : sub.mime_type === "application/pdf" ||
                    sub.file_name.toLowerCase().endsWith(".pdf") ? (
                    <a
                      href={`/api/files/${sub.file_path}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center justify-center gap-2 text-amber-200 hover:text-amber-100 p-4 text-center"
                    >
                      <FileText className="h-12 w-12 text-amber-300" />
                      <span className="text-xs font-bold underline">
                        Open Pitch Deck (PDF)
                      </span>
                    </a>
                  ) : (
                    <img
                      src={`/api/files/${sub.file_path}`}
                      alt={sub.title || sub.file_name}
                      className="h-full w-full object-contain"
                    />
                  )}
                  <span
                    className={`absolute top-3 right-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      sub.status === "accepted"
                        ? "bg-emerald-500/80 text-white"
                        : sub.status === "rejected"
                        ? "bg-rose-600/80 text-white"
                        : "bg-amber-500/80 text-slate-950"
                    }`}
                  >
                    {sub.status}
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tech font-bold text-cyan-300">
                      R{sub.round_number} • {sub.team_code}
                    </span>
                    <span className="text-slate-400">
                      {new Date(sub.submitted_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <h4 className="font-bold text-white">
                    {sub.team_name}
                    {sub.title ? ` — "${sub.title}"` : ""}
                  </h4>

                  {sub.prompt_text && (
                    <div className="rounded-xl border border-purple-500/20 bg-purple-950/20 p-2.5 text-xs text-purple-100">
                      <span className="font-bold text-purple-300 block mb-0.5">
                        Original AI Prompt:
                      </span>
                      <p className="line-clamp-3">{sub.prompt_text}</p>
                    </div>
                  )}

                  {sub.explanation && (
                    <p className="text-xs text-slate-300 line-clamp-2">
                      {sub.explanation}
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-800/80 p-3.5 flex items-center justify-between gap-2 bg-slate-950/40">
                <div className="text-xs">
                  <span className="text-slate-400">Score: </span>
                  <span className="font-mono-tech font-bold text-cyan-300">
                    {Number(sub.score ?? 0)}
                  </span>
                  {sub.marks_released && (
                    <span className="ml-1.5 text-[10px] text-emerald-400">
                      (Released)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`/api/files/${sub.file_path}?download=1`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => openModal(sub)}
                    className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-500"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Evaluate
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Evaluation Modal */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-mono-tech text-cyan-300">
                  Round {selectedSub.round_number} • {selectedSub.team_code}
                </p>
                <h3 className="text-xl font-bold text-white">
                  Evaluate {selectedSub.team_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black border border-slate-800">
              {selectedSub.mime_type.startsWith("video/") ? (
                <video
                  src={`/api/files/${selectedSub.file_path}`}
                  controls
                  className="w-full max-h-[360px]"
                />
              ) : selectedSub.mime_type === "application/pdf" ||
                selectedSub.file_name.toLowerCase().endsWith(".pdf") ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 px-4 text-center">
                  <FileText className="h-14 w-14 text-amber-300" />
                  <p className="text-sm font-bold text-white">
                    {selectedSub.file_name}
                  </p>
                  <a
                    href={`/api/files/${selectedSub.file_path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Open Pitch Deck PDF in New Tab
                  </a>
                </div>
              ) : (
                <img
                  src={`/api/files/${selectedSub.file_path}`}
                  alt={selectedSub.file_name}
                  className="w-full max-h-[360px] object-contain mx-auto"
                />
              )}
            </div>

            {selectedSub.prompt_text && (
              <div className="rounded-xl border border-purple-500/30 bg-purple-950/30 p-3.5 text-sm text-purple-100">
                <p className="text-xs font-bold uppercase text-purple-300 mb-1">
                  Submitted AI Prompt
                </p>
                {selectedSub.prompt_text}
              </div>
            )}

            {selectedSub.explanation && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-sm text-slate-200">
                <p className="text-xs font-bold uppercase text-slate-400 mb-1">
                  Participant Notes
                </p>
                {selectedSub.explanation}
              </div>
            )}

            <form onSubmit={saveEvaluation} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Status
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStatusInput("accepted")}
                      className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold border ${
                        statusInput === "accepted"
                          ? "border-emerald-400 bg-emerald-600/30 text-emerald-200"
                          : "border-slate-700 bg-slate-900 text-slate-400"
                      }`}
                    >
                      <CheckCircle className="h-3.5 w-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusInput("rejected")}
                      className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold border ${
                        statusInput === "rejected"
                          ? "border-rose-400 bg-rose-600/30 text-rose-200"
                          : "border-slate-700 bg-slate-900 text-slate-400"
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Marks / Score
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    step="0.5"
                    value={scoreInput}
                    onChange={(e) => setScoreInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono-tech text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Evaluator Comments
                </label>
                <textarea
                  rows={2}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Feedback for team..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex flex-wrap gap-5 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={marksReleased}
                    onChange={(e) => setMarksReleased(e.target.checked)}
                  />
                  Release marks & feedback to participant portal
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowResubmit}
                    onChange={(e) => setAllowResubmit(e.target.checked)}
                  />
                  Allow one-time resubmission for this team
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSub(null)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2 text-xs font-bold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save Evaluation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
