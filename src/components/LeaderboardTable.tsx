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
        <div className="glass-card glass-card-hover rounded-3xl border border-[#F38C2B]/65 p-5 shadow-xl">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F38C2B] text-[#1B274A]">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#F38C2B]">
                Official Results Announced
              </p>
              <p className="text-sm sm:text-base font-bold text-[#F5ECE0] mt-0.5">
                {announcementMessage ||
                  "Congratulations to all finalists and champions of AI NOVATIVE!"}
              </p>
            </div>
          </div>
        </div>
      )}

      {topThree.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-[#F38C2B]/45 p-4 flex flex-col items-center justify-center text-center">
            <div className="pointer-events-none absolute -top-12 h-36 w-36 rounded-full bg-[#F38C2B]/20 blur-3xl" />
            <Arena3DStage variant="trophy_podium" className="h-44 sm:h-52 w-full" />
            <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-[#F38C2B]">
              AI NOVATIVE Championship Standings
            </p>
          </div>

          <div className="lg:col-span-8 grid gap-3 sm:grid-cols-3">
            {topThree.map((entry, i) => {
              const rank = entry.rank_position || i + 1;
              const pct = Math.min(
                100,
                Math.max(0, Math.round(Number(entry.total_score || 0)))
              );
              const borderStyle =
                rank === 1
                  ? "border-[#F38C2B] ring-1 ring-[#F38C2B]/40"
                  : rank === 2
                  ? "border-[#E7D7BA]/60"
                  : "border-[#F38C2B]/45";
              return (
                <div
                  key={entry.id || entry.team_id}
                  className={`glass-card glass-card-hover rounded-3xl border p-4 flex flex-col justify-between space-y-3 ${borderStyle}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono-tech text-sm font-black text-white">
                      {rank === 1 ? (
                        <Trophy className="h-5 w-5 text-[#F38C2B]" />
                      ) : rank === 2 ? (
                        <Medal className="h-5 w-5 text-[#E7D7BA]" />
                      ) : (
                        <Award className="h-5 w-5 text-[#F38C2B]/80" />
                      )}
                      #{rank}
                    </span>
                    <span className="font-mono-tech text-[10px] rounded-full border border-[#F38C2B]/45 bg-[#121B36] px-2 py-0.5 text-[#E7D7BA]">
                      {entry.team_code}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-extrabold text-white truncate">
                      {entry.team_name}
                    </h4>
                    <p className="text-[11px] text-slate-300 truncate">
                      {entry.leader_name}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-slate-300">
                        Total Score
                      </span>
                      <span className="font-mono-tech text-xl font-black text-[#F38C2B]">
                        {Number(entry.total_score || 0)}
                        <span className="text-xs font-normal text-slate-400">/100</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#121B36] border border-[#E7D7BA]/15">
                      <div
                        className="h-full rounded-full bg-[#F38C2B] transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-1 pt-1 text-center font-mono-tech text-[10px] text-[#E7D7BA]">
                      <span className="rounded bg-[#121B36] py-0.5">R1:{Number(entry.round1_score || 0)}</span>
                      <span className="rounded bg-[#121B36] py-0.5">R2:{Number(entry.round2_score || 0)}</span>
                      <span className="rounded bg-[#121B36] py-0.5">R3:{Number(entry.round3_score || 0)}</span>
                      <span className="rounded bg-[#121B36] py-0.5 text-[#F38C2B]">R4:{Number(entry.round4_score || 0)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden rounded-3xl border border-[#F38C2B]/35">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#E7D7BA]/20 bg-[#121B36] text-[11px] uppercase tracking-wider text-[#E7D7BA]">
              <tr>
                <th className="px-4 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Team & Leader</th>
                <th className="px-3 py-3.5 text-center">R1 MemeGen (/10)</th>
                <th className="px-3 py-3.5 text-center">R2 VideoVerse (/20)</th>
                <th className="px-3 py-3.5 text-center">R3 Brainstorm (/30)</th>
                <th className="px-3 py-3.5 text-center text-[#F38C2B]">R4 Escape (/40)</th>
                <th className="px-4 py-3.5 text-right text-[#F38C2B]">Total (/100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7D7BA]/15 text-[#F5ECE0]">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-slate-300"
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
                  const total = Number(row.total_score || 0);
                  const totalPct = Math.min(100, Math.max(0, Math.round(total)));

                  return (
                    <tr
                      key={row.id || row.team_id}
                      className={`transition hover:bg-[#F38C2B]/10 ${
                        isHighlighted ? "bg-[#F38C2B]/15" : ""
                      } ${row.is_winner ? "bg-[#F38C2B]/12" : ""}`}
                    >
                      <td className="px-4 py-3.5 font-mono-tech font-extrabold">
                        <span className="inline-flex items-center gap-1.5">
                          {rank === 1 ? (
                            <Trophy className="h-4 w-4 text-[#F38C2B]" />
                          ) : rank === 2 ? (
                            <Medal className="h-4 w-4 text-[#E7D7BA]" />
                          ) : rank === 3 ? (
                            <Award className="h-4 w-4 text-[#F38C2B]/80" />
                          ) : null}
                          <span
                            className={
                              rank === 1
                                ? "text-[#F38C2B]"
                                : rank <= 3
                                ? "text-[#E7D7BA]"
                                : "text-slate-300"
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
                          <span className="font-mono-tech text-[10px] text-[#E7D7BA] border border-[#F38C2B]/40 bg-[#121B36] rounded-full px-2 py-0.5">
                            {row.team_code}
                          </span>
                          {row.is_winner && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F38C2B] px-2 py-0.5 text-[10px] font-bold text-[#1B274A]">
                              <Crown className="h-3 w-3" />{" "}
                              {row.winner_title || "Winner"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          Leader: <span className="text-white">{row.leader_name}</span>
                          {row.room_number ? ` • Room ${row.room_number}` : ""}
                        </p>
                      </td>

                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r1}
                        <span className="text-[10px] text-slate-400">/10</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r2}
                        <span className="text-[10px] text-slate-400">/20</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-semibold">
                        {r3}
                        <span className="text-[10px] text-slate-400">/30</span>
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono-tech font-bold text-[#F38C2B]">
                        {r4}
                        <span className="text-[10px] text-slate-400">/40</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="font-mono-tech font-black text-[#F38C2B]">
                          {total}
                          <span className="text-[11px] font-normal text-slate-400">/100</span>
                        </div>
                        <div className="mt-1 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-[#121B36]">
                          <div
                            className="h-full rounded-full bg-[#F38C2B]"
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
