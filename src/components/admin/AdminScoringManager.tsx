"use client";

import { useState } from "react";
import { Award, Save } from "lucide-react";
import type { LeaderboardEntry, Round, Team } from "@/lib/types";

export function AdminScoringManager({
  teams,
  rounds,
  entries,
  onUpdated,
}: {
  teams: Team[];
  rounds: Round[];
  entries: LeaderboardEntry[];
  onUpdated: () => void;
}) {
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id || "");
  const [roundNumber, setRoundNumber] = useState(1);
  const [points, setPoints] = useState("10");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const saveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeamId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/leaderboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: selectedTeamId,
          round_number: roundNumber,
          points: Number(points || 0),
          remarks: remarks || `Round ${roundNumber} official score`,
        }),
      });
      if (res.ok) {
        setRemarks("");
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={saveScore} className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-cyan-400" />
          <h3 className="text-lg font-bold text-white">
            Scoring Management (Award / Adjust Round Scores)
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            required
            value={selectedTeamId}
            onChange={(e) => setSelectedTeamId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          >
            <option value="">Select Team...</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.team_code} — {t.team_name}
              </option>
            ))}
          </select>

          <select
            value={roundNumber}
            onChange={(e) => setRoundNumber(Number(e.target.value))}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          >
            {rounds.map((r) => (
              <option key={r.id} value={r.round_number}>
                Round {r.round_number}: {r.title} (Max {r.max_score})
              </option>
            ))}
          </select>

          <input
            type="number"
            min={0}
            step="0.5"
            required
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            placeholder="Points"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white"
          />

          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Score remarks (optional)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving || !selectedTeamId}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save & Recalculate Rankings"}
        </button>
      </form>

      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-slate-800">
          <h3 className="text-lg font-bold text-white">Round-by-Round Score Matrix</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">R1 Meme /10</th>
                <th className="px-4 py-3">R2 Movie /20</th>
                <th className="px-4 py-3">R3 Brainstorm /30</th>
                <th className="px-4 py-3">R4 Blacksite /40</th>
                <th className="px-4 py-3">R5 Pitch /50</th>
                <th className="px-4 py-3">Overall /150</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No team scores recorded yet.
                  </td>
                </tr>
              ) : (
                entries.map((row) => (
                  <tr key={row.id} className="hover:bg-purple-500/5">
                    <td className="px-4 py-3 font-mono-tech font-bold text-amber-300">
                      #{row.rank_position}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-white">{row.team_name}</span>
                      <span className="block font-mono-tech text-[11px] text-slate-400">
                        {row.team_code}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-slate-200">{Number(row.round1_score)} /10</td>
                    <td className="px-4 py-3 font-mono-tech text-slate-200">{Number(row.round2_score)} /20</td>
                    <td className="px-4 py-3 font-mono-tech text-slate-200">{Number(row.round3_score)} /30</td>
                    <td className="px-4 py-3 font-mono-tech text-slate-200">{Number(row.round4_score)} /40</td>
                    <td className="px-4 py-3 font-mono-tech text-amber-200">{Number(row.round5_score ?? 0)} /50</td>
                    <td className="px-4 py-3 font-mono-tech font-bold text-cyan-300">
                      {Number(row.total_score)} /150
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
