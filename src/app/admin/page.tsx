"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Layers,
  Users,
  FileCheck2,
  LockKeyhole,
  Trophy,
  Settings,
  LogOut,
  Radio,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { BuzzerAlertSystem } from "@/components/BuzzerAlertSystem";
import { formatSeconds } from "@/components/SyncedCountdown";
import { AdminTimerControl } from "@/components/admin/AdminTimerControl";
import { AdminRoundManager } from "@/components/admin/AdminRoundManager";
import { AdminTeamsManager } from "@/components/admin/AdminTeamsManager";
import { AdminSubmissionsManager } from "@/components/admin/AdminSubmissionsManager";
import { AdminEscapeManager } from "@/components/admin/AdminEscapeManager";
import { AdminLeaderboardManager } from "@/components/admin/AdminLeaderboardManager";
import { AdminSettingsManager } from "@/components/admin/AdminSettingsManager";
import type {
  AdminUser,
  EventSettings,
  LeaderboardEntry,
  RiddleStageAdmin,
  Room,
  Round,
  Submission,
  Team,
} from "@/lib/types";

type AdminTab =
  | "overview"
  | "rounds"
  | "teams"
  | "submissions"
  | "escape"
  | "leaderboard"
  | "settings";

interface AdminOverviewData {
  admin: AdminUser;
  overview: {
    total_teams: number;
    active_teams: number;
    completed_teams: number;
    current_active_round: number | null;
    pending_submissions: number;
    total_submissions: number;
  };
  rooms: (Room & { team_count?: number; active_team_count?: number })[];
  teams: Team[];
  rounds: Round[];
  submissions: Submission[];
  escape_stages: RiddleStageAdmin[];
  team_progress: Array<{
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
  }>;
  leaderboard: LeaderboardEntry[];
  settings: EventSettings;
  admin_users: (AdminUser & { assigned_room_number?: string | null })[];
  server_now: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [roomFilter, setRoomFilter] = useState<string>("all");

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/admin/login");
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
    const es = new EventSource("/api/realtime/stream");
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (parsed.type !== "connected") {
          loadData();
        }
      } catch {
        // ignore
      }
    };
    const interval = setInterval(loadData, 15000);
    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const handleLogout = async () => {
    await fetch("/api/auth/admin", { method: "DELETE" });
    router.push("/admin/login");
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AiArenaBackground />
        <div className="glass-card rounded-2xl px-6 py-4 text-sm text-cyan-300">
          Loading AI ARENA Command Center...
        </div>
      </div>
    );
  }

  const activeRound =
    data.rounds.find((r) => r.is_active) ?? data.rounds[0] ?? null;
  const buzzerSignal = data.rounds.reduce(
    (sum, r) => sum + (r.timer?.buzzer_count || 0),
    0
  );
  const latestBuzzerMsg =
    activeRound?.timer?.buzzer_message || "Arena Buzzer Triggered!";
  const pendingApprovalsCount = data.team_progress.filter(
    (p) => p.status === "awaiting_approval"
  ).length;

  const tabs: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview & Monitor", icon: LayoutDashboard },
    { id: "rounds", label: "Rounds & Assets", icon: Layers },
    { id: "teams", label: "Teams & Rooms", icon: Users },
    {
      id: "submissions",
      label: "Submissions",
      icon: FileCheck2,
      badge: data.overview.pending_submissions || undefined,
    },
    {
      id: "escape",
      label: "Escape Room",
      icon: LockKeyhole,
      badge: pendingApprovalsCount || undefined,
    },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    { id: "settings", label: "Settings & RBAC", icon: Settings },
  ];

  const monitoredTeams = data.teams.filter((t) =>
    roomFilter === "all" ? true : t.room_number === roomFilter
  );

  return (
    <div className="relative min-h-screen">
      <AiArenaBackground />

      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 border-b border-purple-500/25 bg-[#030712]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <ArenaLogo size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-purple-600/20 border border-purple-500/35 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-200">
              Admin Command • {data.admin.role}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <BuzzerAlertSystem
              buzzerSignal={buzzerSignal}
              buzzerMessage={latestBuzzerMsg}
            />
            <Link
              href="/"
              target="_blank"
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-400"
            >
              Public View <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-2.5 flex gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg shadow-purple-600/20"
                    : "text-slate-300 hover:bg-slate-900/80 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.badge ? (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Global Timer & Buzzer Control Always Accessible on Overview & Rounds */}
        {(activeTab === "overview" || activeTab === "rounds") && (
          <AdminTimerControl
            rounds={data.rounds}
            serverNow={data.server_now}
            onActionDone={loadData}
          />
        )}

        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Overview KPI Cards */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-6">
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Total Teams</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-white">
                  {data.overview.total_teams}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Active Teams</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-emerald-300">
                  {data.overview.active_teams}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Escape Completed</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-cyan-300">
                  {data.overview.completed_teams}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Active Round</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-purple-300">
                  {data.overview.current_active_round
                    ? `R${data.overview.current_active_round}`
                    : "None"}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Pending Reviews</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-amber-300">
                  {data.overview.pending_submissions}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs text-slate-400">Total Submissions</p>
                <p className="mt-1 font-mono-tech text-2xl font-bold text-white">
                  {data.overview.total_submissions}
                </p>
              </div>
            </div>

            {/* Room-wise Summary */}
            <div className="grid gap-4 sm:grid-cols-3">
              {data.rooms.map((rm) => (
                <div key={rm.id} className="glass-card rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-sm font-bold text-cyan-300">
                      {rm.room_number}
                    </span>
                    <span className="text-xs text-slate-400">{rm.building}</span>
                  </div>
                  <p className="mt-1 font-semibold text-white">{rm.name}</p>
                  <p className="mt-2 text-xs text-slate-300">
                    Assigned Teams:{" "}
                    <span className="font-bold text-white">
                      {rm.team_count ?? 0}
                    </span>{" "}
                    ({rm.active_team_count ?? 0} active)
                  </p>
                </div>
              ))}
            </div>

            {/* Live Monitoring Table */}
            <div className="glass-card rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
                  <h3 className="text-lg font-bold text-white">
                    Live Arena Monitoring
                  </h3>
                </div>
                <select
                  value={roomFilter}
                  onChange={(e) => setRoomFilter(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                >
                  <option value="all">All Rooms</option>
                  {data.rooms.map((rm) => (
                    <option key={rm.id} value={rm.room_number}>
                      {rm.room_number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">Team</th>
                      <th className="px-4 py-3">Team ID</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Current Round</th>
                      <th className="px-4 py-3">Remaining Time</th>
                      <th className="px-4 py-3">Submission Status</th>
                      <th className="px-4 py-3">Completion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {monitoredTeams.map((t) => {
                      const activeSub = activeRound
                        ? data.submissions.find(
                            (s) =>
                              s.team_id === t.id && s.round_id === activeRound.id
                          )
                        : null;
                      const teamEscapeDone = data.team_progress.filter(
                        (p) => p.team_id === t.id && p.status === "completed"
                      ).length;
                      const totalEscapeStages = data.escape_stages.filter(
                        (st) => st.is_enabled
                      ).length;

                      return (
                        <tr key={t.id} className="hover:bg-purple-500/5">
                          <td className="px-4 py-3 font-semibold text-white">
                            {t.team_name}
                            <div className="text-[11px] text-slate-400 font-normal">
                              {t.leader_name}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono-tech text-xs text-cyan-300">
                            {t.team_code}
                          </td>
                          <td className="px-4 py-3 font-mono-tech text-xs text-slate-200">
                            {t.room_number || "TBA"}
                          </td>
                          <td className="px-4 py-3 text-xs text-purple-200">
                            {activeRound
                              ? `R${activeRound.round_number}: ${activeRound.title}`
                              : "Standby"}
                          </td>
                          <td className="px-4 py-3 font-mono-tech text-xs text-cyan-200">
                            {activeRound?.timer
                              ? formatSeconds(
                                  activeRound.timer.computed_remaining_seconds
                                )
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {activeRound?.round_number === 4 ? (
                              <span className="text-purple-300">
                                Escape: {teamEscapeDone}/{totalEscapeStages} gates
                              </span>
                            ) : activeSub ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300 font-medium">
                                <CheckCircle2 className="h-3 w-3" />
                                Submitted ({activeSub.status})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-400">
                                <Clock className="h-3 w-3" />
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {t.escape_completed_at ? (
                              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Mission Completed
                              </span>
                            ) : !t.is_active ? (
                              <span className="inline-flex items-center gap-1 text-rose-300">
                                <AlertCircle className="h-3.5 w-3.5" /> Disabled
                              </span>
                            ) : (
                              <span className="text-slate-300">Active</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "rounds" && (
          <AdminRoundManager rounds={data.rounds} onUpdated={loadData} />
        )}

        {activeTab === "teams" && (
          <AdminTeamsManager
            teams={data.teams}
            rooms={data.rooms}
            onUpdated={loadData}
          />
        )}

        {activeTab === "submissions" && (
          <AdminSubmissionsManager
            submissions={data.submissions}
            rounds={data.rounds}
            teams={data.teams}
            onUpdated={loadData}
          />
        )}

        {activeTab === "escape" && (
          <AdminEscapeManager
            stages={data.escape_stages}
            teamProgress={data.team_progress}
            teams={data.teams}
            onUpdated={loadData}
          />
        )}

        {activeTab === "leaderboard" && (
          <AdminLeaderboardManager
            entries={data.leaderboard}
            teams={data.teams}
            settings={data.settings}
            onUpdated={loadData}
          />
        )}

        {activeTab === "settings" && (
          <AdminSettingsManager
            settings={data.settings}
            adminUsers={data.admin_users}
            currentAdminRole={data.admin.role}
            rooms={data.rooms}
            onUpdated={loadData}
          />
        )}
      </main>
    </div>
  );
}
