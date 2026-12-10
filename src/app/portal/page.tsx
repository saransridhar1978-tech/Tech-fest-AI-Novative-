"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  Film,
  Image as ImageIcon,
  LockKeyhole,
  History,
  Trophy,
  LogOut,
  DoorOpen,
  Hash,
  Users,
  KeyRound,
  CheckCircle2,
  Lock,
  AlertCircle,
  ArrowRight,
  UserCheck,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { BuzzerAlertSystem } from "@/components/BuzzerAlertSystem";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { SubmissionRoundPanel } from "@/components/participant/SubmissionRoundPanel";
import { EscapeRoomPanel } from "@/components/participant/EscapeRoomPanel";
import { formatISTDateTime } from "@/lib/time";
import type {
  EventSettings,
  LeaderboardEntry,
  Participant,
  RiddleStagePublic,
  Round,
  Submission,
} from "@/lib/types";

type PortalTab = "r1" | "r2" | "r3" | "r4" | "history" | "leaderboard";

interface ParticipantPortalData {
  team: {
    id: string;
    team_code: string;
    registration_number: string | null;
    team_name: string;
    leader_name: string;
    room_number: string | null;
    room_name: string | null;
    escape_completed_at: string | null;
    participants: Participant[];
  };
  authorized_round: number;
  requires_new_round_key: boolean;
  active_round_number: number | null;
  active_round_title: string | null;
  current_key_status: {
    round_number: number;
    key_masked: string;
    is_active: boolean;
    expires_at: string | null;
    usage_count: number;
    last_used_at: string | null;
  } | null;
  team_round_access: Array<{
    round_number: number;
    entered_at: string;
    completed_at: string | null;
    status: string;
  }>;
  settings: EventSettings;
  rounds: Round[];
  submissions: Submission[];
  escape_stages: RiddleStagePublic[];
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
  const [activeTab, setActiveTab] = useState<PortalTab>("r1");
  const [initializedTab, setInitializedTab] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unlockKey, setUnlockKey] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/participant/portal", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/");
        return;
      }
      if (res.status === 403) {
        const j = await res.json().catch(() => ({}));
        if (j?.requires_room_verification) {
          router.push("/room-entry");
          return;
        }
        router.push("/");
        return;
      }
      if (res.ok) {
        const json: ParticipantPortalData = await res.json();
        setData(json);
        if (!initializedTab) {
          const authR = json.authorized_round || 1;
          setActiveTab(`r${authR}` as PortalTab);
          setInitializedTab(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [router, initializedTab]);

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
    const interval = setInterval(loadData, 30000);
    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const handleLogout = async () => {
    await fetch("/api/auth/participant", { method: "DELETE" });
    router.push("/");
  };

  const handleUnlockNewRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlocking) return;
    setUnlockError(null);
    setUnlocking(true);
    try {
      const res = await fetch("/api/auth/participant/unlock-round", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_key: unlockKey }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUnlockError(json.error || "Invalid Event Key for this round.");
        return;
      }
      setUnlockKey("");
      if (json.authorized_round) {
        setActiveTab(`r${json.authorized_round}` as PortalTab);
      }
      await loadData();
    } catch {
      setUnlockError("Network error while verifying Event Key.");
    } finally {
      setUnlocking(false);
    }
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

  const activeRound =
    data.rounds.find((r) => r.is_active) ?? data.rounds[0] ?? null;
  const buzzerSignal = data.rounds.reduce(
    (sum, r) => sum + (r.timer?.buzzer_count || 0),
    0
  );
  const latestBuzzerMsg =
    activeRound?.timer?.buzzer_message || "Arena Buzzer Alert!";

  const r1 = data.rounds.find((r) => r.round_number === 1);
  const r2 = data.rounds.find((r) => r.round_number === 2);
  const r3 = data.rounds.find((r) => r.round_number === 3);
  const r4 = data.rounds.find((r) => r.round_number === 4);

  const subForRound = (roundId?: string) =>
    data.submissions.find((s) => s.round_id === roundId) ?? null;

  const isRoundAuthorized = (rn: number) =>
    !data.requires_new_round_key && data.authorized_round === rn;

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: typeof Sparkles;
    isLive?: boolean;
    locked?: boolean;
  }> = [
    { id: "r1", label: "R1: AI Meme", icon: Sparkles, isLive: r1?.is_active, locked: !isRoundAuthorized(1) },
    { id: "r2", label: "R2: AI Movie", icon: Film, isLive: r2?.is_active, locked: !isRoundAuthorized(2) },
    { id: "r3", label: "R3: AI Image", icon: ImageIcon, isLive: r3?.is_active, locked: !isRoundAuthorized(3) },
    { id: "r4", label: "R4: Escape Room", icon: LockKeyhole, isLive: r4?.is_active, locked: !isRoundAuthorized(4) },
    { id: "history", label: "Submissions & Results", icon: History },
    ...(data.settings.results_published
      ? [{ id: "leaderboard" as PortalTab, label: "Leaderboard", icon: Trophy }]
      : []),
  ];

  const renderLockedRoundGate = (roundNumber: number, title: string) => (
    <div className="glass-card rounded-3xl border border-purple-500/35 p-6 sm:p-8 max-w-xl mx-auto space-y-5 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/20 border border-purple-500/30">
        {data.active_round_number === roundNumber ? (
          <KeyRound className="h-7 w-7 text-cyan-300" />
        ) : (
          <Lock className="h-7 w-7 text-slate-400" />
        )}
      </div>

      <div className="space-y-1.5">
        <h2 className="text-xl font-bold text-white">
          Round {roundNumber}: {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          This round requires verifying a Round {roundNumber} Room ID (or Event Key) issued by the Arena Admin.
        </p>

        <div className="pt-1">
          <Link
            href="/room-entry"
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            <DoorOpen className="h-4 w-4" />
            Enter Room ID for Round {roundNumber}
          </Link>
        </div>
      </div>

      {data.active_round_number === roundNumber && (
        <form onSubmit={handleUnlockNewRound} className="space-y-3 text-left">
          {unlockError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{unlockError}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={unlockKey}
              onChange={(e) => setUnlockKey(e.target.value)}
              placeholder={`Enter KEY-R${roundNumber}-...`}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-2.5 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={unlocking}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg disabled:opacity-50"
            >
              {unlocking ? "Verifying..." : "Unlock Round"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}
    </div>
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
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-tech text-slate-200">
                <DoorOpen className="h-3 w-3 text-emerald-400" />
                Room {data.team.room_number || "TBA"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <BuzzerAlertSystem
              buzzerSignal={buzzerSignal}
              buzzerMessage={latestBuzzerMsg}
            />
            <Link
              href="/room-entry"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/50"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Switch Room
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
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-purple-600 to-cyan-500 text-white shadow-lg"
                    : "text-slate-300 hover:bg-slate-900/80 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.locked && <Lock className="h-3 w-3 opacity-60" />}
                {item.isLive && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Personalized Team Identity & Progress Summary Card */}
        <section className="glass-card rounded-3xl border border-purple-500/25 p-5 sm:p-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Team & Registration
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
                Leader & Assigned Room
              </p>
              <p className="mt-1 text-sm font-bold text-white flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-purple-400" />
                {data.team.leader_name}
              </p>
              <p className="text-xs text-emerald-300 font-mono-tech mt-0.5">
                Room {data.team.room_number || "TBA"}{" "}
                {data.team.room_name ? `• ${data.team.room_name}` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Active Event Key Status
              </p>
              <div className="mt-1 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-cyan-400 shrink-0" />
                <span className="font-mono-tech text-xs font-bold text-white">
                  {data.current_key_status?.key_masked || `Round ${data.authorized_round}`}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-emerald-300">
                {data.requires_new_round_key
                  ? `Round ${data.active_round_number} Key Required`
                  : `Authorized for Round ${data.authorized_round}`}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Registered Roster ({data.team.participants.length})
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

          {/* 4-Round Team Progress Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[1, 2, 3, 4].map((rn) => {
              const r = data.rounds.find((x) => x.round_number === rn);
              const sub = r ? subForRound(r.id) : null;
              const access = data.team_round_access.find((a) => a.round_number === rn);
              const isDone =
                rn === 4
                  ? Boolean(data.team.escape_completed_at)
                  : sub?.status === "accepted" || access?.status === "submitted";
              return (
                <div
                  key={rn}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between text-xs ${
                    r?.is_active
                      ? "border-cyan-400/50 bg-cyan-950/25"
                      : "border-slate-800 bg-slate-950/50"
                  }`}
                >
                  <span className="font-semibold text-slate-200">
                    R{rn}: {r?.title.split(":")[0] || `Round ${rn}`}
                  </span>
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : isRoundAuthorized(rn) ? (
                    <span className="text-[10px] font-bold text-cyan-300">Active</span>
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {data.requires_new_round_key &&
          data.active_round_number &&
          activeTab !== "history" &&
          activeTab !== "leaderboard" &&
          renderLockedRoundGate(
            data.active_round_number,
            data.active_round_title || "Active Round"
          )}

        {activeTab === "r1" &&
          r1 &&
          (isRoundAuthorized(1) ? (
            <SubmissionRoundPanel
              round={r1}
              existingSubmission={subForRound(r1.id)}
              onSubmitted={loadData}
            />
          ) : !data.requires_new_round_key ? (
            renderLockedRoundGate(1, r1.title)
          ) : null)}

        {activeTab === "r2" &&
          r2 &&
          (isRoundAuthorized(2) ? (
            <SubmissionRoundPanel
              round={r2}
              existingSubmission={subForRound(r2.id)}
              onSubmitted={loadData}
            />
          ) : !data.requires_new_round_key ? (
            renderLockedRoundGate(2, r2.title)
          ) : null)}

        {activeTab === "r3" &&
          r3 &&
          (isRoundAuthorized(3) ? (
            <SubmissionRoundPanel
              round={r3}
              existingSubmission={subForRound(r3.id)}
              onSubmitted={loadData}
            />
          ) : !data.requires_new_round_key ? (
            renderLockedRoundGate(3, r3.title)
          ) : null)}

        {activeTab === "r4" &&
          r4 &&
          (isRoundAuthorized(4) ? (
            <EscapeRoomPanel
              round={r4}
              stages={data.escape_stages}
              escapeCompletedAt={data.team.escape_completed_at}
              onProgressUpdated={loadData}
            />
          ) : !data.requires_new_round_key ? (
            renderLockedRoundGate(4, r4.title)
          ) : null)}

        {activeTab === "history" && (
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
                  Released Previous Round Results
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

        {activeTab === "leaderboard" && data.settings.results_published && (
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
