"use client";

import { useState } from "react";
import { AlertTriangle, Trash2, ShieldAlert, CheckCircle2, X } from "lucide-react";
import { OwnerReauthModal } from "./OwnerReauthModal";

interface CleanupPreview {
  cleanup: Record<string, number>;
  preserved: Record<string, number>;
  submission_files_count: number;
  total_affected_rows: number;
  confirmation_phrase: string;
}

const LABELS: Record<string, string> = {
  teams: "Registered Teams",
  participants: "Participant Accounts / Members",
  event_keys: "Event Keys",
  submissions: "Round Submissions",
  scores: "Round Scores",
  leaderboards: "Leaderboard Entries",
  team_progress: "Legacy Escape Progress",
  team_round_access: "Round Access Records",
  team_security_keys: "Security Keys",
  room_access_records: "Room Access Logs",
  round4_challenge_progress: "Round 4 Challenge Progress",
  game_team_round_state: "Coding Game States",
  game_question_progress: "Coding Game Progress",
  game_question_attempts: "Coding Game Attempts",
  nexus_blacksite_progress: "Blacksite Progress",
  nexus_blacksite_attempts: "Blacksite Attempts",
  nexus_vault_unlocks: "Vault Unlocks",
  orbit_r4_team_state: "Round 4 Adventure States",
  orbit_r4_question_attempts: "Round 4 Puzzle Attempts",
  participant_activity_logs: "Participant Activity Logs",
};

export function AdminParticipantResetPanel({
  onResetComplete,
}: {
  onResetComplete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<CleanupPreview | null>(null);
  const [confirmInput, setConfirmInput] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);

  const openModal = async () => {
    setError(null);
    setConfirmInput("");
    setOpen(true);
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/admin/participants/reset", {
        cache: "no-store",
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Unable to fetch cleanup counts.");
        return;
      }
      setPreview(j);
    } catch {
      setError("Network error loading participant counts.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const executeReset = async () => {
    if (running || confirmInput.trim() !== "CLEAR PARTICIPANTS") return;
    setError(null);
    setRunning(true);
    try {
      const res = await fetch("/api/admin/participants/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: confirmInput.trim() }),
      });
      const j = await res.json();
      if (j.code === "OWNER_REAUTH_REQUIRED") {
        setRunning(false);
        setReauthOpen(true);
        return;
      }
      if (!res.ok) {
        setError(j.error || "Failed to clear participant data.");
        return;
      }
      setResultMsg(j.message || "Participant data cleared.");
      setOpen(false);
      setPreview(null);
      setConfirmInput("");
      onResetComplete();
    } catch {
      setError("Network error executing reset.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="glass-card rounded-3xl border-2 border-rose-500/45 p-5 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-rose-300">
            <ShieldAlert className="h-4 w-4" /> Super Admin Danger Zone
          </p>
          <h4 className="text-base font-bold text-white">
            Clear All Participant Data
          </h4>
          <p className="text-xs text-[#E7D7BA]/85 max-w-2xl">
            Removes registered teams, members, submissions, scores, leaderboard entries, and Round 4 progress while preserving all owner/admin accounts, questions, round definitions, reference images, and platform settings.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-400/70 bg-rose-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow hover:bg-rose-500 transition"
        >
          <Trash2 className="h-4 w-4" /> Clear All Participant Data
        </button>
      </div>

      {resultMsg && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>{resultMsg}</span>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border-2 border-rose-500/70 bg-[#1B274A] p-6 text-[#F5ECE0] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-6 w-6 text-rose-400 shrink-0" />
                <div>
                  <h3 className="text-lg font-black text-white">
                    Confirm Destructive Reset
                  </h3>
                  <p className="text-xs text-[#E7D7BA]">
                    This permanently clears participant competition records.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[#E7D7BA] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingPreview && (
              <p className="text-xs text-[#E7D7BA]">Calculating affected counts...</p>
            )}

            {error && (
              <div className="rounded-xl border border-rose-400/60 bg-rose-950/70 px-3 py-2 text-xs text-rose-100">
                {error}
              </div>
            )}

            {preview && (
              <>
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E7D7BA]/20 bg-[#121B36] p-3 text-xs">
                  {Object.entries(preview.cleanup).map(([key, count]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 py-0.5"
                    >
                      <span className="text-[#E7D7BA]/85 truncate">
                        {LABELS[key] || key}
                      </span>
                      <span className="font-mono-tech font-bold text-[#F38C2B]">
                        {count}
                      </span>
                    </div>
                  ))}
                  <div className="col-span-2 mt-1 pt-2 border-t border-[#E7D7BA]/20 flex justify-between font-bold text-white">
                    <span>Submission Files Referenced</span>
                    <span className="font-mono-tech text-[#F38C2B]">
                      {preview.submission_files_count}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-3 text-[11px] text-emerald-100">
                  <strong>Preserved:</strong> {preview.preserved.admin_users} admin/owner account(s), {preview.preserved.rounds} round definitions, {preview.preserved.orbit_r4_questions} Round 4 adventure questions, {preview.preserved.game_questions} coding questions, {preview.preserved.reference_images} reference image(s), and all event settings.
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#E7D7BA]">
                    Type <code className="text-[#F38C2B]">CLEAR PARTICIPANTS</code> to confirm:
                  </label>
                  <input
                    type="text"
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    placeholder="CLEAR PARTICIPANTS"
                    className="w-full rounded-xl border border-rose-400/60 bg-[#121B36] px-3.5 py-2.5 text-sm font-mono-tech text-white focus:border-[#F38C2B] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex-1 rounded-xl border border-[#E7D7BA]/35 py-2.5 text-xs font-bold text-[#E7D7BA] hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  running ||
                  loadingPreview ||
                  confirmInput.trim() !== "CLEAR PARTICIPANTS"
                }
                onClick={executeReset}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-rose-500 disabled:opacity-40"
              >
                {running ? "Clearing..." : "Clear All Participant Data"}
              </button>
            </div>
          </div>
        </div>
      )}

      <OwnerReauthModal
        open={reauthOpen}
        actionLabel="Clear All Participant Data"
        onClose={() => setReauthOpen(false)}
        onVerified={executeReset}
      />
    </div>
  );
}
