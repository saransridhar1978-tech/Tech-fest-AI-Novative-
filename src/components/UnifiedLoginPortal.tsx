"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  ShieldCheck,
  Crown,
  Users,
  UserCheck,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Cpu,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Arena3DStage } from "@/components/three/Arena3DStage";

export type AuthView =
  | "participant_login"
  | "participant_register"
  | "admin_login"
  | "super_admin_login";

export function UnifiedLoginPortal({
  initialView = "participant_login",
}: {
  initialView?: AuthView;
}) {
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);

  // Subtle bottom-left profile popup (Participant screens only)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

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
  const [suggestSuperPortal, setSuggestSuperPortal] = useState(false);

  // Super Admin Login State (Owner Email + Password)
  const [superEmail, setSuperEmail] = useState("");
  const [superPassword, setSuperPassword] = useState("");

  // Safe Password Recovery Panel
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoverEmail, setRecoverEmail] = useState("");
  const [recoverLoading, setRecoverLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setView(initialView);
    setError(null);
    setSuccess(null);
    setShowRecovery(false);
    setSuggestSuperPortal(false);
  }, [initialView]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setSuccess(null);
    setShowRecovery(false);
    setSuggestSuperPortal(false);
    setProfileMenuOpen(false);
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
    setSuggestSuperPortal(false);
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
        if (json.code === "USE_SUPER_ADMIN_PORTAL") {
          setSuggestSuperPortal(true);
        }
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

  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/super-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: superEmail,
          password: superPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid Super Admin credentials.");
        return;
      }
      router.push(json.redirect || "/admin");
      router.refresh();
    } catch {
      setError("Network error during Super Admin login. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoverLoading) return;
    setError(null);
    setSuccess(null);
    setRecoverLoading(true);
    try {
      const accountType =
        view === "admin_login"
          ? "admin"
          : view === "super_admin_login"
          ? "super_admin"
          : "participant";
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: recoverEmail,
          account_type: accountType,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to submit recovery request.");
        return;
      }
      setSuccess(
        json.message ||
          "If an account matches that email, your recovery request has been logged."
      );
      setRecoverEmail("");
      setShowRecovery(false);
    } catch {
      setError("Network error during password recovery request.");
    } finally {
      setRecoverLoading(false);
    }
  };

  const isMainParticipantScreen =
    view === "participant_login" || view === "participant_register";

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 overflow-x-hidden">
      <AiArenaBackground />
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>

      <div className="animate-page-enter relative z-10 w-full max-w-5xl grid gap-8 lg:grid-cols-12 items-center">
        {/* Left: Futuristic 3D Iridescent Sculpture Hero Showcase */}
        <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
          <ArenaLogo size="lg" />
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-purple-200 backdrop-blur-md">
            <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            Next-Gen AI Competition Platform
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-cyan-200 bg-clip-text text-transparent">
              Welcome to AI NOVATIVE
            </h1>
            <p className="text-sm sm:text-base font-medium text-cyan-200/90 tracking-wide">
              Think. Create. Innovate. Conquer.
            </p>
          </div>

          <div className="relative w-full max-w-md lg:max-w-none overflow-hidden rounded-3xl border border-purple-500/30 glass-card p-3 sm:p-4 shadow-2xl">
            <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-purple-600/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-cyan-500/20 blur-3xl" />
            <Arena3DStage
              variant="organic_torus"
              className="h-56 sm:h-64 lg:h-72 w-full"
            />
            <div className="mt-2 flex flex-wrap items-center justify-center lg:justify-between gap-2 border-t border-purple-500/20 pt-2.5 text-[11px] text-slate-300">
              <span className="font-semibold text-purple-200">5 Interactive AI Chapters</span>
              <span className="font-mono-tech text-cyan-300">Live Sync • 150-Pt Championship</span>
            </div>
          </div>
        </div>

        {/* Right: Frosted Glassmorphism Auth Stage */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="glass-card rounded-3xl border border-purple-500/35 p-6 sm:p-8 shadow-2xl shadow-purple-950/50 space-y-5 transition-all duration-300">
          {error && (
            <div
              role="alert"
              className="flex flex-col gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3.5 text-xs sm:text-sm text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
              {suggestSuperPortal && (
                <Link
                  href="/super-admin/login"
                  className="ml-6 text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2"
                >
                  Open Owner / Super Admin Portal →
                </Link>
              )}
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
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="part-login-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowRecovery((v) => !v)}
                    className="text-[11px] font-medium text-cyan-300/80 hover:text-cyan-200"
                  >
                    Forgot password?
                  </button>
                </div>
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
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 focus:outline-none transition"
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

              <p className="pt-2 border-t border-slate-800/80 text-center text-xs text-slate-400">
                New to AI NOVATIVE?{" "}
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
                  Register your team once for direct access to AI NOVATIVE.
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
              <div className="border-b border-slate-800/80 pb-3">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-purple-400" />
                  Administrator Login
                </h2>
                <p className="text-xs text-slate-400">
                  Authorized coordinators & evaluators sign in here.
                </p>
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
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-login-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Administrator Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowRecovery((v) => !v)}
                    className="text-[11px] font-medium text-purple-300/80 hover:text-purple-200"
                  >
                    Forgot password?
                  </button>
                </div>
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
                {submitting ? "Verifying Admin..." : "Login to Admin Portal"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 hover:text-cyan-300 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Participant Login
                </Link>
                <Link
                  href="/super-admin/login"
                  className="inline-flex items-center gap-1 text-amber-300/80 hover:text-amber-200 transition"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Super Admin
                </Link>
              </div>
            </form>
          )}

          {view === "super_admin_login" && (
            <form onSubmit={handleSuperAdminLogin} className="space-y-4">
              <div className="border-b border-slate-800/80 pb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Crown className="h-5 w-5 text-amber-400" />
                    Super Admin Login
                  </h2>
                  <p className="text-xs text-slate-400">
                    Owner-exclusive command & security authentication.
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Owner Only
                </span>
              </div>

              <div>
                <label
                  htmlFor="super-login-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Owner Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-amber-400" />
                  <input
                    id="super-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={superEmail}
                    onChange={(e) => setSuperEmail(e.target.value)}
                    placeholder="owner@domain.com"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="super-login-password"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Owner Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowRecovery((v) => !v)}
                    className="text-[11px] font-medium text-amber-300/80 hover:text-amber-200"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-amber-400" />
                  <input
                    id="super-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={superPassword}
                    onChange={(e) => setSuperPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-600 to-purple-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-amber-600/20 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? "Authenticating Owner..." : "Enter Owner Console"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 hover:text-cyan-300 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Participant Login
                </Link>
                <Link
                  href="/admin/login"
                  className="inline-flex items-center gap-1 hover:text-purple-300 transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Login
                </Link>
              </div>
            </form>
          )}

          {/* Safe Non-Enumerating Password Recovery */}
          {showRecovery && (
            <form
              onSubmit={handlePasswordRecovery}
              className="rounded-2xl border border-slate-700/70 bg-slate-950/85 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                  <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
                  Safe Password Recovery
                </span>
                <button
                  type="button"
                  onClick={() => setShowRecovery(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Submit your registered email to log a verified password reset request with the AI NOVATIVE coordinators.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={recoverEmail}
                  onChange={(e) => setRecoverEmail(e.target.value)}
                  placeholder="Registered email address"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={recoverLoading}
                  className="rounded-xl bg-cyan-600/80 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-500 disabled:opacity-50"
                >
                  {recoverLoading ? "..." : "Request"}
                </button>
              </div>
            </form>
          )}
          </div>
        </div>
      </div>

      {/* Subtle bottom-left profile icon dropdown on main Participant view */}
      {isMainParticipantScreen && (
        <div ref={profileMenuRef} className="fixed bottom-4 left-4 z-50">
          {profileMenuOpen && (
            <div
              role="menu"
              aria-label="Profile options"
              className="mb-2 w-44 rounded-xl border border-slate-700/80 bg-slate-950/95 p-1.5 shadow-2xl backdrop-blur-xl"
            >
              <Link
                href="/admin/login"
                role="menuitem"
                onClick={() => setProfileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 hover:bg-purple-500/15 hover:text-purple-200 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-purple-400" />
                <span>Admin Login</span>
              </Link>
            </div>
          )}

          <button
            type="button"
            aria-label="Account options"
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700/60 bg-slate-900/75 text-slate-400 backdrop-blur-md shadow-lg transition hover:border-cyan-400/50 hover:text-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          >
            <User className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
