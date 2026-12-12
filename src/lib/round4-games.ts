export type Round4GameKey =
  | "bridge_builder"
  | "robot_rescue"
  | "bomb_defuse"
  | "final_boss";

export type BridgeBlockType = "beam" | "wood" | "pillar" | "spring" | "steel" | "broken";
export type RobotCommand = "UP" | "DOWN" | "LEFT" | "RIGHT";

export interface Round4ChallengePublic {
  game_number: 1 | 2 | 3 | 4;
  game_key: Round4GameKey;
  challenge_number: 1 | 2 | 3 | 4 | 5;
  title: string;
  difficulty: "easy" | "tricky";
  points: number;
  instruction: string;
  hint: string;
  // Game-specific safe public config (no secret answers for puzzles/riddles/wires)
  bridge?: {
    slots: Array<{
      id: string;
      label: string;
      hazard: "open" | "deep_pit" | "lava" | "high_cliff";
      badge: string;
    }>;
    palette: Array<{
      type: BridgeBlockType;
      label: string;
      emoji: string;
      desc: string;
    }>;
  };
  robot?: {
    rows: number;
    cols: number;
    start: [number, number];
    goal: [number, number];
    walls: [number, number][];
    keys: [number, number][];
    maxCommands: number;
  };
  bomb?: {
    puzzleType: "wires" | "sequence" | "simon" | "switches" | "decoder";
    timerSeconds: number;
    wires?: Array<{ color: string; hex: string; label: string }>;
    wireRule?: string;
    sequence?: {
      display: Array<number | null>;
      choices: number[];
      slotsCount: number;
    };
    simon?: {
      pads: Array<{ id: string; label: string; colorClass: string }>;
      flashSequence: string[];
    };
    switches?: {
      labels: Array<{ id: string; name: string; color: string }>;
      rules: string[];
    };
    decoder?: {
      legend: Array<{ icon: string; name: string; value: number }>;
      clocks: Array<{ label: string; formula: string }>;
    };
  };
  boss?: {
    miniGameType: "sequence_code" | "pattern_matrix" | "element_match" | "visual_riddle" | "hyper_combo";
    bossDialogue: string;
    sequenceCards?: Array<{ id: string; label: string; icon: string }>;
    patternGrid?: string[]; // 9 cells where "?" is missing
    patternOptions?: Array<{ id: string; label: string; symbol: string }>;
    matchOrbs?: Array<{ id: string; label: string; icon: string; color: string }>;
    matchShields?: Array<{ id: string; label: string; icon: string; clue: string }>;
    riddleQuestion?: string;
    riddleCards?: Array<{ id: string; label: string; icon: string }>;
    comboClue?: string;
    comboPads?: Array<{ id: string; label: string; icon: string; colorClass: string }>;
  };
}

export interface Round4GameMeta {
  game_number: 1 | 2 | 3 | 4;
  game_key: Round4GameKey;
  title: string;
  emoji: string;
  subtitle: string;
  themeColor: string;
  challenges: Round4ChallengePublic[];
}

interface BridgeRule {
  slotRules: Array<(block: BridgeBlockType) => boolean>;
  failMessages: string[];
  winComment: string;
}

interface ChallengeSecret {
  bridge?: BridgeRule;
  robot?: {
    rows: number;
    cols: number;
    start: [number, number];
    goal: [number, number];
    walls: [number, number][];
    keys: [number, number][];
    maxCommands: number;
  };
  bomb?: {
    wireOrder?: string[];
    sequenceAnswers?: number[];
    simonPattern?: string[];
    switchTargets?: Record<string, boolean>;
    decoderCode?: number[];
  };
  boss?: {
    sequenceOrder?: string[];
    choiceId?: string;
    elementMatches?: Record<string, string>; // shieldId -> orbId
    comboOrder?: string[];
  };
  winComment: string;
}

const BRIDGE_PALETTE_ALL: NonNullable<Round4ChallengePublic["bridge"]>["palette"] = [
  { type: "wood", label: "Timber Plank", emoji: "🪵", desc: "Light & easy span" },
  { type: "beam", label: "Cyber Beam", emoji: "🟦", desc: "Solid standard girder" },
  { type: "steel", label: "Flame-Steel", emoji: "🛡️", desc: "Heat-proof over lava" },
  { type: "pillar", label: "Support Pillar", emoji: "🏛️", desc: "Holds deep pits steady" },
  { type: "spring", label: "Bounce Pad", emoji: "🌀", desc: "Launches onto high cliffs" },
  { type: "broken", label: "Cracked Crate", emoji: "⚠️", desc: "Wobbly! Avoid using" },
];

export const ROUND4_GAMES: Round4GameMeta[] = [
  {
    game_number: 1,
    game_key: "bridge_builder",
    title: "Bridge Builder",
    emoji: "🧱",
    subtitle: "Drag & snap blocks to help Astro-Bot cross 5 wild gaps!",
    themeColor: "amber",
    challenges: [
      {
        game_number: 1,
        game_key: "bridge_builder",
        challenge_number: 1,
        title: "First Crossing",
        difficulty: "easy",
        points: 10,
        instruction: "Drag any 2 sturdy blocks (Timber Plank or Cyber Beam) across the Neon River — avoid the Cracked Crate!",
        hint: "Timber Planks and Cyber Beams both hold! Never place the Cracked Crate.",
        bridge: {
          slots: [
            { id: "s1", label: "Left Span", hazard: "open", badge: "River Gap" },
            { id: "s2", label: "Right Span", hazard: "open", badge: "River Gap" },
          ],
          palette: [BRIDGE_PALETTE_ALL[0], BRIDGE_PALETTE_ALL[1], BRIDGE_PALETTE_ALL[5]],
        },
      },
      {
        game_number: 1,
        game_key: "bridge_builder",
        challenge_number: 2,
        title: "Deep Pit Support",
        difficulty: "easy",
        points: 10,
        instruction: "The center is a Deep Pit! Place a Support Pillar in the middle slot and solid beams on both sides.",
        hint: "Left: Timber/Beam | Center: Support Pillar | Right: Timber/Beam.",
        bridge: {
          slots: [
            { id: "s1", label: "West Edge", hazard: "open", badge: "Solid Span" },
            { id: "s2", label: "Center Pit", hazard: "deep_pit", badge: "Needs Support!" },
            { id: "s3", label: "East Edge", hazard: "open", badge: "Solid Span" },
          ],
          palette: [BRIDGE_PALETTE_ALL[0], BRIDGE_PALETTE_ALL[1], BRIDGE_PALETTE_ALL[3], BRIDGE_PALETTE_ALL[5]],
        },
      },
      {
        game_number: 1,
        game_key: "bridge_builder",
        challenge_number: 3,
        title: "Cliff Jump Boost",
        difficulty: "easy",
        points: 10,
        instruction: "Whoa, the exit cliff is up high! Build across the gap and end with a Bounce Pad to leap up!",
        hint: "Use a Bounce Pad on the last slot right next to the high cliff.",
        bridge: {
          slots: [
            { id: "s1", label: "Step 1", hazard: "open", badge: "Walkway" },
            { id: "s2", label: "Step 2", hazard: "open", badge: "Walkway" },
            { id: "s3", label: "Launch Slot", hazard: "high_cliff", badge: "High Cliff Jump!" },
          ],
          palette: [BRIDGE_PALETTE_ALL[0], BRIDGE_PALETTE_ALL[1], BRIDGE_PALETTE_ALL[4]],
        },
      },
      {
        game_number: 1,
        game_key: "bridge_builder",
        challenge_number: 4,
        title: "Magma Vent Span",
        difficulty: "easy",
        points: 10,
        instruction: "Lava bubbles under the middle! Wood will catch fire there — place Flame-Steel over the lava vent!",
        hint: "Slot 2 has a Lava Vent — only Flame-Steel survives the heat!",
        bridge: {
          slots: [
            { id: "s1", label: "Cool Bank", hazard: "open", badge: "Safe Span" },
            { id: "s2", label: "Lava Vent", hazard: "lava", badge: "HOT LAVA! 🔥" },
            { id: "s3", label: "Exit Bank", hazard: "open", badge: "Safe Span" },
          ],
          palette: [BRIDGE_PALETTE_ALL[0], BRIDGE_PALETTE_ALL[1], BRIDGE_PALETTE_ALL[2]],
        },
      },
      {
        game_number: 1,
        game_key: "bridge_builder",
        challenge_number: 5,
        title: "Grand Cyber Canyon",
        difficulty: "tricky",
        points: 10,
        instruction: "4-part engineering puzzle! Match each slot's terrain hazard cleanly to cross the Grand Canyon!",
        hint: "Slot 1: Beam/Wood | Slot 2: Pillar | Slot 3: Flame-Steel | Slot 4: Bounce Pad.",
        bridge: {
          slots: [
            { id: "s1", label: "Entry Span", hazard: "open", badge: "Standard" },
            { id: "s2", label: "Abyss", hazard: "deep_pit", badge: "Deep Pit" },
            { id: "s3", label: "Magma", hazard: "lava", badge: "Lava Jet 🔥" },
            { id: "s4", label: "Tower Ledge", hazard: "high_cliff", badge: "High Cliff" },
          ],
          palette: BRIDGE_PALETTE_ALL,
        },
      },
    ],
  },
  {
    game_number: 2,
    game_key: "robot_rescue",
    title: "Robot Rescue",
    emoji: "🤖",
    subtitle: "Program UP / DOWN / LEFT / RIGHT command queues to rescue Byte!",
    themeColor: "emerald",
    challenges: [
      {
        game_number: 2,
        game_key: "robot_rescue",
        challenge_number: 1,
        title: "First Circuit Path",
        difficulty: "easy",
        points: 10,
        instruction: "Queue commands to guide Byte from START around the wall to the Rescue Pod!",
        hint: "Try moving RIGHT first, then DOWN to reach the glowing Rescue Pod.",
        robot: {
          rows: 4,
          cols: 4,
          start: [0, 0],
          goal: [2, 3],
          walls: [[1, 0], [1, 1], [1, 2]],
          keys: [],
          maxCommands: 8,
        },
      },
      {
        game_number: 2,
        game_key: "robot_rescue",
        challenge_number: 2,
        title: "Cone Slalom",
        difficulty: "easy",
        points: 10,
        instruction: "Weave around the safety cones in an S-curve without bumping any obstacle!",
        hint: "Go DOWN to the bottom-left bend, then snake UP and RIGHT.",
        robot: {
          rows: 4,
          cols: 5,
          start: [0, 0],
          goal: [3, 4],
          walls: [[0, 2], [1, 2], [2, 2], [2, 0], [1, 4]],
          keys: [],
          maxCommands: 10,
        },
      },
      {
        game_number: 2,
        game_key: "robot_rescue",
        challenge_number: 3,
        title: "Grab the Power Key",
        difficulty: "easy",
        points: 10,
        instruction: "The Rescue Pod is locked! Steer over the Golden Key 🔑 first, then head to the Pod 🏁!",
        hint: "Step onto [2, 0] to pick up the key before sliding right to [2, 4].",
        robot: {
          rows: 4,
          cols: 5,
          start: [0, 1],
          goal: [2, 4],
          walls: [[0, 3], [1, 1], [1, 2], [1, 3]],
          keys: [[2, 0]],
          maxCommands: 11,
        },
      },
      {
        game_number: 2,
        game_key: "robot_rescue",
        challenge_number: 4,
        title: "Security Bay Zig-Zag",
        difficulty: "easy",
        points: 10,
        instruction: "Collect the Key inside the top pocket, then zip down to the Exit Pod!",
        hint: "Move RIGHT across the top row to grab the key at [0, 4], then weave down.",
        robot: {
          rows: 5,
          cols: 5,
          start: [0, 0],
          goal: [4, 4],
          walls: [[1, 0], [1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3], [3, 4]],
          keys: [[0, 4]],
          maxCommands: 18,
        },
      },
      {
        game_number: 2,
        game_key: "robot_rescue",
        challenge_number: 5,
        title: "Twin-Key Rescue Core",
        difficulty: "tricky",
        points: 10,
        instruction: "Collect BOTH Golden Keys 🔑 in a smart route (max 18 commands) and reach the Rescue Pod!",
        hint: "Head down to the bottom-left key [4,0] first, cut across Row 3 to the right side, grab [0,4], then straight down to [4,4] (16 steps)!",
        robot: {
          rows: 5,
          cols: 5,
          start: [0, 0],
          goal: [4, 4],
          walls: [[0, 2], [2, 1], [2, 2], [2, 3], [4, 2]],
          keys: [[0, 4], [4, 0]],
          maxCommands: 18,
        },
      },
    ],
  },
  {
    game_number: 3,
    game_key: "bomb_defuse",
    title: "Bomb Defuse",
    emoji: "💣",
    subtitle: "Harmless Cartoon Glitter-Core! Match wires, lights, switches & dials.",
    themeColor: "rose",
    challenges: [
      {
        game_number: 3,
        game_key: "bomb_defuse",
        challenge_number: 1,
        title: "Cartoon Wire Snip",
        difficulty: "easy",
        points: 10,
        instruction: "Snip ONLY the safe wires in the exact order shown on the safety sticker!",
        hint: "Follow the sticker: First BLUE, second GREEN! Do NOT cut Red or Yellow.",
        bomb: {
          puzzleType: "wires",
          timerSeconds: 90,
          wireRule: "Safety Sticker: Snip BLUE first, then GREEN. Never touch RED or YELLOW!",
          wires: [
            { color: "red", hex: "#ef4444", label: "Red Wire" },
            { color: "blue", hex: "#3b82f6", label: "Blue Wire" },
            { color: "green", hex: "#10b981", label: "Green Wire" },
            { color: "yellow", hex: "#f59e0b", label: "Yellow Wire" },
          ],
        },
      },
      {
        game_number: 3,
        game_key: "bomb_defuse",
        challenge_number: 2,
        title: "Glitter Sequence Pad",
        difficulty: "easy",
        points: 10,
        instruction: "Tap the missing numbers on the keypad to fill both [ ? ] slots and complete the pattern!",
        hint: "It doubles each step: 2, 4, 8, 16, 32!",
        bomb: {
          puzzleType: "sequence",
          timerSeconds: 90,
          sequence: {
            display: [2, 4, null, 16, null],
            choices: [6, 8, 10, 24, 32, 64],
            slotsCount: 2,
          },
        },
      },
      {
        game_number: 3,
        game_key: "bomb_defuse",
        challenge_number: 3,
        title: "Flash Light Memory",
        difficulty: "easy",
        points: 10,
        instruction: "Press 'PLAY FLASHES', watch the 4 glowing buttons blink, then tap them back in order!",
        hint: "Use 'PLAY FLASHES' anytime if you want to watch the light order again!",
        bomb: {
          puzzleType: "simon",
          timerSeconds: 90,
          simon: {
            pads: [
              { id: "red", label: "Red", colorClass: "from-rose-500 to-red-600" },
              { id: "cyan", label: "Cyan", colorClass: "from-cyan-400 to-blue-600" },
              { id: "emerald", label: "Green", colorClass: "from-emerald-400 to-green-600" },
              { id: "amber", label: "Gold", colorClass: "from-amber-400 to-orange-500" },
            ],
            flashSequence: ["cyan", "amber", "emerald", "red"],
          },
        },
      },
      {
        game_number: 3,
        game_key: "bomb_defuse",
        challenge_number: 4,
        title: "Logic Toggle Console",
        difficulty: "easy",
        points: 10,
        instruction: "Flip the 4 toggle switches until every safety rule turns true, then press DEFUSE!",
        hint: "Blue = ON, Gold = ON, Green = OFF, Purple = OFF.",
        bomb: {
          puzzleType: "switches",
          timerSeconds: 90,
          switches: {
            labels: [
              { id: "blue", name: "Blue Switch", color: "bg-blue-500" },
              { id: "green", name: "Green Switch", color: "bg-emerald-500" },
              { id: "gold", name: "Gold Switch", color: "bg-amber-400" },
              { id: "purple", name: "Purple Switch", color: "bg-purple-500" },
            ],
            rules: [
              "Rule 1: Turn ON both Blue and Gold.",
              "Rule 2: Keep Green OFF whenever Blue is ON.",
              "Rule 3: Keep Purple OFF at all times.",
            ],
          },
        },
      },
      {
        game_number: 3,
        game_key: "bomb_defuse",
        challenge_number: 5,
        title: "Symbol Gauge Decoder",
        difficulty: "tricky",
        points: 10,
        instruction: "Match each Emoji icon to its number in the legend and dial the 3 gauges to disarm the Glitter Core!",
        hint: "🤖+⚡ = 2+3 = 5 | 🚀-🤖 = 5-2 = 3 | 🏆+🤖 = 4+2 = 6.",
        bomb: {
          puzzleType: "decoder",
          timerSeconds: 120,
          decoder: {
            legend: [
              { icon: "🤖", name: "Bot", value: 2 },
              { icon: "⚡", name: "Zap", value: 3 },
              { icon: "🏆", name: "Cup", value: 4 },
              { icon: "🚀", name: "Rocket", value: 5 },
            ],
            clocks: [
              { label: "Dial 1", formula: "🤖 + ⚡" },
              { label: "Dial 2", formula: "🚀 - 🤖" },
              { label: "Dial 3", formula: "🏆 + 🤖" },
            ],
          },
        },
      },
    ],
  },
  {
    game_number: 4,
    game_key: "final_boss",
    title: "Final Boss Challenge",
    emoji: "🏆",
    subtitle: "Defeat Mega-Glitch Overlord v99 across 5 varied mini-battles!",
    themeColor: "purple",
    challenges: [
      {
        game_number: 4,
        game_key: "final_boss",
        challenge_number: 1,
        title: "Sequence Boot Strike",
        difficulty: "easy",
        points: 10,
        instruction: "Mini-Battle 1 (-20% Boss HP): Arrange the 4 combat cards in smart battle order: Dodge -> Scan -> Charge -> Strike!",
        hint: "Start by dodging the attack, scan the weak point, charge your beam, then strike!",
        boss: {
          miniGameType: "sequence_code",
          bossDialogue: "HAHA! You'll never sort out my laser barrage!",
          sequenceCards: [
            { id: "strike", label: "4. Fire EMP Strike", icon: "💥" },
            { id: "charge", label: "3. Charge Core Beam", icon: "🔋" },
            { id: "dodge", label: "1. Dodge Boss Laser", icon: "💨" },
            { id: "scan", label: "2. Scan Weak Shield", icon: "🔍" },
          ],
        },
      },
      {
        game_number: 4,
        game_key: "final_boss",
        challenge_number: 2,
        title: "Neon Pattern Matrix",
        difficulty: "easy",
        points: 10,
        instruction: "Mini-Battle 2 (-20% Boss HP): Each row has Circle, Triangle, and Star. Click the missing symbol for '?'!",
        hint: "Row 3 already has Star ⭐ and Circle 🔵 — which shape is missing?",
        boss: {
          miniGameType: "pattern_matrix",
          bossDialogue: "My holographic matrix has zero flaws! Bet you can't spot the missing piece!",
          patternGrid: ["🔵", "🔺", "⭐", "🔺", "⭐", "🔵", "⭐", "🔵", "?"],
          patternOptions: [
            { id: "circle", label: "Blue Circle", symbol: "🔵" },
            { id: "triangle", label: "Neon Triangle", symbol: "🔺" },
            { id: "star", label: "Gold Star", symbol: "⭐" },
            { id: "diamond", label: "Purple Gem", symbol: "💎" },
          ],
        },
      },
      {
        game_number: 4,
        game_key: "final_boss",
        challenge_number: 3,
        title: "Elemental Shield Match",
        difficulty: "easy",
        points: 10,
        instruction: "Mini-Battle 3 (-20% Boss HP): Drag or assign each Power Orb onto the matching Boss Shield weakness!",
        hint: "Ice cools Molten, Solar lights up Shadow, Volt shorts out Mech!",
        boss: {
          miniGameType: "element_match",
          bossDialogue: "Three shields up! No ordinary attack gets through!",
          matchOrbs: [
            { id: "ice", label: "Cryo Ice Orb", icon: "❄️", color: "border-cyan-400 bg-cyan-500/20 text-cyan-200" },
            { id: "volt", label: "Hyper Volt Orb", icon: "⚡", color: "border-amber-400 bg-amber-500/20 text-amber-200" },
            { id: "solar", label: "Solar Flare Orb", icon: "☀️", color: "border-orange-400 bg-orange-500/20 text-orange-200" },
          ],
          matchShields: [
            { id: "molten", label: "Molten Flame Shield", icon: "🔥", clue: "Weak to freezing cold" },
            { id: "mech", label: "Metal Mech Shield", icon: "⚙️", clue: "Weak to electric shock" },
            { id: "shadow", label: "Dark Shadow Shield", icon: "🌑", clue: "Weak to bright sunlight" },
          ],
        },
      },
      {
        game_number: 4,
        game_key: "final_boss",
        challenge_number: 4,
        title: "The Overlord's Riddle",
        difficulty: "easy",
        points: 10,
        instruction: "Mini-Battle 4 (-20% Boss HP): Crack the Boss's helmet by tapping the correct illustrated card!",
        hint: "It sits right in front of you when you type code!",
        boss: {
          miniGameType: "visual_riddle",
          bossDialogue: "Solve my favorite human joke or I recharge my batteries!",
          riddleQuestion:
            "\"I have lots of keys that cannot open a single door, space with zero planets, and let you hit Enter without walking in. What am I?\"",
          riddleCards: [
            { id: "keyboard", label: "Keyboard", icon: "⌨️" },
            { id: "piano", label: "Suitcase", icon: "🧳" },
            { id: "rocket", label: "Moon Rocket", icon: "🚀" },
            { id: "lock", label: "Padlock", icon: "🔐" },
          ],
        },
      },
      {
        game_number: 4,
        game_key: "final_boss",
        challenge_number: 5,
        title: "Final Overlord Hyper-Combo",
        difficulty: "tricky",
        points: 10,
        instruction: "FINAL STRIKE (-20% Boss HP -> 0%): Tap the 3 weakness cores in order (FIRE -> ICE -> VOLT) and fire the Victory Strike!",
        hint: "Select Fire 🔥, then Ice ❄️, then Volt ⚡ — then hit UNLEASH VICTORY STRIKE!",
        boss: {
          miniGameType: "hyper_combo",
          bossDialogue: "NOOO! MY ENERGY IS AT 20%! YOU'LL NEVER LAND THE FINAL COMBO!",
          comboClue: "Cracked Core Sequence: 🔥 Melt Armor  →  ❄️ Freeze Joints  →  ⚡ Overload Core!",
          comboPads: [
            { id: "volt", label: "Volt Strike", icon: "⚡", colorClass: "border-amber-400 bg-amber-500/20 text-amber-200" },
            { id: "fire", label: "Fire Blast", icon: "🔥", colorClass: "border-rose-400 bg-rose-500/20 text-rose-200" },
            { id: "ice", label: "Ice Shock", icon: "❄️", colorClass: "border-cyan-400 bg-cyan-500/20 text-cyan-200" },
            { id: "wind", label: "Wind Gust", icon: "🌪️", colorClass: "border-emerald-400 bg-emerald-500/20 text-emerald-200" },
          ],
        },
      },
    ],
  },
];

const CHALLENGE_SECRETS: Record<string, ChallengeSecret> = {
  // Game 1: Bridge Builder
  "bridge_builder:1": {
    bridge: {
      slotRules: [
        (b) => b === "wood" || b === "beam",
        (b) => b === "wood" || b === "beam",
      ],
      failMessages: [
        "Slot 1 snapped! Cracked Crates definitely don't hold a robot! 📦💥",
        "Slot 2 collapsed! Use a Timber Plank or Cyber Beam instead! 🪵",
      ],
      winComment: "Smooth crossing! Astro-Bot didn't even get his sneakers wet! 😎",
    },
    winComment: "Smooth crossing! Astro-Bot didn't even get his sneakers wet! 😎",
  },
  "bridge_builder:2": {
    bridge: {
      slotRules: [
        (b) => b === "wood" || b === "beam",
        (b) => b === "pillar",
        (b) => b === "wood" || b === "beam",
      ],
      failMessages: [
        "West Edge wobbled! Needs a solid Timber Plank or Cyber Beam.",
        "Center Pit needs a sturdy Support Pillar 🏛️ underneath!",
        "East Edge gave way! Place a Timber Plank or Cyber Beam there.",
      ],
      winComment: "Rock solid engineering! That Support Pillar held like a champ! 🏛️",
    },
    winComment: "Rock solid engineering! That Support Pillar held like a champ! 🏛️",
  },
  "bridge_builder:3": {
    bridge: {
      slotRules: [
        (b) => b === "wood" || b === "beam",
        (b) => b === "wood" || b === "beam",
        (b) => b === "spring",
      ],
      failMessages: [
        "Step 1 needs a walkable plank or beam!",
        "Step 2 needs a walkable plank or beam!",
        "BOING missing! Astro-Bot can't climb the High Cliff without a Bounce Pad 🌀!",
      ],
      winComment: "BOING! Triple backflip onto the High Cliff! 10/10 style points! 🌀",
    },
    winComment: "BOING! Triple backflip onto the High Cliff! 10/10 style points! 🌀",
  },
  "bridge_builder:4": {
    bridge: {
      slotRules: [
        (b) => b === "wood" || b === "beam" || b === "steel",
        (b) => b === "steel",
        (b) => b === "wood" || b === "beam" || b === "steel",
      ],
      failMessages: [
        "Left span needs a solid bridge piece!",
        "YIKES! Only Flame-Steel 🛡️ survives directly above the Magma Vent! 🔥",
        "Right span needs a solid bridge piece!",
      ],
      winComment: "Zero singed eyebrows! Flame-Steel laughed at that lava! 🔥🛡️",
    },
    winComment: "Zero singed eyebrows! Flame-Steel laughed at that lava! 🔥🛡️",
  },
  "bridge_builder:5": {
    bridge: {
      slotRules: [
        (b) => b === "wood" || b === "beam" || b === "steel",
        (b) => b === "pillar",
        (b) => b === "steel",
        (b) => b === "spring",
      ],
      failMessages: [
        "Entry Span needs a solid plank, beam, or steel!",
        "The Abyss needs a Support Pillar 🏛️!",
        "Magma Vent melted that block! Put Flame-Steel 🛡️ over lava!",
        "Tower Ledge is too tall! Put the Bounce Pad 🌀 in the final slot!",
      ],
      winComment: "MASTER ARCHITECT! You conquered every bridge hazard! 🧱🏆",
    },
    winComment: "MASTER ARCHITECT! You conquered every bridge hazard! 🧱🏆",
  },

  // Game 2: Robot Rescue
  "robot_rescue:1": {
    robot: ROUND4_GAMES[1].challenges[0].robot!,
    winComment: "Beep-boop! Byte reached the Rescue Pod cleanly! 🤖💚",
  },
  "robot_rescue:2": {
    robot: ROUND4_GAMES[1].challenges[1].robot!,
    winComment: "Zero cone bonks! Byte slalomed like a pro drone! 🤖🏁",
  },
  "robot_rescue:3": {
    robot: ROUND4_GAMES[1].challenges[2].robot!,
    winComment: "Golden Key grabbed & vault unlocked! Smooth coding! 🔑✨",
  },
  "robot_rescue:4": {
    robot: ROUND4_GAMES[1].challenges[3].robot!,
    winComment: "Security Bay cleared! That zig-zag algorithm was spotless! ⚡",
  },
  "robot_rescue:5": {
    robot: ROUND4_GAMES[1].challenges[4].robot!,
    winComment: "TWIN KEYS SECURED UNDER COMMAND BUDGET! Robot Rescue Champion! 🤖🏆",
  },

  // Game 3: Bomb Defuse (Harmless Cartoon Glitter Core)
  "bomb_defuse:1": {
    bomb: { wireOrder: ["blue", "green"] },
    winComment: "SNIP! Only joyful confetti stays inside the canister! 🎉",
  },
  "bomb_defuse:2": {
    bomb: { sequenceAnswers: [8, 32] },
    winComment: "BEEP-DING! Pattern locked in — Glitter Core cooled down! 🔢✨",
  },
  "bomb_defuse:3": {
    bomb: { simonPattern: ["cyan", "amber", "emerald", "red"] },
    winComment: "Memory like a supercomputer! Light array disarmed! 🌈",
  },
  "bomb_defuse:4": {
    bomb: { switchTargets: { blue: true, green: false, gold: true, purple: false } },
    winComment: "CLACK-CLICK! All safety bulbs glowing green! 🟢",
  },
  "bomb_defuse:5": {
    bomb: { decoderCode: [5, 3, 6] },
    winComment: "ACME GLITTER CORE SAFELY DEFUSED! Zero purple glitter mess! 💣🎉",
  },

  // Game 4: Final Boss Challenge
  "final_boss:1": {
    boss: { sequenceOrder: ["dodge", "scan", "charge", "strike"] },
    winComment: "BOOM! -20% Boss HP! Clean tactical combo! 💥",
  },
  "final_boss:2": {
    boss: { choiceId: "triangle" },
    winComment: "ZAP! -20% Boss HP! Holographic shield cracked! 🔺💥",
  },
  "final_boss:3": {
    boss: { elementMatches: { molten: "ice", mech: "volt", shadow: "solar" } },
    winComment: "TRIPLE BREAK! -20% Boss HP! All three Boss shields shattered! ❄️⚡☀️",
  },
  "final_boss:4": {
    boss: { choiceId: "keyboard" },
    winComment: "CRITICAL HIT! -20% Boss HP! Even the Boss chuckled at that one! ⌨️💥",
  },
  "final_boss:5": {
    boss: { comboOrder: ["fire", "ice", "volt"] },
    winComment: "MEGA-GLITCH OVERLORD DEFEATED!! ALL 4 GAMES & 20 CHALLENGES CONQUERED!! 🏆🎉",
  },
};

export function getPublicRound4Games(): Round4GameMeta[] {
  return ROUND4_GAMES;
}

export function simulateRobotProgram(
  cfg: NonNullable<Round4ChallengePublic["robot"]>,
  commands: unknown
): {
  ok: boolean;
  stepsTrace: Array<{ r: number; c: number; bonk?: boolean; pickedKey?: boolean }>;
  keysCollected: number;
  reachedGoal: boolean;
  message: string;
} {
  if (!Array.isArray(commands) || commands.length === 0) {
    return {
      ok: false,
      stepsTrace: [{ r: cfg.start[0], c: cfg.start[1] }],
      keysCollected: 0,
      reachedGoal: false,
      message: "Queue at least one movement command before pressing RUN!",
    };
  }
  if (commands.length > cfg.maxCommands) {
    return {
      ok: false,
      stepsTrace: [{ r: cfg.start[0], c: cfg.start[1] }],
      keysCollected: 0,
      reachedGoal: false,
      message: `Too many commands (${commands.length}/${cfg.maxCommands}). Trim your sequence!`,
    };
  }

  const wallSet = new Set(cfg.walls.map(([r, c]) => `${r},${c}`));
  const keySet = new Set(cfg.keys.map(([r, c]) => `${r},${c}`));
  const collected = new Set<string>();

  let [r, c] = cfg.start;
  const trace: Array<{ r: number; c: number; bonk?: boolean; pickedKey?: boolean }> = [
    { r, c },
  ];

  for (let i = 0; i < commands.length; i++) {
    const cmd = String(commands[i]).toUpperCase();
    let nr = r;
    let nc = c;
    if (cmd === "UP") nr -= 1;
    else if (cmd === "DOWN") nr += 1;
    else if (cmd === "LEFT") nc -= 1;
    else if (cmd === "RIGHT") nc += 1;
    else {
      return {
        ok: false,
        stepsTrace: trace,
        keysCollected: collected.size,
        reachedGoal: false,
        message: `Unknown robot command at step ${i + 1}.`,
      };
    }

    if (nr < 0 || nr >= cfg.rows || nc < 0 || nc >= cfg.cols || wallSet.has(`${nr},${nc}`)) {
      trace.push({ r: nr, c: nc, bonk: true });
      return {
        ok: false,
        stepsTrace: trace,
        keysCollected: collected.size,
        reachedGoal: false,
        message: `BONK! Step ${i + 1} (${cmd}) hit an obstacle/boundary! Fix your queue and retry. 🚧`,
      };
    }

    r = nr;
    c = nc;
    let picked = false;
    const coordKey = `${r},${c}`;
    if (keySet.has(coordKey) && !collected.has(coordKey)) {
      collected.add(coordKey);
      picked = true;
    }
    trace.push({ r, c, pickedKey: picked });
  }

  const reachedGoal = r === cfg.goal[0] && c === cfg.goal[1];
  if (!reachedGoal) {
    return {
      ok: false,
      stepsTrace: trace,
      keysCollected: collected.size,
      reachedGoal: false,
      message: "Almost there! Byte ran out of commands before reaching the Rescue Pod 🏁.",
    };
  }
  if (collected.size < keySet.size) {
    return {
      ok: false,
      stepsTrace: trace,
      keysCollected: collected.size,
      reachedGoal: true,
      message: `Rescue Pod is still locked! Grab all Golden Keys (${collected.size}/${keySet.size}) first! 🔑`,
    };
  }

  return {
    ok: true,
    stepsTrace: trace,
    keysCollected: collected.size,
    reachedGoal: true,
    message: "Robot safely reached the Rescue Pod!",
  };
}

export function validateRound4ChallengeSubmission(
  gameKey: Round4GameKey,
  challengeNumber: number,
  payload: Record<string, unknown>
): {
  ok: boolean;
  message: string;
  failedSlot?: number;
  robotTrace?: ReturnType<typeof simulateRobotProgram>["stepsTrace"];
} {
  const secret = CHALLENGE_SECRETS[`${gameKey}:${challengeNumber}`];
  if (!secret) {
    return { ok: false, message: "Invalid game or challenge number." };
  }

  if (gameKey === "bridge_builder" && secret.bridge) {
    const slots = payload.slots;
    if (!Array.isArray(slots) || slots.length !== secret.bridge.slotRules.length) {
      return {
        ok: false,
        message: `Drag a block into all ${secret.bridge.slotRules.length} bridge slots first! 🧱`,
      };
    }
    for (let i = 0; i < secret.bridge.slotRules.length; i++) {
      const chosen = String(slots[i] || "") as BridgeBlockType;
      if (!secret.bridge.slotRules[i](chosen)) {
        return {
          ok: false,
          failedSlot: i,
          message: secret.bridge.failMessages[i] || `Slot ${i + 1} needs a stronger block!`,
        };
      }
    }
    return { ok: true, message: secret.winComment };
  }

  if (gameKey === "robot_rescue" && secret.robot) {
    const sim = simulateRobotProgram(secret.robot, payload.commands);
    return {
      ok: sim.ok,
      robotTrace: sim.stepsTrace,
      message: sim.ok ? secret.winComment : sim.message,
    };
  }

  if (gameKey === "bomb_defuse" && secret.bomb) {
    if (secret.bomb.wireOrder) {
      const order = Array.isArray(payload.wireOrder)
        ? payload.wireOrder.map((x) => String(x).toLowerCase())
        : [];
      const expected = secret.bomb.wireOrder;
      const match =
        order.length === expected.length &&
        order.every((val, idx) => val === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Whoops! Harmless purple glitter puff! Check the safety sticker order and try again! 🎉",
      };
    }

    if (secret.bomb.sequenceAnswers) {
      const sel = Array.isArray(payload.selections)
        ? payload.selections.map(Number)
        : [];
      const expected = secret.bomb.sequenceAnswers;
      const match =
        sel.length === expected.length &&
        sel.every((val, idx) => val === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Hmm, those keypad numbers didn't quite balance the glitter gauge! Try again.",
      };
    }

    if (secret.bomb.simonPattern) {
      const pat = Array.isArray(payload.pattern)
        ? payload.pattern.map((x) => String(x))
        : [];
      const expected = secret.bomb.simonPattern;
      const match =
        pat.length === expected.length &&
        pat.every((val, idx) => val === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Oops, wrong light sequence! Click 'PLAY FLASHES' to watch the blinking order again.",
      };
    }

    if (secret.bomb.switchTargets) {
      const sw = (payload.switches || {}) as Record<string, unknown>;
      const match = Object.entries(secret.bomb.switchTargets).every(
        ([k, v]) => Boolean(sw[k]) === v
      );
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "A warning bulb is still blinking red! Re-check the 3 safety toggle rules.",
      };
    }

    if (secret.bomb.decoderCode) {
      const code = Array.isArray(payload.code) ? payload.code.map(Number) : [];
      const expected = secret.bomb.decoderCode;
      const match =
        code.length === expected.length &&
        code.every((val, idx) => val === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Gauge mismatch! Double-check each emoji's value in the legend poster.",
      };
    }
  }

  if (gameKey === "final_boss" && secret.boss) {
    if (secret.boss.sequenceOrder) {
      const order = Array.isArray(payload.order)
        ? payload.order.map((x) => String(x))
        : [];
      const expected = secret.boss.sequenceOrder;
      const match =
        order.length === expected.length &&
        order.every((v, idx) => v === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Ouch! Wrong attack order — the Boss deflected it! Dodge first, then Scan, Charge, and Strike!",
      };
    }

    if (secret.boss.choiceId) {
      const chosen = String(payload.choiceId || "");
      const match = chosen === secret.boss.choiceId;
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Boss laughs: 'Nope, missed me!' Look closely and pick another card!",
      };
    }

    if (secret.boss.elementMatches) {
      const matches = (payload.matches || {}) as Record<string, unknown>;
      const match = Object.entries(secret.boss.elementMatches).every(
        ([shieldId, orbId]) => String(matches[shieldId] || "") === orbId
      );
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Shields sparked back! Pair Ice vs Molten, Volt vs Mech, and Solar vs Shadow!",
      };
    }

    if (secret.boss.comboOrder) {
      const combo = Array.isArray(payload.comboOrder)
        ? payload.comboOrder.map((x) => String(x))
        : [];
      const expected = secret.boss.comboOrder;
      const match =
        combo.length === expected.length &&
        combo.every((v, idx) => v === expected[idx]);
      return {
        ok: match,
        message: match
          ? secret.winComment
          : "Combo fizzled! Hit Fire 🔥, then Ice ❄️, then Volt ⚡ to shatter the Boss Core!",
      };
    }
  }

  return { ok: false, message: "Invalid submission format." };
}
