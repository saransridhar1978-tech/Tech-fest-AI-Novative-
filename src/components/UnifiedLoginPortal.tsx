"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  ShieldCheck,
  Users,
  UserCheck,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Cpu,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

type PortalSelection = "participant" | "admin";
type AuthView =
  | "participant_login"
  | "participant_register"
  | "admin_login"
  | "admin_register";

export function UnifiedLoginPortal({
  initialView = "participant_login",
}: {
  initialView?: AuthView;
}) {
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);

  // Participant Login State
  const [partEmail, setPartEmail] = useState("");
  const [partLoginPassword, setPartLoginPassword] = useState("");

  // Participant Registration State (5 exact fields)
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [partPassword, setPartPassword] = useState("");
  const [partConfirm, setPartConfirm] = useState("");

  // Admin Login State (Email ID + Password)
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  // Admin Registration State
  const [adminRegName, setAdminRegName] = useState("");
  const [adminRegEmail, setAdminRegEmail] = useState("");
  const [adminRegPassword, setAdminRegPassword] = useState("");
  const [adminRegConfirm, setAdminRegConfirm] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedPortal: PortalSelection =
    view === "admin_login" || view === "admin_register" ? "admin" : "participant";

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setSuccess(null);
  };

  const handleParticipantLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: partEmail, password: partLoginPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid Team Email ID or password.");
        return;
      }
      router.push(json.redirect || "/portal");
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
          email: regEmail,
          password: partPassword,
          confirm_password: partConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not complete team registration.");
        return;
      }
      setSuccess(
        json.message || "Registration successful! Opening Participant Portal..."
      );
      setTimeout(() => {
        router.push(json.redirect || "/portal");
        router.refresh();
      }, 500);
    } catch {
      setError("Network error during team registration.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: adminEmail,
          password: adminPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid administrator email ID or password.");
        return;
      }
      router.push(json.redirect || "/admin");
      router.refresh();
    } catch {
      setError("Network error during administrator login. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    if (adminRegPassword !== adminRegConfirm) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/admin/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: adminRegName,
          email: adminRegEmail,
          password: adminRegPassword,
          confirm_password: adminRegConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not complete administrator registration.");
        return;
      }
      setAdminEmail(adminRegEmail.trim().toLowerCase());
      setAdminPassword("");
      setAdminRegName("");
      setAdminRegEmail("");
      setAdminRegPassword("");
      setAdminRegConfirm("");
      setView("admin_login");
      setSuccess(json.message || "Admin Registration Successful!");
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

        {/* Two Portal Options on First Page */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => switchView("participant_login")}
            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold tracking-wide transition ${
              selectedPortal === "participant"
                ? "border-cyan-400 bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-white shadow-lg shadow-cyan-500/20"
                : "border-slate-800 bg-slate-950/70 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-200"
            }`}
          >
            <Users className="h-4 w-4 text-cyan-400" />
            PARTICIPANT LOGIN
          </button>

          <button
            type="button"
            onClick={() => switchView("admin_login")}
            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold tracking-wide transition ${
              selectedPortal === "admin"
                ? "border-purple-400 bg-gradient-to-r from-purple-600/30 to-indigo-600/25 text-white shadow-lg shadow-purple-500/20"
                : "border-slate-800 bg-slate-950/70 text-slate-400 hover:border-purple-500/40 hover:text-purple-200"
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-purple-400" />
            ADMIN LOGIN
          </button>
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

          {view === "participant_login" && (
            <form onSubmit={handleParticipantLogin} className="space-y-4">
              <div className="border-b border-slate-800/80 pb-3">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Users className="h-5 w-5 text-cyan-400" />
                  Participant Login
                </h2>
                <p className="text-xs text-slate-400">
                  Enter your Team Email ID and Password to enter the Participant Portal.
                </p>
              </div>

              <div>
                <label
                  htmlFor="part-login-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Team Email ID
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-cyan-400" />
                  <input
                    id="part-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={partEmail}
                    onChange={(e) => setPartEmail(e.target.value)}
                    placeholder="team@college.edu"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="part-login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="part-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={partLoginPassword}
                    onChange={(e) => setPartLoginPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-600/25 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Signing In..." : "Login"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="pt-2 text-center text-xs text-slate-400">
                New to AI ARENA?{" "}
                <button
                  type="button"
                  onClick={() => switchView("participant_register")}
                  className="font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  Register here
                </button>
              </p>
            </form>
          )}

          {view === "participant_register" && (
            <form onSubmit={handleParticipantRegister} className="space-y-3.5">
              <div className="border-b border-slate-800/80 pb-3">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Users className="h-5 w-5 text-cyan-400" />
                  Participant Registration
                </h2>
                <p className="text-xs text-slate-400">
                  Register your team once for direct access to AI ARENA.
                </p>
              </div>

              <div>
                <label
                  htmlFor="reg-team-name"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                >
                  Team Name *
                </label>
                <div className="relative">
                  <Users className="absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                  <input
                    id="reg-team-name"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Neural Nexus"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-leader-name"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                >
                  Team Leader Name *
                </label>
                <div className="relative">
                  <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                  <input
                    id="reg-leader-name"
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
                <label
                  htmlFor="reg-team-email"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                >
                  Team Email ID *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                  <input
                    id="reg-team-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="team@college.edu"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                  >
                    Password *
                  </label>
                  <input
                    id="reg-password"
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
                  <label
                    htmlFor="reg-confirm"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                  >
                    Confirm Password *
                  </label>
                  <input
                    id="reg-confirm"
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
                {submitting ? "Registering Team..." : "Register"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="pt-2 border-t border-slate-800/80 text-center text-xs text-slate-400">
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => switchView("participant_login")}
                  className="font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                >
                  Log in
                </button>
              </p>
            </form>
          )}

          {view === "admin_login" && (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-purple-400" />
                    Administrator Login
                  </h2>
                  <p className="text-xs text-slate-400">
                    Sign in with Administrator Email ID and Password.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchView("admin_register")}
                  className="shrink-0 rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-200 hover:bg-purple-500/25 transition"
                >
                  Register as Admin
                </button>
              </div>

              <div>
                <label
                  htmlFor="admin-login-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Administrator Email ID
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="admin-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@college.edu"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Administrator Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-purple-400" />
                  <input
                    id="admin-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Verifying Admin..." : "Login"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="pt-2 border-t border-slate-800/80 text-center text-xs text-slate-400">
                New administrator?{" "}
                <button
                  type="button"
                  onClick={() => switchView("admin_register")}
                  className="font-semibold text-purple-300 hover:text-purple-200 underline underline-offset-2"
                >
                  Register as Admin
                </button>
              </p>
            </form>
          )}

          {view === "admin_register" && (
            <form onSubmit={handleAdminRegister} className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-purple-400" />
                    Admin Registration
                  </h2>
                  <p className="text-xs text-slate-400">
                    Create an administrator account using your email and password.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchView("admin_login")}
                  className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white transition"
                >
                  Log in
                </button>
              </div>

              <div>
                <label
                  htmlFor="admin-reg-name"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                >
                  Administrator Full Name *
                </label>
                <div className="relative">
                  <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                  <input
                    id="admin-reg-name"
                    type="text"
                    required
                    value={adminRegName}
                    onChange={(e) => setAdminRegName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-reg-email"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                >
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-purple-400" />
                  <input
                    id="admin-reg-email"
                    type="email"
                    required
                    value={adminRegEmail}
                    onChange={(e) => setAdminRegEmail(e.target.value)}
                    placeholder="admin@college.edu"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="admin-reg-password"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                  >
                    Password *
                  </label>
                  <input
                    id="admin-reg-password"
                    type="password"
                    required
                    minLength={8}
                    value={adminRegPassword}
                    onChange={(e) => setAdminRegPassword(e.target.value)}
                    placeholder="Min 8 chars"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-reg-confirm"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                  >
                    Confirm Password *
                  </label>
                  <input
                    id="admin-reg-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={adminRegConfirm}
                    onChange={(e) => setAdminRegConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Creating Administrator..." : "Register Administrator"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="pt-2 border-t border-slate-800/80 text-center text-xs text-slate-400">
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => switchView("admin_login")}
                  className="font-semibold text-purple-300 hover:text-purple-200 underline underline-offset-2"
                >
                  Log in
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
