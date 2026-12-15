"use client";

import { useState } from "react";
import { Trophy, Eye, EyeOff, Crown, Save } from "lucide-react";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import type { EventSettings, LeaderboardEntry, Team } from "@/lib/types";

export function AdminLeaderboardManager({
  entries,
  teams,
  settings,
  onUpdated,
}: {
  entries: LeaderboardEntry[];
  teams: Team[];
  settings: EventSettings;
  onUpdated: () => void;
}) {
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id || "");
  const [roundNum, setRoundNum] = useState("1");
  const [points, setPoints] = useState("10");
  const [winnerTeamId, setWinnerTeamId] = useState(
    entries[0]?.team_id || teams[0]?.id || ""
  );
  const [winnerTitle, setWinnerTitle] = useState("1st Place • AI NOVATIVE Champion");
  const [announcementMsg, setAnnouncementMsg] = useState(
    settings.announcement_message ||
      "Congratulations to all finalists and champions of AI NOVATIVE!"
  );

  const togglePublish = async () => {
    await fetch("/api/admin/leaderboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ results_published: !settings.results_published }),
    });
    onUpdated();
  };

  const toggleAnnounceWinners = async () => {
    await fetch("/api/admin/leaderboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        results_published: true,
        winners_announced: !settings.winners_announced,
        announcement_message: announcementMsg,
      }),
    });
    onUpdated();
  };

  const updateTeamScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeamId) return;
    await fetch("/api/admin/leaderboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: selectedTeamId,
        round_number: Number(roundNum),
        points: Number(points || 0),
      }),
    });
    onUpdated();
  };

  const toggleWinnerBadge = async (isWinner: boolean) => {
    if (!winnerTeamId) return;
    await fetch("/api/admin/leaderboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        winner_team_id: winnerTeamId,
        is_winner: isWinner,
        winner_title: winnerTitle,
      }),
    });
    onUpdated();
  };

  return (
    <div className="space-y-6">
      {/* Publish & Winner Announcement Controls */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-400" />
            <div>
              <h3 className="text-lg font-bold text-white">
                Results Publication & Winner Announcement
              </h3>
              <p className="text-xs text-slate-400">
                Hide results during judging, then publish live to the landing page and participant portals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={togglePublish}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                settings.results_published
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400"
              }`}
            >
              {settings.results_published ? (
                <>
                  <Eye className="h-4 w-4" /> Results Published (Live)
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4" /> Results Hidden (Publish Now)
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleAnnounceWinners}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                settings.winners_announced
                  ? "bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30"
                  : "bg-gradient-to-r from-amber-500 to-purple-600 text-white"
              }`}
            >
              <Crown className="h-4 w-4" />
              {settings.winners_announced
                ? "Winners Announced (Toggle Off)"
                : "Announce Official Winners"}
            </button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2 pt-2">
          {/* Edit Round Score */}
          <form
            onSubmit={updateTeamScore}
            className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Adjust Team Round Score
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.team_code} — {t.team_name}
                  </option>
                ))}
              </select>
              <select
                value={roundNum}
                onChange={(e) => setRoundNum(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                <option value="1">Round 1 (MemeGen /10)</option>
                <option value="2">Round 2 (VideoVerse /20)</option>
                <option value="3">Round 3 (Brainstorm /30)</option>
                <option value="4">Round 4 (Blacksite /40)</option>
                <option value="5">Round 5 (Innovation Pitch /50)</option>
              </select>
              <input
                type="number"
                step="0.5"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                placeholder="Points"
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-mono-tech text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500"
            >
              <Save className="h-3.5 w-3.5" /> Update Score & Recalculate Ranks
            </button>
          </form>

          {/* Assign Winner Badge */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Crown Podium Winners
            </p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={winnerTeamId}
                onChange={(e) => setWinnerTeamId(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.team_code} — {t.team_name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={winnerTitle}
                onChange={(e) => setWinnerTitle(e.target.value)}
                placeholder="Winner Title"
                className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
              />
            </div>
            <input
              type="text"
              value={announcementMsg}
              onChange={(e) => setAnnouncementMsg(e.target.value)}
              placeholder="Winner announcement banner message"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => toggleWinnerBadge(true)}
                className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Crown Winner
              </button>
              <button
                type="button"
                onClick={() => toggleWinnerBadge(false)}
                className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Remove Badge
              </button>
            </div>
          </div>
        </div>
      </div>

      <LeaderboardTable
        entries={entries}
        winnersAnnounced={settings.winners_announced}
        announcementMessage={settings.announcement_message}
      />
    </div>
  );
}
