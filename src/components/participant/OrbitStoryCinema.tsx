"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  FastForward,
  KeyRound,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CartoonHeroSprite,
  CartoonNexusSprite,
  ComicActionWord,
  RobotGuardSprite,
} from "./OrbitCartoonSprites";

export type OrbitCinemaClipId =
  | "clip1_city"
  | "clip2_nexus_arrival"
  | "clip3_hero_challenge"
  | "clip4_comic_battle"
  | "clip5_hero_fall"
  | "clip6_nexus_takeover"
  | "clip7_four_barriers"
  | "clip8_guardians_intro"
  | "subround_1_intro"
  | "subround_2_intro"
  | "subround_3_intro"
  | "subround_4_intro"
  | "transition_1"
  | "transition_2"
  | "transition_3"
  | "transition_4"
  | "victory_finale";

export const OPENING_CLIPS: OrbitCinemaClipId[] = [
  "clip1_city",
  "clip2_nexus_arrival",
  "clip3_hero_challenge",
  "clip4_comic_battle",
  "clip5_hero_fall",
  "clip6_nexus_takeover",
  "clip7_four_barriers",
  "clip8_guardians_intro",
];

interface ClipMetadata {
  badge: string;
  title: string;
  onScreenText?: string;
  dialogue: string;
  durationMs: number;
}

const CLIP_META: Record<OrbitCinemaClipId, ClipMetadata> = {
  clip1_city: {
    badge: "CLIP 1 / 8 • ORBIT AI METROPOLIS",
    title: "THE PEACEFUL ORBIT AI CITY",
    onScreenText: "ORBIT AI – THE FUTURE OF INNOVATION",
    dialogue:
      "Inside the sunlit tech skyline of ORBIT AI, the company's Guardian stands watch over the central innovation tower.",
    durationMs: 4200,
  },
  clip2_nexus_arrival: {
    badge: "CLIP 2 / 8 • DANGER IN THE SKY",
    title: "THE ARRIVAL OF NEXUS",
    dialogue: "NEXUS: This company will belong to me!",
    durationMs: 4500,
  },
  clip3_hero_challenge: {
    badge: "CLIP 3 / 8 • CONFRONTATION",
    title: "THE HERO CHALLENGES THE VILLAIN",
    dialogue: "HERO: You will never take control of ORBIT AI!",
    durationMs: 4200,
  },
  clip4_comic_battle: {
    badge: "CLIP 4 / 8 • SUPERHERO ACTION",
    title: "THE COMIC BATTLE",
    onScreenText: "POW!  ZAP!  BOOM!",
    dialogue:
      "The Hero and NEXUS clash across the ORBIT AI courtyard with punches, dodges, and blazing energy blasts!",
    durationMs: 5200,
  },
  clip5_hero_fall: {
    badge: "CLIP 5 / 8 • THE FALL",
    title: "THE FALL OF THE HERO",
    dialogue: "NEXUS: Your time is over, Guardian!",
    durationMs: 4400,
  },
  clip6_nexus_takeover: {
    badge: "CLIP 6 / 8 • LOCKDOWN ACTIVE",
    title: "NEXUS TAKES OVER ORBIT AI",
    dialogue: "NEXUS: ORBIT AI is mine now!",
    durationMs: 4500,
  },
  clip7_four_barriers: {
    badge: "CLIP 7 / 8 • SECURITY MATRIX",
    title: "FOUR SECURITY BARRIERS",
    onScreenText: "FOUR CHALLENGES. FOUR KEYS. ONE MASTER KEY.",
    dialogue:
      "Four encrypted barriers slam shut around ORBIT AI headquarters, sealing the final Master Key Vault.",
    durationMs: 4500,
  },
  clip8_guardians_intro: {
    badge: "CLIP 8 / 8 • MISSION BRIEFING",
    title: "YOUR MISSION: DEFEAT NEXUS AND RECOVER ORBIT AI.",
    dialogue:
      '"Ha ha ha! ORBIT AI belongs to me now! I have locked the company behind four security barriers. Nobody can defeat my intelligence. If you think you are capable, enter my fortress, complete the challenges, collect the four keys and try to take your company back!"',
    durationMs: 5500,
  },
  subround_1_intro: {
    badge: "BARRIER 1 • WHO AM I?",
    title: "SECURITY BARRIER 01 — WHO AM I?",
    onScreenText: "WHO AM I?",
    dialogue:
      "NEXUS: Let's see whether you understand the intelligence behind this system!",
    durationMs: 4200,
  },
  subround_2_intro: {
    badge: "BARRIER 2 • DECODING AND ENCODING DATA",
    title: "SECURITY BARRIER 02 — CODE BREAKER",
    onScreenText: "DECODING AND ENCODING DATA",
    dialogue:
      "NEXUS: You may have solved the first challenge, but can you decode my hidden messages?",
    durationMs: 4200,
  },
  subround_3_intro: {
    badge: "BARRIER 3 • LOGICAL THINKING",
    title: "SECURITY BARRIER 03 — LOGIC ENGINE",
    onScreenText: "LOGICAL THINKING",
    dialogue:
      "NEXUS: Intelligence alone is not enough. Let's test your logic!",
    durationMs: 4200,
  },
  subround_4_intro: {
    badge: "BARRIER 4 • CONFIGURABLE CHALLENGE SECTOR",
    title: "SECURITY BARRIER 04",
    dialogue:
      "NEXUS: Prepare for the final security barrier inside ORBIT AI headquarters!",
    durationMs: 4200,
  },
  transition_1: {
    badge: "KEY 1 COLLECTED • BARRIER 1 FALLEN",
    title: "FIRST SECURITY KEY ACQUIRED!",
    dialogue:
      "Excellent work, Guardian! You have recovered your first key. One barrier has fallen. Keep moving!",
    durationMs: 4500,
  },
  transition_2: {
    badge: "KEY 2 COLLECTED • BARRIER 2 FALLEN",
    title: "SECOND SECURITY KEY ACQUIRED!",
    dialogue:
      "Brilliant! Another secret has been uncovered. NEXUS is getting nervous. Your next challenge awaits!",
    durationMs: 4500,
  },
  transition_3: {
    badge: "KEY 3 COLLECTED • BARRIER 3 FALLEN",
    title: "THIRD SECURITY KEY ACQUIRED!",
    dialogue:
      "You are getting closer! Three keys are within your reach. Do not give up now!",
    durationMs: 4500,
  },
  transition_4: {
    badge: "ALL BARRIERS CLEARED • MASTER KEY CHAMBER",
    title: "FINAL OVERRIDE UNLOCKED!",
    dialogue:
      "This is your final mission. Combine your keys, decode the secret and restore ORBIT AI!",
    durationMs: 4500,
  },
  victory_finale: {
    badge: "MISSION COMPLETED • ORBIT AI RESTORED",
    title: "VICTORY! NEXUS DEFEATED!",
    onScreenText:
      "CONGRATULATIONS, GUARDIAN! YOU DEFEATED NEXUS AND RESTORED ORBIT AI!",
    dialogue:
      "All four keys fuse into the glowing Master Key, barriers swing open, NEXUS is expelled, and ORBIT AI shines bright again!",
    durationMs: 6500,
  },
};

function playCartoonFx(kind: "start" | "pow" | "key" | "victory", muted: boolean, volume: number) {
  if (muted || volume <= 0 || typeof window === "undefined") return;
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
    const v = Math.min(0.12, Math.max(0.01, (volume / 100) * 0.11));

    if (kind === "pow") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.21);
    } else if (kind === "key" || kind === "victory") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      osc.frequency.setValueAtTime(1046.5, now + 0.3);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.start(now);
      osc.stop(now + 0.55);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      gain.gain.setValueAtTime(v * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch {
    // Ignore autoplay restriction errors
  }
}

export function OrbitStoryCinema({
  clipId,
  customDialogue,
  customTitle,
  keyLabel,
  ctaLabel,
  onFinished,
}: {
  clipId: OrbitCinemaClipId;
  customDialogue?: string;
  customTitle?: string;
  keyLabel?: string;
  ctaLabel: string;
  onFinished: () => void;
}) {
  const meta = useMemo(() => {
    const base = CLIP_META[clipId];
    return {
      ...base,
      title: customTitle || base.title,
      dialogue: customDialogue || base.dialogue,
    };
  }, [clipId, customDialogue, customTitle]);

  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1
  const [phaseTick, setPhaseTick] = useState(0);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(70);
  const [reducedMotion, setReducedMotion] = useState(false);
  const cuePlayedRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    setLoading(true);
    setProgress(0);
    setPlaying(true);
    const t = setTimeout(() => {
      setLoading(false);
      if (cuePlayedRef.current !== clipId) {
        cuePlayedRef.current = clipId;
        const soundKind =
          clipId === "clip4_comic_battle"
            ? "pow"
            : clipId.startsWith("transition")
            ? "key"
            : clipId === "victory_finale"
            ? "victory"
            : "start";
        playCartoonFx(soundKind, muted, volume);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [clipId, muted, volume]);

  // Smooth continuous 60fps cartoon animation loop
  useEffect(() => {
    if (loading || !playing || reducedMotion) return;
    let rafId = 0;
    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      setPhaseTick((t) => t + dt * 0.06);
      setProgress((prev) => {
        const next = Math.min(1, prev + dt / meta.durationMs);
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [loading, playing, reducedMotion, meta.durationMs]);

  const t = reducedMotion ? 0.6 : progress; // 0..1 normalized clip time
  const isDangerSky = [
    "clip2_nexus_arrival",
    "clip3_hero_challenge",
    "clip4_comic_battle",
    "clip5_hero_fall",
    "clip6_nexus_takeover",
    "clip7_four_barriers",
    "clip8_guardians_intro",
    "subround_1_intro",
    "subround_2_intro",
    "subround_3_intro",
    "subround_4_intro",
  ].includes(clipId);

  const cloudShift = (phaseTick * 1.4) % 920;

  return (
    <div className="glass-card overflow-hidden rounded-3xl border-2 border-[#F38C2B]/60 bg-[#121B36]/95 p-4 sm:p-6 space-y-4 shadow-[0_0_50px_rgba(146,60,203,0.35)]">
      {/* Header + Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F38C2B]/50 bg-[#1B274A]/50 px-3 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#E7D7BA]">
            <Sparkles className="h-3 w-3 text-[#F38C2B]" />
            {meta.badge}
          </span>
          <h3 className="text-lg sm:text-xl font-black text-white mt-1">
            {meta.title}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCaptionsOn((c) => !c)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
              captionsOn
                ? "border-[#F38C2B]/70 bg-[#1B274A]/60 text-white"
                : "border-[#E7D7BA]/25 bg-[#1B274A] text-slate-400"
            }`}
          >
            <Captions className="h-3.5 w-3.5" /> CC
          </button>

          <div className="flex items-center gap-1.5 rounded-xl border border-[#E7D7BA]/25 bg-[#121B36]/90 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label="Mute or unmute"
              className="text-slate-200 hover:text-[#F38C2B]"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#E7D7BA]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const val = Number(e.target.value);
                setVolume(val);
                if (val > 0 && muted) setMuted(false);
              }}
              aria-label="Audio volume"
              className="w-16 accent-[#F38C2B]"
            />
          </div>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause animation" : "Play animation"}
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] p-1.5 text-white hover:border-[#F38C2B]"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setProgress(0);
              setPlaying(true);
            }}
            aria-label="Replay clip"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] p-1.5 text-white hover:border-[#F38C2B]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 16:9 Wide Panoramic 2D Cartoon Action Viewport */}
      {loading ? (
        <div className="aspect-video w-full rounded-2xl border border-[#1B274A] bg-[#121B36] flex flex-col items-center justify-center gap-2 text-xs text-[#E7D7BA]">
          <Loader2 className="h-8 w-8 animate-spin text-[#F38C2B]" />
          <span className="font-mono-tech">Loading 2D Cartoon Story Scene...</span>
        </div>
      ) : (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border-2 border-[#F38C2B]/60 bg-[#121B36]">
          <svg
            viewBox="0 0 960 540"
            className="h-full w-full"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="cartoonSky" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop
                  offset="0%"
                  stopColor={isDangerSky ? "#3b0764" : "#38bdf8"}
                />
                <stop
                  offset="100%"
                  stopColor={isDangerSky ? "#991b1b" : "#bae6fd"}
                />
              </linearGradient>
            </defs>

            {/* Cartoon Sky */}
            <rect width="960" height="540" fill="url(#cartoonSky)" />

            {/* Moving Cartoon Clouds */}
            <g transform={`translate(${120 - cloudShift * 0.25}, 75)`} opacity="0.9">
              <ellipse cx="0" cy="0" rx="55" ry="22" fill={isDangerSky ? "#7e22ce" : "#ffffff"} />
              <ellipse cx="38" cy="-8" rx="40" ry="18" fill={isDangerSky ? "#6b21a8" : "#ffffff"} />
            </g>
            <g transform={`translate(${660 - cloudShift * 0.18}, 95)`} opacity="0.85">
              <ellipse cx="0" cy="0" rx="64" ry="24" fill={isDangerSky ? "#581c87" : "#ffffff"} />
              <ellipse cx="-42" cy="-6" rx="38" ry="18" fill={isDangerSky ? "#7e22ce" : "#ffffff"} />
            </g>

            {/* Cartoon City Skyline Silhouette */}
            {[
              { x: 20, w: 95, h: 210 },
              { x: 122, w: 110, h: 260 },
              { x: 715, w: 110, h: 250 },
              { x: 835, w: 105, h: 200 },
            ].map((b, i) => (
              <rect
                key={i}
                x={b.x}
                y={410 - b.h}
                width={b.w}
                height={b.h}
                rx="6"
                fill={isDangerSky ? "#1e1b4b" : "#64748b"}
                stroke="#121B36"
                strokeWidth="3"
              />
            ))}

            {/* Central ORBIT AI Headquarters Building */}
            <g transform="translate(360, 120)">
              <rect
                x="0"
                y="0"
                width="240"
                height="295"
                rx="12"
                fill={clipId === "clip6_nexus_takeover" || clipId === "clip7_four_barriers" ? "#3b0764" : "#e2e8f0"}
                stroke="#121B36"
                strokeWidth="4"
              />
              <rect
                x="35"
                y="24"
                width="170"
                height="48"
                rx="8"
                fill={
                  clipId === "clip6_nexus_takeover"
                    ? "#991b1b"
                    : clipId === "victory_finale"
                    ? "#059669"
                    : "#121B36"
                }
                stroke="#121B36"
                strokeWidth="3"
              />
              <text x="120" y="55" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900">
                ORBIT AI
              </text>
              {/* Building Windows */}
              {[100, 155, 210].map((wy) => (
                <g key={wy}>
                  <rect x="36" y={wy} width="70" height="32" rx="4" fill={clipId === "clip6_nexus_takeover" ? "#f43f5e" : "#38bdf8"} stroke="#121B36" strokeWidth="2" />
                  <rect x="134" y={wy} width="70" height="32" rx="4" fill={clipId === "clip6_nexus_takeover" ? "#f43f5e" : "#38bdf8"} stroke="#121B36" strokeWidth="2" />
                </g>
              ))}
            </g>

            {/* Cartoon Ground & Street */}
            <rect x="0" y="410" width="960" height="130" fill="#1e293b" stroke="#121B36" strokeWidth="4" />
            <line x1="0" y1="472" x2="960" y2="472" stroke="#fbbf24" strokeDasharray="34 22" strokeWidth="5" />

            {/* SCENE-SPECIFIC CONTINUOUS CHARACTER ACTION */}
            {clipId === "clip1_city" && (
              <CartoonHeroSprite x={480} y={370} scale={1.15} pose="stand" phase={phaseTick} />
            )}

            {clipId === "clip2_nexus_arrival" && (
              <g>
                <RobotGuardSprite x={820 - t * 90} y={385} phase={phaseTick} />
                <RobotGuardSprite x={885 - t * 90} y={385} phase={phaseTick} />
                <CartoonNexusSprite x={820 - t * 180} y={365} scale={1.15} pose="point" phase={phaseTick} />
              </g>
            )}

            {clipId === "clip3_hero_challenge" && (
              <g>
                <CartoonHeroSprite x={160 + t * 170} y={368} scale={1.15} pose="run" phase={phaseTick} />
                <CartoonNexusSprite x={720 - t * 40} y={368} scale={1.15} pose="attack" phase={phaseTick} />
              </g>
            )}

            {clipId === "clip4_comic_battle" && (
              <g>
                <CartoonHeroSprite
                  x={290 + Math.sin(phaseTick * 0.25) * 45}
                  y={365}
                  scale={1.18}
                  pose={Math.sin(phaseTick * 0.2) > 0 ? "blast" : "punch"}
                  phase={phaseTick}
                />
                <CartoonNexusSprite
                  x={650 + Math.cos(phaseTick * 0.22) * 35}
                  y={365}
                  scale={1.18}
                  pose={Math.sin(phaseTick * 0.2) > 0 ? "recoil" : "attack"}
                  phase={phaseTick}
                />
                <ComicActionWord word="POW!" x={475} y={245} fill="#fde047" />
                <ComicActionWord word="ZAP!" x={355} y={205} fill="#F38C2B" />
                <ComicActionWord word="BOOM!" x={595} y={210} fill="#fb923c" />
              </g>
            )}

            {clipId === "clip5_hero_fall" && (
              <g>
                <CartoonHeroSprite x={240} y={382} scale={1.08} pose="fallen" phase={phaseTick} />
                <CartoonNexusSprite x={640} y={365} scale={1.18} pose="attack" phase={phaseTick} />
                <ComicActionWord word="CRASH!" x={350} y={285} fill="#fb7185" />
              </g>
            )}

            {clipId === "clip6_nexus_takeover" && (
              <g>
                <RobotGuardSprite x={290} y={385} phase={phaseTick} />
                <RobotGuardSprite x={670} y={385} phase={phaseTick} />
                <CartoonNexusSprite x={480} y={365} scale={1.2} pose="point" phase={phaseTick} />
              </g>
            )}

            {(clipId === "clip7_four_barriers" || clipId === "clip8_guardians_intro") && (
              <g>
                {[140, 340, 560, 760].map((bx, i) => (
                  <g key={bx}>
                    <rect x={bx} y="150" width="90" height="240" rx="14" fill="#121B36" stroke="#F38C2B" strokeWidth="4" />
                    <text x={bx + 45} y="255" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="900">
                      B{i + 1}
                    </text>
                    <text x={bx + 45} y="290" textAnchor="middle" fill="#E7D7BA" fontSize="13" fontWeight="bold">
                      LOCKED
                    </text>
                  </g>
                ))}
                <CartoonNexusSprite x={885} y={360} scale={0.95} pose="point" phase={phaseTick} />
              </g>
            )}

            {(clipId.startsWith("subround_") || clipId.startsWith("transition_")) && (
              <g>
                <CartoonHeroSprite
                  x={200 + t * 180}
                  y={368}
                  scale={1.12}
                  pose={clipId.startsWith("transition_") ? "blast" : "run"}
                  phase={phaseTick}
                />
                {clipId.startsWith("transition_") ? (
                  <g transform="translate(560, 260)">
                    <circle cx="0" cy="0" r={56 + Math.sin(phaseTick * 0.2) * 6} fill="#34d399" opacity="0.25" />
                    <rect x="-80" y="-42" width="160" height="84" rx="18" fill="#121B36" stroke="#34d399" strokeWidth="4" />
                    <text x="0" y="-4" textAnchor="middle" fill="#fde047" fontSize="16" fontWeight="900">
                      KEY ACQUIRED!
                    </text>
                    <text x="0" y="22" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="bold">
                      {keyLabel || "BARRIER OPEN"}
                    </text>
                  </g>
                ) : (
                  <CartoonNexusSprite x={740} y={368} scale={1.1} pose="point" phase={phaseTick} />
                )}
              </g>
            )}

            {clipId === "victory_finale" && (
              <g>
                <CartoonHeroSprite x={290 + t * 110} y={365} scale={1.18} pose="blast" phase={phaseTick} />
                <CartoonNexusSprite x={700 + t * 90} y={385} scale={1.05} pose="defeated" phase={phaseTick} />
                <ComicActionWord word="RESTORED!" x={500} y={210} fill="#34d399" />
              </g>
            )}

            {/* Bold Comic Top Overlay Text Banner */}
            {meta.onScreenText && (
              <g transform="translate(480, 56)">
                <rect x="-320" y="-26" width="640" height="44" rx="22" fill="#121B36" fillOpacity="0.88" stroke="#F38C2B" strokeWidth="3" />
                <text x="0" y="2" textAnchor="middle" fill="#ffffff" fontSize="17" fontWeight="900" letterSpacing="1.5">
                  {meta.onScreenText}
                </text>
              </g>
            )}
          </svg>

          {/* Subtitles / Dialogue Caption Box */}
          {captionsOn && (
            <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-[#F38C2B]/60 bg-[#121B36]/92 px-4 py-2.5 text-xs sm:text-sm text-white backdrop-blur-md shadow-xl">
              {meta.dialogue}
            </div>
          )}
        </div>
      )}

      {/* Timeline + Continue Action */}
      <div className="space-y-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B274A]">
          <div
            className="h-full bg-gradient-to-r from-[#F38C2B] via-[#F38C2B] to-[#F38C2B] transition-all duration-150"
            style={{ width: `${Math.round(t * 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#E7D7BA]">
            {clipId.startsWith("transition_") && <KeyRound className="h-4 w-4 text-emerald-300" />}
            Animated 2D Comic Cinema ({Math.round(t * 100)}%)
          </span>

          <button
            type="button"
            onClick={onFinished}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F38C2B] via-[#F38C2B] to-[#E262CE] px-6 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(211,75,190,0.55)] hover:brightness-110"
          >
            <FastForward className="h-4 w-4" />
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
