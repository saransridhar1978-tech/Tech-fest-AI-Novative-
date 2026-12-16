"use client";

export type HeroPose = "stand" | "run" | "punch" | "blast" | "fallen";
export type NexusPose = "idle" | "point" | "attack" | "recoil" | "defeated";

/**
 * Original 2D cartoon Hero sprite inspired cleanly by Left character of public/references/hero-villain-concept-1.webp:
 * - Slate-blue jumpsuit (#52709e) with orange shoulder/thigh stripes (#f97316) & orange chest "H" emblem
 * - Crimson flowing cape (#b91c1c), red gloves & red belt with twin white clasps
 * - Smiling warm dark-skinned superhero with dark beard & curly hair
 */
export function CartoonHeroSprite({
  x = 180,
  y = 260,
  scale = 1,
  pose = "stand",
  flipX = false,
  phase = 0,
}: {
  x?: number;
  y?: number;
  scale?: number;
  pose?: HeroPose;
  flipX?: boolean;
  phase?: number;
}) {
  const stride = pose === "run" ? Math.sin(phase * 0.25) * 14 : 0;
  const punchReach = pose === "punch" || pose === "blast" ? 20 : 0;
  const rot = pose === "fallen" ? -78 : 0;
  const dy = pose === "fallen" ? 44 : Math.sin(phase * 0.14) * (pose === "run" ? -5 : 0);

  return (
    <g
      transform={`translate(${x}, ${y + dy}) scale(${flipX ? -scale : scale}, ${scale}) rotate(${rot})`}
    >
      {/* Flowing Crimson Cape */}
      <path
        d={`M-16,-78 C-56,-52 -66,${26 + Math.sin(phase * 0.18) * 8} -54,68 L-8,48 L-10,-72 Z`}
        fill="#b91c1c"
        stroke="#080611"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Left Leg & Boot */}
      <g transform={`translate(${-14 - stride * 0.5}, 18)`}>
        <path d="M-8,0 L-16,58 L4,60 L10,0 Z" fill="#52709e" stroke="#080611" strokeWidth="3" />
        <path d="M-12,24 L-14,42 L-6,42 L-4,24 Z" fill="#f97316" />
        <path d="M-18,52 L8,54 L10,70 L-22,70 Z" fill="#3f5a83" stroke="#080611" strokeWidth="2.8" />
      </g>
      {/* Right Leg & Boot */}
      <g transform={`translate(${14 + stride * 0.5}, 18)`}>
        <path d="M-8,0 L2,58 L22,58 L14,0 Z" fill="#52709e" stroke="#080611" strokeWidth="3" />
        <path d="M4,24 L6,42 L14,42 L12,24 Z" fill="#f97316" />
        <path d="M0,52 L28,54 L30,70 L-2,70 Z" fill="#3f5a83" stroke="#080611" strokeWidth="2.8" />
      </g>
      {/* Torso (Slate-Blue + Orange Armor Trim + White/Orange H Emblem) */}
      <path
        d="M-24,-80 L24,-80 L18,18 L-18,18 Z"
        fill="#52709e"
        stroke="#080611"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <polygon points="-24,-80 -12,-80 -10,-55 -22,-55" fill="#f97316" stroke="#080611" strokeWidth="2" />
      <polygon points="24,-80 12,-80 10,-55 22,-55" fill="#f97316" stroke="#080611" strokeWidth="2" />
      {/* Chest "H" Badge */}
      <text
        x="0"
        y="-40"
        textAnchor="middle"
        fill="#f97316"
        stroke="#ffffff"
        strokeWidth="1.2"
        fontSize="24"
        fontWeight="900"
      >
        H
      </text>
      {/* Red Belt with White Clasps */}
      <rect x="-19" y="8" width="38" height="10" rx="3" fill="#dc2626" stroke="#080611" strokeWidth="2.4" />
      <circle cx="-8" cy="13" r="4" fill="#ffffff" stroke="#080611" strokeWidth="1.8" />
      <circle cx="8" cy="13" r="4" fill="#ffffff" stroke="#080611" strokeWidth="1.8" />

      {/* Back Arm */}
      <path
        d={`M-24,-72 L${-38 + stride * 0.4},-36 L-24,-28 L-16,-62 Z`}
        fill="#6b4226"
        stroke="#080611"
        strokeWidth="2.5"
      />
      <circle cx={-32 + stride * 0.4} cy="-30" r="9" fill="#dc2626" stroke="#080611" strokeWidth="2.5" />

      {/* Front Action Arm + Red Glove */}
      <path
        d={`M22,-74 L${54 + punchReach},-64 L${52 + punchReach},-48 L18,-56 Z`}
        fill="#f97316"
        stroke="#080611"
        strokeWidth="2.5"
      />
      <ellipse
        cx={62 + punchReach}
        cy="-56"
        rx="13"
        ry="10"
        fill="#dc2626"
        stroke="#080611"
        strokeWidth="2.5"
      />
      {pose === "blast" && (
        <path
          d={`M${76 + punchReach},-58 L${230 + punchReach},-58`}
          stroke="#fde047"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.9"
        />
      )}

      {/* Bearded Hero Head */}
      <circle cx="0" cy="-106" r="22" fill="#7c4a2d" stroke="#080611" strokeWidth="2.8" />
      {/* Hair & Beard */}
      <path d="M-21,-112 C-20,-134 22,-134 21,-110 L14,-114 L-14,-114 Z" fill="#18181b" stroke="#080611" strokeWidth="2" />
      <path d="M-19,-102 C-18,-80 18,-80 19,-102 L11,-96 L-11,-96 Z" fill="#18181b" />
      <circle cx="-7" cy="-108" r="2.6" fill="#080611" />
      <circle cx="8" cy="-108" r="2.6" fill="#080611" />
      <path d="M-6,-97 Q0,-91 7,-97" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

/**
 * Original 2D cartoon Villain NEXUS sprite inspired cleanly by Right character of public/references/hero-villain-concept-1.webp:
 * - Mustard-gold armored suit (#fbbf24) with crimson red mantle/collar (#dc2626) + "N" core crest
 * - Deep blue gloves & knee-high boots (#1d4ed8), dark curly hair, menacing grin / attack beam
 */
export function CartoonNexusSprite({
  x = 620,
  y = 260,
  scale = 1,
  pose = "idle",
  phase = 0,
}: {
  x?: number;
  y?: number;
  scale?: number;
  pose?: NexusPose;
  phase?: number;
}) {
  const bob = pose === "recoil" ? Math.sin(phase * 0.4) * 5 : Math.sin(phase * 0.12) * 3;
  const tilt = pose === "recoil" ? 12 : pose === "defeated" ? 78 : 0;
  const blastLen = pose === "attack" ? 210 : 0;

  return (
    <g transform={`translate(${x}, ${y + bob}) scale(${scale}) rotate(${tilt})`}>
      {/* Dark Danger Aura */}
      <ellipse cx="0" cy="-30" rx="52" ry="72" fill="#dc2626" opacity="0.14" />

      {/* Legs + Blue Boots */}
      <path d="M-18,18 L-28,68 L-10,68 L-4,18 Z" fill="#fbbf24" stroke="#080611" strokeWidth="3" />
      <path d="M18,18 L28,68 L10,68 L4,18 Z" fill="#fbbf24" stroke="#080611" strokeWidth="3" />
      <path d="M-30,42 L-10,42 L-12,72 L-36,72 Z" fill="#1d4ed8" stroke="#080611" strokeWidth="2.8" />
      <path d="M10,42 L30,42 L36,72 L12,72 Z" fill="#1d4ed8" stroke="#080611" strokeWidth="2.8" />

      {/* Mustard-Gold Body + Crimson Belt */}
      <path d="M-24,-76 L24,-76 L18,18 L-18,18 Z" fill="#fbbf24" stroke="#080611" strokeWidth="3" />
      <rect x="-19" y="6" width="38" height="10" rx="3" fill="#dc2626" stroke="#080611" strokeWidth="2.4" />

      {/* Crimson Collar Mantle with "N" Crest */}
      <path d="M-32,-80 Q0,-44 32,-80 L24,-54 L0,-38 L-24,-54 Z" fill="#dc2626" stroke="#080611" strokeWidth="2.8" />
      <text x="0" y="-56" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="900">
        N
      </text>

      {/* Attacking Arm + Blue Gauntlet */}
      <path
        d={pose === "point" || pose === "attack" ? "M-24,-70 L-68,-64 L-66,-48 L-20,-54 Z" : "M-24,-70 L-44,-26 L-30,-20 L-16,-58 Z"}
        fill="#fbbf24"
        stroke="#080611"
        strokeWidth="2.6"
      />
      <circle
        cx={pose === "point" || pose === "attack" ? -74 : -38}
        cy={pose === "point" || pose === "attack" ? -56 : -22}
        r="11"
        fill="#1d4ed8"
        stroke="#080611"
        strokeWidth="2.5"
      />
      {/* Back Arm */}
      <path d="M24,-70 L42,-28 L28,-22 L16,-56 Z" fill="#fbbf24" stroke="#080611" strokeWidth="2.6" />
      <circle cx="35" cy="-24" r="10" fill="#1d4ed8" stroke="#080611" strokeWidth="2.5" />

      {/* Villain Energy Blast */}
      {pose === "attack" && (
        <path
          d={`M-84,-56 L${-84 - blastLen},-56`}
          stroke="#d34bbe"
          strokeWidth="12"
          strokeLinecap="round"
          opacity="0.9"
        />
      )}

      {/* NEXUS Head + Curly Hair */}
      <circle cx="0" cy="-106" r="21" fill="#8b5a3c" stroke="#080611" strokeWidth="2.8" />
      <path
        d="M-24,-114 C-26,-138 26,-138 24,-112 C28,-102 18,-112 10,-116 C0,-120 -16,-116 -24,-114 Z"
        fill="#18181b"
        stroke="#080611"
        strokeWidth="2.2"
      />
      {/* Angry / Shocked Brows */}
      <line x1="-13" y1="-113" x2="-3" y2="-109" stroke="#080611" strokeWidth="2.8" />
      <line x1="13" y1="-113" x2="3" y2="-109" stroke="#080611" strokeWidth="2.8" />
      <circle cx="-7" cy="-104" r="2.6" fill="#080611" />
      <circle cx="7" cy="-104" r="2.6" fill="#080611" />
      <path
        d={pose === "recoil" ? "M-6,-93 Q0,-99 6,-93" : "M-8,-96 Q0,-89 8,-96"}
        fill="none"
        stroke="#080611"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </g>
  );
}

export function RobotGuardSprite({
  x,
  y,
  phase = 0,
}: {
  x: number;
  y: number;
  phase?: number;
}) {
  const hover = Math.sin(phase * 0.15 + x) * 4;
  return (
    <g transform={`translate(${x}, ${y + hover})`}>
      <rect x="-18" y="-44" width="36" height="44" rx="10" fill="#241044" stroke="#080611" strokeWidth="2.6" />
      <rect x="-12" y="-36" width="24" height="10" rx="5" fill="#080611" />
      <circle cx="0" cy="-31" r="4" fill="#f43f5e" />
      <line x1="-10" y1="0" x2="-12" y2="24" stroke="#923ccb" strokeWidth="4" />
      <line x1="10" y1="0" x2="12" y2="24" stroke="#923ccb" strokeWidth="4" />
    </g>
  );
}

export function ComicActionWord({
  word,
  x,
  y,
  fill = "#fde047",
}: {
  word: string;
  x: number;
  y: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(-8)`}>
      <polygon
        points="0,-38 14,-16 40,-24 24,0 44,20 16,18 6,42 -12,18 -40,26 -24,2 -42,-20 -14,-16"
        fill={fill}
        stroke="#080611"
        strokeWidth="3"
      />
      <text
        x="0"
        y="7"
        textAnchor="middle"
        fill="#dc2626"
        stroke="#080611"
        strokeWidth="1.2"
        fontSize="18"
        fontWeight="900"
        letterSpacing="1"
      >
        {word}
      </text>
    </g>
  );
}
