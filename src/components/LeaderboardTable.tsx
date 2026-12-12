"use client";

import { Crown, Trophy, CheckCircle2, Clock } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/types";
import { formatSeconds } from "./SyncedCountdown";

export function LeaderboardTable({
  entries,
  winnersAnnounced,
  announcementMessage,
}: {
  entries: LeaderboardEntry[];
  winnersAnnounced?: boolean;
  announcementMessage?: string | null;
}) {
  const winners = entries.filter((e) => e.is_winner);
  const topThree = winners.length > 0 ? winners : entries.slice(0, 3);

  return (
    <div className="space-y-6">
      {winnersAnnounced && topThree.length > 0 && (
        <div className="glass-card animate-unlock rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-purple-900/30 to-cyan-900/20 p-6">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-400/15 px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-300 mb-3">
              <Crown className="h-4 w-4" />
              Official Winner Announcement
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold text-white">
              AI ARENA Champions
            </h3>
            {announcementMessage && (
              <p className="mt-2 max-w-2xl text-sm text-slate-200">
                {announcementMessage}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {topThree.map((entry, idx) => (
              <div
                key={entry.team_id}
                className={`rounded-2xl border p-5 text-center transition ${
                  idx === 0
                    ? "border-amber-400/70 bg-amber-500/10 shadow-lg shadow-amber-500/20"
                    : "border-purple-400/30 bg-slate-900/70"
                }`}
              >
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-purple-600 text-white shadow-md">
                  <Trophy className="h-6 w-6" />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  {entry.winner_title || `Rank #${entry.rank_position || idx + 1}`}
                </p>
                <h4 className="mt-1 text-lg font-bold text-white">
                  {entry.team_name}
                </h4>
                <p className="text-xs text-slate-400">
                  {entry.team_code} • Room {entry.room_number || "TBA"}
                </p>
                <p className="mt-3 font-mono-tech text-2xl font-bold text-cyan-300">
                  {Number(entry.total_score)} pts
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Team</th>
                <th className="px-4 py-3.5">Room</th>
                <th className="px-4 py-3.5 text-right">R1 Meme /10</th>
                <th className="px-4 py-3.5 text-right">R2 Movie /20</th>
                <th className="px-4 py-3.5 text-right">R3 Prompt /30</th>
                <th className="px-4 py-3.5 text-right">R4 Coding /40</th>
                <th className="px-4 py-3.5 text-right">Overall /100</th>
                <th className="px-4 py-3.5">Round 4 Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    No leaderboard records yet.
                  </td>
                </tr>
              ) : (
                entries.map((row, idx) => (
                  <tr
                    key={row.team_id}
                    className={`transition hover:bg-purple-500/5 ${
                      row.is_winner ? "bg-amber-500/5" : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 font-mono-tech font-bold">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                          (row.rank_position ?? idx + 1) === 1
                            ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                            : (row.rank_position ?? idx + 1) === 2
                            ? "bg-slate-300/20 text-slate-200 border border-slate-400/40"
                            : (row.rank_position ?? idx + 1) === 3
                            ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        #{row.rank_position ?? idx + 1}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-white flex items-center gap-2">
                        {row.team_name}
                        {row.is_winner && (
                          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            {row.winner_title || "WINNER"}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {row.team_code} • {row.leader_name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {row.room_number || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tech text-slate-200">
                      {Number(row.round1_score)} <span className="text-[10px] text-slate-500">/10</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tech text-slate-200">
                      {Number(row.round2_score)} <span className="text-[10px] text-slate-500">/20</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tech text-slate-200">
                      {Number(row.round3_score)} <span className="text-[10px] text-slate-500">/30</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tech text-slate-200">
                      {Number(row.round4_score)} <span className="text-[10px] text-slate-500">/40</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tech text-base font-bold text-cyan-300">
                      {Number(row.total_score)} <span className="text-xs font-normal text-slate-400">/100</span>
                    </td>
                    <td className="px-4 py-3.5">
                      {row.escape_completed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {row.escape_time_seconds
                            ? `Escaped (${formatSeconds(row.escape_time_seconds)})`
                            : "Completed"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-400">
                          <Clock className="h-3.5 w-3.5" />
                          In Progress
                        </span>
                      )}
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
