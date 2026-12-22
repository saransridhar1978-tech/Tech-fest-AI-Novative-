"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Crown,
  Users,
  UserCheck,
  UserCog,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ArrowLeft,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export type AuthView =
  | "participant_login"
  | "participant_register"
  | "admin_login"
  | "super_admin_login";

function Round1MemeIcon() {
  return (
    <div className="relative flex h-12 w-12 items-center justify-center">
      {/* Cartoon Meme Robot with Sunglasses + Laughing Emoji */}
      <svg viewBox="0 0 64 64" className="h-12 w-12 drop-shadow-[0_0_8px_rgba(243,140,43,0.55)]">
        <rect x="12" y="18" width="32" height="28" rx="8" fill="#E7D7BA" stroke="#1B274A" strokeWidth="2.5" />
        <line x1="28" y1="10" x2="28" y2="18" stroke="#F38C2B" strokeWidth="2.5" />
        <circle cx="28" cy="9" r="3.5" fill="#F38C2B" />
        <rect x="15" y="24" width="12" height="7" rx="2" fill="#1B274A" />
        <rect x="29" y="24" width="12" height="7" rx="2" fill="#1B274A" />
        <line x1="27" y1="27" x2="29" y2="27" stroke="#1B274A" strokeWidth="2" />
        <path d="M21 36 Q28 42 35 36" fill="none" stroke="#1B274A" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="48" cy="40" r="10" fill="#F38C2B" stroke="#1B274A" strokeWidth="2" />
        <path d="M44 41 Q48 45 52 41" fill="none" stroke="#1B274A" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Round2VideoIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 drop-shadow-[0_0_10px_rgba(243,140,43,0.55)]">
      <rect x="12" y="24" width="40" height="26" rx="4" fill="#121B36" stroke="#E7D7BA" strokeWidth="2.5" />
      <path d="M12 24 L48 12 L52 19 L16 31 Z" fill="#F38C2B" stroke="#E7D7BA" strokeWidth="1.8" />
      <polygon points="28,31 28,43 39,37" fill="#F38C2B" />
    </svg>
  );
}

function Round3BrainIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 drop-shadow-[0_0_10px_rgba(243,140,43,0.55)]">
      <defs>
        <linearGradient id="brainGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E7D7BA" />
          <stop offset="100%" stopColor="#F38C2B" />
        </linearGradient>
      </defs>
      <path
        d="M26 14 C16 14 12 22 14 30 C10 34 12 44 20 46 C22 50 28 50 31 48 L31 16 C30 14 28 14 26 14 Z"
        fill="none"
        stroke="url(#brainGrad)"
        strokeWidth="2.6"
      />
      <path
        d="M38 14 C48 14 52 22 50 30 C54 34 52 44 44 46 C42 50 36 50 33 48 L33 16 C34 14 36 14 38 14 Z"
        fill="none"
        stroke="url(#brainGrad)"
        strokeWidth="2.6"
      />
      <circle cx="23" cy="27" r="2.2" fill="#F38C2B" />
      <circle cx="41" cy="27" r="2.2" fill="#E7D7BA" />
      <circle cx="24" cy="37" r="2.2" fill="#E7D7BA" />
      <circle cx="40" cy="37" r="2.2" fill="#F38C2B" />
    </svg>
  );
}

function Round4PuzzleIcon() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 drop-shadow-[0_0_10px_rgba(243,140,43,0.6)]">
      <defs>
        <linearGradient id="puzzleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F38C2B" />
          <stop offset="100%" stopColor="#E7D7BA" />
        </linearGradient>
      </defs>
      <path
        d="M16 20 H25 A5 5 0 1 1 35 20 H44 V29 A5 5 0 1 1 44 39 V48 H35 A5 5 0 1 0 25 48 H16 V39 A5 5 0 1 1 16 29 Z"
        fill="url(#puzzleGrad)"
        stroke="#1B274A"
        strokeWidth="1.8"
      />
    </svg>
  );
}

const FOUR_ORBIT_ROUNDS = [
  {
    number: 1,
    tag: "ROUND 1",
    title: "MEMEGEN",
    action: "CREATE",
    angleDeg: -142, // Top-Left matching Reference 2
    Icon: Round1MemeIcon,
  },
  {
    number: 2,
    tag: "ROUND 2",
    title: "AI VIDEOVERSE",
    action: "PRODUCE",
    angleDeg: -38, // Top-Right matching Reference 2
    Icon: Round2VideoIcon,
  },
  {
    number: 3,
    tag: "ROUND 3",
    title: "AI BRAINSTORM",
    action: "THINK",
    angleDeg: 142, // Bottom-Left matching Reference 2
    Icon: Round3BrainIcon,
  },
  {
    number: 4,
    tag: "ROUND 4",
    title: "AI ESCAPE RIDDLE ROOM",
    action: "DECODE",
    angleDeg: 38, // Bottom-Right matching Reference 2
    Icon: Round4PuzzleIcon,
  },
];

function OrbitRoundBadge({
  item,
  selected,
  onSelect,
}: {
  item: (typeof FOUR_ORBIT_ROUNDS)[number];
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = item.Icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex flex-col items-center justify-center rounded-full border-2 p-3 text-center transition-all duration-300 backdrop-blur-xl ${
        selected
          ? "border-[#F38C2B] bg-[#121B36] shadow-[0_0_32px_rgba(243,140,43,0.55)] scale-105"
          : "border-[#F38C2B]/75 bg-[#1B274A]/95 shadow-[0_12px_28px_rgba(27,39,74,0.45)] hover:border-[#F38C2B] hover:scale-105"
      } h-[154px] w-[154px] sm:h-[164px] sm:w-[164px]`}
    >
      <Icon />
      <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#E7D7BA]">
        {item.tag}
      </span>
      <span className="text-[11px] sm:text-xs font-extrabold uppercase leading-tight text-white max-w-[125px]">
        {item.title}
      </span>
      <span className="mt-1.5 rounded-full bg-[#F38C2B] px-3.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1B274A] shadow">
        {item.action}
      </span>
    </button>
  );
}

export function UnifiedLoginPortal({
  initialView = "participant_login",
}: {
  initialView?: AuthView;
}) {
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);
  const [focusedRound, setFocusedRound] = useState<number | null>(null);

  // Password visibility toggles
  const [showPartPassword, setShowPartPassword] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showSuperPassword, setShowSuperPassword] = useState(false);

  // Participant Login State
  const [partEmail, setPartEmail] = useState("");
  const [partLoginPassword, setPartLoginPassword] = useState("");

  // Participant Registration State
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [partPassword, setPartPassword] = useState("");
  const [partConfirm, setPartConfirm] = useState("");

  // Admin Login State
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [suggestSuperPortal, setSuggestSuperPortal] = useState(false);

  // Super Admin Login State
  const [superEmail, setSuperEmail] = useState("");
  const [superPassword, setSuperPassword] = useState("");
  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);

  // Password Recovery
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
    if (view !== "super_admin_login") {
      setOwnerSetupAvailable(false);
      return;
    }
    fetch("/api/auth/owner-setup", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) =>
        setOwnerSetupAvailable(Boolean(j?.setup_available && !j?.owner_exists))
      )
      .catch(() => setOwnerSetupAvailable(false));
  }, [view]);

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setSuccess(null);
    setShowRecovery(false);
    setSuggestSuperPortal(false);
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
      }, 450);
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
    <div
      className="relative min-h-screen w-full overflow-x-hidden overflow-y-auto flex flex-col items-center justify-center px-4 py-6 lg:py-4 select-none"
      style={{
        background:
          "radial-gradient(circle at 50% 42%, #F5ECE0 0%, #E7D7BA 55%, #D5BD93 100%)",
      }}
    >
      {/* Subtle Ambient Energy Glows & Background Particles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-1/2 h-[660px] w-[660px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F38C2B]/18 blur-[125px]" />
        <div className="absolute left-1/2 top-[76%] h-44 w-[760px] -translate-x-1/2 rounded-full bg-[#1B274A]/18 blur-[80px]" />
        {/* Tilted 3D Energy Orbit Rings behind the Central Sphere */}
        <div
          className="hidden lg:block absolute left-1/2 top-1/2 h-[540px] w-[960px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#1B274A]/35 shadow-[0_0_32px_rgba(27,39,74,0.2)]"
          style={{ transform: "translate(-50%, -50%) rotateX(68deg) rotateZ(-14deg)" }}
        />
        <div
          className="hidden lg:block absolute left-1/2 top-1/2 h-[540px] w-[960px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F38C2B]/55 shadow-[0_0_36px_rgba(243,140,43,0.28)]"
          style={{ transform: "translate(-50%, -50%) rotateX(68deg) rotateZ(14deg)" }}
        />
        {/* 3D Chakra Platform beneath Central Circle */}
        <div className="hidden sm:flex absolute left-1/2 bottom-6 -translate-x-1/2 items-center justify-center">
          <div
            className="h-28 w-[640px] rounded-full border-2 border-[#F38C2B]/65 bg-gradient-to-t from-[#1B274A]/35 via-[#F38C2B]/15 to-transparent shadow-[0_0_48px_rgba(27,39,74,0.3)]"
            style={{ transform: "perspective(500px) rotateX(68deg)" }}
          />
          <div
            className="absolute h-16 w-[430px] rounded-full border border-[#1B274A]/50 bg-[#F38C2B]/20"
            style={{ transform: "perspective(500px) rotateX(68deg)" }}
          />
        </div>
      </div>

      {/* Theme Toggle top-right */}
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>

      {/* Orbital Stage Container */}
      <div className="relative z-10 flex w-full max-w-[1160px] flex-col items-center justify-center lg:h-[852px]">
        {/* DESKTOP CLOCKWISE ORBITING 4 ROUND CIRCLES (No overlap with central sphere!) */}
        {isMainParticipantScreen && (
          <div
            aria-label="Four Main Competition Rounds Orbit"
            className="hidden lg:block pointer-events-none absolute left-1/2 top-1/2 h-[684px] w-[684px] -translate-x-1/2 -translate-y-1/2"
          >
            <div className="orbit-ring-clockwise relative h-full w-full rounded-full border-2 border-dashed border-[#1B274A]/35">
              {FOUR_ORBIT_ROUNDS.map((item) => {
                const rad = (item.angleDeg * Math.PI) / 180;
                const radius = 342;
                const cx = 342 + radius * Math.cos(rad);
                const cy = 342 + radius * Math.sin(rad);
                return (
                  <div
                    key={item.number}
                    className="pointer-events-auto absolute"
                    style={{
                      left: `${cx}px`,
                      top: `${cy}px`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    <div className="orbit-node-counter">
                      <OrbitRoundBadge
                        item={item}
                        selected={focusedRound === item.number}
                        onSelect={() => setFocusedRound(item.number)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CENTRAL GLOWING CIRCULAR LOGIN SPHERE */}
        <div className="relative flex flex-col items-center justify-center rounded-[2.25rem] sm:rounded-full border-2 border-[#F38C2B]/80 bg-[#1B274A]/97 backdrop-blur-2xl shadow-[0_24px_70px_rgba(27,39,74,0.5),0_0_40px_rgba(243,140,43,0.24)] px-6 py-7 sm:px-11 sm:py-9 w-full max-w-[358px] sm:max-w-[446px] sm:w-[446px] sm:h-[446px] lg:w-[446px] lg:h-[446px] overflow-y-auto">
          {/* Glowing Orange Side Rim Accents */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-1 top-1/2 h-24 w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-[#F38C2B] via-[#E7D7BA] to-[#F38C2B]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-1 top-1/2 h-24 w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-[#F38C2B] via-[#E7D7BA] to-[#F38C2B]"
          />

          {/* Futuristic A Emblem + AI NOVATIVE Header inside Circle */}
          <div className="text-center space-y-1 mb-3">
            <svg viewBox="0 0 44 38" className="h-8 w-9 mx-auto drop-shadow-[0_0_10px_rgba(243,140,43,0.7)]">
              <defs>
                <linearGradient id="logoApex" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F38C2B" />
                  <stop offset="100%" stopColor="#E7D7BA" />
                </linearGradient>
              </defs>
              <path d="M22 2 L40 34 L31 34 L22 17 L13 34 L4 34 Z" fill="url(#logoApex)" />
              <path d="M12 24 L36 15" stroke="#E7D7BA" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <h1 className="text-2xl sm:text-[27px] font-black tracking-wider text-white leading-none">
              <span className="italic text-[#F38C2B] mr-1">
                AI
              </span>
              NOVATIVE
            </h1>
            <p className="text-[10px] font-semibold tracking-[0.22em] text-[#E7D7BA] uppercase">
              THINK • CREATE • DECODE • INNOVATE
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-2.5 w-full rounded-xl border border-rose-500/50 bg-rose-950/75 px-3 py-2 text-xs text-rose-100 flex flex-col gap-1"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
              {suggestSuperPortal && (
                <Link
                  href="/super-admin/login"
                  className="ml-5 text-[11px] font-semibold text-amber-300 underline"
                >
                  Open Owner / Super Admin Portal →
                </Link>
              )}
            </div>
          )}

          {success && (
            <div className="mb-2.5 w-full rounded-xl border border-emerald-500/50 bg-emerald-950/75 px-3 py-2 text-xs text-emerald-100 flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{success}</span>
            </div>
          )}

          {/* PARTICIPANT LOGIN VIEW */}
          {view === "participant_login" && !showRecovery && (
            <form onSubmit={handleParticipantLogin} className="w-full max-w-[310px] space-y-3">
              <p className="text-center text-sm sm:text-base font-bold text-white">
                Welcome to AI NOVATIVE
              </p>

              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="part-login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={partEmail}
                  onChange={(e) => setPartEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="part-login-password"
                  type={showPartPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={partLoginPassword}
                  onChange={(e) => setPartLoginPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPartPassword((s) => !s)}
                  aria-label={showPartPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-2.5 text-[#E7D7BA]/70 hover:text-white"
                >
                  {showPartPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2.5 text-sm font-black uppercase tracking-wider text-[#1B274A] shadow-[0_8px_22px_rgba(243,140,43,0.45)] transition hover:bg-[#DF7B1C] disabled:opacity-50"
              >
                {submitting ? "Signing In..." : "LOGIN"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="pt-1 flex items-center justify-center gap-3 text-xs text-[#E7D7BA]">
                <button
                  type="button"
                  onClick={() => switchView("participant_register")}
                  className="underline underline-offset-2 hover:text-[#F38C2B] transition"
                >
                  Register Now
                </button>
                <span className="opacity-40">|</span>
                <button
                  type="button"
                  onClick={() => setShowRecovery(true)}
                  className="hover:text-[#F38C2B] transition"
                >
                  Forgot Password?
                </button>
              </div>
            </form>
          )}

          {/* PARTICIPANT REGISTRATION VIEW */}
          {view === "participant_register" && !showRecovery && (
            <form onSubmit={handleParticipantRegister} className="w-full max-w-[330px] space-y-2.5">
              <p className="text-center text-sm font-bold text-white flex items-center justify-center gap-1.5">
                <Users className="h-4 w-4 text-[#F38C2B]" />
                Team Registration
              </p>

              <div className="relative">
                <Users className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#F38C2B]" />
                <input
                  id="reg-team-name"
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Team Name"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="relative">
                <UserCheck className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#F38C2B]" />
                <input
                  id="reg-leader-name"
                  type="text"
                  required
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  placeholder="Team Leader Name"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#F38C2B]" />
                <input
                  id="reg-team-email"
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Team Email Address"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-9 pr-3 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={partPassword}
                  onChange={(e) => setPartPassword(e.target.value)}
                  placeholder="Password (8+)"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] px-3 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={partConfirm}
                  onChange={(e) => setPartConfirm(e.target.value)}
                  placeholder="Confirm"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] px-3 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2 text-xs font-black uppercase tracking-wider text-[#1B274A] hover:bg-[#DF7B1C] shadow-lg disabled:opacity-50"
              >
                {submitting ? "Registering..." : "Create Team Account"}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <p className="text-center text-xs text-[#E7D7BA]">
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => switchView("participant_login")}
                  className="underline hover:text-[#F38C2B] font-semibold"
                >
                  Log in
                </button>
              </p>
            </form>
          )}

          {/* ADMIN LOGIN VIEW */}
          {view === "admin_login" && !showRecovery && (
            <form onSubmit={handleAdminLogin} className="w-full max-w-[315px] space-y-3">
              <p className="text-center text-sm font-bold text-white flex items-center justify-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#F38C2B]" />
                Administrator Login
              </p>

              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="admin-login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Administrator Email Address"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="admin-login-password"
                  type={showAdminPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-2.5 text-[#E7D7BA]/70 hover:text-white"
                >
                  {showAdminPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2.5 text-sm font-black text-[#1B274A] hover:bg-[#DF7B1C] shadow-lg disabled:opacity-50"
              >
                {submitting ? "Verifying..." : "Login to Admin Portal"}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between text-xs text-[#E7D7BA] pt-1">
                <Link href="/" className="inline-flex items-center gap-1 hover:text-[#F38C2B]">
                  <ArrowLeft className="h-3 w-3" /> Participant Login
                </Link>
                <Link
                  href="/super-admin/login"
                  className="inline-flex items-center gap-1 text-[#F38C2B] hover:underline"
                >
                  <Crown className="h-3 w-3" /> Owner Portal
                </Link>
              </div>
            </form>
          )}

          {/* SUPER ADMIN LOGIN VIEW */}
          {view === "super_admin_login" && !showRecovery && (
            <form onSubmit={handleSuperAdminLogin} className="w-full max-w-[315px] space-y-3">
              <p className="text-center text-sm font-bold text-[#F38C2B] flex items-center justify-center gap-1.5">
                <Crown className="h-4 w-4 text-[#F38C2B]" />
                Owner / Super Admin
              </p>

              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="super-login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={superEmail}
                  onChange={(e) => setSuperEmail(e.target.value)}
                  placeholder="Owner Email Address"
                  className="w-full rounded-xl border border-[#F38C2B]/55 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  id="super-login-password"
                  type={showSuperPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={superPassword}
                  onChange={(e) => setSuperPassword(e.target.value)}
                  placeholder="Owner Password"
                  className="w-full rounded-xl border border-[#F38C2B]/55 bg-[#121B36] pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSuperPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-2.5 text-[#E7D7BA]/70 hover:text-white"
                >
                  {showSuperPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2.5 text-sm font-black text-[#1B274A] hover:bg-[#DF7B1C] shadow-lg disabled:opacity-50"
              >
                {submitting ? "Authenticating..." : "Enter Owner Console"}
                <ArrowRight className="h-4 w-4" />
              </button>

              {ownerSetupAvailable && (
                <p className="text-center text-[11px] text-[#E7D7BA]">
                  <Link href="/owner-setup" className="underline text-[#F38C2B] font-semibold">
                    Private One-Time Owner Setup
                  </Link>
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-[#E7D7BA] pt-1">
                <Link href="/" className="inline-flex items-center gap-1 hover:text-[#F38C2B]">
                  <ArrowLeft className="h-3 w-3" /> Participant Login
                </Link>
                <Link href="/admin/login" className="hover:text-[#F38C2B]">
                  Admin Login
                </Link>
              </div>
            </form>
          )}

          {/* SAFE PASSWORD RECOVERY INSIDE CIRCLE */}
          {showRecovery && (
            <form onSubmit={handlePasswordRecovery} className="w-full max-w-[310px] space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <KeyRound className="h-4 w-4 text-[#F38C2B]" />
                  Safe Password Recovery
                </span>
                <button
                  type="button"
                  onClick={() => setShowRecovery(false)}
                  className="text-xs text-[#E7D7BA] hover:text-[#F38C2B]"
                >
                  Back
                </button>
              </div>
              <p className="text-[11px] text-[#E7D7BA] text-center">
                Log a verified password reset request with AI NOVATIVE administrators.
              </p>
              <input
                type="email"
                required
                value={recoverEmail}
                onChange={(e) => setRecoverEmail(e.target.value)}
                placeholder="Registered email address"
                className="w-full rounded-xl border border-[#E7D7BA]/35 bg-[#121B36] px-3.5 py-2 text-xs text-white placeholder:text-[#E7D7BA]/55 focus:border-[#F38C2B] focus:outline-none"
              />
              <button
                type="submit"
                disabled={recoverLoading}
                className="w-full rounded-full bg-[#F38C2B] py-2 text-xs font-black text-[#1B274A] hover:bg-[#DF7B1C]"
              >
                {recoverLoading ? "Sending..." : "Submit Recovery Request"}
              </button>
            </form>
          )}
        </div>

        {/* MOBILE / TABLET 4 SURROUNDING ROUND CIRCLES (Zero Overlap Responsive Grid) */}
        {isMainParticipantScreen && (
          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5 lg:hidden">
            {FOUR_ORBIT_ROUNDS.map((item) => (
              <OrbitRoundBadge
                key={item.number}
                item={item}
                selected={focusedRound === item.number}
                onSelect={() => setFocusedRound(item.number)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Subtle Bottom-Left Admin Login Pill matching Reference 2 */}
      {isMainParticipantScreen && (
        <Link
          href="/admin/login"
          className="relative z-40 mt-7 lg:mt-0 lg:fixed lg:bottom-5 lg:left-5 lg:z-50 inline-flex items-center gap-2 rounded-full border border-[#F38C2B]/70 bg-[#1B274A] px-4 py-2 text-xs font-bold text-[#E7D7BA] shadow-lg transition hover:border-[#F38C2B] hover:bg-[#121B36]"
        >
          <UserCog className="h-4 w-4 text-[#F38C2B]" />
          <span>Admin Login</span>
        </Link>
      )}
    </div>
  );
}
