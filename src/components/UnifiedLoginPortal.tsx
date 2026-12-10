"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  ShieldCheck,
  Users,
  UserCheck,
  Phone,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Cpu,
  KeyRound,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

type AuthView = "login" | "register_participant" | "register_admin";

export function UnifiedLoginPortal({
  initialView = "login",
}: {
  initialView?: AuthView;
}) {
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);

  // Unified Login Form State
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Participant Registration State
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [teamEmail, setTeamEmail] = useState("");
  const [memberNames, setMemberNames] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [partPassword, setPartPassword] = useState("");
  const [partConfirm, setPartConfirm] = useState("");

  // Admin Registration State
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminInviteCode, setAdminInviteCode] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirm, setAdminConfirm] = useState("");
  const [requiresInvite, setRequiresInvite] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (view === "register_admin") {
      fetch("/api/auth/admin/register", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j) setRequiresInvite(Boolean(j.requires_invite_code));
        })
        .catch(() => {});
    }
  }, [view]);

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setSuccess(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid email address or password.");
        return;
      }
      router.push(json.redirect || (json.role === "admin" ? "/admin" : "/room-entry"));
      router.refresh();
    } catch {
      setError("Network error during login. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleParticipantRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    if (partPassword !== partConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/participant/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_name: teamName,
          leader_name: leaderName,
          email: teamEmail,
          members: memberNames,
          phone: contactPhone,
          password: partPassword,
          confirm_password: partConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not complete team registration.");
        return;
      }
      setSuccess(json.message || "Registration successful! Redirecting to Room ID entry...");
      setTimeout(() => {
        router.push(json.redirect || "/room-entry");
        router.refresh();
      }, 600);
    } catch {
      setError("Network error during team registration.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    if (adminPassword !== adminConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/admin/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: adminName,
          email: adminEmail,
          invite_code: adminInviteCode,
          password: adminPassword,
          confirm_password: adminConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Administrator registration failed.");
        return;
      }
      setLoginEmail(adminEmail);
      setLoginPassword("");
      setView("login");
      setSuccess(
        json.message || "Administrator account created! Please log in with your credentials."
      );
    } catch {
      setError("Network error during administrator registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-x-hidden">
      <AiArenaBackground />

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Top Branding & Title */}
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <ArenaLogo size="lg" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-cyan-300">
            <Cpu className="h-3.5 w-3.5 text-purple-400" />
            AI Technical Fest Platform
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-cyan-100 to-purple-200 bg-clip-text text-transparent">
            Welcome to AI ARENA
          </h1>
          <p className="text-sm font-medium text-cyan-200/90 tracking-wide">
            Think. Create. Innovate. Conquer.
          </p>
        </div>

        {/* Main Glassmorphism Auth Card */}
        <div className="glass-card rounded-3xl border border-purple-500/35 p-6 sm:p-8 shadow-2xl shadow-purple-950/50 space-y-5 transition-all duration-300">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3.5 text-xs sm:text-sm text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3.5 text-xs sm:text-sm text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{success}</span>
            </div>
          )}

          {view === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="border-b border-slate-800/80 pb-3">
                <h2 className="text-lg font-bold text-white">Account Login</h2>
                <p className="text-xs text-slate-400">
                  Sign in with your registered email address and password.
                </p>
              </div>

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
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@college.edu"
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
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-blue-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Signing In..." : "Login"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="pt-2 text-center text-xs text-slate-400">
                New to AI ARENA?{" "}
                <button
                  type="button"
                  onClick={() => switchView("register_participant")}
                  className="font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  Register here
                </button>
              </p>
            </form>
          )}

          {view !== "login" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  {view === "register_participant"
                    ? "Team Registration"
                    : "Admin Registration"}
                </h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => switchView("register_participant")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition border ${
                      view === "register_participant"
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    Participant
                  </button>
                  <button
                    type="button"
                    onClick={() => switchView("register_admin")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition border ${
                      view === "register_admin"
                        ? "border-purple-400 bg-purple-500/20 text-purple-200"
                        : "border-slate-700 bg-slate-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    Admin
                  </button>
                </div>
              </div>

              {view === "register_participant" ? (
                <form onSubmit={handleParticipantRegister} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                      Team Name *
                    </label>
                    <div className="relative">
                      <Users className="absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                      <input
                        type="text"
                        required
                        value={teamName}
                        onChange={(e) => setTeamName(e.target.value)}
                        placeholder="e.g. Neural Nexus"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Team Leader Name *
                      </label>
                      <div className="relative">
                        <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                        <input
                          type="text"
                          required
                          value={leaderName}
                          onChange={(e) => setLeaderName(e.target.value)}
                          placeholder="Full Name"
                          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Contact Number
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                        <input
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="Optional phone"
                          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                      Team Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                      <input
                        type="email"
                        required
                        value={teamEmail}
                        onChange={(e) => setTeamEmail(e.target.value)}
                        placeholder="team@college.edu"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                      Team Member Names
                    </label>
                    <input
                      type="text"
                      value={memberNames}
                      onChange={(e) => setMemberNames(e.target.value)}
                      placeholder="Member 2, Member 3 (comma separated)"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={partPassword}
                        onChange={(e) => setPartPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={partConfirm}
                        onChange={(e) => setPartConfirm(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg disabled:opacity-50"
                  >
                    {submitting ? "Registering Team..." : "REGISTER"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminRegister} className="space-y-3">
                  <div className="rounded-xl border border-purple-500/30 bg-purple-950/30 p-3 text-[11px] text-purple-200 flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-purple-300" />
                    <span>
                      {requiresInvite
                        ? "Protected Admin Setup: An Invitation Code generated by an existing Super Admin is required."
                        : "Initial System Setup: Register the first Super Administrator account."}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                      Administrator Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@college.edu"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  {requiresInvite && (
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Administrator Invitation Code *
                      </label>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                        <input
                          type="text"
                          required
                          value={adminInviteCode}
                          onChange={(e) => setAdminInviteCode(e.target.value)}
                          placeholder="AI-ADM-XXXXXXXX"
                          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm font-mono-tech uppercase text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={adminConfirm}
                        onChange={(e) => setAdminConfirm(e.target.value)}
                        placeholder="Re-enter"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg disabled:opacity-50"
                  >
                    {submitting ? "Creating Admin..." : "Register Administrator"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}

              <p className="pt-2 border-t border-slate-800/80 text-center text-xs text-slate-400">
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  Log in
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
