"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Search, ClipboardList } from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { ActivityLog, Team } from "@/lib/types";

const ACTIVITY_TYPES = [
  "ALL",
  "TEAM_REGISTERED",
  "PARTICIPANT_REGISTERED",
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "EVENT_KEY_GENERATED",
  "EVENT_KEY_UPDATED",
  "EVENT_KEY_USED",
  "SUBMISSION_UPLOADED",
  "SUBMISSION_EVALUATED",
  "SCORE_UPDATED",
  "ROOM_ALLOCATED",
  "ROUND_UPDATED",
  "TIMER_UPDATED",
  "BUZZER_TRIGGERED",
  "ESCAPE_STAGE_SOLVED",
  "ESCAPE_STAGE_APPROVED",
  "ESCAPE_MISSION_COMPLETED",
];

export function AdminActivityRecords({
  initialLogs,
  teams,
}: {
  initialLogs: ActivityLog[];
  teams: Team[];
}) {
  const [logs, setLogs] = useState<ActivityLog[]>(initialLogs);
  const [dateFilter, setDateFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(initialLogs.length);
  const [loading, setLoading] = useState(false);

  const buildParams = useCallback(
    (extra?: Record<string, string>) => {
      const sp = new URLSearchParams();
      if (dateFilter) sp.set("date", dateFilter);
      if (teamFilter !== "all") sp.set("team_id", teamFilter);
      if (roundFilter !== "all") sp.set("round", roundFilter);
      if (typeFilter !== "ALL") sp.set("activity_type", typeFilter);
      if (search.trim()) sp.set("search", search.trim());
      sp.set("page", String(page));
      sp.set("pageSize", "50");
      if (extra) {
        for (const [k, v] of Object.entries(extra)) sp.set(k, v);
      }
      return sp;
    },
    [dateFilter, teamFilter, roundFilter, typeFilter, search, page]
  );

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const sp = buildParams();
      const res = await fetch(`/api/admin/activity-logs?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const j = await res.json();
        setLogs(j.logs || []);
        setTotal(j.pagination?.total ?? 0);
        setTotalPages(j.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const exportCsvUrl = `/api/admin/activity-logs?${buildParams({ format: "csv" }).toString()}`;

  return (
    <div className="space-y-5">
      {/* Filter & Export Controls */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-lg font-bold text-white">
                Daily Activity Records & Audit Trail
              </h3>
              <p className="text-xs text-slate-400">
                Persistent append-only PostgreSQL audit logs • Timestamps in Asia/Kolkata (IST)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLogs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <a
              href={exportCsvUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            title="Filter by IST Date"
          />

          <select
            value={teamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setPage(1);
            }}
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
            value={roundFilter}
            onChange={(e) => {
              setRoundFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          >
            <option value="all">All Rounds</option>
            {[1, 2, 3, 4].map((rn) => (
              <option key={rn} value={String(rn)}>
                Round {rn}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          >
            {ACTIVITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "ALL" ? "All Activity Types" : t}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search actor, details..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      </div>

      {/* Records Table */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Timestamp (IST)</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Round</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No activity records match the selected filters.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-purple-500/5">
                    <td className="px-4 py-3 font-mono-tech text-[11px] text-slate-300 whitespace-nowrap">
                      {formatISTDateTime(l.created_at)}
                    </td>
                    <td className="px-4 py-3 font-mono-tech font-bold text-cyan-300">
                      {l.activity_type}
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {l.team_name ? (
                        <>
                          <span className="font-semibold text-white">{l.team_name}</span>
                          {l.team_code && (
                            <span className="block font-mono-tech text-[10px] text-slate-400">
                              {l.team_code}
                            </span>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <span className="uppercase text-[10px] text-purple-300 mr-1">
                        [{l.actor_type}]
                      </span>
                      {l.actor_identity}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-slate-300">
                      {l.round_number ? `R${l.round_number}` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          l.status === "failed" || l.status === "rejected"
                            ? "bg-rose-500/20 text-rose-300"
                            : l.status === "success" || l.status === "approved"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-[11px] text-slate-400 max-w-xs truncate">
                      {JSON.stringify(l.details || {})}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing page {page} of {totalPages} ({total} total records)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
