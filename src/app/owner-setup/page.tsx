"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Eye,
  EyeOff,
} from "lucide-react";
import { AiArenaBackground } from "@/components/AiArenaBackground";
import { ArenaLogo } from "@/components/ArenaLogo";

interface SetupStatus {
  owner_exists: boolean;
  setup_available: boolean;
  requires_setup_token: boolean;
  recovery_note?: string;
}

export default function OneTimeOwnerSetupPage() {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/owner-setup", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setStatus(j))
      .catch(() =>
        setStatus({
          owner_exists: true,
          setup_available: false,
          requires_setup_token: true,
        })
      )
      .finally(() => setLoading(false));
  }, []);

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }
    if (
      password.length < 10 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      setError(
        "Password must be at least 10 characters with uppercase, lowercase, and a number."
      );
      return;
    }
    setStep("confirm");
  };

  const handleConfirmRegister = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/owner-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          confirm_password: confirmPassword,
          setup_token: setupToken,
          confirmed: true,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Owner registration failed.");
        setStep("form");
        if (res.status === 409) {
          setStatus({
            owner_exists: true,
            setup_available: false,
            requires_setup_token: true,
          });
        }
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setSetupToken("");
      setStep("done");
      setStatus({
        owner_exists: true,
        setup_available: false,
        requires_setup_token: true,
      });
    } catch {
      setError("Network error completing owner setup.");
      setStep("form");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center px-4 py-10">
      <AiArenaBackground />
      <div className="w-full max-w-lg rounded-3xl border-2 border-[#F38C2B]/45 bg-[#1B274A] p-6 sm:p-8 shadow-2xl shadow-[#1B274A]/45 text-[#F5ECE0] space-y-5">
        <div className="flex flex-col items-center text-center gap-2">
          <ArenaLogo size="md" />
          <h1 className="text-xl font-black text-white mt-2">
            One-Time Owner / Super Admin Setup
          </h1>
        </div>

        {loading && (
          <p className="text-center text-sm text-[#E7D7BA]">
            Checking owner registration status...
          </p>
        )}

        {!loading && step === "done" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/60 p-4 text-sm text-emerald-100 flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300 mt-0.5" />
              <div>
                <p className="font-bold">Owner Account Registered</p>
                <p className="text-xs mt-1 text-emerald-200/90">
                  One-time setup is now permanently locked and hidden from normal navigation. Sign in using the Super Admin Login portal.
                </p>
              </div>
            </div>
            <Link
              href="/super-admin/login"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2.5 text-sm font-black text-[#1B274A] hover:bg-[#DF7B1C] transition"
            >
              Proceed to Owner / Super Admin Login
            </Link>
          </div>
        )}

        {!loading && step !== "done" && status?.owner_exists && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#F38C2B]/60 bg-[#121B36] p-4 text-sm flex items-start gap-2.5">
              <Lock className="h-5 w-5 shrink-0 text-[#F38C2B] mt-0.5" />
              <div>
                <p className="font-bold text-white">Setup Permanently Locked</p>
                <p className="text-xs mt-1 text-[#E7D7BA]">
                  An Owner / Super Admin account is already registered. Additional owner registration is disabled and no owner credentials are shown here.
                </p>
              </div>
            </div>
            <Link
              href="/super-admin/login"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F38C2B] py-2.5 text-sm font-black text-[#1B274A] hover:bg-[#DF7B1C] transition"
            >
              Go to Super Admin Login
            </Link>
          </div>
        )}

        {!loading &&
          step !== "done" &&
          status &&
          !status.owner_exists &&
          !status.setup_available && (
            <div className="rounded-2xl border border-amber-400/50 bg-[#121B36] p-4 text-sm flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#F38C2B] mt-0.5" />
              <div>
                <p className="font-bold text-white">Private Setup Gate Inactive</p>
                <p className="text-xs mt-1 text-[#E7D7BA]">
                  Owner setup is restricted from public visitors. Configure{" "}
                  <code className="text-[#F38C2B]">OWNER_SETUP_TOKEN</code> (min 16 characters) in server environment variables during private initialization.
                </p>
              </div>
            </div>
          )}

        {!loading && status?.setup_available && step === "form" && (
          <form onSubmit={handleReview} className="space-y-3.5">
            {error && (
              <div className="rounded-xl border border-rose-400/50 bg-rose-950/70 px-3 py-2 text-xs text-rose-100">
                {error}
              </div>
            )}

            <div className="rounded-2xl border border-[#F38C2B]/40 bg-[#121B36] p-3 text-xs text-[#E7D7BA] leading-relaxed">
              <p className="font-bold text-[#F38C2B] mb-1">
                Account Recovery Notice
              </p>
              {status.recovery_note ||
                "Password recovery requests are logged safely without automated reset emails. Store your owner email and password in a password manager before continuing."}
            </div>

            {status.requires_setup_token && (
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
                <input
                  type="password"
                  required
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  placeholder="Private Setup Token"
                  className="w-full rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/50 focus:border-[#F38C2B] focus:outline-none"
                />
              </div>
            )}

            <div className="relative">
              <User className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Owner Full Name"
                className="w-full rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/50 focus:border-[#F38C2B] focus:outline-none"
              />
            </div>

            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Owner Email Address (fixed permanently)"
                className="w-full rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/50 focus:border-[#F38C2B] focus:outline-none"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Strong Password (10+ chars, Aa1)"
                className="w-full rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/50 focus:border-[#F38C2B] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-2.5 text-[#E7D7BA]/70 hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#F38C2B]" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="w-full rounded-xl border border-[#E7D7BA]/30 bg-[#121B36] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#E7D7BA]/50 focus:border-[#F38C2B] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#F38C2B] py-2.5 text-sm font-black uppercase tracking-wider text-[#1B274A] hover:bg-[#DF7B1C] transition"
            >
              Review Owner Details
            </button>
          </form>
        )}

        {!loading && status?.setup_available && step === "confirm" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#F38C2B] bg-[#121B36] p-4 space-y-2 text-xs text-[#E7D7BA]">
              <p className="flex items-center gap-2 text-sm font-bold text-[#F38C2B]">
                <ShieldCheck className="h-4 w-4" /> Final Confirmation
              </p>
              <p>
                <strong className="text-white">Name:</strong> {name}
              </p>
              <p>
                <strong className="text-white">Email (permanent):</strong> {email}
              </p>
              <p className="text-[#E7D7BA]/85 pt-1">
                Once confirmed, this identity cannot be replaced from the admin portal and this setup page locks permanently. Password is never displayed or logged.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep("form")}
                className="flex-1 rounded-full border border-[#E7D7BA]/40 py-2.5 text-xs font-bold text-[#E7D7BA] hover:bg-white/10"
              >
                Edit Details
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmRegister}
                className="flex-1 rounded-full bg-[#F38C2B] py-2.5 text-xs font-black uppercase tracking-wider text-[#1B274A] hover:bg-[#DF7B1C] disabled:opacity-50"
              >
                {submitting ? "Registering..." : "Confirm & Lock Setup"}
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E7D7BA] hover:text-[#F38C2B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to AI NOVATIVE Login
          </Link>
        </div>
      </div>
    </div>
  );
}
