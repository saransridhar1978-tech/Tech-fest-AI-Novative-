"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  UserCheck,
  Hash,
  DoorOpen,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

export default function ParticipantLoginPage() {
  const router = useRouter();
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [teamCode, setTeamCode] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/participant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_name: teamName,
          leader_name: leaderName,
          team_code: teamCode,
          room_number: roomNumber,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Team verification failed.");
        return;
      }
      router.push("/portal");
      router.refresh();
    } catch {
      setError("Network error while verifying team credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center px-4 py-10">
      <AiArenaBackground />

      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-cyan-300 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Arena Home
          </Link>
          <Link
            href="/admin/login"
            className="text-xs text-purple-300 hover:text-purple-200 underline"
          >
            Admin Login
          </Link>
        </div>

        <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <ArenaLogo size="md" />
            </div>
            <h1 className="pt-2 text-2xl font-bold text-white">
              Participant Team Portal
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Enter your registered team details exactly as assigned by the AI ARENA coordinators.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/50 p-3.5 text-xs sm:text-sm text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                1. Team Name
              </label>
              <div className="relative">
                <Users className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Neural Nexus"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                2. Team Leader Name
              </label>
              <div className="relative">
                <UserCheck className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                <input
                  type="text"
                  required
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  3. Team ID
                </label>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                  <input
                    type="text"
                    required
                    value={teamCode}
                    onChange={(e) => setTeamCode(e.target.value)}
                    placeholder="e.g. AIA-101"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 pl-10 pr-3 py-2.5 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  4. Assigned Room
                </label>
                <div className="relative">
                  <DoorOpen className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                  <input
                    type="text"
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g. LAB-101"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 pl-10 pr-3 py-2.5 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-purple-500/25 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? "Verifying Team..." : "Verify & Enter Arena"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
