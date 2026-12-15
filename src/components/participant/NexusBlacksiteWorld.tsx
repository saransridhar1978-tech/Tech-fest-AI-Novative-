"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Film,
  KeyRound,
  Lock,
  ShieldAlert,
  Sparkles,
  Terminal,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type {
  NexusBlacksiteLevelPublic,
  NexusBlacksiteStatePublic,
  TeamSecurityKeyPublic,
} from "@/lib/types";
import { SecurityKey3D } from "@/components/three/SecurityKey3D";
import { CHAMBER_KEYS } from "@/components/participant/NexusComicStoryPlayer";

const LazyNexusComicStoryPlayer = dynamic(
  () =>
    import("@/components/participant/NexusComicStoryPlayer").then(
      (m) => m.NexusComicStoryPlayer
    ),
  {
    ssr: false,
    loading: () => (
      <div className="glass-card rounded-3xl border border-purple-500/35 p-10 text-center text-xs font-mono-tech text-cyan-300">
        Loading Comic Cinema Sequence...
      </div>
    ),
  }
);

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function playFxTone(kind: "breach" | "solve" | "wrong" | "cipher", muted: boolean) {
  if (muted || typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "wrong") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.25);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === "solve") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === "cipher") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.12);
      osc.frequency.setValueAtTime(783.99, now + 0.24);
      osc.frequency.setValueAtTime(1046.5, now + 0.36);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.start(now);
      osc.stop(now + 0.62);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.2);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    // Ignore blocked audio contexts
  }
}

function ChamberVisualStage({
  level,
  justSolved,
  justErrored,
}: {
  level: NexusBlacksiteLevelPublic;
  justSolved: boolean;
  justErrored: boolean;
}) {
  const solved = level.completed || justSolved;

  if (level.environment === "abandoned_lab") {
    return (
      <div
        className={`relative h-56 sm:h-64 w-full overflow-hidden rounded-2xl border transition-all duration-700 ${
          solved
            ? "border-emerald-400/60 bg-gradient-to-b from-slate-900 via-cyan-950/60 to-slate-950"
            : justErrored
            ? "border-rose-500/70 bg-gradient-to-b from-rose-950/50 via-slate-950 to-black animate-[pulse_0.4s_ease-in-out_2]"
            : "border-purple-500/40 bg-gradient-to-b from-slate-950 via-purple-950/35 to-black"
        }`}
      >
        <svg viewBox="0 0 800 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="labGlow" cx="50%" cy="20%" r="70%">
              <stop offset="0%" stopColor={solved ? "#22d3ee" : "#a855f7"} stopOpacity={solved ? "0.45" : "0.2"} />
              <stop offset="100%" stopColor="#020617" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="800" height="260" fill="url(#labGlow)" />
          {/* Ceiling lab floodlights */}
          {[180, 400, 620].map((x) => (
            <g key={x}>
              <rect x={x - 36} y="8" width="72" height="10" rx="4" fill={solved ? "#67e8f9" : "#334155"} />
              {solved && (
                <polygon points={`${x - 32},18 ${x + 32},18 ${x + 95},235 ${x - 95},235`} fill="#22d3ee" opacity="0.1" />
              )}
            </g>
          ))}
          {/* Abandoned monitors & cryo pods */}
          <rect x="48" y="96" width="120" height="82" rx="8" fill="#0f172a" stroke={solved ? "#22d3ee" : "#475569"} strokeWidth="2" />
          <path d="M62 135 L86 120 L108 148 L132 115 L154 130" fill="none" stroke={solved ? "#34d399" : "#f43f5e"} strokeWidth="2.5" strokeDasharray={solved ? "0" : "5 4"} />
          <rect x="195" y="75" width="70" height="145" rx="35" fill="#0f172a" stroke={solved ? "#38bdf8" : "#6d28d9"} strokeWidth="2" />
          <circle cx="230" cy="145" r="18" fill={solved ? "#22d3ee" : "#7c3aed"} opacity="0.35" />

          {/* Secret Compartment */}
          <rect x="330" y="102" width="140" height="90" rx="10" fill="#090d16" stroke={solved ? "#34d399" : "#a855f7"} strokeWidth="2.5" />
          {solved ? (
            <g>
              <circle cx="400" cy="147" r="28" fill="#10b981" opacity="0.22" />
              <text x="400" y="156" textAnchor="middle" fill="#6ee7b7" fontSize="28" fontWeight="bold">
                ⟨Δ⟩
              </text>
            </g>
          ) : (
            <text x="400" y="152" textAnchor="middle" fill="#94a3b8" fontSize="13" fontWeight="bold">
              COMPARTMENT SEALED
            </text>
          )}

          {/* Exit Security Door */}
          <rect x="570" y="62" width="150" height="175" rx="8" fill="#020617" stroke={solved ? "#34d399" : "#e11d48"} strokeWidth="3" />
          <rect
            x="575"
            y="67"
            width={solved ? "18" : "68"}
            height="165"
            fill="#1e293b"
            className="transition-all duration-700"
          />
          <rect
            x={solved ? "700" : "647"}
            y="67"
            width={solved ? "15" : "68"}
            height="165"
            fill="#1e293b"
            className="transition-all duration-700"
          />
          <text x="645" y="152" textAnchor="middle" fill={solved ? "#34d399" : "#fb7185"} fontSize="12" fontWeight="bold">
            {solved ? "EXIT OPEN" : "LOCKED"}
          </text>
          <rect x="0" y="232" width="800" height="28" fill="#0f172a" />
        </svg>
        <div className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-[11px] font-mono-tech text-cyan-200 backdrop-blur">
          CHAMBER 01 // {solved ? "LIGHTS RESTORED • SYMBOL ⟨Δ⟩ UNLOCKED" : "SYSTEM POWER OFFLINE • SOLVE TO OPEN DOOR"}
        </div>
      </div>
    );
  }

  if (level.environment === "encrypted_corridor") {
    return (
      <div
        className={`relative h-56 sm:h-64 w-full overflow-hidden rounded-2xl border transition-all duration-700 ${
          solved
            ? "border-cyan-400/70 bg-gradient-to-r from-cyan-950/60 via-slate-950 to-emerald-950/50"
            : justErrored
            ? "border-rose-500/70 bg-rose-950/40"
            : "border-cyan-500/40 bg-slate-950"
        }`}
      >
        <svg viewBox="0 0 800 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          {/* Corridor perspective walls */}
          <polygon points="0,0 240,55 240,205 0,260" fill="#091326" stroke="#1e293b" />
          <polygon points="800,0 560,55 560,205 800,260" fill="#091326" stroke="#1e293b" />
          <text x="36" y="75" fill="#22d3ee" opacity="0.45" fontSize="14" fontFamily="monospace">01001000</text>
          <text x="36" y="115" fill="#a855f7" opacity="0.45" fontSize="14" fontFamily="monospace">01000101</text>
          <text x="645" y="75" fill="#22d3ee" opacity="0.45" fontSize="14" fontFamily="monospace">01010010</text>
          <text x="645" y="115" fill="#a855f7" opacity="0.45" fontSize="14" fontFamily="monospace">01001111</text>

          {/* Center Binary Transformation Gate */}
          <rect x="260" y="42" width="280" height="175" rx="14" fill="#030712" stroke={solved ? "#34d399" : "#22d3ee"} strokeWidth="3" />
          {!solved ? (
            <g>
              <text x="400" y="96" textAnchor="middle" fill="#67e8f9" fontSize="18" fontFamily="monospace" fontWeight="bold">
                01001000 01000101
              </text>
              <text x="400" y="126" textAnchor="middle" fill="#c084fc" fontSize="18" fontFamily="monospace" fontWeight="bold">
                01010010 01001111
              </text>
              {[148, 168, 188].map((y) => (
                <line key={y} x1="280" y1={y} x2="520" y2={y} stroke="#f43f5e" strokeWidth="2.5" strokeDasharray="8 6" />
              ))}
            </g>
          ) : (
            <g>
              <text x="400" y="128" textAnchor="middle" fill="#34d399" fontSize="48" fontWeight="900" letterSpacing="8">
                HERO
              </text>
              <text x="400" y="168" textAnchor="middle" fill="#a7f3d0" fontSize="13" fontWeight="bold">
                BIOMETRIC CIPHER CLEARED • GATE OPEN
              </text>
            </g>
          )}
        </svg>
        <div className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-[11px] font-mono-tech text-cyan-200 backdrop-blur">
          CHAMBER 02 // {solved ? "BINARY TRANSFORMED → HERO • DOOR UNLOCKED" : "ASCII CIPHER STREAM ACTIVE"}
        </div>
      </div>
    );
  }

  if (level.environment === "algorithm_trap") {
    return (
      <div
        className={`relative h-56 sm:h-64 w-full overflow-hidden rounded-2xl border transition-all duration-700 ${
          solved
            ? "border-emerald-400/70 bg-gradient-to-b from-slate-900 via-indigo-950/60 to-slate-950"
            : justErrored
            ? "border-rose-500/70 bg-rose-950/40"
            : "border-purple-500/45 bg-slate-950"
        }`}
      >
        <svg viewBox="0 0 800 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="800" height="260" fill="#050814" />
          {/* Rotating Logical Gears */}
          <circle
            cx="210"
            cy="128"
            r="72"
            fill="none"
            stroke={solved ? "#34d399" : "#fbbf24"}
            strokeWidth="8"
            strokeDasharray="16 10"
            opacity="0.7"
          />
          <circle
            cx="330"
            cy="158"
            r="52"
            fill="none"
            stroke={solved ? "#22d3ee" : "#a855f7"}
            strokeWidth="6"
            strokeDasharray="12 8"
            opacity="0.75"
          />
          {!solved &&
            [450, 515, 580].map((x) => (
              <line key={x} x1={x} y1="20" x2={x} y2="230" stroke="#fb7185" strokeWidth="2.5" strokeDasharray="6 4" opacity="0.75" />
            ))}
          {/* Number Pattern Puzzle Door */}
          <rect x="440" y="42" width="280" height="175" rx="14" fill="#091124" stroke={solved ? "#34d399" : "#fbbf24"} strokeWidth="3" />
          <text x="580" y="96" textAnchor="middle" fill={solved ? "#6ee7b7" : "#fde68a"} fontSize="22" fontWeight="900">
            {solved ? "2, 6, 12, 20, 30, 42" : "2, 6, 12, 20, 30, ?"}
          </text>
          <text x="580" y="142" textAnchor="middle" fill={solved ? "#34d399" : "#cbd5e1"} fontSize="13" fontWeight="bold">
            {solved ? "LOGIC TRAP SHUT DOWN • SURVIVAL KEY READY" : "INTELLIGENCE CHAMBER LOGIC LOCK"}
          </text>
          <rect x="0" y="232" width="800" height="28" fill="#0f172a" />
        </svg>
        <div className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-[11px] font-mono-tech text-cyan-200 backdrop-blur">
          CHAMBER 03 // {solved ? "GEARS LOCKED AT 42 • LOGIC GATE OPEN" : "INTELLIGENCE CHAMBER • ROTATING GEARS ACTIVE"}
        </div>
      </div>
    );
  }

  if (level.environment === "ai_detective_room") {
    return (
      <div
        className={`relative h-56 sm:h-64 w-full overflow-hidden rounded-2xl border transition-all duration-700 ${
          solved
            ? "border-emerald-400/70 bg-gradient-to-b from-slate-900 via-emerald-950/35 to-slate-950"
            : justErrored
            ? "border-rose-500/70 bg-rose-950/40"
            : "border-indigo-500/45 bg-slate-950"
        }`}
      >
        <svg viewBox="0 0 800 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          {[
            { id: "A", x: 140, culprit: true },
            { id: "B", x: 400, culprit: false },
            { id: "C", x: 660, culprit: false },
          ].map((u) => {
            const flagged = solved && u.culprit;
            return (
              <g key={u.id}>
                <rect
                  x={u.x - 95}
                  y="38"
                  width="190"
                  height="165"
                  rx="14"
                  fill="#0b1120"
                  stroke={flagged ? "#fb7185" : solved ? "#34d399" : "#6366f1"}
                  strokeWidth={flagged ? "3.5" : "2"}
                />
                <circle
                  cx={u.x}
                  cy="95"
                  r="26"
                  fill={flagged ? "#e11d48" : "#6366f1"}
                  opacity="0.28"
                />
                <text x={u.x} y="102" textAnchor="middle" fill="#f8fafc" fontSize="22" fontWeight="900">
                  {u.id}
                </text>
                <text x={u.x} y="150" textAnchor="middle" fill="#cbd5e1" fontSize="13" fontWeight="bold">
                  Assistant {u.id}
                </text>
                <text
                  x={u.x}
                  y="176"
                  textAnchor="middle"
                  fill={flagged ? "#fda4af" : solved ? "#6ee7b7" : "#94a3b8"}
                  fontSize="11"
                  fontWeight="bold"
                >
                  {flagged ? "CULPRIT ISOLATED!" : solved ? "CLEARED" : "UNDER REVIEW"}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-[11px] font-mono-tech text-cyan-200 backdrop-blur">
          CHAMBER 04 // {solved ? "ASSISTANT A ISOLATED • SECRET PASSAGE OPENED" : "FORENSICS INTERROGATION MATRIX"}
        </div>
      </div>
    );
  }

  // Final Override Chamber (Dual Python + Java Screens & 5-Ring Vault)
  return (
    <div
      className={`relative h-56 sm:h-64 w-full overflow-hidden rounded-2xl border transition-all duration-700 ${
        solved
          ? "border-emerald-400/75 bg-gradient-to-b from-emerald-950/60 via-slate-950 to-black"
          : justErrored
          ? "border-rose-500/70 bg-rose-950/45"
          : "border-amber-400/45 bg-gradient-to-b from-purple-950/50 via-slate-950 to-black"
      }`}
    >
      <svg viewBox="0 0 800 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        {/* Left Python Screen */}
        <rect x="28" y="42" width="195" height="142" rx="10" fill="#030712" stroke="#22d3ee" strokeWidth="2" />
        <text x="44" y="70" fill="#22d3ee" fontSize="12" fontFamily="monospace">PYTHON MODULE</text>
        <text x="44" y="98" fill="#cbd5e1" fontSize="13" fontFamily="monospace">x = 5; y = 3</text>
        <text x="44" y="124" fill="#cbd5e1" fontSize="13" fontFamily="monospace">core = x * y + 2</text>
        <text x="44" y="156" fill={solved ? "#34d399" : "#94a3b8"} fontSize="12" fontFamily="monospace">
          {solved ? "→ core = 17" : "→ computing..."}
        </text>

        {/* Center 5-Ring Vault Door */}
        <circle cx="400" cy="130" r="96" fill="none" stroke={solved ? "#34d399" : "#a855f7"} strokeWidth="4" strokeDasharray="18 8" />
        <circle cx="400" cy="130" r="76" fill="none" stroke={solved ? "#22d3ee" : "#c084fc"} strokeWidth="3" strokeDasharray="12 6" />
        <circle cx="400" cy="130" r="56" fill="none" stroke={solved ? "#6ee7b7" : "#fb7185"} strokeWidth="3" strokeDasharray="8 4" />
        <circle cx="400" cy="130" r="38" fill={solved ? "#064e3b" : "#1e1b4b"} stroke={solved ? "#34d399" : "#fbbf24"} strokeWidth="3" />
        <text x="400" y="127" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900">
          {solved ? "OUTPUT: 27" : "FINAL LOCK"}
        </text>
        <text x="400" y="146" textAnchor="middle" fill={solved ? "#6ee7b7" : "#fcd34d"} fontSize="10" fontWeight="bold">
          {solved ? "CIPHER KEY FREE" : "5-KEY VAULT"}
        </text>

        {/* Right Java Screen */}
        <rect x="576" y="42" width="195" height="142" rx="10" fill="#030712" stroke="#c084fc" strokeWidth="2" />
        <text x="592" y="70" fill="#c084fc" fontSize="12" fontFamily="monospace">JAVA OUTPUT NODE</text>
        <text x="592" y="98" fill="#cbd5e1" fontSize="13" fontFamily="monospace">int bonus = 10;</text>
        <text x="592" y="124" fill="#cbd5e1" fontSize="12" fontFamily="monospace">println(core + bonus);</text>
        <text x="592" y="156" fill={solved ? "#34d399" : "#fbbf24"} fontSize="12" fontFamily="monospace">
          {solved ? "→ 17 + 10 = 27" : "→ awaiting input"}
        </text>
      </svg>
      <div className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-[11px] font-mono-tech text-cyan-200 backdrop-blur">
        CHAMBER 05 // {solved ? "DUAL RUNTIME OVERRIDDEN (27) • MASTER ACCESS + CIPHER KEY UNLOCKED" : "FINAL OVERRIDE CHAMBER • PYTHON + JAVA CORE"}
      </div>
    </div>
  );
}

export function NexusBlacksiteWorld({
  blacksite,
  securityKeys,
  onSync,
}: {
  blacksite: NexusBlacksiteStatePublic;
  securityKeys: TeamSecurityKeyPublic[];
  onSync: () => Promise<void> | void;
}) {
  const [selectedLevelNum, setSelectedLevelNum] = useState<number>(
    Math.min(5, Math.max(1, blacksite.current_level || 1))
  );
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(70);
  const [activeClip, setActiveClip] = useState<{
    mode: "intro" | "transition";
    level: 1 | 2 | 3 | 4 | 5;
  } | null>(null);
  const [seenIntros, setSeenIntros] = useState<Record<number, boolean>>({});
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [justSolved, setJustSolved] = useState(false);
  const [justErrored, setJustErrored] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const timeoutReportedRef = useRef(false);

  const cipherKey = useMemo(
    () => securityKeys.find((k) => k.key_slug === "cipher_key") || null,
    [securityKeys]
  );

  // Restore session intro markers so browser refreshes don't interrupt progress
  useEffect(() => {
    if (typeof window === "undefined" || !blacksite.started_at) return;
    try {
      const raw = sessionStorage.getItem(`nexus_intros_${blacksite.started_at}`);
      if (raw) setSeenIntros(JSON.parse(raw));
    } catch {
      // ignore storage failures
    }
  }, [blacksite.started_at]);

  const markIntroSeen = (lvl: number) => {
    setSeenIntros((prev) => {
      const next = { ...prev, [lvl]: true };
      if (typeof window !== "undefined" && blacksite.started_at) {
        try {
          sessionStorage.setItem(
            `nexus_intros_${blacksite.started_at}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  // Sync displayed level whenever server unlocks the next chamber (paused during transition clip!)
  useEffect(() => {
    if (activeClip?.mode === "transition") return;
    if (blacksite.is_completed) {
      setSelectedLevelNum(5);
    } else if (blacksite.current_level >= 1 && blacksite.current_level <= 5) {
      setSelectedLevelNum(blacksite.current_level);
    }
  }, [blacksite.current_level, blacksite.is_completed, activeClip?.mode]);

  // Automatically queue intro comic clip once when entering a fresh unlocked chamber
  useEffect(() => {
    if (
      !blacksite.started ||
      blacksite.timed_out ||
      blacksite.is_completed ||
      activeClip !== null
    ) {
      return;
    }
    const targetLvl = blacksite.levels.find(
      (l) => l.level_number === selectedLevelNum
    );
    if (
      targetLvl &&
      targetLvl.unlocked &&
      !targetLvl.completed &&
      !seenIntros[targetLvl.level_number]
    ) {
      setActiveClip({ mode: "intro", level: targetLvl.level_number });
    }
  }, [
    blacksite.started,
    blacksite.timed_out,
    blacksite.is_completed,
    blacksite.levels,
    selectedLevelNum,
    seenIntros,
    activeClip,
  ]);

  // Smooth live countdown synced from server deadline_at
  const liveRemainingSeconds = useMemo(() => {
    if (!blacksite.started) return blacksite.remaining_seconds || 3000;
    if (blacksite.is_completed || blacksite.timed_out) return 0;
    if (!blacksite.deadline_at) return blacksite.remaining_seconds;
    return Math.max(
      0,
      Math.ceil((new Date(blacksite.deadline_at).getTime() - tickNow) / 1000)
    );
  }, [
    blacksite.started,
    blacksite.is_completed,
    blacksite.timed_out,
    blacksite.deadline_at,
    blacksite.remaining_seconds,
    tickNow,
  ]);

  useEffect(() => {
    if (!blacksite.started || blacksite.is_completed || blacksite.timed_out) {
      return;
    }
    const interval = setInterval(() => {
      setTickNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [blacksite.started, blacksite.is_completed, blacksite.timed_out]);

  // Auto-notify server once deadline hits 0
  useEffect(() => {
    if (
      blacksite.started &&
      !blacksite.is_completed &&
      !blacksite.timed_out &&
      liveRemainingSeconds <= 0 &&
      !timeoutReportedRef.current
    ) {
      timeoutReportedRef.current = true;
      fetch("/api/participant/nexus-blacksite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "timeout",
          level_number: Math.min(5, Math.max(1, blacksite.current_level || 1)),
        }),
      })
        .then(() => onSync())
        .catch(() => {});
    }
  }, [
    blacksite.started,
    blacksite.is_completed,
    blacksite.timed_out,
    blacksite.current_level,
    liveRemainingSeconds,
    onSync,
  ]);

  const handleEnterBlacksite = async () => {
    setStarting(true);
    setFeedback(null);
    playFxTone("breach", muted);
    try {
      const res = await fetch("/api/participant/nexus-blacksite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enter" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data.error || "Unable to enter NEXUS BLACKSITE.",
        });
        return;
      }
      await onSync();
      setActiveClip({ mode: "intro", level: 1 });
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitOption = async (optKey: "A" | "B" | "C" | "D") => {
    setSubmitting(true);
    setFeedback(null);
    setJustSolved(false);
    setJustErrored(false);
    try {
      const res = await fetch("/api/participant/nexus-blacksite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          level_number: selectedLevelNum,
          selected_option: optKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJustErrored(true);
        playFxTone("wrong", muted);
        setFeedback({
          kind: "error",
          text: data.error || "Submission blocked by Blacksite firewall.",
        });
        return;
      }

      if (data.correct) {
        setJustSolved(true);
        playFxTone(data.round_completed ? "cipher" : "solve", muted);
        setFeedback({
          kind: "success",
          text:
            data.message ||
            data.explanation ||
            "Security lock breached!",
        });
        if (!data.already_completed && selectedLevelNum >= 1 && selectedLevelNum <= 5) {
          setActiveClip({
            mode: "transition",
            level: selectedLevelNum as 1 | 2 | 3 | 4 | 5,
          });
        }
      } else {
        setJustErrored(true);
        playFxTone("wrong", muted);
        setFeedback({
          kind: "error",
          text:
            data.message ||
            "NEXUS firewall rejected that answer. Analyze carefully and retry!",
        });
      }
      await onSync();
    } finally {
      setSubmitting(false);
    }
  };

  // Cinematic Opening Breach Screen before entering Blacksite
  if (!blacksite.started) {
    return (
      <div className="glass-card relative overflow-hidden rounded-3xl border border-rose-500/40 bg-slate-950/90 p-6 sm:p-10 space-y-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-rose-600/20 blur-3xl"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/50 bg-rose-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-rose-300 animate-pulse">
            <ShieldAlert className="h-4 w-4" />
            ORBIT AI SYSTEM BREACH DETECTED
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 font-mono-tech text-xs font-bold text-cyan-200">
            <Clock className="h-3.5 w-3.5" /> Duration: 50:00
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] items-center">
          <div className="space-y-4">
            <p className="font-mono-tech text-xs uppercase tracking-[0.25em] text-purple-300">
              Chapter 4 • DECODE – AI ESCAPE RIDDLE ROOM
            </p>
            <h2 className="font-orbitron text-2xl sm:text-4xl font-black text-white leading-tight">
              NEXUS BLACKSITE –{" "}
              <span className="bg-gradient-to-r from-rose-400 via-purple-400 to-cyan-300 bg-clip-text text-transparent">
                THE FIVE LOCKS
              </span>
            </h2>

            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/25 p-4 text-sm text-rose-100 leading-relaxed">
              <p className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-rose-300 mb-1.5 flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" /> HOLOGRAPHIC TRANSMISSION // NEXUS AI
              </p>
              <p className="italic">
                &ldquo;Welcome, Guardians. You think you can defeat me? Five
                locks protect this fortress. Solve them if you want to recover
                ORBIT AI. Every mistake brings you closer to failure.&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
              {[
                "1. Lab",
                "2. Corridor",
                "3. Trap",
                "4. Detective",
                "5. Final Lock",
              ].map((lbl) => (
                <div
                  key={lbl}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-center text-xs font-semibold text-slate-300 flex items-center justify-center gap-1"
                >
                  <Lock className="h-3 w-3 text-rose-400 shrink-0" />
                  <span className="truncate">{lbl}</span>
                </div>
              ))}
            </div>

            {feedback && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                {feedback.text}
              </div>
            )}

            <button
              type="button"
              onClick={handleEnterBlacksite}
              disabled={starting}
              className="btn-neon inline-flex items-center justify-center gap-2 rounded-2xl px-7 py-4 text-sm font-black uppercase tracking-wider text-white w-full sm:w-auto disabled:opacity-60"
            >
              <Zap className="h-4 w-4" />
              {starting
                ? "Breaching Blacksite Firewall..."
                : "Enter NEXUS BLACKSITE (Start 50:00 Breach)"}
            </button>
          </div>

          <div className="rounded-2xl border border-purple-500/35 bg-black/70 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono-tech text-slate-400">
              <span>OBJECTIVE KEY REWARD</span>
              <span className="text-emerald-300 font-bold">MAX 40 PTS</span>
            </div>
            {cipherKey && <SecurityKey3D securityKey={cipherKey} />}
            <p className="text-xs text-slate-400 leading-relaxed">
              Clear all 5 security chambers sequentially within 50 minutes to
              capture the <strong className="text-emerald-300">CIPHER KEY</strong>.
              Each first-try clear awards full 8 pts (wrong attempts apply a 2 pt
              retry deduction, minimum 2 pts).
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeLevel =
    blacksite.levels.find((l) => l.level_number === selectedLevelNum) ||
    blacksite.levels[0];

  const isLowTime = liveRemainingSeconds <= 600 && liveRemainingSeconds > 120;
  const isCriticalTime = liveRemainingSeconds <= 120 && liveRemainingSeconds > 0;

  return (
    <div className="space-y-5">
      {/* Top HUD Bar */}
      <div className="glass-card rounded-3xl border border-purple-500/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-cyan-500 text-white shadow-lg">
            <Cpu className="h-6 w-6" />
          </div>
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-cyan-300">
              NEXUS BLACKSITE – THE FIVE LOCKS
            </p>
            <h3 className="font-orbitron text-base sm:text-lg font-black text-white">
              Locks Breached: {blacksite.completed_levels.length} / 5
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`rounded-2xl border px-4 py-2 text-center ${
              isCriticalTime
                ? "border-rose-500 bg-rose-950/60 text-rose-200 animate-pulse"
                : isLowTime
                ? "border-amber-400/70 bg-amber-950/40 text-amber-200"
                : "border-cyan-400/50 bg-slate-950/80 text-cyan-200"
            }`}
          >
            <p className="text-[9px] font-bold uppercase tracking-widest opacity-80">
              BLACKSITE TIMER
            </p>
            <p className="font-orbitron text-xl sm:text-2xl font-black leading-none mt-0.5">
              {blacksite.is_completed
                ? "CLEARED"
                : blacksite.timed_out || liveRemainingSeconds <= 0
                ? "TIME'S UP"
                : formatClock(liveRemainingSeconds)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-emerald-300">
              ROUND 4 SCORE
            </p>
            <p className="font-orbitron text-xl sm:text-2xl font-black text-white leading-none mt-0.5">
              {blacksite.score_points}/40
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 text-slate-300 hover:border-cyan-400"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Sequential 5-Chamber Progress Stepper & Chamber Keys HUD */}
      <div className="glass-card rounded-2xl border border-purple-500/25 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono-tech font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            Blacksite 5-Key Collection ({blacksite.completed_levels.length} / 5 Acquired)
          </span>
          <span className="text-[11px] text-slate-400">
            Clear all 5 sequential locks (8 pts each = 40 pts) to unlock the official CIPHER KEY
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {CHAMBER_KEYS.map((ck) => {
            const acquired = blacksite.completed_levels.includes(ck.level);
            return (
              <div
                key={ck.level}
                className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition ${
                  acquired
                    ? `${ck.border} bg-slate-900/90 text-white shadow`
                    : "border-slate-800/80 bg-slate-950/50 text-slate-500"
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-[9px] font-mono-tech uppercase opacity-75">
                    Ch.{ck.level} Key
                  </span>
                  <span className="truncate block font-bold text-[11px]">
                    {ck.name}
                  </span>
                </div>
                {acquired ? (
                  <KeyRound className="h-4 w-4 text-emerald-300 shrink-0 animate-pulse" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sequential 5-Chamber Progress Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {blacksite.levels.map((lvl) => {
          const isCurrent = selectedLevelNum === lvl.level_number;
          return (
            <button
              key={lvl.level_number}
              type="button"
              disabled={!lvl.unlocked}
              onClick={() => {
                setSelectedLevelNum(lvl.level_number);
                setFeedback(null);
                setJustSolved(false);
                setJustErrored(false);
                setActiveClip(null);
              }}
              className={`rounded-2xl border p-3 text-left transition-all ${
                isCurrent
                  ? "border-cyan-400 bg-cyan-950/35 shadow-[0_0_20px_rgba(34,211,238,0.25)]"
                  : lvl.completed
                  ? "border-emerald-500/45 bg-emerald-950/20 hover:border-emerald-400"
                  : lvl.unlocked
                  ? "border-purple-500/40 bg-slate-900/80"
                  : "border-slate-800 bg-slate-950/50 opacity-50 cursor-not-allowed"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold uppercase">
                <span className="text-slate-400">Lock {lvl.level_number}/5</span>
                {lvl.completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : lvl.unlocked ? (
                  <Unlock className="h-3.5 w-3.5 text-cyan-300" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                )}
              </div>
              <p className="mt-1 truncate text-xs font-bold text-white">
                {lvl.title.replace(/^LEVEL \d+ – /, "")}
              </p>
            </button>
          );
        })}
      </div>

      {/* Lazy-Loaded Comic Story Video Player (Intros & Key Transitions) */}
      {activeClip && (
        <LazyNexusComicStoryPlayer
          mode={activeClip.mode}
          levelNumber={activeClip.level}
          muted={muted}
          volume={volume}
          onToggleMute={() => setMuted((m) => !m)}
          onVolumeChange={(v) => {
            setVolume(v);
            if (v > 0 && muted) setMuted(false);
          }}
          onComplete={() => {
            const finishedMode = activeClip.mode;
            const finishedLvl = activeClip.level;
            if (finishedMode === "intro") {
              markIntroSeen(finishedLvl);
              setActiveClip(null);
            } else {
              setJustSolved(false);
              setFeedback(null);
              if (finishedLvl < 5) {
                const nextLvl = (finishedLvl + 1) as 1 | 2 | 3 | 4 | 5;
                setSelectedLevelNum(nextLvl);
                setActiveClip({ mode: "intro", level: nextLvl });
              } else {
                setActiveClip(null);
              }
            }
          }}
        />
      )}

      {/* Completion Banner when all 5 Locks are conquered */}
      {blacksite.is_completed && (
        <div className="glass-card rounded-3xl border border-emerald-400/60 bg-gradient-to-br from-emerald-950/60 via-slate-950 to-purple-950/50 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> CIPHER KEY RECOVERED
              </span>
              <h3 className="font-orbitron text-xl sm:text-2xl font-black text-white">
                NEXUS BLACKSITE CONQUERED ({blacksite.score_points}/40 PTS)
              </h3>
              <p className="text-sm text-emerald-100 leading-relaxed">
                Excellent work, Guardians! You have broken through all five
                security layers of NEXUS BLACKSITE. You have recovered the CIPHER
                KEY. But ORBIT AI headquarters is still locked. Four more keys
                are not enough. Your final mission awaits.
              </p>
            </div>
            {cipherKey && (
              <div className="w-full sm:w-80">
                <SecurityKey3D securityKey={cipherKey} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timeout Banner */}
      {blacksite.timed_out && !blacksite.is_completed && (
        <div className="rounded-3xl border border-rose-500/60 bg-rose-950/40 p-6 text-center space-y-2">
          <AlertTriangle className="h-8 w-8 text-rose-400 mx-auto" />
          <h3 className="font-orbitron text-xl font-black text-white">
            50-MINUTE BREACH WINDOW EXPIRED
          </h3>
          <p className="text-sm text-rose-200 max-w-xl mx-auto">
            NEXUS sealed the Blacksite bulkhead when the timer reached zero. Your{" "}
            <strong>{blacksite.score_points}/40 points</strong> earned so far are
            safely recorded on the leaderboard.
          </p>
        </div>
      )}

      {/* Active Chamber Interactive Scene + Riddle Interface (Paused cleanly while comic cinema plays) */}
      {activeLevel && !activeClip && (
        <div className="glass-card rounded-3xl border border-purple-500/35 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-tech text-xs text-cyan-300 uppercase tracking-wider">
                {activeLevel.subtitle}
              </p>
              <h4 className="font-orbitron text-lg sm:text-xl font-black text-white mt-0.5">
                {activeLevel.title}
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveClip({
                    mode: "intro",
                    level: activeLevel.level_number,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20"
              >
                <Film className="h-3.5 w-3.5" /> Watch Briefing Comic
              </button>
              {activeLevel.completed && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveClip({
                      mode: "transition",
                      level: activeLevel.level_number,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Replay Transition
                </button>
              )}
              <span className="rounded-full border border-purple-400/40 bg-purple-500/15 px-3 py-1 font-mono-tech text-xs font-bold text-purple-200">
                Reward: {activeLevel.max_points} pts
              </span>
            </div>
          </div>

          <ChamberVisualStage
            level={activeLevel}
            justSolved={justSolved}
            justErrored={justErrored}
          />

          <p className="text-sm text-slate-300 leading-relaxed">
            {activeLevel.story_intro}
          </p>

          <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/85 p-4 sm:p-5 space-y-4">
            <p className="text-base sm:text-lg font-bold text-white whitespace-pre-line">
              {activeLevel.question_prompt}
            </p>

            {activeLevel.code_snippet && (
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-black/90 p-4 font-mono-tech text-sm text-cyan-300">
                {activeLevel.code_snippet}
              </pre>
            )}

            {activeLevel.statements && activeLevel.statements.length > 0 && (
              <div className="grid gap-2.5 sm:grid-cols-3">
                {activeLevel.statements.map((st) => (
                  <div
                    key={st.speaker}
                    className="rounded-xl border border-indigo-500/35 bg-indigo-950/30 p-3 text-xs space-y-1"
                  >
                    <p className="font-bold text-cyan-300">{st.speaker}</p>
                    <p className="text-slate-200">{st.text}</p>
                  </div>
                ))}
              </div>
            )}

            {activeLevel.clue_note && (
              <p className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
                {activeLevel.clue_note}
              </p>
            )}

            {feedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                  feedback.kind === "success"
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-rose-500/50 bg-rose-500/15 text-rose-200"
                }`}
              >
                {feedback.text}
              </div>
            )}

            {activeLevel.completed ? (
              <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/35 p-4 space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                  <KeyRound className="h-4 w-4" /> {activeLevel.success_badge}
                </p>
                <p className="text-sm text-slate-200">{activeLevel.explanation}</p>
              </div>
            ) : !blacksite.timed_out ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {activeLevel.options.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitOption(opt.key)}
                    className="group flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/85 px-4 py-3.5 text-left transition-all hover:border-cyan-400 hover:bg-cyan-950/40 disabled:opacity-50"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-purple-600/30 border border-purple-400/40 font-orbitron text-xs font-black text-cyan-200 group-hover:bg-cyan-500 group-hover:text-slate-950">
                      {opt.key}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {opt.text}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
