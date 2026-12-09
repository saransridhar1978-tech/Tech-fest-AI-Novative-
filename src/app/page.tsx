"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Film,
  Image as ImageIcon,
  LockKeyhole,
  ShieldCheck,
  Users,
  Calendar,
  BookOpen,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  Radio,
  Trophy,
  Cpu,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { SyncedCountdown } from "@/components/SyncedCountdown";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import type { EventSettings, LeaderboardEntry, Round } from "@/lib/types";

interface PublicEventData {
  settings: EventSettings;
  rounds: Round[];
  stats: {
    total_teams: number;
    active_teams: number;
    total_rooms: number;
    total_submissions: number;
  };
  leaderboard: LeaderboardEntry[];
  server_now: string;
}

const ROUND_ICONS = [Sparkles, Film, ImageIcon, LockKeyhole];

export default function LandingPage() {
  const [data, setData] = useState<PublicEventData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/event/public", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("Failed to fetch public event data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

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
        // ignore malformed heartbeat
      }
    };
    const interval = setInterval(loadData, 30000);
    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [loadData]);

  const activeRound =
    data?.rounds.find((r) => r.is_active) ?? data?.rounds[0] ?? null;

  return (
    <div className="relative min-h-screen">
      <AiArenaBackground />

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-purple-500/20 bg-[#030712]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/">
            <ArenaLogo size="sm" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#rounds" className="hover:text-cyan-300 transition">
              Rounds
            </a>
            <a href="#schedule" className="hover:text-cyan-300 transition">
              Schedule
            </a>
            <a href="#rules" className="hover:text-cyan-300 transition">
              Rules
            </a>
            {data?.settings?.results_published && (
              <a href="#leaderboard" className="hover:text-amber-300 transition">
                Results
              </a>
            )}
            <a href="#contact" className="hover:text-cyan-300 transition">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:brightness-110"
            >
              <Users className="h-4 w-4" />
              <span>Participant Login</span>
            </Link>
            <Link
              href="/admin/login"
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/35 bg-slate-900/80 px-3.5 py-2 text-xs sm:text-sm font-semibold text-purple-200 transition hover:border-purple-400 hover:bg-purple-950/50"
            >
              <ShieldCheck className="h-4 w-4 text-purple-400" />
              <span>Admin</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 space-y-20">
        {/* Hero Section */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-cyan-300">
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
              College Flagship AI Technical Fest
            </div>

            <div>
              <ArenaLogo size="lg" />
              <h1 className="mt-5 text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
                {data?.settings?.tagline || "Think. Create. Innovate. Conquer."}
              </h1>
            </div>

            <p className="max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed">
              {data?.settings?.intro_text ||
                "Welcome to AI ARENA — our flagship inter-collegiate Artificial Intelligence Technical Fest. Four intense rounds test your humor, storytelling, prompt engineering mastery, and escape-room problem solving."}
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-xl shadow-purple-600/30 transition hover:scale-[1.02]"
              >
                Enter Participant Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/admin/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-purple-500/40 bg-slate-900/70 px-6 py-3.5 text-sm sm:text-base font-semibold text-slate-100 transition hover:border-cyan-400/60 hover:bg-slate-800/80"
              >
                <ShieldCheck className="h-4 w-4 text-purple-400" />
                Admin Control Portal
              </Link>
            </div>
          </div>

          {/* Live Event Status Card */}
          <div className="lg:col-span-5">
            <div className="glass-card animate-pulse-glow rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-300">
                  <Cpu className="h-4 w-4 text-purple-400" />
                  Live Arena Telemetry
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  SYNCED
                </span>
              </div>

              {loading ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Connecting to AI ARENA Core...
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-purple-500/25 bg-slate-950/60 p-4">
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Current Active Round
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">
                      {activeRound
                        ? `Round ${activeRound.round_number}: ${activeRound.title}`
                        : "Awaiting Round Activation"}
                    </p>
                    {activeRound?.theme && (
                      <p className="mt-1 text-xs text-purple-300">
                        Theme: {activeRound.theme}
                      </p>
                    )}
                  </div>

                  <SyncedCountdown
                    timer={activeRound?.timer}
                    serverNow={data?.server_now}
                    size="md"
                    label={
                      activeRound
                        ? `Round ${activeRound.round_number} Countdown`
                        : "Arena Timer"
                    }
                  />

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="font-mono-tech text-xl font-bold text-white">
                        {data?.stats.total_teams ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400">Teams</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="font-mono-tech text-xl font-bold text-cyan-300">
                        {data?.stats.total_rooms ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400">Arena Labs</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="font-mono-tech text-xl font-bold text-purple-300">
                        {data?.stats.total_submissions ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400">Submissions</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Four Competition Rounds */}
        <section id="rounds" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-purple-400">
                Competition Format
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-white">
                Four Futuristic AI Rounds
              </h2>
            </div>
            <p className="text-sm text-slate-400 max-w-md">
              Round themes, active states, and submission windows update live as controlled by the Event Admins.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {(data?.rounds || []).map((round, idx) => {
              const Icon = ROUND_ICONS[idx] || Sparkles;
              return (
                <div
                  key={round.id}
                  className={`glass-card glass-card-hover rounded-2xl p-6 flex flex-col justify-between ${
                    round.is_active
                      ? "border-cyan-400/60 ring-1 ring-cyan-400/30"
                      : ""
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600/30 to-cyan-500/30 border border-purple-400/30 text-cyan-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                          round.is_active
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : round.is_enabled
                            ? "bg-purple-500/15 text-purple-200 border border-purple-500/30"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {round.is_active
                          ? "Active Now"
                          : round.is_enabled
                          ? "Enabled"
                          : "Standby"}
                      </span>
                    </div>

                    <p className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                      Round {round.round_number}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-white">
                      {round.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                      {round.description}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <span>Max {round.max_score} pts</span>
                    <span>{Math.round(round.duration_seconds / 60)} min</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Published Leaderboard & Winners (Visible when admin publishes results) */}
        {data?.settings?.results_published && (
          <section id="leaderboard" className="space-y-6">
            <div className="flex items-center gap-3">
              <Trophy className="h-6 w-6 text-amber-400" />
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Official Results Published
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  AI ARENA Live Leaderboard
                </h2>
              </div>
            </div>
            <LeaderboardTable
              entries={data.leaderboard}
              winnersAnnounced={data.settings.winners_announced}
              announcementMessage={data.settings.announcement_message}
            />
          </section>
        )}

        {/* Schedule & Rules */}
        <section className="grid gap-8 lg:grid-cols-2">
          <div id="schedule" className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-cyan-400" />
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Event Schedule
              </h2>
            </div>

            <div className="space-y-4">
              {(data?.settings?.schedule || []).map((item, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4"
                >
                  <span className="font-mono-tech text-xs font-semibold text-cyan-300">
                    {item.time}
                  </span>
                  <h3 className="mt-1 font-semibold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div id="rules" className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-purple-400" />
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Rules & Regulations
              </h2>
            </div>

            <ul className="space-y-3">
              {(data?.settings?.rules || []).map((rule, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 text-sm text-slate-300"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-purple-600/25 font-mono-tech text-xs font-bold text-purple-300">
                    {i + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Contact & Organizer Information */}
        <section
          id="contact"
          className="glass-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
              Organizer & Helpdesk
            </p>
            <h2 className="text-2xl font-bold text-white">
              {data?.settings?.contact_info?.department ||
                "Department of Artificial Intelligence & Data Science"}
            </h2>
            <p className="text-sm text-slate-300">
              Coordinator:{" "}
              <span className="font-semibold text-white">
                {data?.settings?.contact_info?.coordinator_name ||
                  "Tech Fest Core Committee"}
              </span>
            </p>
          </div>

          <div className="grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <Mail className="h-4 w-4 text-purple-400 shrink-0" />
              <span className="truncate">
                {data?.settings?.contact_info?.email || "aiarena@college.edu"}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <Phone className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>
                {data?.settings?.contact_info?.phone || "+91 98765 43210"}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                {data?.settings?.contact_info?.venue || "AI Innovation Block"}
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        AI ARENA • Think. Create. Innovate. Conquer. • Built with Next.js & PostgreSQL
      </footer>
    </div>
  );
}
