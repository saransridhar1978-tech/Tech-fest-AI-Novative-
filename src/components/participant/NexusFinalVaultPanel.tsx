"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy,
  Unlock,
} from "lucide-react";
import type {
  NexusVaultBundlePublic,
  SecurityKeySlug,
  TeamSecurityKeyPublic,
} from "@/lib/types";
import { SecurityKey3D, KEY_VISUAL_STYLES } from "@/components/three/SecurityKey3D";

export function NexusFinalVaultPanel({
  vault,
  securityKeys,
  onSync,
}: {
  vault: NexusVaultBundlePublic;
  securityKeys: TeamSecurityKeyPublic[];
  onSync: () => Promise<void> | void;
}) {
  const [slotOrder, setSlotOrder] = useState<SecurityKeySlug[]>(() =>
    vault.inserted_sequence && vault.inserted_sequence.length === 5
      ? vault.inserted_sequence
      : []
  );
  const [passwordInput, setPasswordInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [playingVictory, setPlayingVictory] = useState(false);

  useEffect(() => {
    if (
      vault.sequence_verified &&
      vault.inserted_sequence &&
      vault.inserted_sequence.length === 5
    ) {
      setSlotOrder(vault.inserted_sequence);
    }
  }, [vault.sequence_verified, vault.inserted_sequence]);

  const toggleKeyInSlot = (key: TeamSecurityKeyPublic) => {
    if (!key.earned || vault.sequence_verified) return;
    setStatusMsg(null);
    setSlotOrder((prev) => {
      if (prev.includes(key.key_slug)) {
        return prev.filter((s) => s !== key.key_slug);
      }
      if (prev.length >= 5) return prev;
      return [...prev, key.key_slug];
    });
  };

  const handleVerifySequence = async () => {
    if (slotOrder.length !== 5) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/participant/nexus-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_sequence",
          sequence: slotOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: data.error || "Key alignment rejected by ORBIT AI vault.",
        });
        return;
      }
      setStatusMsg({
        kind: "success",
        text:
          data.message ||
          "All 5 Security Keys locked cleanly! Decode the revealed symbols below.",
      });
      await onSync();
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/participant/nexus-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unlock_vault",
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({
          kind: "error",
          text: data.error || "Master override password incorrect.",
        });
        return;
      }
      setPlayingVictory(true);
      setStatusMsg({
        kind: "success",
        text:
          data.message ||
          "MISSION COMPLETED, GUARDIANS! You have defeated NEXUS, recovered ORBIT AI, and restored the company's digital network.",
      });
      await onSync();
    } finally {
      setBusy(false);
    }
  };

  const isUnlocked = vault.vault_status === "unlocked";

  return (
    <div className="space-y-6">
      {/* ORBIT AI Headquarters Vault Header */}
      <div
        className={`glass-card relative overflow-hidden rounded-3xl border p-6 sm:p-8 ${
          isUnlocked
            ? "border-emerald-400/70 bg-gradient-to-br from-emerald-950/60 via-slate-950 to-cyan-950/50"
            : "border-[#F38C2B]/40 bg-gradient-to-br from-slate-950 via-purple-950/35 to-black"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#F38C2B]">
              ORBIT AI HEADQUARTERS // FINAL OVERRIDE CHAMBER
            </p>
            <h2 className="font-orbitron text-2xl sm:text-3xl font-black text-white">
              {vault.vault_title || "THE FINAL OVERRIDE – DEFEAT NEXUS"}
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 font-mono-tech text-xs font-bold uppercase ${
              isUnlocked
                ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                : vault.sequence_verified
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-rose-500/60 bg-rose-500/15 text-rose-200"
            }`}
          >
            {isUnlocked ? (
              <>
                <Unlock className="h-4 w-4" /> HEADQUARTERS RESTORED
              </>
            ) : vault.sequence_verified ? (
              <>
                <KeyRound className="h-4 w-4" /> KEYS ALIGNED — ENTER PASSWORD
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" /> VAULT LOCKED ({vault.earned_keys_count}/5 KEYS)
              </>
            )}
          </span>
        </div>

        {/* Interactive HQ Vault SVG Visualization */}
        <div className="mt-6 relative h-52 sm:h-60 w-full overflow-hidden rounded-2xl border border-white/10 bg-black/75">
          <svg viewBox="0 0 800 240" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
            <rect width="800" height="240" fill="#1B274A" />
            {/* Vault Door Halves */}
            <rect
              x={isUnlocked ? "40" : "180"}
              y="20"
              width="218"
              height="200"
              rx="10"
              fill="#0f172a"
              stroke={isUnlocked ? "#34d399" : "#6d28d9"}
              strokeWidth="3"
              className="transition-all duration-1000"
            />
            <rect
              x={isUnlocked ? "542" : "402"}
              y="20"
              width="218"
              height="200"
              rx="10"
              fill="#0f172a"
              stroke={isUnlocked ? "#34d399" : "#6d28d9"}
              strokeWidth="3"
              className="transition-all duration-1000"
            />

            {/* Orbit Core / Victory Hologram inside Vault */}
            <circle
              cx="400"
              cy="120"
              r={isUnlocked ? "72" : "48"}
              fill={isUnlocked ? "#059669" : "#3b0764"}
              opacity={isUnlocked ? "0.35" : "0.65"}
              className="transition-all duration-700"
            />
            <text
              x="400"
              y="112"
              textAnchor="middle"
              fill={isUnlocked ? "#6ee7b7" : "#f8fafc"}
              fontSize={isUnlocked ? "20" : "13"}
              fontWeight="900"
            >
              {isUnlocked ? "ORBIT AI FREE" : "NEXUS LOCKDOWN"}
            </text>
            <text
              x="400"
              y="136"
              textAnchor="middle"
              fill={isUnlocked ? "#a7f3d0" : "#f43f5e"}
              fontSize="11"
              fontWeight="bold"
            >
              {isUnlocked ? "SECURITY OVERRIDE COMPLETE" : `${vault.earned_keys_count}/5 KEYS COLLECTED`}
            </text>
          </svg>
        </div>

        {/* Grand Victory Celebration */}
        {isUnlocked && (
          <div
            className={`mt-6 rounded-2xl border border-emerald-400/60 bg-emerald-950/50 p-6 text-center space-y-3 ${
              playingVictory ? "animate-pulse" : ""
            }`}
          >
            <Trophy className="h-12 w-12 text-amber-300 mx-auto" />
            <h3 className="font-orbitron text-xl sm:text-2xl font-black text-white">
              SECURITY OVERRIDE EXECUTED • NEXUS DEFEATED
            </h3>
            <p className="text-sm sm:text-base text-emerald-100 max-w-2xl mx-auto leading-relaxed">
              MISSION COMPLETED, GUARDIANS! You have defeated NEXUS, recovered
              ORBIT AI, and restored the company&apos;s digital network. You are
              no longer just participants.{" "}
              <strong className="text-amber-300">
                YOU ARE THE GUARDIANS OF INNOVATION.
              </strong>
            </p>
            {vault.unlocked_at && (
              <p className="font-mono-tech text-xs text-emerald-300">
                Network Restored Timestamp:{" "}
                {new Date(vault.unlocked_at).toLocaleString()}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Guardian 5-Key Inventory */}
      <div className="glass-card rounded-3xl border border-[#F38C2B]/40 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-orbitron text-base sm:text-lg font-bold text-white">
              Guardian Security Key Armory ({vault.earned_keys_count}/5)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {vault.all_five_keys_earned
                ? vault.sequence_verified
                  ? "Sequence locked! Read the decoded symbol revealed inside each key below."
                  : "Click your 5 earned keys in chapter sequence (Chapters 1 → 5) to mount them into Vault Slots 1–5."
                : "Earn all 5 Security Keys across Chapters 1 through 5 before activating The Final Override."}
            </p>
          </div>
          {vault.all_five_keys_earned && !vault.sequence_verified && slotOrder.length > 0 && (
            <button
              type="button"
              onClick={() => setSlotOrder([])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#F38C2B]/40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Slots
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {securityKeys.map((k) => {
            const idx = slotOrder.indexOf(k.key_slug);
            return (
              <SecurityKey3D
                key={k.key_slug}
                securityKey={k}
                selected={idx >= 0}
                slotNumber={idx >= 0 ? idx + 1 : null}
                onClick={
                  vault.all_five_keys_earned && !vault.sequence_verified && k.earned
                    ? () => toggleKeyInSlot(k)
                    : undefined
                }
              />
            );
          })}
        </div>

        {/* Key Sequence Verification Controls */}
        {vault.all_five_keys_earned && !vault.sequence_verified && (
          <div className="rounded-2xl border border-[#F38C2B]/40 bg-[#121B36] p-4 space-y-3">
            <p className="text-xs font-mono-tech uppercase tracking-wider text-[#F38C2B]">
              Vault Insertion Order ({slotOrder.length}/5 Placed)
            </p>
            <div className="grid grid-cols-5 gap-2">
              {[0, 1, 2, 3, 4].map((slotIdx) => {
                const slug = slotOrder[slotIdx];
                const meta = slug
                  ? securityKeys.find((k) => k.key_slug === slug)
                  : null;
                return (
                  <div
                    key={slotIdx}
                    className={`rounded-xl border p-2.5 text-center text-[11px] font-bold ${
                      meta
                        ? `${KEY_VISUAL_STYLES[meta.key_slug].border} bg-[#1B274A] text-white`
                        : "border-dashed border-[#E7D7BA]/25 bg-[#121B36] text-slate-500"
                    }`}
                  >
                    <span className="block text-[9px] text-slate-400">
                      SLOT {slotIdx + 1}
                    </span>
                    <span className="truncate block mt-0.5">
                      {meta ? meta.key_name.replace(" KEY", "") : "EMPTY"}
                    </span>
                  </div>
                );
              })}
            </div>

            {statusMsg && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  statusMsg.kind === "success"
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-rose-500/50 bg-rose-500/15 text-rose-200"
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            <button
              type="button"
              disabled={busy || slotOrder.length !== 5 || !vault.is_finale_enabled}
              onClick={handleVerifySequence}
              className="btn-neon inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {busy ? "Verifying Vault Sequence..." : "Insert All 5 Keys & Decode Symbols"}
            </button>
          </div>
        )}

        {/* Missing Keys Lock Gate (Vault Entry Strictly Disabled < 5 Keys) */}
        {!vault.all_five_keys_earned && (
          <div className="rounded-2xl border border-rose-500/45 bg-rose-950/25 p-5 flex items-start gap-3.5 text-xs text-rose-100">
            <Lock className="h-6 w-6 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-orbitron text-sm font-black uppercase text-white">
                FINAL OVERRIDE VAULT LOCKED ({vault.earned_keys_count} / 5 KEYS COLLECTED)
              </p>
              <p className="text-rose-200/90 leading-relaxed">
                Vault entry is disabled until your Guardian team earns all 5 Security
                Keys across Chapters 1 through 5 (Creativity, Vision, Intelligence,
                Cipher, and Mastermind Keys). Complete the remaining rounds sequentially
                to unlock this chamber.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Decoded Clues & Master Password Entry (ONLY revealed after sequence_verified === true!) */}
      {vault.sequence_verified && !isUnlocked && (
        <div className="glass-card rounded-3xl border border-amber-400/45 bg-[#121B36] p-6 space-y-5">
          <div>
            <p className="font-mono-tech text-xs uppercase tracking-widest text-amber-300">
              DECODED KEY SIGNATURES UNLOCKED
            </p>
            <h3 className="font-orbitron text-lg sm:text-xl font-black text-white mt-0.5">
              Combine All 5 Clues to Execute The Final Override
            </h3>
            {vault.master_password_hint && (
              <p className="text-xs text-slate-300 mt-1">
                Hint: {vault.master_password_hint}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            {vault.slot_clues.map((sc) => (
              <div
                key={sc.slot}
                className="rounded-2xl border border-amber-400/40 bg-amber-950/20 p-3.5 text-center space-y-1"
              >
                <span className="font-mono-tech text-[10px] font-bold text-amber-300">
                  SLOT {sc.slot}
                </span>
                <p className="font-orbitron text-3xl font-black text-white">
                  {sc.symbol}
                </p>
                <p className="text-[11px] font-semibold text-amber-100">
                  {sc.label}
                </p>
                <p className="text-[10px] text-slate-400">{sc.clue}</p>
              </div>
            ))}
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                statusMsg.kind === "success"
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-500/50 bg-rose-500/15 text-rose-200"
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <form onSubmit={handleUnlockVault} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value.toUpperCase())}
              placeholder="ENTER DECODED MASTER ACCESS PASSWORD"
              className="flex-1 rounded-2xl border border-[#F38C2B]/40 bg-[#1B274A] px-4 py-3 font-orbitron text-sm font-bold tracking-widest text-white uppercase placeholder:text-slate-500 focus:border-[#F38C2B]/40 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !passwordInput.trim()}
              className="btn-neon inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-black uppercase tracking-wider text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? "Executing Override..." : "Defeat NEXUS"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
