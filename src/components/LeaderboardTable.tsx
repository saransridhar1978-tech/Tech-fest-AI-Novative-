"use client";

import { Trophy, Medal, Award, Crown } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/types";
import { Arena3DStage } from "@/components/three/Arena3DStage";

export function LeaderboardTable({
  entries,
  winnersAnnounced = false,
  announcementMessage,
  highlightTeamId,
}: {
  entries: LeaderboardEntry[];
  winnersAnnounced?: boolean;
  announcementMessage?: string | null;
  highlightTeamId?: string;
}) {
  const topThree = entries.slice(0, 3);

  return (
    <div className="animate-page-enter space-y-6">
      {winnersAnnounced && (
        <div className="glass-card glass-card-hover rounded-3xl border border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-purple-600/20 to-cyan-500/15 p-5 shadow-xl">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-400/40">
              <Crown className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                Official Results Announced
              </p>
              <p className="text-sm sm:text-base font-bold text-white mt-0.5">
                {announcementMessage ||
                  "Congratulations to all finalists and champions of AI ARENA!"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3D Trophy Showcase + Animated Top-3 Championship Podium */}
      {topThree.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-amber-400/35 p-4 flex flex-col items-center justify-center text-center">
            <div className="pointer-events-none absolute -top-12 h-36 w-36 rounded-full bg-amber-400/20 blur-3xl" />
            <Arena3DStage variant="trophy_podium" className="h-44 sm:h-52 w-full" />
            <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-amber-300">
              AI ARENA Championship Standings
            </p>
          </div>

          <div className="lg:col-span-8 grid gap-3 sm:grid-cols-3">
            {topThree.map((entry, i) => {
              const rank = entry.rank_position || i + 1;
              const pct = Math.min(100, Math.max(0, Number(entry.total_score || 0)));
              const borderStyle =
                rank === 1
                  ? "border-amber-400/55 bg-gradient-to-b from-amber-500/15 to-purple-950/35"
                  : rank === 2
                  ? "border-cyan-400/45 bg-gradient-to-b from-cyan-500/10 to-slate-950/40"
                  : "border-purple-400/45 bg-gradient-to-b from-purple-500/12 to-slate-950/40";
              return (
                <div
                  key={entry.id || entry.team_id}
                  className={`glass-card glass-card-hover rounded-3xl border p-4 flex flex-col justify-between space-y-3 ${borderStyle}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-sm font-black text-white">
                      {rank === 1 ? (
                        <Trophy className="h-5 w-5 text-amber-400" />
                      ) : rank === 2 ? (
                        <Medal className="h-5 w-5 text-cyan-300" />
                      ) : (
                        <Award className="h-5 w-5 text-purple-300" />
                      )}
                      #{rank}
                    </span>
                    <span className="font-mono-tech text-[10px] rounded-full border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-purple-200">
                      {entry.team_code}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-extrabold text-white truncate">
                      {entry.team_name}
                    </h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {entry.leader_name}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        Total Score
                      </span>
                      <span className="font-mono-tech text-xl font-black text-cyan-300">
                        {Number(entry.total_score || 0)}
                        <span className="text-xs font-normal text-slate-400">/100</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/90 border border-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 via-cyan-400 to-amber-400 transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-1 pt-1 text-center font-mono-tech text-[10px] text-slate-300">
                      <span className="rounded bg-slate-950/60 py-0.5">R1:{Number(entry.round1_score || 0)}</span>
                      <span className="rounded bg-slate-950/60 py-0.5">R2:{Number(entry.round2_score || 0)}</span>
                      <span className="rounded bg-slate-950/60 py-0.5">R3:{Number(entry.round3_score || 0)}</span>
                      <span className="rounded bg-slate-950/60 py-0.5 text-emerald-300">R4:{Number(entry.round4_score || 0)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden rounded-3xl border border-purple-500/30">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Team & Leader</th>
                <th className="px-3 py-3.5 text-center">R1 Meme (/10)</th>
                <th className="px-3 py-3.5 text-center">R2 Movie (/20)</th>
                <th className="px-3 py-3.5 text-center">R3 Image (/30)</th>
                <th className="px-3 py-3.5 text-center text-emerald-300">R4 Coding (/40)</th>
                <th className="px-3 py-3.5 text-center text-amber-300">Bridge (/10)</th>
                <th className="px-3 py-3.5 text-center text-emerald-200">Snakes (/10)</th>
                <th className="px-3 py-3.5 text-center text-rose-300">Bomb (/20)</th>
                <th className="px-4 py-3.5 text-right text-cyan-300">Total (/100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    No leaderboard standings recorded yet.
                  </td>
                </tr>
              ) : (
                entries.map((row, idx) => {
                  const rank = row.rank_position || idx + 1;
                  const isHighlighted = highlightTeamId === row.team_id;
                  const r1 = Number(row.round1_score || 0);
                  const r2 = Number(row.round2_score || 0);
                  const r3 = Number(row.round3_score || 0);
                  const r4 = Number(row.round4_score || 0);
                  const bridge = Number(row.bridge_score ?? 0);
                  const snakes = Number(row.snakes_score ?? 0);
                  const bomb = Number(row.bomb_score ?? 0);
                  const total = Number(row.total_score || 0);
                  const totalPct = Math.min(100, Math.max(0, total));

                  return (
                    <tr
                      key={row.id || row.team_id}
                      className={`transition hover:bg-purple-500/10 ${
                        isHighlighted ? "bg-cyan-950/35" : ""
                      } ${row.is_winner ? "bg-amber-950/20" : ""}`}
                    >
                      <td className="px-4 py-3.5 font-mono-tech font-extrabold">
                        <span className="inline-flex items-center gap-1.5">
                          {rank === 1 ? (
                            <Trophy className="h-4 w-4 text-amber-400" />
                          ) : rank === 2 ? (
                            <Medal className="h-4 w-4 text-slate-300" />
                          ) : rank === 3 ? (
                            <Award className="h-4 w-4 text-amber-600" />
                          ) : null}
                          <span
                            className={
                              rank === 1
                                ? "text-amber-300"
                                : rank <= 3
                                ? "text-cyan-300"
                                : "text-slate-400"
                            }
                          >
                            #{rank}
                          </span>
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">
                            {row.team_name}
                          </span>
                          <span className="font-mono-tech text-[10px] text-cyan-300 border border-cyan-500/30 bg-cyan-500/10 rounded-full px-2 py-0.5">
                            {row.team_code}
                          </span>
                          {row.is_winner && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                              <Crown className="h-3 w-3" />{" "}
                              {row.winner_title || "Winner"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Leader: <span className="text-slate-300">{row.leader_name}</span>
                          {row.room_number ? ` • Room ${row.room_number}` : ""}
                        </p>
                      </td>

                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r1}
                        <span className="text-[10px] text-slate-500">/10</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r2}
                        <span className="text-[10px] text-slate-500">/20</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r3}
                        <span className="text-[10px] text-slate-500">/30</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-bold text-emerald-300">
                        {r4}
                        <span className="text-[10px] text-slate-500">/40</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech text-amber-200">
                        {bridge}
                        <span className="text-[10px] text-slate-500">/10</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech text-emerald-200">
                        {snakes}
                        <span className="text-[10px] text-slate-500">/10</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech text-rose-200">
                        {bomb}
                        <span className="text-[10px] text-slate-500">/20</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="font-mono-tech font-black text-cyan-300">
                          {total}
                          <span className="text-[11px] font-normal text-slate-400">/100</span>
                        </div>
                        <div className="mt-1 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-400"
                            style={{ width: `${totalPct}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
