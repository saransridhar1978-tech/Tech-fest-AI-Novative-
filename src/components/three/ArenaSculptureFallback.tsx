"use client";

export type SculptureVariant =
  | "organic_torus"
  | "participant_crystal"
  | "admin_command"
  | "meme_prism"
  | "movie_reel"
  | "image_sculpture"
  | "trophy_podium";

const VARIANT_PALETTES: Record<
  SculptureVariant,
  { glowA: string; glowB: string; ringBorder: string; label: string }
> = {
  organic_torus: {
    glowA: "from-purple-600/45 via-violet-500/30 to-cyan-400/35",
    glowB: "from-fuchsia-500/35 to-indigo-500/30",
    ringBorder: "border-purple-400/45",
    label: "AI Neural Core",
  },
  participant_crystal: {
    glowA: "from-violet-600/45 via-cyan-500/30 to-purple-500/35",
    glowB: "from-cyan-400/35 to-purple-500/35",
    ringBorder: "border-cyan-400/45",
    label: "Participant Core",
  },
  admin_command: {
    glowA: "from-indigo-600/45 via-purple-500/35 to-cyan-400/35",
    glowB: "from-purple-500/35 to-blue-500/35",
    ringBorder: "border-indigo-400/50",
    label: "Command Gyro",
  },
  meme_prism: {
    glowA: "from-fuchsia-600/45 via-purple-500/35 to-amber-400/30",
    glowB: "from-amber-400/35 to-purple-500/35",
    ringBorder: "border-fuchsia-400/45",
    label: "Creative Prism",
  },
  movie_reel: {
    glowA: "from-cyan-500/45 via-indigo-600/35 to-purple-500/35",
    glowB: "from-purple-600/35 to-cyan-400/35",
    ringBorder: "border-cyan-400/50",
    label: "Cinema Optics",
  },
  image_sculpture: {
    glowA: "from-violet-500/45 via-fuchsia-500/35 to-cyan-400/35",
    glowB: "from-pink-500/30 to-violet-600/35",
    ringBorder: "border-violet-400/50",
    label: "Prompt Muse",
  },
  trophy_podium: {
    glowA: "from-amber-400/45 via-purple-500/35 to-cyan-400/30",
    glowB: "from-amber-500/40 to-violet-600/35",
    ringBorder: "border-amber-400/55",
    label: "Championship Crystal",
  },
};

/** CSS 3D perspective sculpture rendered during WebGL load, reduced motion, or non-WebGL browsers. */
export function ArenaSculptureFallback({
  variant = "organic_torus",
  className = "",
  reducedMotion = false,
}: {
  variant?: SculptureVariant;
  className?: string;
  reducedMotion?: boolean;
}) {
  const palette = VARIANT_PALETTES[variant];

  return (
    <div
      aria-label={palette.label}
      className={`relative flex items-center justify-center overflow-hidden select-none ${className}`}
      style={{ perspective: "900px" }}
    >
      <div
        className={`absolute h-44 w-44 rounded-full bg-gradient-to-tr ${palette.glowA} blur-2xl opacity-80`}
      />
      <div
        className="relative flex h-40 w-40 items-center justify-center"
        style={{ transformStyle: "preserve-3d" }}
      >
        <div
          className={`absolute inset-2 rounded-full border-2 ${palette.ringBorder} ${
            reducedMotion ? "" : "animate-[spin_14s_linear_infinite]"
          }`}
          style={{ transform: "rotateX(64deg) rotateY(18deg)" }}
        />
        <div
          className={`absolute inset-6 rounded-full border border-cyan-300/40 ${
            reducedMotion ? "" : "animate-[spin_18s_linear_infinite_reverse]"
          }`}
          style={{ transform: "rotateX(-54deg) rotateY(32deg)" }}
        />
        <div
          className={`relative h-20 w-20 rounded-3xl bg-gradient-to-br ${palette.glowB} border border-white/30 backdrop-blur-md shadow-[0_0_40px_rgba(168,85,247,0.45)] ${
            reducedMotion ? "" : "animate-float-slow"
          }`}
          style={{ transform: "rotateX(22deg) rotateZ(45deg)" }}
        >
          <div className="absolute inset-2 rounded-2xl border border-white/25 bg-gradient-to-tr from-white/15 to-transparent" />
        </div>
      </div>
    </div>
  );
}
