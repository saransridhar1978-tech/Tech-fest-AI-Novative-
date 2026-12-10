"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DoorOpen,
  ArrowRight,
  AlertCircle,
  LogOut,
  Users,
  Hash,
  UserCheck,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

interface TeamSessionInfo {
  id: string;
  team_code: string;
  registration_number: string | null;
  team_name: string;
  leader_name: string;
  leader_email: string | null;
}

export default function RoomEntryPage() {
  const router = useRouter();
  const [team, setTeam] = useState<TeamSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [roomInput, setRoomInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    fetch("/api/auth/participant", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          router.push("/");
          return;
        }
        const json = await res.json();
        setTeam(json.team);
      })
      .catch(() => {
        router.push("/");
      })
      .finally(() => setLoading(false));
  }, [router]);

  const handleVerifyRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying) return;
    setError(null);
    setVerifying(true);

    try {
      const res = await fetch("/api/participant/verify-room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_number: roomInput }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid Room ID. Please check with your administrator.");
        return;
      }
      router.push(json.redirect || "/portal");
      router.refresh();
    } catch {
      setError("Network error while verifying Room ID.");
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/participant", { method: "DELETE" });
    router.push("/");
  };

  if (loading || !team) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AiArenaBackground />
        <div className="glass-card rounded-2xl px-6 py-4 text-sm text-cyan-300">
          Loading Team Verification...
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-x-hidden">
      <AiArenaBackground />

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <ArenaLogo size="sm" />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
          >
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>

        <div className="glass-card rounded-3xl border border-cyan-500/35 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15">
              <DoorOpen className="h-7 w-7 text-cyan-300" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-wide text-white">
              ENTER YOUR ROOM ID
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Enter the active Room ID issued by the AI ARENA Administrator to unlock your assigned round.
            </p>
          </div>

          {/* Registered Team Summary */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-white font-bold">
                <Users className="h-3.5 w-3.5 text-purple-400" />
                {team.team_name}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tech text-cyan-300 font-semibold">
                <Hash className="h-3 w-3" />
                {team.registration_number || team.team_code}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span className="inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                Leader: {team.leader_name}
              </span>
              {team.leader_email && <span>{team.leader_email}</span>}
            </div>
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

          <form onSubmit={handleVerifyRoom} className="space-y-4">
            <div>
              <label
                htmlFor="room-id-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
              >
                Assigned Room ID
              </label>
              <div className="relative">
                <DoorOpen className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                <input
                  id="room-id-input"
                  type="text"
                  required
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="e.g. LAB-101 or R1-ALPHA"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-3 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={verifying}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              {verifying ? "Verifying Room ID..." : "Verify & Enter"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
