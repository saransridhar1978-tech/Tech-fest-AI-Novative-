"use client";

import {
  BrainCircuit,
  Clapperboard,
  Crown,
  KeyRound,
  Lock,
  Sparkles,
} from "lucide-react";
import type { SecurityKeySlug, TeamSecurityKeyPublic } from "@/lib/types";

interface KeyStyleMeta {
  gradient: string;
  border: string;
  glow: string;
  accentText: string;
  ringColor: string;
  bladePath: string;
  emblem: "prism" | "turbine" | "neural" | "cipher" | "crown";
  tagline: string;
}

export const KEY_VISUAL_STYLES: Record<SecurityKeySlug, KeyStyleMeta> = {
  creativity_key: {
    gradient: "from-fuchsia-500 via-pink-500 to-amber-400",
    border: "border-fuchsia-400/55",
    glow: "shadow-[0_0_28px_rgba(232,121,249,0.35)]",
    accentText: "text-fuchsia-300",
    ringColor: "#e879f9",
    bladePath: "M12 2 L20 10 L16 14 L22 20 L12 28 L2 20 L8 14 L4 10 Z",
    emblem: "prism",
    tagline: "Prism Flame Matrix • Ch.1",
  },
  vision_key: {
    gradient: "from-cyan-400 via-sky-500 to-indigo-500",
    border: "border-cyan-400/55",
    glow: "shadow-[0_0_28px_rgba(34,211,238,0.35)]",
    accentText: "text-cyan-300",
    ringColor: "#22d3ee",
    bladePath: "M12 2 A10 10 0 1 1 11.9 2 Z",
    emblem: "turbine",
    tagline: "Holo-Cinema Turbine • Ch.2",
  },
  intelligence_key: {
    gradient: "from-violet-500 via-purple-500 to-indigo-400",
    border: "border-violet-400/55",
    glow: "shadow-[0_0_28px_rgba(167,139,250,0.38)]",
    accentText: "text-violet-300",
    ringColor: "#a78bfa",
    bladePath: "M12 2 L22 8 L22 20 L12 26 L2 20 L2 8 Z",
    emblem: "neural",
    tagline: "Synapse Logic Core • Ch.3",
  },
  cipher_key: {
    gradient: "from-emerald-400 via-teal-400 to-cyan-500",
    border: "border-emerald-400/60",
    glow: "shadow-[0_0_30px_rgba(52,211,153,0.4)]",
    accentText: "text-emerald-300",
    ringColor: "#34d399",
    bladePath: "M12 2 L21 7 L18 16 L21 23 L12 28 L3 23 L6 16 L3 7 Z",
    emblem: "cipher",
    tagline: "Blacksite Quantum Ring • Ch.4",
  },
  mastermind_key: {
    gradient: "from-amber-400 via-yellow-300 to-rose-500",
    border: "border-amber-300/65",
    glow: "shadow-[0_0_32px_rgba(251,191,36,0.42)]",
    accentText: "text-amber-300",
    ringColor: "#fbbf24",
    bladePath: "M12 1 L17 9 L23 12 L17 17 L12 28 L7 17 L1 12 L7 9 Z",
    emblem: "crown",
    tagline: "Apex Sovereign Key • Ch.5",
  },
};

function KeyGlyph({ slug }: { slug: SecurityKeySlug }) {
  switch (slug) {
    case "creativity_key":
      return <Sparkles className="h-5 w-5 text-white drop-shadow" />;
    case "vision_key":
      return <Clapperboard className="h-5 w-5 text-white drop-shadow" />;
    case "intelligence_key":
      return <BrainCircuit className="h-5 w-5 text-white drop-shadow" />;
    case "cipher_key":
      return <KeyRound className="h-5 w-5 text-white drop-shadow" />;
    case "mastermind_key":
      return <Crown className="h-5 w-5 text-white drop-shadow" />;
  }
}

export function SecurityKey3D({
  securityKey,
  compact = false,
  selected = false,
  slotNumber,
  onClick,
}: {
  securityKey: TeamSecurityKeyPublic;
  compact?: boolean;
  selected?: boolean;
  slotNumber?: number | null;
  onClick?: () => void;
}) {
  const style = KEY_VISUAL_STYLES[securityKey.key_slug];
  const earned = securityKey.earned;

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={`group relative overflow-hidden rounded-2xl border text-left transition-all duration-300 ${
        compact ? "p-3" : "p-4"
      } ${
        earned
          ? `${style.border} ${style.glow} bg-slate-950/85 hover:-translate-y-1 hover:scale-[1.01]`
          : "border-slate-800/80 bg-slate-950/55 opacity-75"
      } ${
        selected
          ? "ring-2 ring-cyan-300 ring-offset-2 ring-offset-slate-950"
          : ""
      }`}
    >
      {/* Animated holographic sweep */}
      {earned && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br ${style.gradient} opacity-20 blur-2xl transition-opacity group-hover:opacity-40`}
        />
      )}

      {typeof slotNumber === "number" && (
        <span className="absolute right-2.5 top-2.5 rounded-full border border-cyan-400/50 bg-cyan-500/20 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-cyan-200">
          SLOT {slotNumber}
        </span>
      )}

      <div className="flex items-center gap-3.5">
        {/* 3D Key Core Medallion + Key Shaft SVG */}
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-2xl border ${
            compact ? "h-12 w-12" : "h-16 w-16"
          } ${
            earned
              ? `border-white/25 bg-gradient-to-br ${style.gradient}`
              : "border-slate-800 bg-slate-900"
          }`}
          style={{
            transformStyle: "preserve-3d",
            animation: earned ? "floatOrb 5s ease-in-out infinite" : undefined,
          }}
        >
          {earned ? (
            <svg
              viewBox="0 0 64 64"
              className="absolute inset-0 h-full w-full opacity-25"
              aria-hidden="true"
            >
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <path
                d={style.bladePath}
                transform="translate(20, 17)"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </svg>
          ) : null}

          <div className="relative z-10 flex flex-col items-center justify-center">
            {earned ? (
              <KeyGlyph slug={securityKey.key_slug} />
            ) : (
              <Lock className="h-5 w-5 text-slate-500" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Round {securityKey.round_number}
            </span>
            {earned ? (
              <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                Earned
              </span>
            ) : (
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                Locked
              </span>
            )}
          </div>

          <p
            className={`truncate font-orbitron text-xs sm:text-sm font-black tracking-wide mt-0.5 ${
              earned ? style.accentText : "text-slate-400"
            }`}
          >
            {securityKey.key_name}
          </p>

          <p className="truncate text-[11px] text-slate-400 mt-0.5">
            {style.tagline}
          </p>

          {earned && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {securityKey.key_token && (
                <span className="rounded-md border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-300">
                  {securityKey.key_token}
                </span>
              )}
              {securityKey.revealed_symbol ? (
                <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-orbitron text-xs font-black text-amber-200 animate-pulse">
                  DECODED: {securityKey.revealed_symbol}
                </span>
              ) : (
                <span className="rounded-md border border-purple-500/30 bg-purple-950/40 px-1.5 py-0.5 font-mono-tech text-[10px] text-purple-300">
                  CIPHER: [SEALED UNTIL FINALE]
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Wrapper>
  );
}
