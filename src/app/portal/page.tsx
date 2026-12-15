"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Film,
  Image as ImageIcon,
  Lock,
  LockKeyhole,
  FileText,
  KeyRound,
  History,
  Trophy,
  LogOut,
  Hash,
  Users,
  CheckCircle2,
  UserCheck,
  Mail,
  Megaphone,
  Layers,
  Shield,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { BuzzerAlertSystem } from "@/components/BuzzerAlertSystem";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncedCountdown } from "@/components/SyncedCountdown";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { Arena3DStage } from "@/components/three/Arena3DStage";
import { SecurityKey3D } from "@/components/three/SecurityKey3D";
import { SubmissionRoundPanel } from "@/components/participant/SubmissionRoundPanel";
import { NexusBlacksiteWorld } from "@/components/participant/NexusBlacksiteWorld";
import { NexusFinalVaultPanel } from "@/components/participant/NexusFinalVaultPanel";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { formatISTDateTime } from "@/lib/time";
import type {
  EventSettings,
  LeaderboardEntry,
  NexusBlacksiteStatePublic,
  NexusVaultBundlePublic,
  Participant,
  PortalConfig,
  RiddleStagePublic,
  Round,
  Submission,
  TeamSecurityKeyPublic,
  TimerState,
} from "@/lib/types";

type PortalTab = string; // "round:<round_number>" | "vault" | "history" | "leaderboard"

interface ParticipantPortalData {
  team: {
    id: string;
    team_code: string;
    registration_number: string | null;
    team_name: string;
    leader_name: string;
    leader_email: string | null;
    escape_completed_at: string | null;
    participants: Participant[];
  };
  authorized_round: number;
  active_round_number: number | null;
  active_round_title: string | null;
  settings: EventSettings & { portal_config?: PortalConfig };
  rounds: Round[];
  submissions: Submission[];
  escape_stages: RiddleStagePublic[];
  coding_games?: CodingGameRoundBundle[];
  security_keys?: TeamSecurityKeyPublic[];
  nexus_blacksite?: NexusBlacksiteStatePublic;
  nexus_vault?: NexusVaultBundlePublic;
  released_scores: Array<{
    round_id: string;
    round_number: number;
    round_title: string;
    points: number;
    max_points: number;
    remarks: string | null;
  }>;
  leaderboard: LeaderboardEntry[];
  server_now: string;
}

export default function ParticipantPortalPage() {
  const router = useRouter();
  const [data, setData] = useState<ParticipantPortalData | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>("");
  const [initializedTab, setInitializedTab] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/participant/portal", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/");
        return;
      }
      if (res.ok) {
        const json: ParticipantPortalData = await res.json();
        setData(json);
        const enabledRounds = json.rounds.filter((r) => r.is_enabled);
        if (!initializedTab) {
          const preferred =
            enabledRounds.find((r) => r.is_active) ?? enabledRounds[0] ?? null;
          setActiveTab(preferred ? `round:${preferred.round_number}` : "history");
          setInitializedTab(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [router, initializedTab]);

  const syncTimers = useCallback(async () => {
    try {
      const res = await fetch("/api/participant/timer", { cache: "no-store" });
      if (!res.ok) return;
      const json: { timers: TimerState[]; server_now: string } = await res.json();
      setData((prev) => {
        if (!prev) return prev;
        const map = new Map(json.timers.map((t) => [t.round_id, t]));
        return {
          ...prev,
          server_now: json.server_now,
          rounds: prev.rounds.map((r) => ({
            ...r,
            timer: map.get(r.id) ?? r.timer ?? null,
          })),
        };
      });
    } catch {
      // ignore transient network glitches
    }
  }, []);

  useEffect(() => {
    loadData();
    const es = new EventSource("/api/realtime/stream");
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (parsed.type === "timer_updated" || parsed.type === "buzzer_triggered") {
          void syncTimers();
        } else if (parsed.type !== "connected") {
          void loadData();
        }
      } catch {
        // ignore
      }
    };
    const timerPoll = setInterval(() => {
      void syncTimers();
    }, 10000);
    const fullPoll = setInterval(() => {
      void loadData();
    }, 30000);
    return () => {
      es.close();
      clearInterval(timerPoll);
      clearInterval(fullPoll);
    };
  }, [loadData, syncTimers]);

  const handleTimerZero = useCallback(() => {
    setTimeout(() => {
      void syncTimers();
      void loadData();
    }, 450);
  }, [loadData, syncTimers]);

  const handleLogout = async () => {
    await fetch("/api/auth/participant", { method: "DELETE" });
    router.push("/");
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AiArenaBackground />
        <div className="glass-card rounded-2xl px-6 py-4 text-sm text-cyan-300">
          Syncing Participant Arena Session...
        </div>
      </div>
    );
  }

  const portalConfig = data.settings.portal_config;
  const enabledRounds = data.rounds.filter((r) => r.is_enabled);
  const activeRound =
    enabledRounds.find((r) => r.is_active) ?? enabledRounds[0] ?? null;

  const buzzerSignal = data.rounds.reduce(
    (sum, r) => sum + (r.timer?.buzzer_count || 0),
    0
  );
  const latestBuzzerMsg =
    activeRound?.timer?.buzzer_message || "Arena Buzzer Alert!";

  const subForRound = (roundId?: string) =>
    data.submissions.find((s) => s.round_id === roundId) ?? null;

  const roundIcon = (r: Round) => {
    if (r.round_type === "escape_room" || r.round_number === 4) {
      return LockKeyhole;
    }
    if (r.round_type === "innovation_pitch" || r.round_number === 5) {
      return Shield;
    }
    if (r.round_type === "submission_video" || r.round_number === 2) {
      return Film;
    }
    if (r.round_number === 3) return ImageIcon;
    if (r.round_number === 1) return Sparkles;
    return Layers;
  };

  const securityKeys = data.security_keys ?? [];
  const earnedKeyCount = securityKeys.filter((k) => k.earned).length;
  const allFiveKeysEarned = earnedKeyCount >= 5;
  const showHistory = portalConfig?.show_submissions_history !== false;
  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: typeof Sparkles;
    isLive?: boolean;
    disabled?: boolean;
    locked?: boolean;
  }> = [
    ...enabledRounds.map((r) => {
      const unlocked = r.is_unlocked_for_team !== false;
      return {
        id: `round:${r.round_number}`,
        label: `Ch.${r.round_number}: ${r.title.replace(/^Round \d+:\s*/i, "")}`,
        icon: unlocked ? roundIcon(r) : Lock,
        isLive: r.is_active && unlocked,
        disabled: !unlocked,
        locked: !unlocked,
      };
    }),
    {
      id: "vault",
      label: allFiveKeysEarned
        ? "Final Vault (5/5 Keys)"
        : `Final Vault (Locked ${earnedKeyCount}/5)`,
      icon: allFiveKeysEarned ? KeyRound : Lock,
      isLive: data.nexus_vault?.vault_status === "unlocked",
      disabled: !allFiveKeysEarned,
      locked: !allFiveKeysEarned,
    },
    ...(showHistory
      ? [{ id: "history", label: "Submissions & Results", icon: History }]
      : []),
    ...(data.settings.results_published
      ? [{ id: "leaderboard", label: "Leaderboard", icon: Trophy }]
      : []),
  ];

  // Ensure activeTab remains valid & never sits on a locked round or locked vault
  const activeNavItem = navItems.find((n) => n.id === activeTab);
  const firstOpenNav = navItems.find((n) => !n.disabled) || navItems[0];
  const effectiveTab =
    activeNavItem && !activeNavItem.disabled ? activeTab : firstOpenNav?.id || "";

  const selectedRoundNumber = effectiveTab.startsWith("round:")
    ? Number(effectiveTab.split(":")[1])
    : null;
  const selectedRound = selectedRoundNumber
    ? enabledRounds.find((r) => r.round_number === selectedRoundNumber) ?? null
    : null;

  // Determine the most relevant prominent timer: live running round first, then selected round, then active round
  const runningRound =
    enabledRounds.find((r) => r.timer?.status === "running") ?? null;
  const timerRound =
    (selectedRound?.timer?.status === "running"
      ? selectedRound
      : runningRound ?? selectedRound ?? activeRound) ?? null;

  const customSections = (portalConfig?.custom_sections || []).filter(
    (sec) => sec.visible !== false && (sec.title || sec.content)
  );

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <AiArenaBackground />

      {/* Participant Header */}
      <header className="sticky top-0 z-40 border-b border-purple-500/25 bg-[#030712]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <ArenaLogo size="sm" />
            <div className="hidden md:flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono-tech font-bold text-cyan-200">
                <Hash className="h-3 w-3" /> {data.team.team_code}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 font-semibold text-white">
                <Users className="h-3 w-3 text-purple-300" />
                {data.team.team_name}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200">
                <UserCheck className="h-3 w-3 text-emerald-400" />
                {data.team.leader_name}
              </span>
            </div>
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

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-2.5 flex gap-1.5 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={Boolean(item.disabled)}
                onClick={() => !item.disabled && setActiveTab(item.id)}
                title={
                  item.locked
                    ? item.id === "vault"
                      ? "Collect all 5 Security Keys to unlock Final Override Vault"
                      : "Complete previous chapter first to unlock"
                    : undefined
                }
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  item.disabled
                    ? "text-slate-500 bg-slate-950/40 border border-slate-800/70 cursor-not-allowed opacity-65"
                    : active
                    ? "bg-gradient-to-r from-purple-600 to-cyan-500 text-white shadow-lg"
                    : "text-slate-300 hover:bg-slate-900/80 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.isLive && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="animate-page-enter mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-5">
        {/* Futuristic 3D Participant Hero Deck */}
        <section className="glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-purple-500/35 p-5 sm:p-6">
          <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="relative z-10 grid gap-5 lg:grid-cols-12 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-purple-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                TEAM GUARDIANS • THE NEXUS CONSPIRACY
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-cyan-200 bg-clip-text text-transparent">
                {data.team.team_name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                Welcome <span className="font-semibold text-white">{data.team.leader_name}</span> • Team Code{" "}
                <span className="font-mono-tech text-cyan-300">{data.team.team_code}</span> •{" "}
                {enabledRounds.length} competition round(s) live in arena.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <div className="rounded-xl border border-purple-500/30 bg-slate-950/60 px-3.5 py-2 text-xs">
                  <span className="text-slate-400">Active Focus: </span>
                  <span className="font-bold text-cyan-300">
                    {activeRound ? `Round ${activeRound.round_number} (${activeRound.title.replace(/^Round \d+:\s*/i, "")})` : "All Rounds Overview"}
                  </span>
                </div>
                {activeRound && activeRound.is_unlocked_for_team !== false && (
                  <button
                    type="button"
                    onClick={() => setActiveTab(`round:${activeRound.round_number}`)}
                    className="btn-arena-glow rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2 text-xs font-extrabold text-white"
                  >
                    Jump to Active Round →
                  </button>
                )}
              </div>
            </div>
            <div className="lg:col-span-4">
              <div className="rounded-2xl border border-purple-500/25 bg-slate-950/45 p-2">
                <Arena3DStage variant="participant_crystal" className="h-44 sm:h-52 w-full" />
              </div>
            </div>
          </div>
        </section>

        {/* Prominent Synchronized Server-Authoritative Timer */}
        {timerRound && (
          <section aria-label="Round Countdown Timer">
            <SyncedCountdown
              prominent
              size="hero"
              label={`ROUND ${timerRound.round_number} TIMER — ${timerRound.title.replace(/^Round \d+:\s*/i, "")}`}
              timer={timerRound.timer}
              serverNow={data.server_now}
              onZero={handleTimerZero}
            />
          </section>
        )}

        {/* Admin-Controlled Announcement Banner */}
        {portalConfig?.show_banner !== false &&
          (portalConfig?.banner_title || portalConfig?.banner_message) && (
            <section className="glass-card rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-purple-950/40 via-slate-950/70 to-cyan-950/40 p-4 flex items-start gap-3">
              <Megaphone className="h-5 w-5 shrink-0 mt-0.5 text-cyan-300" />
              <div>
                {portalConfig?.banner_title && (
                  <h2 className="text-sm font-bold text-white">
                    {portalConfig.banner_title}
                  </h2>
                )}
                {portalConfig?.banner_message && (
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    {portalConfig.banner_message}
                  </p>
                )}
              </div>
            </section>
          )}

        {/* Personalized Team Identity & Progress Summary Card */}
        {(portalConfig?.show_team_card !== false ||
          portalConfig?.show_progress_strip !== false) && (
          <section className="glass-card rounded-3xl border border-purple-500/25 p-5 sm:p-6 space-y-4">
            {portalConfig?.show_team_card !== false && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Team & Registration ID
                  </p>
                  <p className="mt-1 text-base font-bold text-white truncate">
                    {data.team.team_name}
                  </p>
                  <p className="text-xs font-mono-tech text-cyan-300">
                    {data.team.registration_number || data.team.team_code}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Team Leader & Email
                  </p>
                  <p className="mt-1 text-sm font-bold text-white flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-purple-400" />
                    {data.team.leader_name}
                  </p>
                  {data.team.leader_email && (
                    <p className="text-xs text-cyan-300 flex items-center gap-1 mt-0.5 truncate">
                      <Mail className="h-3 w-3 shrink-0" />
                      {data.team.leader_email}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Active Round Status
                  </p>
                  <p className="mt-1 text-sm font-bold text-white truncate">
                    {activeRound
                      ? `Round ${activeRound.round_number}: ${activeRound.title}`
                      : `${enabledRounds.length} Round(s) Enabled`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-300">
                    Direct Portal Access Active
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Team Members ({data.team.participants.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {data.team.participants.map((p) => (
                      <span
                        key={p.id}
                        className={`rounded-lg px-2 py-0.5 text-[11px] border ${
                          p.is_leader
                            ? "border-purple-500/40 bg-purple-500/15 text-purple-200 font-semibold"
                            : "border-slate-700 bg-slate-900 text-slate-300"
                        }`}
                      >
                        {p.full_name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Guardian 5-Key Armory Progress Strip */}
            {securityKeys.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono-tech text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    ORBIT AI Security Keys Collected ({earnedKeyCount} / 5)
                  </p>
                  <button
                    type="button"
                    disabled={!allFiveKeysEarned}
                    onClick={() => allFiveKeysEarned && setActiveTab("vault")}
                    className={`text-xs font-bold transition ${
                      allFiveKeysEarned
                        ? "text-amber-300 hover:text-amber-200 underline cursor-pointer"
                        : "text-slate-500 cursor-not-allowed"
                    }`}
                  >
                    {allFiveKeysEarned
                      ? "Open Final Override Vault →"
                      : `Final Override Vault Locked (${earnedKeyCount}/5 Keys)`}
                  </button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  {securityKeys.map((k) => {
                    const targetRound = enabledRounds.find(
                      (r) => r.round_number === k.round_number
                    );
                    const canOpen = targetRound?.is_unlocked_for_team !== false;
                    return (
                      <SecurityKey3D
                        key={k.key_slug}
                        securityKey={k}
                        compact
                        onClick={
                          canOpen
                            ? () => setActiveTab(`round:${k.round_number}`)
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dynamic Round Progress Strip */}
            {portalConfig?.show_progress_strip !== false && enabledRounds.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {enabledRounds.map((r) => {
                  const sub = subForRound(r.id);
                  const unlocked = r.is_unlocked_for_team !== false;
                  const isEscape =
                    r.round_type === "escape_room" || r.round_number === 4;
                  const isDone = isEscape
                    ? Boolean(data.nexus_blacksite?.is_completed || data.team.escape_completed_at)
                    : sub?.status === "accepted" || Boolean(sub);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && setActiveTab(`round:${r.round_number}`)}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between text-xs text-left transition ${
                        !unlocked
                          ? "border-slate-800/80 bg-slate-950/35 opacity-60 cursor-not-allowed"
                          : r.is_active
                          ? "border-cyan-400/50 bg-cyan-950/25"
                          : "border-slate-800 bg-slate-950/50 hover:border-purple-500/40"
                      }`}
                    >
                      <span className="font-semibold text-slate-200 truncate">
                        R{r.round_number}: {r.title.replace(/^Round \d+:\s*/i, "")}
                      </span>
                      {!unlocked ? (
                        <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      ) : isDone ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="text-[10px] font-bold text-cyan-300 shrink-0">
                          {r.is_active ? "Live" : "Open"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Admin Custom Content Sections */}
        {customSections.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {customSections.map((sec) => (
              <section
                key={sec.id}
                className="glass-card rounded-2xl border border-purple-500/25 p-5 space-y-1.5"
              >
                <h3 className="text-sm font-bold text-white">{sec.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-line">
                  {sec.content}
                </p>
              </section>
            ))}
          </div>
        )}

        {/* Enabled Round Content (Enforces sequential lock gate) */}
        {selectedRound &&
          (selectedRound.is_unlocked_for_team === false ? (
            <div className="glass-card rounded-3xl border border-rose-500/40 bg-slate-950/85 p-8 text-center space-y-3">
              <Lock className="h-10 w-10 text-rose-400 mx-auto" />
              <h2 className="font-orbitron text-xl font-black text-white">
                CHAPTER {selectedRound.round_number} IS LOCKED
              </h2>
              <p className="text-sm text-rose-200 max-w-lg mx-auto">
                {selectedRound.locked_reason ||
                  "Complete all previous competition chapters in sequence to earn the required Security Key."}
              </p>
            </div>
          ) : selectedRound.round_type === "escape_room" ||
          selectedRound.round_number === 4 ? (
            data.nexus_blacksite ? (
              <NexusBlacksiteWorld
                blacksite={data.nexus_blacksite}
                securityKeys={securityKeys}
                onSync={loadData}
              />
            ) : null
          ) : (
            <SubmissionRoundPanel
              round={selectedRound}
              existingSubmission={subForRound(selectedRound.id)}
              portalConfig={portalConfig}
              onSubmitted={loadData}
            />
          ))}

        {effectiveTab === "vault" && data.nexus_vault && allFiveKeysEarned && (
          <NexusFinalVaultPanel
            vault={data.nexus_vault}
            securityKeys={securityKeys}
            onSync={loadData}
          />
        )}

        {effectiveTab === "history" && showHistory && (
          <div className="space-y-6">
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-white">
                Team Submission History & Evaluation Status
              </h2>
              {data.submissions.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No submissions uploaded by your team yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-cyan-300">
                          Round {sub.round_number}: {sub.round_title}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            sub.status === "accepted"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : sub.status === "rejected"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>

                      {sub.mime_type.startsWith("video/") ? (
                        <video
                          src={`/api/files/${sub.file_path}`}
                          controls
                          className="w-full max-h-44 rounded-xl bg-black"
                        />
                      ) : sub.mime_type === "application/pdf" ||
                        sub.file_name.toLowerCase().endsWith(".pdf") ? (
                        <a
                          href={`/api/files/${sub.file_path}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-950/20 py-7 px-3 text-amber-200 hover:bg-amber-950/35"
                        >
                          <FileText className="h-9 w-9 text-amber-300" />
                          <span className="text-xs font-bold underline">
                            Open Pitch Deck (PDF)
                          </span>
                        </a>
                      ) : (
                        <img
                          src={`/api/files/${sub.file_path}`}
                          alt={sub.file_name}
                          className="w-full max-h-44 object-contain rounded-xl bg-black"
                        />
                      )}

                      <div className="text-xs text-slate-300 space-y-1">
                        <p className="truncate font-semibold text-white">
                          {sub.title || sub.file_name}
                        </p>
                        {sub.prompt_text && (
                          <p className="text-[11px] text-slate-400 line-clamp-2">
                            Prompt: {sub.prompt_text}
                          </p>
                        )}
                        <p className="text-slate-400">
                          Submitted: {formatISTDateTime(sub.submitted_at)}
                        </p>
                        {sub.score !== null ? (
                          <p className="text-emerald-300 font-bold">
                            Released Marks: {sub.score}
                          </p>
                        ) : (
                          <p className="text-slate-500">Marks pending release</p>
                        )}
                        {sub.marks_released && sub.evaluator_comment && (
                          <p className="text-slate-300 italic">
                            &ldquo;{sub.evaluator_comment}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {data.released_scores.length > 0 && (
              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h3 className="text-lg font-bold text-white">
                  Released Round Results
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.released_scores.map((sc) => (
                    <div
                      key={sc.round_id}
                      className="rounded-2xl border border-purple-500/30 bg-slate-950/60 p-4"
                    >
                      <p className="text-xs text-purple-300 font-semibold">
                        Round {sc.round_number}: {sc.round_title}
                      </p>
                      <p className="mt-1 font-mono-tech text-2xl font-bold text-cyan-300">
                        {Number(sc.points)}{" "}
                        <span className="text-xs text-slate-400">
                          / {Number(sc.max_points)}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {effectiveTab === "leaderboard" && data.settings.results_published && (
          <LeaderboardTable
            entries={data.leaderboard}
            winnersAnnounced={data.settings.winners_announced}
            announcementMessage={data.settings.announcement_message}
          />
        )}
      </main>
    </div>
  );
}
