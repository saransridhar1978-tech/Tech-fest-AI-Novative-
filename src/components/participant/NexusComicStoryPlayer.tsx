"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  CheckCircle2,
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

export type ComicClipMode = "intro" | "transition";

interface ComicShot {
  id: string;
  panelTitle: string;
  sceneKind:
    | "chamber_entry"
    | "nexus_challenge"
    | "door_seal"
    | "encrypted_stream"
    | "nexus_cloak"
    | "gears_matrix"
    | "forensic_holo"
    | "code_vault"
    | "key_acquired"
    | "passage_open"
    | "holo_map"
    | "incident_report"
    | "route_approach"
    | "five_keys_align";
  speaker: "NARRATOR" | "NEXUS" | "GUARDIAN-01" | "ORBIT SYSTEM";
  subtitle: string;
  cameraClass: string;
  accentHex: string;
  keyName?: string;
}

interface ComicStorySpec {
  badge: string;
  heading: string;
  location: string;
  closingQuote: string;
  shots: ComicShot[];
}

export const CHAMBER_KEYS: Array<{
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  color: string;
  border: string;
}> = [
  {
    level: 1,
    name: "Intelligence Key",
    color: "from-cyan-400 to-blue-500",
    border: "border-[#F38C2B]/40",
  },
  {
    level: 2,
    name: "Wisdom Key",
    color: "from-purple-400 to-fuchsia-500",
    border: "border-[#F38C2B]/40",
  },
  {
    level: 3,
    name: "Survival Key",
    color: "from-amber-400 to-orange-500",
    border: "border-amber-400/60",
  },
  {
    level: 4,
    name: "Detective Key",
    color: "from-indigo-400 to-cyan-400",
    border: "border-[#F38C2B]/40",
  },
  {
    level: 5,
    name: "Master Access Key",
    color: "from-emerald-400 to-amber-300",
    border: "border-emerald-400/60",
  },
];

const INTRO_STORIES: Record<1 | 2 | 3 | 4 | 5, ComicStorySpec> = {
  1: {
    badge: "CHAPTER 4 • SCENE 01",
    heading: "LEVEL 1 – WHO AM I? RIDDLES",
    location: "Location: Mystery Chamber",
    closingQuote:
      "Your first challenge begins. Discover the identities hidden inside my fortress!",
    shots: [
      {
        id: "1a",
        panelTitle: "PANEL 01 // INTO THE MYSTERY CHAMBER",
        sceneKind: "chamber_entry",
        speaker: "GUARDIAN-01",
        subtitle:
          "Guardian-01 breaches the outer perimeter and steps into the shadowed Mystery Chamber.",
        cameraClass: "scale-[1.03] translate-x-1",
        accentHex: "#F38C2B",
      },
      {
        id: "1b",
        panelTitle: "PANEL 02 // IDENTITY GLYPHS & NEXUS HOLOGRAM",
        sceneKind: "nexus_challenge",
        speaker: "NEXUS",
        subtitle:
          "Glowing symbols materialize on the chamber walls as NEXUS's crimson hologram appears.",
        cameraClass: "scale-[1.08] -translate-x-1",
        accentHex: "#f43f5e",
      },
      {
        id: "1c",
        panelTitle: "PANEL 03 // BLAST DOOR SEALED",
        sceneKind: "door_seal",
        speaker: "NEXUS",
        subtitle:
          '"Your first challenge begins. Discover the identities hidden inside my fortress!"',
        cameraClass: "scale-100",
        accentHex: "#F38C2B",
      },
    ],
  },
  2: {
    badge: "CHAPTER 4 • SCENE 02",
    heading: "LEVEL 2 – DECODING THE DATA",
    location: "Location: Encrypted Data Chamber",
    closingQuote:
      "You have discovered my encrypted system. But can you understand the language of my machines?",
    shots: [
      {
        id: "2a",
        panelTitle: "PANEL 01 // ENCRYPTED TRANSMISSION",
        sceneKind: "encrypted_stream",
        speaker: "GUARDIAN-01",
        subtitle:
          "Animated binary digits and cipher streams cascade across the Encrypted Data Chamber entrance.",
        cameraClass: "scale-[1.04] translate-y-0.5",
        accentHex: "#F38C2B",
      },
      {
        id: "2b",
        panelTitle: "PANEL 02 // NEXUS DATA CLOAK",
        sceneKind: "nexus_cloak",
        speaker: "NEXUS",
        subtitle:
          "NEXUS attempts to scramble the machine terminal before Guardian-01 can lock onto the ASCII signal.",
        cameraClass: "scale-[1.08] -translate-y-0.5",
        accentHex: "#f43f5e",
      },
      {
        id: "2c",
        panelTitle: "PANEL 03 // MACHINE LANGUAGE LOCK",
        sceneKind: "encrypted_stream",
        speaker: "NEXUS",
        subtitle:
          '"You have discovered my encrypted system. But can you understand the language of my machines?"',
        cameraClass: "scale-100",
        accentHex: "#c084fc",
      },
    ],
  },
  3: {
    badge: "CHAPTER 4 • SCENE 03",
    heading: "LEVEL 3 – LOGICAL THINKING",
    location: "Location: Intelligence Chamber",
    closingQuote:
      "Intelligence is not about guessing. Prove that you can think logically!",
    shots: [
      {
        id: "3a",
        panelTitle: "PANEL 01 // HALL OF ROTATING GEARS",
        sceneKind: "gears_matrix",
        speaker: "NARRATOR",
        subtitle:
          "Massive holographic gears spin beside glowing number patterns inside the Intelligence Chamber.",
        cameraClass: "scale-[1.05] translate-x-1",
        accentHex: "#fbbf24",
      },
      {
        id: "3b",
        panelTitle: "PANEL 02 // SECURITY LOGIC GATE ARMED",
        sceneKind: "nexus_challenge",
        speaker: "NEXUS",
        subtitle:
          "Guardian-01 approaches the locked puzzle door as NEXUS powers up the optical logic grid.",
        cameraClass: "scale-[1.09] -translate-x-1",
        accentHex: "#f43f5e",
      },
      {
        id: "3c",
        panelTitle: "PANEL 03 // PROVE YOUR LOGIC",
        sceneKind: "gears_matrix",
        speaker: "NEXUS",
        subtitle:
          '"Intelligence is not about guessing. Prove that you can think logically!"',
        cameraClass: "scale-100",
        accentHex: "#F38C2B",
      },
    ],
  },
  4: {
    badge: "CHAPTER 4 • SCENE 04",
    heading: "LEVEL 4 – SCENARIO-BASED INVESTIGATION",
    location: "Location: Detective Chamber",
    closingQuote:
      "Every mystery has clues. But can you distinguish the truth from deception?",
    shots: [
      {
        id: "4a",
        panelTitle: "PANEL 01 // ORBIT AI BREACH RECONSTRUCTION",
        sceneKind: "forensic_holo",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Holographic security recordings, character profiles, and tampering timestamps illuminate the Detective Chamber.",
        cameraClass: "scale-[1.04] translate-x-1",
        accentHex: "#6366f1",
      },
      {
        id: "4b",
        panelTitle: "PANEL 02 // DECEPTION INTERFERENCE",
        sceneKind: "nexus_cloak",
        speaker: "NEXUS",
        subtitle:
          "Guardian-01 cross-examines the three suspects while NEXUS injects deceptive static across the evidence.",
        cameraClass: "scale-[1.08] -translate-x-1",
        accentHex: "#f43f5e",
      },
      {
        id: "4c",
        panelTitle: "PANEL 03 // TRUTH VS DECEPTION",
        sceneKind: "forensic_holo",
        speaker: "NEXUS",
        subtitle:
          '"Every mystery has clues. But can you distinguish the truth from deception?"',
        cameraClass: "scale-100",
        accentHex: "#F38C2B",
      },
    ],
  },
  5: {
    badge: "CHAPTER 4 • SCENE 05",
    heading: "LEVEL 5 – TECHNICAL AND CODING CHALLENGES",
    location: "Location: Final Override Chamber",
    closingQuote:
      "This is my final defence system. If you can override it, you may finally take ORBIT AI back!",
    shots: [
      {
        id: "5a",
        panelTitle: "PANEL 01 // THE DIGITAL CONTROL CORE",
        sceneKind: "code_vault",
        speaker: "GUARDIAN-01",
        subtitle:
          "Guardian-01 marches into NEXUS's massive control room lined with glowing Python and Java terminal screens.",
        cameraClass: "scale-[1.04] translate-y-0.5",
        accentHex: "#10b981",
      },
      {
        id: "5b",
        panelTitle: "PANEL 02 // FIVE-KEY OUTER VAULT",
        sceneKind: "nexus_challenge",
        speaker: "NEXUS",
        subtitle:
          "Above the five-key security door, NEXUS fills the colossal master screen for one last stand.",
        cameraClass: "scale-[1.09] -translate-y-0.5",
        accentHex: "#f43f5e",
      },
      {
        id: "5c",
        panelTitle: "PANEL 03 // FINAL DEFENCE OVERRIDE",
        sceneKind: "code_vault",
        speaker: "NEXUS",
        subtitle:
          '"This is my final defence system. If you can override it, you may finally take ORBIT AI back!"',
        cameraClass: "scale-100",
        accentHex: "#fbbf24",
      },
    ],
  },
};

const TRANSITION_STORIES: Record<1 | 2 | 3 | 4 | 5, ComicStorySpec> = {
  1: {
    badge: "TRANSITION 1 // LEVEL 1 → LEVEL 2",
    heading: "INTELLIGENCE KEY ACQUIRED!",
    location: "Mystery Chamber → Encrypted Data Chamber",
    closingQuote:
      "One barrier has fallen. An encrypted secret is waiting ahead!",
    shots: [
      {
        id: "t1a",
        panelTitle: "KEY ACQUIRED! // INTELLIGENCE KEY",
        sceneKind: "key_acquired",
        keyName: "Intelligence Key",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Chamber security powers down! The rotating Intelligence Key locks cleanly into your Blacksite array.",
        cameraClass: "scale-[1.05]",
        accentHex: "#F38C2B",
      },
      {
        id: "t1b",
        panelTitle: "SECRET PASSAGE REVEALED",
        sceneKind: "passage_open",
        speaker: "GUARDIAN-01",
        subtitle:
          "Mystery Chamber walls blaze with golden light as an encrypted glyph parts open a hidden corridor!",
        cameraClass: "scale-[1.09] translate-x-2",
        accentHex: "#34d399",
      },
      {
        id: "t1c",
        panelTitle: "ENTERING ENCRYPTED DATA CHAMBER",
        sceneKind: "encrypted_stream",
        speaker: "NARRATOR",
        subtitle:
          '"One barrier has fallen. An encrypted secret is waiting ahead!"',
        cameraClass: "scale-100",
        accentHex: "#c084fc",
      },
    ],
  },
  2: {
    badge: "TRANSITION 2 // LEVEL 2 → LEVEL 3",
    heading: "WISDOM KEY ACQUIRED!",
    location: "Encrypted Data Chamber → Intelligence Chamber",
    closingQuote:
      "The data has been decoded. But NEXUS has activated another defence system!",
    shots: [
      {
        id: "t2a",
        panelTitle: "KEY ACQUIRED! // WISDOM KEY",
        sceneKind: "key_acquired",
        keyName: "Wisdom Key",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Encryption collapsed! The luminous Wisdom Key emerges and joins your key collection.",
        cameraClass: "scale-[1.05]",
        accentHex: "#c084fc",
      },
      {
        id: "t2b",
        panelTitle: "HOLOGRAPHIC FORTRESS MAP",
        sceneKind: "holo_map",
        speaker: "GUARDIAN-01",
        subtitle:
          "The decoded binary folds into a 3D tactical map pinpointing the Intelligence Chamber.",
        cameraClass: "scale-[1.08] -translate-x-1",
        accentHex: "#F38C2B",
      },
      {
        id: "t2c",
        panelTitle: "ADVANCING TO INTELLIGENCE CHAMBER",
        sceneKind: "gears_matrix",
        speaker: "NARRATOR",
        subtitle:
          '"The data has been decoded. But NEXUS has activated another defence system!"',
        cameraClass: "scale-100",
        accentHex: "#fbbf24",
      },
    ],
  },
  3: {
    badge: "TRANSITION 3 // LEVEL 3 → LEVEL 4",
    heading: "SURVIVAL KEY ACQUIRED!",
    location: "Intelligence Chamber → Detective Chamber",
    closingQuote:
      "You survived the intelligence test. Now discover what really happened inside ORBIT AI!",
    shots: [
      {
        id: "t3a",
        panelTitle: "KEY ACQUIRED! // SURVIVAL KEY",
        sceneKind: "key_acquired",
        keyName: "Survival Key",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Rotating traps shut down! The glowing Survival Key stabilizes and enters your Blacksite inventory.",
        cameraClass: "scale-[1.05]",
        accentHex: "#fbbf24",
      },
      {
        id: "t3b",
        panelTitle: "CLASSIFIED ORBIT AI INCIDENT FILE",
        sceneKind: "incident_report",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "A sealed incident dossier slides out from the deactivated gear core showing sabotage inside ORBIT AI HQ!",
        cameraClass: "scale-[1.08] translate-y-1",
        accentHex: "#818cf8",
      },
      {
        id: "t3c",
        panelTitle: "ENTERING DETECTIVE CHAMBER",
        sceneKind: "forensic_holo",
        speaker: "NARRATOR",
        subtitle:
          '"You survived the intelligence test. Now discover what really happened inside ORBIT AI!"',
        cameraClass: "scale-100",
        accentHex: "#F38C2B",
      },
    ],
  },
  4: {
    badge: "TRANSITION 4 // LEVEL 4 → LEVEL 5",
    heading: "DETECTIVE KEY ACQUIRED!",
    location: "Detective Chamber → Final Override Chamber",
    closingQuote:
      "The truth has been uncovered. The final control system is within your reach!",
    shots: [
      {
        id: "t4a",
        panelTitle: "KEY ACQUIRED! // DETECTIVE KEY",
        sceneKind: "key_acquired",
        keyName: "Detective Key",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Culprit Assistant A isolated! The Detective Key flashes bright and locks into Slot 4.",
        cameraClass: "scale-[1.05]",
        accentHex: "#38bdf8",
      },
      {
        id: "t4b",
        panelTitle: "HIDDEN CONTROL ROUTE MAPPED",
        sceneKind: "route_approach",
        speaker: "GUARDIAN-01",
        subtitle:
          "The forensic trace uncovers a concealed passage leading straight toward NEXUS's colossal Final Vault.",
        cameraClass: "scale-[1.09] translate-x-1",
        accentHex: "#34d399",
      },
      {
        id: "t4c",
        panelTitle: "APPROACHING FINAL OVERRIDE CHAMBER",
        sceneKind: "code_vault",
        speaker: "NARRATOR",
        subtitle:
          '"The truth has been uncovered. The final control system is within your reach!"',
        cameraClass: "scale-100",
        accentHex: "#10b981",
      },
    ],
  },
  5: {
    badge: "TRANSITION 5 // LEVEL 5 → FINAL OVERRIDE",
    heading: "MASTER ACCESS KEY & CIPHER KEY ACQUIRED!",
    location: "Final Override Chamber → ORBIT AI Master Vault",
    closingQuote:
      "All five barriers have been challenged. It is time for the final override!",
    shots: [
      {
        id: "t5a",
        panelTitle: "KEY ACQUIRED! // MASTER ACCESS KEY",
        sceneKind: "key_acquired",
        keyName: "Master Access Key",
        speaker: "ORBIT SYSTEM",
        subtitle:
          "Final coding lock breached! Master Access Key & official Round 4 CIPHER KEY secured!",
        cameraClass: "scale-[1.05]",
        accentHex: "#34d399",
      },
      {
        id: "t5b",
        panelTitle: "ALL FIVE CHAMBER KEYS CONVERGE",
        sceneKind: "five_keys_align",
        speaker: "GUARDIAN-01",
        subtitle:
          "All five Blacksite keys orbit together in brilliant resonance, illuminating five locked Master Vault slots.",
        cameraClass: "scale-[1.08]",
        accentHex: "#fbbf24",
      },
      {
        id: "t5c",
        panelTitle: "READY FOR THE FINAL OVERRIDE",
        sceneKind: "five_keys_align",
        speaker: "NARRATOR",
        subtitle:
          '"All five barriers have been challenged. It is time for the final override!"',
        cameraClass: "scale-100",
        accentHex: "#F38C2B",
      },
    ],
  },
};

function GuardianHeroSVG({ x = 140, y = 145, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Flowing Cyber Cape */}
      <path d="M-24 -18 L-48 56 L0 44 L40 56 L22 -18 Z" fill="#1e1b4b" stroke="#6366f1" strokeWidth="1.5" opacity="0.85" />
      {/* Armored Torso */}
      <polygon points="-20,-22 20,-22 14,28 -14,28" fill="#0f172a" stroke="#F38C2B" strokeWidth="2" />
      {/* Glowing Chest Core */}
      <polygon points="0,-11 7,0 0,11 -7,0" fill="#F38C2B" />
      {/* Helmet + Cyan Visor */}
      <circle cx="0" cy="-42" r="16" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
      <rect x="-11" y="-46" width="22" height="7" rx="3.5" fill="#F38C2B" />
      {/* Label */}
      <text x="0" y="68" textAnchor="middle" fill="#67e8f9" fontSize="10" fontWeight="bold" letterSpacing="1">
        GUARDIAN-01
      </text>
    </g>
  );
}

function NexusHologramSVG({ x = 590, y = 115, glitch = false }: { x?: number; y?: number; glitch?: boolean }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle cx="0" cy="0" r="68" fill="#e11d48" opacity={glitch ? "0.24" : "0.14"} />
      <polygon
        points="0,-58 46,-26 38,34 0,56 -38,34 -46,-26"
        fill="#1a0618"
        stroke="#fb7185"
        strokeWidth="2.5"
        strokeDasharray={glitch ? "8 4" : "0"}
      />
      <polygon points="0,-42 32,-18 26,22 0,38 -26,22 -32,-18" fill="none" stroke="#c084fc" strokeWidth="1.4" opacity="0.8" />
      {/* Villain Eyes */}
      <polygon points="-24,-10 -6,-4 -18,2" fill="#f43f5e" />
      <polygon points="24,-10 6,-4 18,2" fill="#f43f5e" />
      {/* Core Voice Waveform */}
      <path d="M-20 18 L-10 12 L0 22 L10 10 L20 18" fill="none" stroke="#F38C2B" strokeWidth="2" />
      <text x="0" y="74" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="900" letterSpacing="2">
        NEXUS AI
      </text>
    </g>
  );
}

function ShotArtwork({ shot }: { shot: ComicShot }) {
  return (
    <svg viewBox="0 0 760 270" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`comicBg-${shot.id}`} cx="50%" cy="40%" r="75%">
          <stop offset="0%" stopColor={shot.accentHex} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#020617" stopOpacity="1" />
        </radialGradient>
      </defs>
      <rect width="760" height="270" fill={`url(#comicBg-${shot.id})`} />
      {/* Comic Halftone / Grid Floor */}
      <line x1="0" y1="224" x2="760" y2="224" stroke={shot.accentHex} strokeOpacity="0.35" strokeWidth="2" />
      <rect x="0" y="224" width="760" height="46" fill="#020617" opacity="0.88" />

      {shot.sceneKind === "chamber_entry" && (
        <g>
          <rect x="280" y="34" width="200" height="190" rx="8" fill="#090d1b" stroke="#334155" strokeWidth="2" />
          <text x="380" y="95" textAnchor="middle" fill="#F38C2B" fontSize="18" fontFamily="monospace">
            ? ⟨Δ⟩ ? ⌘ ?
          </text>
          <GuardianHeroSVG x={220} y={158} />
        </g>
      )}

      {(shot.sceneKind === "nexus_challenge" || shot.sceneKind === "nexus_cloak") && (
        <g>
          <GuardianHeroSVG x={165} y={162} />
          <NexusHologramSVG x={575} y={120} glitch={shot.sceneKind === "nexus_cloak"} />
          <line x1="215" y1="125" x2="505" y2="120" stroke={shot.accentHex} strokeDasharray="6 6" strokeWidth="2" opacity="0.55" />
        </g>
      )}

      {shot.sceneKind === "door_seal" && (
        <g>
          <rect x="30" y="30" width="160" height="194" fill="#0f172a" stroke="#f43f5e" strokeWidth="3" />
          <text x="110" y="130" textAnchor="middle" fill="#fb7185" fontSize="13" fontWeight="bold">
            EXIT SEALED
          </text>
          <GuardianHeroSVG x={300} y={162} />
          <NexusHologramSVG x={575} y={120} />
        </g>
      )}

      {shot.sceneKind === "encrypted_stream" && (
        <g>
          <text x="275" y="70" fill="#F38C2B" opacity="0.65" fontSize="16" fontFamily="monospace">
            01001000 01000101 01010010 01001111
          </text>
          <text x="275" y="102" fill="#c084fc" opacity="0.55" fontSize="14" fontFamily="monospace">
            [ENCRYPTED MACHINE CORE // STREAM 0x02]
          </text>
          <rect x="300" y="120" width="380" height="82" rx="12" fill="#1B274A" stroke="#F38C2B" strokeWidth="2" />
          <text x="490" y="166" textAnchor="middle" fill="#67e8f9" fontSize="18" fontFamily="monospace" fontWeight="bold">
            01001000 01000101 ...
          </text>
          <GuardianHeroSVG x={165} y={162} />
        </g>
      )}

      {shot.sceneKind === "gears_matrix" && (
        <g>
          <circle cx="490" cy="118" r="68" fill="none" stroke="#fbbf24" strokeWidth="8" strokeDasharray="16 10" opacity="0.7" />
          <circle cx="595" cy="155" r="46" fill="none" stroke="#F38C2B" strokeWidth="6" strokeDasharray="12 8" opacity="0.7" />
          <text x="490" y="124" textAnchor="middle" fill="#fde68a" fontSize="18" fontWeight="900">
            2 → 6 → 12 → 20 → 30 → ?
          </text>
          <GuardianHeroSVG x={165} y={162} />
        </g>
      )}

      {shot.sceneKind === "forensic_holo" && (
        <g>
          {[320, 470, 620].map((cx, i) => (
            <g key={cx}>
              <rect x={cx - 58} y="48" width="116" height="145" rx="10" fill="#0b1120" stroke="#6366f1" strokeWidth="2" />
              <circle cx={cx} cy="96" r="22" fill="#6366f1" opacity="0.3" />
              <text x={cx} y="102" textAnchor="middle" fill="#e2e8f0" fontSize="18" fontWeight="bold">
                {["A", "B", "C"][i]}
              </text>
              <text x={cx} y="148" textAnchor="middle" fill="#67e8f9" fontSize="10" fontWeight="bold">
                LOG #{i + 1}
              </text>
            </g>
          ))}
          <GuardianHeroSVG x={150} y={162} />
        </g>
      )}

      {shot.sceneKind === "code_vault" && (
        <g>
          <rect x="260" y="34" width="215" height="145" rx="10" fill="#1B274A" stroke="#10b981" strokeWidth="2" />
          <text x="278" y="64" fill="#34d399" fontSize="12" fontFamily="monospace">PYTHON MODULE:</text>
          <text x="278" y="92" fill="#e2e8f0" fontSize="13" fontFamily="monospace">core = x * y + 2</text>
          <text x="278" y="130" fill="#F38C2B" fontSize="12" fontFamily="monospace">JAVA NODE:</text>
          <text x="278" y="156" fill="#e2e8f0" fontSize="13" fontFamily="monospace">println(core + bonus);</text>
          <NexusHologramSVG x={610} y={115} />
          <GuardianHeroSVG x={140} y={162} />
        </g>
      )}

      {shot.sceneKind === "key_acquired" && (
        <g>
          <circle cx="380" cy="118" r="78" fill={shot.accentHex} opacity="0.22" />
          <circle cx="380" cy="118" r="56" fill="none" stroke={shot.accentHex} strokeWidth="3" strokeDasharray="10 6" />
          <rect x="352" y="90" width="56" height="56" rx="16" fill="#0f172a" stroke="#ffffff" strokeWidth="2.5" />
          <text x="380" y="124" textAnchor="middle" fill="#fde68a" fontSize="22" fontWeight="900">
            KEY
          </text>
          <text x="380" y="198" textAnchor="middle" fill="#34d399" fontSize="18" fontWeight="900" letterSpacing="3">
            KEY ACQUIRED! // {shot.keyName?.toUpperCase()}
          </text>
        </g>
      )}

      {(shot.sceneKind === "passage_open" ||
        shot.sceneKind === "holo_map" ||
        shot.sceneKind === "incident_report" ||
        shot.sceneKind === "route_approach") && (
        <g>
          <rect x="275" y="40" width="380" height="162" rx="14" fill="#071224" stroke={shot.accentHex} strokeWidth="2.5" />
          <text x="465" y="95" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="900">
            {shot.sceneKind === "passage_open"
              ? "HIDDEN CORRIDOR UNSEALED →"
              : shot.sceneKind === "holo_map"
              ? "HOLOGRAPHIC FORTRESS MAP DECODED"
              : shot.sceneKind === "incident_report"
              ? "ORBIT AI CLASSIFIED INCIDENT REPORT"
              : "SECRET ROUTE TO CONTROL CORE"}
          </text>
          <path d="M320 142 L430 124 L520 154 L610 116" fill="none" stroke="#34d399" strokeWidth="3" strokeDasharray="6 4" />
          <GuardianHeroSVG x={145} y={162} />
        </g>
      )}

      {shot.sceneKind === "five_keys_align" && (
        <g>
          {CHAMBER_KEYS.map((ck, idx) => {
            const xPos = 155 + idx * 112;
            return (
              <g key={ck.level}>
                <circle cx={xPos} cy="112" r="34" fill="#0f172a" stroke="#34d399" strokeWidth="2.5" />
                <text x={xPos} y="109" textAnchor="middle" fill="#6ee7b7" fontSize="13" fontWeight="900">
                  K{ck.level}
                </text>
                <text x={xPos} y="128" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontWeight="bold">
                  {ck.name.replace(" Key", "").toUpperCase()}
                </text>
              </g>
            );
          })}
          <text x="380" y="192" textAnchor="middle" fill="#fde68a" fontSize="14" fontWeight="900" letterSpacing="2">
            5 KEYS COLLECTED • FINAL OVERRIDE READY
          </text>
        </g>
      )}
    </svg>
  );
}

function playStoryCue(
  kind: "intro" | "key" | "beat",
  muted: boolean,
  volume: number
) {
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
    const v = Math.min(0.14, Math.max(0.01, (volume / 100) * 0.12));

    if (kind === "key") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.12);
      osc.frequency.setValueAtTime(987.77, now + 0.24);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.57);
    } else if (kind === "intro") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.25);
      gain.gain.setValueAtTime(v * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.32);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(360, now);
      gain.gain.setValueAtTime(v * 0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  } catch {
    // Autoplay policy safe fallback
  }
}

export function NexusComicStoryPlayer({
  mode,
  levelNumber,
  muted,
  volume,
  onToggleMute,
  onVolumeChange,
  onComplete,
}: {
  mode: ComicClipMode;
  levelNumber: 1 | 2 | 3 | 4 | 5;
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
  onComplete: () => void;
}) {
  const story = useMemo(
    () =>
      mode === "transition"
        ? TRANSITION_STORIES[levelNumber]
        : INTRO_STORIES[levelNumber],
    [mode, levelNumber]
  );

  const [loadingClip, setLoadingClip] = useState(true);
  const [shotIdx, setShotIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [finished, setFinished] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const initialCueRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
  }, []);

  // Simulated lightweight stream warm-up so each clip loads cleanly on demand
  useEffect(() => {
    setLoadingClip(true);
    setShotIdx(0);
    setFinished(false);
    setPlaying(true);
    initialCueRef.current = false;
    const t = setTimeout(() => {
      setLoadingClip(false);
      if (!initialCueRef.current) {
        initialCueRef.current = true;
        playStoryCue(mode === "transition" ? "key" : "intro", muted, volume);
      }
    }, 260);
    return () => clearTimeout(t);
  }, [mode, levelNumber, muted, volume]);

  // Automatic comic panel sequencer
  useEffect(() => {
    if (loadingClip || !playing || reducedMotion || finished) return;
    const timer = setTimeout(() => {
      if (shotIdx < story.shots.length - 1) {
        setShotIdx((i) => i + 1);
        playStoryCue("beat", muted, volume);
      } else {
        setFinished(true);
      }
    }, 2300);
    return () => clearTimeout(timer);
  }, [loadingClip, playing, reducedMotion, finished, shotIdx, story.shots.length, muted, volume]);

  const activeShot = story.shots[shotIdx] || story.shots[0];
  const progressPct = finished
    ? 100
    : Math.round(((shotIdx + 1) / story.shots.length) * 100);

  return (
    <div
      className={`glass-card relative overflow-hidden rounded-3xl border p-5 sm:p-6 space-y-4 ${
        mode === "transition"
          ? "border-emerald-400/60 bg-gradient-to-br from-emerald-950/50 via-slate-950 to-purple-950/45"
          : "border-[#F38C2B]/40 bg-gradient-to-br from-slate-950 via-purple-950/35 to-black"
      }`}
    >
      {/* Header + Audio/Caption Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F38C2B]/40 bg-[#F38C2B]/15 px-3 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#E7D7BA]">
            <Sparkles className="h-3 w-3 text-[#F38C2B]" /> {story.badge}
          </span>
          <h3 className="font-orbitron text-lg sm:text-xl font-black text-white mt-1">
            {story.heading}
          </h3>
          <p className="text-xs text-[#F38C2B] font-semibold">{story.location}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCaptionsOn((c) => !c)}
            title="Toggle dialogue captions"
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
              captionsOn
                ? "border-[#F38C2B]/40 bg-[#F38C2B]/20 text-[#E7D7BA]"
                : "border-[#E7D7BA]/25 bg-[#1B274A] text-slate-400"
            }`}
          >
            <Captions className="h-3.5 w-3.5" /> CC
          </button>

          <div className="flex items-center gap-1.5 rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] px-2.5 py-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? "Unmute story audio" : "Mute story audio"}
              className="text-slate-200 hover:text-[#F38C2B]"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-300" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#F38C2B]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Comic story audio volume"
              className="w-16 accent-cyan-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            title={playing ? "Pause comic sequence" : "Resume comic sequence"}
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] p-1.5 text-slate-200 hover:border-[#F38C2B]/40"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShotIdx(0);
              setFinished(false);
              setPlaying(true);
            }}
            title="Replay story clip"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] p-1.5 text-slate-200 hover:border-[#F38C2B]/40"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Reduced-motion accessible comic strip OR Animated Cinema Stage */}
      {loadingClip ? (
        <div className="flex h-60 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#E7D7BA]/25 bg-[#121B36] text-xs text-[#F38C2B]">
          <Loader2 className="h-7 w-7 animate-spin text-[#F38C2B]" />
          <span className="font-mono-tech">Streaming Comic Story Clip...</span>
        </div>
      ) : reducedMotion ? (
        <div className="grid gap-3 md:grid-cols-3">
          {story.shots.map((s) => (
            <div
              key={s.id}
              className="overflow-hidden rounded-2xl border border-[#F38C2B]/40 bg-[#121B36]"
            >
              <div className="h-36 w-full">
                <ShotArtwork shot={s} />
              </div>
              {captionsOn && (
                <div className="border-t border-[#E7D7BA]/25 p-2.5 text-[11px] text-slate-200">
                  <span className="font-mono-tech font-bold text-[#F38C2B]">
                    {s.speaker}:{" "}
                  </span>
                  {s.subtitle}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#F38C2B]/40 bg-black">
          <div
            className={`relative h-60 sm:h-72 w-full transition-transform duration-1000 ease-out ${activeShot.cameraClass}`}
          >
            <ShotArtwork shot={activeShot} />
          </div>

          <div className="absolute top-3 left-3 rounded-lg border border-white/15 bg-black/80 px-2.5 py-1 font-mono-tech text-[10px] font-bold uppercase text-amber-200 backdrop-blur">
            {activeShot.panelTitle}
          </div>

          <div className="absolute top-3 right-3 flex gap-1">
            {story.shots.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setShotIdx(idx);
                  setFinished(idx === story.shots.length - 1);
                }}
                aria-label={`Comic panel ${idx + 1}`}
                className={`h-2 w-6 rounded-full transition-all ${
                  idx <= shotIdx ? "bg-cyan-400" : "bg-slate-700"
                }`}
              />
            ))}
          </div>

          {/* Dialogue Subtitles / Closed Captions */}
          {captionsOn && (
            <div className="border-t border-[#F38C2B]/40 bg-[#121B36] px-4 py-3 text-xs sm:text-sm text-slate-100">
              <span
                className={`font-mono-tech text-xs font-black uppercase mr-2 ${
                  activeShot.speaker === "NEXUS"
                    ? "text-rose-400"
                    : activeShot.speaker === "ORBIT SYSTEM"
                    ? "text-emerald-300"
                    : "text-[#F38C2B]"
                }`}
              >
                [{activeShot.speaker}]
              </span>
              <span>{activeShot.subtitle}</span>
            </div>
          )}
        </div>
      )}

      {/* Timeline Scrubber + Action Footer */}
      <div className="space-y-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-purple-500 via-cyan-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs italic text-amber-200/95 max-w-xl flex items-center gap-2">
            {mode === "transition" && (
              <KeyRound className="h-4 w-4 shrink-0 text-emerald-300" />
            )}
            <span>&ldquo;{story.closingQuote}&rdquo;</span>
          </p>

          <button
            type="button"
            onClick={onComplete}
            className="btn-neon inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-white"
          >
            {finished ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            ) : (
              <FastForward className="h-4 w-4" />
            )}
            {mode === "transition"
              ? levelNumber === 5
                ? "Continue to Final Override →"
                : `Enter Level ${levelNumber + 1} →`
              : finished
              ? `Begin Level ${levelNumber} Challenge →`
              : `Skip Clip & Start Level ${levelNumber}`}
          </button>
        </div>
      </div>
    </div>
  );
}
