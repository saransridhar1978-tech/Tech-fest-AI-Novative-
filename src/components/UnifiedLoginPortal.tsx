"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  ShieldCheck,
  Users,
  UserCheck,
  KeyRound,
  ArrowRight,
  AlertCircle,
  Cpu,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

type PortalMode = "admin" | "participant";

export function UnifiedLoginPortal({
  initialPortal = "admin",
}: {
  initialPortal?: PortalMode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<PortalMode>(initialPortal);

  // Admin / primary Email + Password form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Participant 3-field Event Key login state
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [eventKey, setEventKey] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(
          json.error ||
            "Authentication failed. Administrators use Email & Password; Participants select PARTICIPANT LOGIN below."
        );
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error while verifying credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/participant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_name: teamName,
          leader_name: leaderName,
          event_key: eventKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Team & Event Key verification failed.");
        return;
      }
      router.push("/portal");
      router.refresh();
    } catch {
      setError("Network error while validating Event Key.");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: PortalMode) => {
    setMode(next);
    setError(null);
  };

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-x-hidden">
      <AiArenaBackground />

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Futuristic Branding & Heading */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <ArenaLogo size="lg" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-cyan-300">
            <Cpu className="h-3.5 w-3.5 text-purple-400" />
            AI Technical Fest Platform
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-cyan-100 to-purple-200 bg-clip-text text-transparent">
            WELCOME TO AI ARENA
          </h1>
          <p className="text-sm font-medium text-cyan-200/90 tracking-wide">
            Think. Create. Innovate. Conquer.
          </p>
        </div>

        {/* Main Glassmorphism Login Card */}
        <div className="glass-card rounded-3xl border border-purple-500/35 p-6 sm:p-8 shadow-2xl shadow-purple-950/50 space-y-6 transition-all duration-300">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
            <div className="flex items-center gap-2">
              {mode === "admin" ? (
                <ShieldCheck className="h-5 w-5 text-purple-400" />
              ) : (
                <KeyRound className="h-5 w-5 text-cyan-400" />
              )}
              <h2 className="text-base sm:text-lg font-bold text-white">
                {mode === "admin" ? "Portal Sign In" : "Participant Event Key Access"}
              </h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                mode === "admin"
                  ? "border-purple-500/40 bg-purple-500/15 text-purple-200"
                  : "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
              }`}
            >
              {mode === "admin" ? "Admin" : "Team"}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3.5 text-xs sm:text-sm text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {mode === "admin" ? (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@college.edu"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-blue-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Authenticating..." : "Login"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleParticipantSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="part-team-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  1. Team Name
                </label>
                <div className="relative">
                  <Users className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                  <input
                    id="part-team-name"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Neural Nexus"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="part-leader-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  2. Team Leader Name
                </label>
                <div className="relative">
                  <UserCheck className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                  <input
                    id="part-leader-name"
                    type="text"
                    required
                    value={leaderName}
                    onChange={(e) => setLeaderName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="part-event-key"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  3. Assigned Event Key
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="part-event-key"
                    type="text"
                    required
                    value={eventKey}
                    onChange={(e) => setEventKey(e.target.value)}
                    placeholder="KEY-R1-XXXXXXXX"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Enter the active round Event Key issued to your team by the Arena Admin.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-600/25 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Verifying Event Key..." : "Verify & Enter Arena"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Portal Selection Options Below Main Login Form */}
          <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
            <p className="text-center text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Select Portal Access
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => switchMode("admin")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold tracking-wide transition border ${
                  mode === "admin"
                    ? "border-purple-400 bg-purple-600/25 text-white shadow-md shadow-purple-600/20"
                    : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-purple-400/60 hover:text-white"
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-purple-400" />
                <span>ADMIN LOGIN</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode("participant")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold tracking-wide transition border ${
                  mode === "participant"
                    ? "border-cyan-400 bg-cyan-600/25 text-white shadow-md shadow-cyan-600/20"
                    : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-cyan-400/60 hover:text-white"
                }`}
              >
                <Users className="h-4 w-4 text-cyan-400" />
                <span>PARTICIPANT LOGIN</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
