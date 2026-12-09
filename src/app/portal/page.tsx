"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { BuzzerAlertSystem } from "@/components/BuzzerAlertSystem";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { SubmissionRoundPanel } from "@/components/participant/SubmissionRoundPanel";
import { EscapeRoomPanel } from "@/components/participant/EscapeRoomPanel";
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
    team_name: string;
    leader_name: string;
    room_number: string | null;
    room_name: string | null;
    escape_completed_at: string | null;
    participants: Participant[];
  };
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

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/participant/portal", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/login");
        return;
      }
      if (res.ok) {
        const json: ParticipantPortalData = await res.json();
        setData(json);
        if (!initializedTab) {
          const active = json.rounds.find((r) => r.is_active);
          if (active) {
            setActiveTab(`r${active.round_number}` as PortalTab);
          }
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
    const interval = setInterval(loadData, 20000);
    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const handleLogout = async () => {
    await fetch("/api/auth/participant", { method: "DELETE" });
    router.push("/login");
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

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: typeof Sparkles;
    isLive?: boolean;
  }> = [
    { id: "r1", label: "R1: AI Meme", icon: Sparkles, isLive: r1?.is_active },
    { id: "r2", label: "R2: AI Movie", icon: Film, isLive: r2?.is_active },
    { id: "r3", label: "R3: Prompt", icon: ImageIcon, isLive: r3?.is_active },
    {
      id: "r4",
      label: "R4: Escape Room",
      icon: LockKeyhole,
      isLive: r4?.is_active,
    },
    { id: "history", label: "Submissions & Marks", icon: History },
    ...(data.settings.results_published
      ? [{ id: "leaderboard" as PortalTab, label: "Leaderboard", icon: Trophy }]
      : []),
  ];

  return (
    <div className="relative min-h-screen">
      <AiArenaBackground />

      {/* Participant Header */}
      <header className="sticky top-0 z-40 border-b border-purple-500/25 bg-[#030712]/85 backdrop-blur-xl">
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
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
            >
              <LogOut className="h-3.5 w-3.5" /> Exit
            </button>
          </div>
        </div>

        {/* Mobile Team Strip */}
        <div className="md:hidden px-4 pb-2 flex flex-wrap gap-2 text-[11px]">
          <span className="font-mono-tech font-bold text-cyan-300">
            {data.team.team_code}
          </span>
          <span className="font-semibold text-white">
            {data.team.team_name}
          </span>
          <span className="text-slate-400">
            • Room {data.team.room_number || "TBA"}
          </span>
        </div>

        {/* Round Navigation */}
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
                {item.isLive && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {activeTab === "r1" && r1 && (
          <SubmissionRoundPanel
            round={r1}
            existingSubmission={subForRound(r1.id)}
            serverNow={data.server_now}
            onSubmitted={loadData}
          />
        )}

        {activeTab === "r2" && r2 && (
          <SubmissionRoundPanel
            round={r2}
            existingSubmission={subForRound(r2.id)}
            serverNow={data.server_now}
            onSubmitted={loadData}
          />
        )}

        {activeTab === "r3" && r3 && (
          <SubmissionRoundPanel
            round={r3}
            existingSubmission={subForRound(r3.id)}
            serverNow={data.server_now}
            onSubmitted={loadData}
          />
        )}

        {activeTab === "r4" && r4 && (
          <EscapeRoomPanel
            round={r4}
            stages={data.escape_stages}
            escapeCompletedAt={data.team.escape_completed_at}
            serverNow={data.server_now}
            onProgressUpdated={loadData}
          />
        )}

        {activeTab === "history" && (
          <div className="space-y-6">
            <div className="glass-card rounded-3xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-white">
                Team Submission History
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
                        <p className="text-slate-400">
                          Submitted:{" "}
                          {new Date(sub.submitted_at).toLocaleString()}
                        </p>
                        {sub.score !== null ? (
                          <p className="text-emerald-300 font-bold">
                            Released Marks: {sub.score}
                          </p>
                        ) : (
                          <p className="text-slate-500">
                            Marks pending release
                          </p>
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
                  Released Official Scores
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
