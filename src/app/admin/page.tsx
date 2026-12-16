"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  LayoutGrid,
  Layers,
  FileCheck2,
  Clock,
  BellRing,
  Award,
  Trophy,
  LockKeyhole,
  ClipboardList,
  Settings,
  LogOut,
  Radio,
  CheckCircle2,
  AlertCircle,
  KeyRound,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { BuzzerAlertSystem } from "@/components/BuzzerAlertSystem";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatSeconds } from "@/components/SyncedCountdown";
import { Arena3DStage } from "@/components/three/Arena3DStage";
import { AdminTimerControl } from "@/components/admin/AdminTimerControl";
import { AdminBuzzerControl } from "@/components/admin/AdminBuzzerControl";
import { AdminRoundManager } from "@/components/admin/AdminRoundManager";
import { AdminTeamsManager } from "@/components/admin/AdminTeamsManager";
import { AdminParticipantsManager } from "@/components/admin/AdminParticipantsManager";
import { AdminPortalControl } from "@/components/admin/AdminPortalControl";
import { AdminSubmissionsManager } from "@/components/admin/AdminSubmissionsManager";
import { AdminScoringManager } from "@/components/admin/AdminScoringManager";
import {
  AdminEscapeManager,
  type AdminCodingGamesPayload,
} from "@/components/admin/AdminEscapeManager";
import {
  AdminOrbitR4Manager,
  type AdminOrbitR4Payload,
} from "@/components/admin/AdminOrbitR4Manager";
import { AdminLeaderboardManager } from "@/components/admin/AdminLeaderboardManager";
import { AdminActivityRecords } from "@/components/admin/AdminActivityRecords";
import { AdminSettingsManager } from "@/components/admin/AdminSettingsManager";
import type {
  ActivityLog,
  AdminUser,
  EventKey,
  EventSettings,
  LeaderboardEntry,
  Participant,
  RiddleStageAdmin,
  Room,
  Round,
  Submission,
  Team,
} from "@/lib/types";

type AdminTab =
  | "overview"
  | "teams"
  | "participants"
  | "portal_control"
  | "rounds"
  | "submissions"
  | "timer"
  | "buzzer"
  | "scoring"
  | "leaderboard"
  | "nexus"
  | "escape"
  | "activity"
  | "settings";

interface AdminOverviewData {
  admin: AdminUser;
  overview: {
    total_teams: number;
    total_participants: number;
    active_teams: number;
    completed_teams: number;
    completed_rounds: number;
    current_active_round: number | null;
    pending_submissions: number;
    total_submissions: number;
    event_status: string;
  };
  rooms: (Room & { team_count?: number; active_team_count?: number })[];
  teams: Team[];
  participants: Participant[];
  event_keys: EventKey[];
  activity_logs: ActivityLog[];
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
  coding_games_admin?: AdminCodingGamesPayload;
  orbit_r4_admin?: AdminOrbitR4Payload;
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

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/");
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
    const interval = setInterval(loadData, 20000);
    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const handleLogout = async () => {
    await fetch("/api/auth/admin", { method: "DELETE" });
    router.push("/");
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AiArenaBackground />
        <div className="glass-card rounded-2xl px-6 py-4 text-sm text-cyan-300">
          Loading AI NOVATIVE Command Center...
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
    { id: "overview", label: "Overview Dashboard", icon: LayoutDashboard },
    { id: "teams", label: "Participant Teams", icon: Users },
    { id: "participants", label: "Team Members", icon: UserCheck },
    { id: "portal_control", label: "Participant Portal", icon: LayoutGrid },
    { id: "rounds", label: "Round Management", icon: Layers },
    {
      id: "submissions",
      label: "Submission Management",
      icon: FileCheck2,
      badge: data.overview.pending_submissions || undefined,
    },
    { id: "timer", label: "Timer Control", icon: Clock },
    { id: "buzzer", label: "Buzzer Control", icon: BellRing },
    { id: "scoring", label: "Scoring Management", icon: Award },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    {
      id: "nexus",
      label: "Round 4: ORBIT AI vs NEXUS",
      icon: KeyRound,
      badge:
        data.orbit_r4_admin?.team_states?.filter((t) => t.master_unlocked)
          .length || undefined,
    },
    {
      id: "escape",
      label: "Round 4 Games Monitor",
      icon: LockKeyhole,
      badge: pendingApprovalsCount || undefined,
    },
    { id: "activity", label: "Activity Records", icon: ClipboardList },
    {
      id: "settings",
      label:
        data.admin.role === "super_admin"
          ? "Owner & Admin Settings"
          : "Account Security",
      icon: Settings,
    },
  ];

  const monitoredTeams = data.teams;

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <AiArenaBackground />

      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 border-b border-purple-500/25 bg-[#030712]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <ArenaLogo size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-purple-600/20 border border-purple-500/35 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-200">
              Admin Command • {data.admin.role}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <BuzzerAlertSystem
              buzzerSignal={buzzerSignal}
              buzzerMessage={latestBuzzerMsg}
            />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Horizontal Scroll Tabs */}
        <div className="lg:hidden mx-auto max-w-7xl px-4 pb-2.5 flex gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-purple-600 to-cyan-600 text-white"
                    : "text-slate-300 bg-slate-900/70"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 flex gap-6 items-start">
        {/* Desktop 14-Section Command Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 glass-card rounded-3xl border border-purple-500/25 p-3 space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg shadow-purple-600/20"
                    : "text-slate-300 hover:bg-slate-900/80 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.badge ? (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </aside>

        {/* Active Section Canvas */}
        <main className="animate-page-enter flex-1 min-w-0 space-y-6">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Futuristic 3D Control Center Hero & Telemetry Bars */}
              <div className="glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-purple-500/35 p-5 sm:p-6">
                <div className="pointer-events-none absolute -top-20 -right-20 h-60 w-60 rounded-full bg-purple-600/20 blur-3xl" />
                <div className="relative z-10 grid gap-5 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-8 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-purple-200">
                        <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                        AI NOVATIVE Command Telemetry
                      </span>
                      <span className="font-mono-tech text-xs text-cyan-300">
                        {data.overview.event_status}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-cyan-200 bg-clip-text text-transparent">
                      Live Arena Operations & Control
                    </h2>
                    {/* Animated Telemetry Bars */}
                    <div className="grid gap-3 sm:grid-cols-3 pt-1">
                      <div className="rounded-2xl border border-purple-500/25 bg-slate-950/55 p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>Active Teams</span>
                          <span className="font-mono-tech font-bold text-emerald-300">
                            {data.overview.active_teams}/{Math.max(1, data.overview.total_teams)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-700"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (data.overview.active_teams /
                                    Math.max(1, data.overview.total_teams)) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="rounded-2xl border border-purple-500/25 bg-slate-950/55 p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>Evaluated Entries</span>
                          <span className="font-mono-tech font-bold text-purple-300">
                            {Math.max(0, data.overview.total_submissions - data.overview.pending_submissions)}/
                            {Math.max(1, data.overview.total_submissions)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all duration-700"
                            style={{
                              width: `${Math.min(
                                100,
                                data.overview.total_submissions === 0
                                  ? 0
                                  : Math.round(
                                      ((data.overview.total_submissions -
                                        data.overview.pending_submissions) /
                                        data.overview.total_submissions) *
                                        100
                                    )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="rounded-2xl border border-purple-500/25 bg-slate-950/55 p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>Rounds Finished</span>
                          <span className="font-mono-tech font-bold text-cyan-300">
                            {data.overview.completed_rounds}/{Math.max(1, data.rounds.length)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-700"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (data.overview.completed_rounds /
                                    Math.max(1, data.rounds.length)) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-4">
                    <div className="rounded-2xl border border-purple-500/25 bg-slate-950/45 p-2">
                      <Arena3DStage variant="admin_command" className="h-44 sm:h-52 w-full" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 8 Overview KPI Cards */}
              <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Total Registered Teams</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-white">
                    {data.overview.total_teams}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Total Participants</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-cyan-300">
                    {data.overview.total_participants}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Active Teams</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-emerald-300">
                    {data.overview.active_teams}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Current Active Round</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-purple-300">
                    {data.overview.current_active_round
                      ? `Round ${data.overview.current_active_round}`
                      : "None"}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Total Submissions</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-white">
                    {data.overview.total_submissions}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Pending Evaluations</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-amber-300">
                    {data.overview.pending_submissions}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Completed Rounds</p>
                  <p className="mt-1 font-mono-tech text-2xl font-bold text-cyan-200">
                    {data.overview.completed_rounds} / {data.rounds.length}
                  </p>
                </div>
                <div className="glass-card glass-card-hover rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Current Event Status</p>
                  <p className="mt-1 text-base font-bold text-emerald-300 truncate">
                    {data.overview.event_status}
                  </p>
                </div>
              </div>

              {/* Admin-Only Live Timer Quick Control */}
              <AdminTimerControl
                rounds={data.rounds}
                serverNow={data.server_now}
                onActionDone={loadData}
              />

              {/* Live Monitoring Table */}
              <div className="glass-card rounded-3xl overflow-hidden">
                <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
                    <h3 className="text-lg font-bold text-white">
                      Live Arena Monitoring
                    </h3>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-3">Team</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Reg ID</th>
                        <th className="px-4 py-3">Timer Remaining</th>
                        <th className="px-4 py-3">Submission Status</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {monitoredTeams.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                            No teams registered yet. Add teams in Participant Teams.
                          </td>
                        </tr>
                      ) : (
                        monitoredTeams.map((t) => {
                          const activeSub = activeRound
                            ? data.submissions.find(
                                (s) =>
                                  s.team_id === t.id && s.round_id === activeRound.id
                              )
                            : null;
                          const teamOrbitR4 =
                            data.orbit_r4_admin?.team_states?.find(
                              (b) => b.team_id === t.id
                            );
                          const teamEscapeDone = teamOrbitR4
                            ? Array.isArray(teamOrbitR4.completed_subrounds)
                              ? teamOrbitR4.completed_subrounds.length
                              : 0
                            : data.team_progress.filter(
                                (p) => p.team_id === t.id && p.status === "completed"
                              ).length;
                          const totalEscapeStages = teamOrbitR4
                            ? Math.max(
                                3,
                                data.orbit_r4_admin?.subrounds?.filter((s) => s.is_active).length || 3
                              )
                            : data.escape_stages.filter((st) => st.is_enabled).length || 4;

                          return (
                            <tr key={t.id} className="hover:bg-purple-500/5">
                              <td className="px-4 py-3 font-semibold text-white">
                                {t.team_name}
                                <div className="text-[11px] text-slate-400 font-normal">
                                  {t.leader_name}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-cyan-300">
                                {t.leader_email || "—"}
                              </td>
                              <td className="px-4 py-3 font-mono-tech text-xs text-cyan-300">
                                {t.registration_number || t.team_code}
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
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "teams" && (
            <AdminTeamsManager
              teams={data.teams}
              rooms={data.rooms}
              mode="teams"
              onUpdated={loadData}
            />
          )}

          {activeTab === "participants" && (
            <AdminParticipantsManager
              participants={data.participants}
              teams={data.teams}
              onUpdated={loadData}
            />
          )}

          {activeTab === "portal_control" && (
            <AdminPortalControl
              settings={data.settings}
              rounds={data.rounds}
              onUpdated={loadData}
            />
          )}

          {activeTab === "rounds" && (
            <AdminRoundManager rounds={data.rounds} onUpdated={loadData} />
          )}

          {activeTab === "submissions" && (
            <AdminSubmissionsManager
              submissions={data.submissions}
              rounds={data.rounds}
              teams={data.teams}
              onUpdated={loadData}
            />
          )}

          {activeTab === "timer" && (
            <AdminTimerControl
              rounds={data.rounds}
              serverNow={data.server_now}
              onActionDone={loadData}
            />
          )}

          {activeTab === "buzzer" && (
            <AdminBuzzerControl rounds={data.rounds} onUpdated={loadData} />
          )}

          {activeTab === "scoring" && (
            <AdminScoringManager
              teams={data.teams}
              rounds={data.rounds}
              entries={data.leaderboard}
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

          {activeTab === "nexus" && (
            <AdminOrbitR4Manager
              teams={data.teams}
              orbitAdmin={data.orbit_r4_admin}
              onUpdated={loadData}
            />
          )}

          {activeTab === "escape" && (
            <AdminEscapeManager
              teams={data.teams}
              leaderboard={data.leaderboard}
              adminRole={data.admin.role}
              codingGamesAdmin={data.coding_games_admin}
              onUpdated={loadData}
            />
          )}

          {activeTab === "activity" && (
            <AdminActivityRecords
              initialLogs={data.activity_logs}
              teams={data.teams}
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
    </div>
  );
}
