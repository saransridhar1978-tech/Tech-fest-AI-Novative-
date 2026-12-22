"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  LayoutGrid,
  Layers,
  FileCheck2,
  Timer,
  Trophy,
  KeyRound,
  ClipboardList,
  Settings,
  LogOut,
  Radio,
  CheckCircle2,
  AlertCircle,
  Search,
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
import { AdminParticipantResetPanel } from "@/components/admin/AdminParticipantResetPanel";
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
  | "participants_teams"
  | "portal_control"
  | "rounds"
  | "submissions"
  | "buzzer_time"
  | "scoring_leaderboard"
  | "round4_management"
  | "activity"
  | "settings";

const LEGACY_TAB_MAP: Record<string, AdminTab> = {
  overview: "overview",
  teams: "participants_teams",
  participants: "participants_teams",
  participants_teams: "participants_teams",
  portal_control: "portal_control",
  rounds: "rounds",
  submissions: "submissions",
  timer: "buzzer_time",
  buzzer: "buzzer_time",
  buzzer_time: "buzzer_time",
  scoring: "scoring_leaderboard",
  leaderboard: "scoring_leaderboard",
  scoring_leaderboard: "scoring_leaderboard",
  nexus: "round4_management",
  escape: "round4_management",
  round4_management: "round4_management",
  activity: "activity",
  settings: "settings",
};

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

  // Combined tab quick search & status filter for Participants & Teams participation view
  const [ptSearch, setPtSearch] = useState("");
  const [ptStatusFilter, setPtStatusFilter] = useState<"all" | "active" | "disabled">("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawTab = new URLSearchParams(window.location.search).get("tab");
    if (rawTab && LEGACY_TAB_MAP[rawTab]) {
      setActiveTab(LEGACY_TAB_MAP[rawTab]);
    }
  }, []);

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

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
        <div className="glass-card rounded-2xl px-6 py-4 text-sm font-semibold text-[#F38C2B]">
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
  const round4Badge =
    (data.orbit_r4_admin?.team_states?.filter((t) => t.master_unlocked).length || 0) +
      pendingApprovalsCount || undefined;

  const tabs: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview Dashboard", icon: LayoutDashboard },
    {
      id: "participants_teams",
      label: "Participants & Teams",
      icon: Users,
      badge: data.overview.total_teams || undefined,
    },
    { id: "portal_control", label: "Participant Portal", icon: LayoutGrid },
    { id: "rounds", label: "Round Management", icon: Layers },
    {
      id: "submissions",
      label: "Submission Management",
      icon: FileCheck2,
      badge: data.overview.pending_submissions || undefined,
    },
    { id: "buzzer_time", label: "Buzzer & Time Control", icon: Timer },
    {
      id: "scoring_leaderboard",
      label: "Scoring & Leaderboard",
      icon: Trophy,
    },
    {
      id: "round4_management",
      label: "Round 4 Management",
      icon: KeyRound,
      badge: round4Badge,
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

  const leaderboardByTeam = new Map(data.leaderboard.map((l) => [l.team_id, l]));
  const monitoredTeams = data.teams;
  const filteredSummaryTeams = data.teams.filter((t) => {
    if (ptStatusFilter === "active" && !t.is_active) return false;
    if (ptStatusFilter === "disabled" && t.is_active) return false;
    if (ptSearch.trim()) {
      const q = ptSearch.toLowerCase();
      return (
        t.team_name.toLowerCase().includes(q) ||
        t.leader_name.toLowerCase().includes(q) ||
        (t.leader_email || "").toLowerCase().includes(q) ||
        (t.team_code || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <AiArenaBackground />

      {/* Top Admin Header (Navy #1B274A) */}
      <header className="sticky top-0 z-40 border-b border-[#F38C2B]/40 bg-[#1B274A] text-[#F5ECE0] shadow-lg shadow-[#1B274A]/25">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <ArenaLogo size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#F38C2B] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#1B274A]">
              Admin • {data.admin.role === "super_admin" ? "Owner / Super Admin" : data.admin.role}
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-900"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Horizontal Scroll Tabs (10 merged tabs) */}
        <div className="lg:hidden mx-auto max-w-7xl px-4 pb-2.5 flex gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#F38C2B] text-[#1B274A]"
                    : "text-[#E7D7BA] bg-[#121B36] hover:bg-[#263663]"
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
        {/* Desktop 10-Section Command Sidebar (Navy #1B274A) */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 rounded-3xl border border-[#F38C2B]/40 bg-[#1B274A] p-3 space-y-1 shadow-xl shadow-[#1B274A]/30">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                  active
                    ? "bg-[#F38C2B] text-[#1B274A] shadow-md"
                    : "text-[#E7D7BA] hover:bg-[#121B36] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.badge ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      active
                        ? "bg-[#1B274A] text-[#F38C2B]"
                        : "bg-[#F38C2B] text-[#1B274A]"
                    }`}
                  >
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
              {/* Control Center Hero & Telemetry Bars */}
              <div className="glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-[#F38C2B]/45 p-5 sm:p-6">
                <div className="pointer-events-none absolute -top-20 -right-20 h-60 w-60 rounded-full bg-[#F38C2B]/15 blur-3xl" />
                <div className="relative z-10 grid gap-5 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-8 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-[#F38C2B]/50 bg-[#121B36] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#E7D7BA]">
                        <Radio className="h-3.5 w-3.5 text-[#F38C2B] animate-pulse" />
                        AI NOVATIVE Command Telemetry
                      </span>
                      <span className="font-mono-tech text-xs text-[#F38C2B] font-bold">
                        {data.overview.event_status}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                      Live Arena Operations & Control
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-3 pt-1">
                      <div className="rounded-2xl border border-[#E7D7BA]/20 bg-[#121B36] p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-[#E7D7BA]">
                          <span>Active Teams</span>
                          <span className="font-mono-tech font-bold text-[#F38C2B]">
                            {data.overview.active_teams}/{Math.max(1, data.overview.total_teams)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B274A]">
                          <div
                            className="h-full rounded-full bg-[#F38C2B] transition-all duration-700"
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
                      <div className="rounded-2xl border border-[#E7D7BA]/20 bg-[#121B36] p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-[#E7D7BA]">
                          <span>Evaluated Entries</span>
                          <span className="font-mono-tech font-bold text-[#F38C2B]">
                            {Math.max(0, data.overview.total_submissions - data.overview.pending_submissions)}/
                            {Math.max(1, data.overview.total_submissions)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B274A]">
                          <div
                            className="h-full rounded-full bg-[#E7D7BA] transition-all duration-700"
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
                      <div className="rounded-2xl border border-[#E7D7BA]/20 bg-[#121B36] p-3 space-y-1.5">
                        <div className="flex justify-between text-[11px] text-[#E7D7BA]">
                          <span>Rounds Finished</span>
                          <span className="font-mono-tech font-bold text-[#F38C2B]">
                            {data.overview.completed_rounds}/{Math.max(1, data.rounds.length)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B274A]">
                          <div
                            className="h-full rounded-full bg-[#F38C2B] transition-all duration-700"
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
                    <div className="rounded-2xl border border-[#F38C2B]/35 bg-[#121B36] p-2">
                      <Arena3DStage variant="admin_command" className="h-44 sm:h-52 w-full" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 8 Overview KPI Cards */}
              <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                {[
                  { label: "Total Registered Teams", val: data.overview.total_teams, accent: "text-white" },
                  { label: "Total Participants", val: data.overview.total_participants, accent: "text-[#F38C2B]" },
                  { label: "Active Teams", val: data.overview.active_teams, accent: "text-[#E7D7BA]" },
                  {
                    label: "Current Active Round",
                    val: data.overview.current_active_round
                      ? `Round ${data.overview.current_active_round}`
                      : "None",
                    accent: "text-[#F38C2B]",
                  },
                  { label: "Total Submissions", val: data.overview.total_submissions, accent: "text-white" },
                  { label: "Pending Evaluations", val: data.overview.pending_submissions, accent: "text-[#F38C2B]" },
                  {
                    label: "Completed Rounds",
                    val: `${data.overview.completed_rounds} / ${data.rounds.length}`,
                    accent: "text-[#E7D7BA]",
                  },
                  { label: "Current Event Status", val: data.overview.event_status, accent: "text-emerald-300 text-base" },
                ].map((kpi) => (
                  <div key={kpi.label} className="glass-card glass-card-hover rounded-2xl p-4">
                    <p className="text-xs text-[#E7D7BA]/80">{kpi.label}</p>
                    <p className={`mt-1 font-mono-tech text-2xl font-bold truncate ${kpi.accent}`}>
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <AdminTimerControl
                rounds={data.rounds}
                serverNow={data.server_now}
                onActionDone={loadData}
              />

              {/* Live Monitoring Table */}
              <div className="glass-card rounded-3xl overflow-hidden">
                <div className="p-5 border-b border-[#E7D7BA]/20 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-[#F38C2B] animate-pulse" />
                    <h3 className="text-lg font-bold text-white">
                      Live Arena Monitoring
                    </h3>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E7D7BA]/20 bg-[#121B36] text-xs uppercase tracking-wider text-[#E7D7BA]">
                        <th className="px-4 py-3">Team</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Reg ID</th>
                        <th className="px-4 py-3">Timer Remaining</th>
                        <th className="px-4 py-3">Submission Status</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7D7BA]/15">
                      {monitoredTeams.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#E7D7BA]/80">
                            No teams registered yet. Add teams in Participants & Teams.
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
                            <tr key={t.id} className="hover:bg-[#F38C2B]/10">
                              <td className="px-4 py-3 font-semibold text-white">
                                {t.team_name}
                                <div className="text-[11px] text-[#E7D7BA]/75 font-normal">
                                  {t.leader_name}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-[#E7D7BA]">
                                {t.leader_email || "—"}
                              </td>
                              <td className="px-4 py-3 font-mono-tech text-xs text-[#F38C2B]">
                                {t.registration_number || t.team_code}
                              </td>
                              <td className="px-4 py-3 font-mono-tech text-xs text-[#E7D7BA]">
                                {activeRound?.timer
                                  ? formatSeconds(
                                      activeRound.timer.computed_remaining_seconds
                                    )
                                  : "—"}
                              </td>
                              <td className="px-4 py-3 text-xs">
                                {activeRound?.round_number === 4 ? (
                                  <span className="text-[#F38C2B] font-semibold">
                                    Escape: {teamEscapeDone}/{totalEscapeStages} barriers
                                  </span>
                                ) : activeSub ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-200 font-medium">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Submitted ({activeSub.status})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#121B36] px-2.5 py-0.5 text-[#E7D7BA]">
                                    Pending
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs">
                                {t.escape_completed_at ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                                  </span>
                                ) : !t.is_active ? (
                                  <span className="inline-flex items-center gap-1 text-rose-300">
                                    <AlertCircle className="h-3.5 w-3.5" /> Disabled
                                  </span>
                                ) : (
                                  <span className="text-[#E7D7BA]">Active</span>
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

          {/* COMBINED TAB 1: PARTICIPANTS & TEAMS */}
          {activeTab === "participants_teams" && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-black text-white">
                      Participants & Teams
                    </h2>
                    <p className="text-xs text-[#E7D7BA]/80">
                      Unified view of teams, leaders, members, emails, registration dates, account status, round participation, and scores.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-[#F38C2B]" />
                      <input
                        type="text"
                        value={ptSearch}
                        onChange={(e) => setPtSearch(e.target.value)}
                        placeholder="Search team, leader, email..."
                        className="rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#F38C2B] focus:outline-none"
                      />
                    </div>
                    <select
                      value={ptStatusFilter}
                      onChange={(e) =>
                        setPtStatusFilter(e.target.value as "all" | "active" | "disabled")
                      }
                      className="rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] px-3 py-1.5 text-xs text-white focus:border-[#F38C2B] focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active Only</option>
                      <option value="disabled">Disabled Only</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E7D7BA]/20">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#121B36] uppercase tracking-wider text-[#E7D7BA]">
                      <tr>
                        <th className="px-3.5 py-2.5">Team / Leader</th>
                        <th className="px-3.5 py-2.5">Members</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5 text-center">Submissions</th>
                        <th className="px-3.5 py-2.5 text-right">Score (/100)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7D7BA]/15">
                      {filteredSummaryTeams.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-[#E7D7BA]/75">
                            No matching teams found.
                          </td>
                        </tr>
                      ) : (
                        filteredSummaryTeams.map((t) => {
                          const lb = leaderboardByTeam.get(t.id);
                          const teamSubs = data.submissions.filter((s) => s.team_id === t.id).length;
                          const memberNames =
                            t.participants?.map((m) => m.full_name).join(", ") || "—";
                          return (
                            <tr key={t.id} className="hover:bg-[#F38C2B]/10">
                              <td className="px-3.5 py-2.5">
                                <p className="font-bold text-white">{t.team_name}</p>
                                <p className="text-[11px] text-[#E7D7BA]/80">
                                  {t.leader_name} • {t.leader_email || t.team_code}
                                </p>
                              </td>
                              <td className="px-3.5 py-2.5 text-[#E7D7BA] max-w-[220px] truncate">
                                {memberNames}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                    t.is_active
                                      ? "bg-emerald-500/20 text-emerald-200"
                                      : "bg-rose-500/25 text-rose-200"
                                  }`}
                                >
                                  {t.is_active ? "Active" : "Disabled"}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-center font-mono-tech text-[#E7D7BA]">
                                {teamSubs}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono-tech font-bold text-[#F38C2B]">
                                {Number(lb?.total_score || 0)}/100
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <AdminTeamsManager
                teams={data.teams}
                rooms={data.rooms}
                mode="teams"
                onUpdated={loadData}
              />

              <AdminParticipantsManager
                participants={data.participants}
                teams={data.teams}
                onUpdated={loadData}
              />

              {/* Super Admin-Only Participant Reset Button */}
              {data.admin.role === "super_admin" && (
                <AdminParticipantResetPanel onResetComplete={loadData} />
              )}
            </div>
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

          {/* COMBINED TAB 2: BUZZER & TIME CONTROL */}
          {activeTab === "buzzer_time" && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-5">
                <h2 className="text-xl font-black text-white">
                  Buzzer & Time Control
                </h2>
                <p className="text-xs text-[#E7D7BA]/80 mt-0.5">
                  Synchronized round countdown timers (start, pause, resume, reset) and global arena buzzer alerts.
                </p>
              </div>
              <AdminTimerControl
                rounds={data.rounds}
                serverNow={data.server_now}
                onActionDone={loadData}
              />
              <AdminBuzzerControl rounds={data.rounds} onUpdated={loadData} />
            </div>
          )}

          {/* COMBINED TAB 3: SCORING & LEADERBOARD */}
          {activeTab === "scoring_leaderboard" && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-5">
                <h2 className="text-xl font-black text-white">
                  Scoring & Leaderboard
                </h2>
                <p className="text-xs text-[#E7D7BA]/80 mt-0.5">
                  Round-wise score editing (/100 total), automatic ranking, winner controls, and live leaderboard publishing.
                </p>
              </div>
              <AdminScoringManager
                teams={data.teams}
                rounds={data.rounds}
                entries={data.leaderboard}
                onUpdated={loadData}
              />
              <AdminLeaderboardManager
                entries={data.leaderboard}
                teams={data.teams}
                settings={data.settings}
                onUpdated={loadData}
              />
            </div>
          )}

          {/* COMBINED TAB 4: ROUND 4 MANAGEMENT */}
          {activeTab === "round4_management" && (
            <div className="space-y-6">
              <div className="glass-card rounded-3xl p-5">
                <h2 className="text-xl font-black text-white">
                  Round 4 Management
                </h2>
                <p className="text-xs text-[#E7D7BA]/80 mt-0.5">
                  Unified ORBIT AI vs NEXUS adventure configuration, question bank, collected keys, Master Key vault status, and live game monitoring.
                </p>
              </div>
              <AdminOrbitR4Manager
                teams={data.teams}
                orbitAdmin={data.orbit_r4_admin}
                onUpdated={loadData}
              />
              <AdminEscapeManager
                teams={data.teams}
                leaderboard={data.leaderboard}
                adminRole={data.admin.role}
                codingGamesAdmin={data.coding_games_admin}
                onUpdated={loadData}
              />
            </div>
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
