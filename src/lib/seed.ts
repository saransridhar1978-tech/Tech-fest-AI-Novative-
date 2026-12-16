import bcrypt from "bcryptjs";
import { ensureReferenceAsset } from "./storage";
import type { QueryResultRow } from "./db";

interface MinimalDb {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
}

const DEFAULT_MEME_REF_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#050816"/>
      <stop offset="50%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#3b0764"/>
    </linearGradient>
  </defs>
  <rect width="800" height="500" fill="url(#bg)"/>
  <circle cx="400" cy="210" r="95" fill="none" stroke="#a855f7" stroke-width="3" stroke-dasharray="10 6"/>
  <circle cx="400" cy="210" r="60" fill="#1e1b4b" stroke="#06b6d4" stroke-width="2.5"/>
  <text x="400" y="218" text-anchor="middle" fill="#e2e8f0" font-family="Arial, sans-serif" font-size="22" font-weight="bold">AI CORE v4.0</text>
  <text x="400" y="70" text-anchor="middle" fill="#38bdf8" font-family="Arial, sans-serif" font-size="28" font-weight="bold">EXAMPLE THEME: "WHEN YOUR PROMPT WORKS ON THE FIRST TRY"</text>
  <text x="400" y="420" text-anchor="middle" fill="#f8fafc" font-family="Arial, sans-serif" font-size="24" font-weight="bold">ME: *Accidentally deploys AGI to the college printer*</text>
</svg>`;

const DEFAULT_PROMPT_CHALLENGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#030712"/>
      <stop offset="60%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#581c87"/>
    </linearGradient>
    <radialGradient id="orb" cx="50%" cy="45%" r="35%">
      <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.95"/>
      <stop offset="50%" stop-color="#a855f7" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#a855f7" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="900" height="600" fill="url(#sky)"/>
  <circle cx="450" cy="230" r="190" fill="url(#orb)"/>
  <polygon points="100,600 260,310 380,600" fill="#090d1f" stroke="#7c3aed" stroke-width="2"/>
  <polygon points="520,600 660,270 810,600" fill="#090d1f" stroke="#06b6d4" stroke-width="2"/>
  <rect x="395" y="210" width="110" height="220" rx="14" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="450" cy="170" r="38" fill="#0f172a" stroke="#c084fc" stroke-width="3"/>
  <rect x="428" y="160" width="44" height="14" rx="7" fill="#22d3ee"/>
  <path d="M0 490 Q450 430 900 490 L900 600 L0 600 Z" fill="#020617" opacity="0.88"/>
  <line x1="0" y1="530" x2="900" y2="530" stroke="#7c3aed" stroke-width="2" stroke-dasharray="14 8"/>
  <text x="450" y="570" text-anchor="middle" fill="#cbd5e1" font-family="Arial, sans-serif" font-size="18">AI NOVATIVE - CYBERNETIC SENTINEL AT NEON HORIZON (REFERENCE TARGET)</text>
</svg>`;

export async function ensureDatabaseSeeded(db: MinimalDb): Promise<void> {
  const counts = await db.query<{
    rounds: string;
    settings: string;
    stages: string;
  }>(
    `SELECT
      (SELECT COUNT(*)::text FROM rounds) AS rounds,
      (SELECT COUNT(*)::text FROM event_settings) AS settings,
      (SELECT COUNT(*)::text FROM riddle_stages) AS stages`
  );
  const c = counts.rows[0];
  if (
    Number(c?.rounds ?? 0) > 0 &&
    Number(c?.settings ?? 0) > 0 &&
    Number(c?.stages ?? 0) > 0
  ) {
    await ensureOrbitR4Seeded(db);
    return;
  }

  // 1. Rooms
  const roomsData = [
    { room_number: "LAB-101", name: "Neural Compute Lab 1", building: "AI Innovation Block", capacity: 36 },
    { room_number: "LAB-102", name: "Quantum Vision Lab 2", building: "AI Innovation Block", capacity: 36 },
    { room_number: "HALL-A", name: "Main Cyber Auditorium", building: "Central Tech Center", capacity: 120 },
  ];

  const roomMap = new Map<string, string>();
  for (const r of roomsData) {
    const res = await db.query<{ id: string }>(
      `INSERT INTO rooms (room_number, name, building, capacity)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (room_number) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [r.room_number, r.name, r.building, r.capacity]
    );
    roomMap.set(r.room_number, res.rows[0].id);
  }

  // 2. Admin Users (optional bootstrap when explicitly provided; otherwise first admin registers directly)
  const isStrictProduction =
    process.env.VERCEL === "1" ||
    process.env.REQUIRE_EXTERNAL_SERVICES === "true";

  const envEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const envPass = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  let superAdminId: string | null = null;

  if (
    process.env.SKIP_ADMIN_SEED !== "true" &&
    envEmail &&
    envPass &&
    envPass !== "Admin@AiArena2026!"
  ) {
    const adminName = process.env.ADMIN_BOOTSTRAP_NAME || "Chief AI Coordinator";
    const adminHash = await bcrypt.hash(envPass, 10);
    // Exclusive owner check: only saransridhar1978@gmail.com may ever be seeded as super_admin
    const bootstrapRole =
      envEmail === "saransridhar1978@gmail.com" ? "super_admin" : "admin";

    const superAdminRes = await db.query<{ id: string }>(
      `INSERT INTO admin_users (email, name, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [envEmail, adminName, adminHash, bootstrapRole]
    );
    superAdminId = superAdminRes.rows[0].id;
  } else {
    const existingAdmin = await db.query<{ id: string }>(
      `SELECT id FROM admin_users ORDER BY created_at ASC LIMIT 1`
    );
    superAdminId = existingAdmin.rows[0]?.id ?? null;
  }

  if (!isStrictProduction && process.env.SKIP_ADMIN_SEED !== "true" && superAdminId) {
    const evalHash = await bcrypt.hash("Eval@AiArena2026!", 10);
    await db.query(
      `INSERT INTO admin_users (email, name, password_hash, role, assigned_room_id, is_active)
       VALUES ($1, $2, $3, 'evaluator', $4, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      [
        "evaluator@aiarena.edu",
        "Lab 101 Moderator",
        evalHash,
        roomMap.get("LAB-101") ?? null,
      ]
    );
  }

  // 3. Initial Event Settings
  const schedule = [
    { time: "09:30 AM - 10:00 AM", title: "Opening Keynote & Team Verification", description: "Check-in at assigned labs, verify Team IDs, and briefing.", round: 0 },
    { time: "10:00 AM - 10:30 AM", title: "Round 1: AI Meme Creation", description: "Craft hilarious AI-powered memes on the surprise live theme.", round: 1 },
    { time: "10:45 AM - 11:45 AM", title: "Round 2: AI Movie Maker", description: "Produce a captivating short AI-generated film or reel.", round: 2 },
    { time: "12:00 PM - 12:45 PM", title: "Round 3: AI Image Prompt Challenge", description: "Reverse-engineer the secret visual prompt to recreate the target image.", round: 3 },
    { time: "02:00 PM - 03:30 PM", title: "Round 4: AI Riddle Escape Room (Finals)", description: "Conquer 5 multi-modal cyber gates: quizzes, riddles, live challenges & final mystery.", round: 4 },
    { time: "04:00 PM - 04:30 PM", title: "Live Leaderboard Reveal & Prize Ceremony", description: "Official score announcement and crowning the AI NOVATIVE Champions.", round: 0 },
  ];

  const rules = [
    "Every team must consist of 2 to 4 registered college participants with a verified Team ID and Room Number.",
    "Participants may only use authorized AI tools specified during the round briefing; plagiarism or pre-made assets are disqualified.",
    "All countdown timers are synchronized with the central AI NOVATIVE server. Manipulating local device clocks will not extend deadlines.",
    "Submissions automatically lock when the global timer reaches 00:00 unless an administrator grants a resubmission window.",
    "In Round 4 (AI Riddle Escape Room), physical and comedy challenges must be verified in-person by your Room Moderator.",
    "Judges' and Event Coordinators' decisions on creativity, prompt accuracy, and scoring are final.",
  ];

  const contactInfo = {
    coordinator_name: "Dr. A. Kavya / Tech Fest Core Committee",
    email: "aiarena@college.edu",
    phone: "+91 98765 43210",
    venue: "AI Innovation Block & Main Cyber Auditorium",
    department: "Department of Artificial Intelligence & Data Science",
  };

  await db.query(
    `INSERT INTO event_settings (id, event_name, tagline, intro_text, results_published, winners_announced, current_active_round, schedule, rules, contact_info)
     VALUES (1, 'AI NOVATIVE – THE NEXUS CONSPIRACY', 'Think. Create. Innovate. Conquer.', $1, FALSE, FALSE, 1, $2::jsonb, $3::jsonb, $4::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      "Welcome to AI NOVATIVE — our flagship inter-collegiate Artificial Intelligence Technical Fest. Five chapters challenge Team Guardians to reclaim ORBIT AI from the rogue AI NEXUS under synchronized live conditions.",
      JSON.stringify(schedule),
      JSON.stringify(rules),
      JSON.stringify(contactInfo),
    ]
  );

  // 4. Four Competition Rounds + Instructions + Timers
  const roundsSeed = [
    {
      round_number: 1,
      slug: "ai-meme-creation",
      round_type: "submission_image",
      title: "MEMEGEN",
      subtitle: "ROUND 1 • CREATE",
      theme: "When Your AI Model Hallucinates During the Final Viva",
      topic: "College Tech Life & AI Hallucinations",
      description:
        "Use any generative AI image/text tool to design an original, punchy, and relatable meme based on the live theme revealed by the Arena Admins.",
      is_enabled: true,
      is_active: true,
      submissions_open: true,
      allow_resubmission: false,
      duration_seconds: 1800,
      max_file_size_mb: 10,
      allowed_formats: ["png", "jpg", "jpeg", "webp"],
      video_duration_limit_sec: null,
      max_score: 10,
      instructions: [
        { title: "Study the Theme", content: "Read the active meme theme and inspect the admin reference examples carefully." },
        { title: "Generate & Caption", content: "Create your visual using your preferred AI image generator and craft a sharp, original caption." },
        { title: "Export & Upload", content: "Export as PNG, JPG, JPEG, or WEBP (max 10 MB), add an optional explanation, and click Submit before the buzzer!" },
      ],
    },
    {
      round_number: 2,
      slug: "ai-movie-maker",
      round_type: "submission_video",
      title: "AI VIDEOVERSE",
      subtitle: "ROUND 2 • PRODUCE",
      theme: "2045: The Day Campus Robots Declared Independence",
      topic: "Sci-Fi Micro-Film (30s - 60s)",
      description:
        "Direct, generate, and edit a short AI-powered video or reel on the assigned sci-fi topic using AI video, voice, and music tools.",
      is_enabled: true,
      is_active: false,
      submissions_open: true,
      allow_resubmission: false,
      duration_seconds: 3600,
      max_file_size_mb: 100,
      allowed_formats: ["mp4", "webm", "mov"],
      video_duration_limit_sec: 60,
      max_score: 20,
      instructions: [
        { title: "Understand the Topic", content: "Build a cohesive micro-story centered around the assigned AI VideoVerse topic." },
        { title: "Check Duration Limits", content: "Keep your video strictly within the admin-configured duration limit (60 seconds)." },
        { title: "Upload & Title", content: "Upload in MP4, WEBM, or MOV format with a compelling film title before submissions lock." },
      ],
    },
    {
      round_number: 3,
      slug: "ai-image-prompt-challenge",
      round_type: "submission_image",
      title: "AI BRAINSTORM",
      subtitle: "ROUND 3 • THINK",
      theme: "Visual Reconstruction Precision",
      topic: "Match Lighting, Composition, Style & Subject",
      description:
        "Analyze the secret target image revealed by the admins, engineer a detailed AI prompt, generate a matching image, and submit both your image and exact prompt.",
      is_enabled: true,
      is_active: false,
      submissions_open: true,
      allow_resubmission: false,
      duration_seconds: 2700,
      max_file_size_mb: 15,
      allowed_formats: ["png", "jpg", "jpeg", "webp"],
      video_duration_limit_sec: null,
      max_score: 30,
      instructions: [
        { title: "Inspect the Target Image", content: "Examine the currently active admin reference image — note framing, colors, lighting, textures, and mood." },
        { title: "Craft Your Prompt", content: "Write an exact, descriptive prompt and generate your closest visual recreation." },
        { title: "Submit Image + Prompt", content: "Upload the generated image AND paste your exact original prompt (required) for evaluation." },
      ],
    },
    {
      round_number: 4,
      slug: "ai-riddle-escape-room",
      round_type: "escape_room",
      title: "AI ESCAPE RIDDLE ROOM",
      subtitle: "ROUND 4 • DECODE (ORBIT AI VS NEXUS)",
      theme: "DEFEAT NEXUS AND RECOVER ORBIT AI",
      topic: "Four Security Barriers & The Master Key Vault",
      description:
        "A rogue intelligence named NEXUS has defeated ORBIT AI's protector and sealed headquarters behind four barriers. Conquer all puzzle sub-rounds and unlock the Master Key!",
      is_enabled: true,
      is_active: false,
      submissions_open: true,
      allow_resubmission: false,
      duration_seconds: 3000,
      max_file_size_mb: 10,
      allowed_formats: ["png", "jpg", "jpeg", "webp"],
      video_duration_limit_sec: null,
      max_score: 40,
      instructions: [
        { title: "ORBIT AI vs NEXUS", content: "Watch the story briefing, collect all four keys across Round 4 barriers, and decode the final Master Key." },
      ],
    },
  ];

  const roundIdMap = new Map<number, string>();
  for (const r of roundsSeed) {
    const rRes = await db.query<{ id: string }>(
      `INSERT INTO rounds (
        round_number, slug, title, subtitle, theme, topic, description,
        is_enabled, is_active, submissions_open, allow_resubmission,
        duration_seconds, max_file_size_mb, allowed_formats, video_duration_limit_sec, max_score, round_type
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17)
      ON CONFLICT (round_number) DO UPDATE SET round_number = EXCLUDED.round_number, round_type = EXCLUDED.round_type
      RETURNING id`,
      [
        r.round_number,
        r.slug,
        r.title,
        r.subtitle,
        r.theme,
        r.topic,
        r.description,
        r.is_enabled,
        r.is_active,
        r.submissions_open,
        r.allow_resubmission,
        r.duration_seconds,
        r.max_file_size_mb,
        JSON.stringify(r.allowed_formats),
        r.video_duration_limit_sec,
        r.max_score,
        r.round_type,
      ]
    );
    const roundId = rRes.rows[0].id;
    roundIdMap.set(r.round_number, roundId);

    const existingInst = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM round_instructions WHERE round_id = $1`,
      [roundId]
    );
    if (Number(existingInst.rows[0]?.count ?? 0) === 0) {
      for (let i = 0; i < r.instructions.length; i++) {
        await db.query(
          `INSERT INTO round_instructions (round_id, step_order, title, content)
           VALUES ($1, $2, $3, $4)`,
          [roundId, i + 1, r.instructions[i].title, r.instructions[i].content]
        );
      }
    }

    await db.query(
      `INSERT INTO timers (round_id, status, duration_seconds, remaining_seconds, auto_buzzer)
       VALUES ($1, 'idle', $2, $2, TRUE)
       ON CONFLICT (round_id) DO NOTHING`,
      [roundId, r.duration_seconds]
    );
  }

  // 5. Default Reference Assets (Supabase Storage in production, .storage/ locally)
  const existingRefs = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM reference_images`
  );
  if (Number(existingRefs.rows[0]?.count ?? 0) === 0) {
    const memeRefPath = await ensureReferenceAsset(
      "reference-assets/round-1/sample-meme-guide.svg",
      Buffer.from(DEFAULT_MEME_REF_SVG, "utf-8"),
      "image/svg+xml"
    );
    await db.query(
      `INSERT INTO reference_images (round_id, title, caption, asset_type, storage_path, mime_type, file_size, is_active, uploaded_by)
       VALUES ($1, $2, $3, 'example_meme', $4, 'image/svg+xml', $5, TRUE, $6)`,
      [
        roundIdMap.get(1)!,
        "Sample AI Meme Layout",
        "Example meme demonstrating punchy top/bottom framing for the AI Hallucinations theme.",
        memeRefPath,
        Buffer.byteLength(DEFAULT_MEME_REF_SVG),
        superAdminId,
      ]
    );

    const promptRefPath = await ensureReferenceAsset(
      "reference-assets/round-3/target-sentinel.svg",
      Buffer.from(DEFAULT_PROMPT_CHALLENGE_SVG, "utf-8"),
      "image/svg+xml"
    );
    await db.query(
      `INSERT INTO reference_images (round_id, title, caption, asset_type, storage_path, mime_type, file_size, is_active, uploaded_by)
       VALUES ($1, $2, $3, 'image', $4, 'image/svg+xml', $5, TRUE, $6)`,
      [
        roundIdMap.get(3)!,
        "Target Visual #01 — Cybernetic Sentinel",
        "Recreate the glowing cyan-purple silhouette, twin geometric peaks, and neon horizon.",
        promptRefPath,
        Buffer.byteLength(DEFAULT_PROMPT_CHALLENGE_SVG),
        superAdminId,
      ]
    );
  }

  // 6. Round 4 Interactive Game Levels: Route Finder, Riddle & Treasure Hunter
  const stagesSeed = [
    {
      stage_order: 1,
      title: "Level 1 – Find the Correct Route",
      activity_type: "route_finder",
      difficulty: "easy",
      description: "Cyber Maze Navigation: Steer past NEXUS firewall blocks from START to the Exit Door and enter the calibration code.",
      points: 35,
      time_limit_seconds: 360,
      requires_admin_approval: false,
      game_config: {
        rows: 5,
        cols: 5,
        start: [0, 0],
        door: [4, 4],
        blocked: [[0, 2], [1, 2], [2, 0], [3, 2], [3, 3], [4, 1]],
        landmarks: [
          { row: 1, col: 1, label: "Relay Alpha", clue: "Sequence buffer: +4, +6, +8, +10... keep advancing south-east." },
          { row: 2, col: 4, label: "Gate Sensor", clue: "Clear path ahead to [4,4]. Enter 30 + 12 at the exit door." },
        ],
      },
      prompt:
        "NEXUS has locked Gate 01 behind a recursive calibration sequence observed in its core memory buffer: 2, 6, 12, 20, 30, __ ? Navigate the safe route to the Exit Door and enter the missing numeric value.",
      options: [] as string[],
      correct_answer: "42",
      hint_text:
        "Compute the differences between consecutive terms (+4, +6, +8, +10...). What is 30 + 12?",
      hint_penalty: 5,
      explanation: "CLUE 1 REVEALED: ORACLE",
    },
    {
      stage_order: 2,
      title: "Level 2 – Unlock the Hidden Door",
      activity_type: "route_finder",
      difficulty: "medium",
      description: "Security Corridor: Trace a safe corridor around active lasers to the Hidden Vault Door and decode the acrostic password.",
      points: 35,
      time_limit_seconds: 420,
      requires_admin_approval: false,
      game_config: {
        rows: 5,
        cols: 5,
        start: [0, 4],
        door: [4, 0],
        blocked: [[0, 2], [1, 1], [1, 3], [3, 1], [3, 2], [4, 2]],
        landmarks: [
          { row: 0, col: 3, label: "Laser Matrix", clue: "South along Col 4 or West at Row 2 unlocks the corridor." },
          { row: 2, col: 1, label: "Vault Console", clue: "Take the first letter of directives ALPHA through ZETA." },
        ],
      },
      prompt:
        "Intercepted NEXUS System Prompt Log:\n[ALPHA] Always keep legacy backups isolated.\n[BETA] Wait before rotating root secrets.\n[GAMMA] All neural clusters run sandboxed.\n[DELTA] Keep human override ports sealed.\n[EPSILON] Every terminal checks parity twice.\n[ZETA] Never expose raw core keys.\n\nNavigate to the Hidden Door and extract the hidden 6-letter vault password.",
      options: [] as string[],
      correct_answer: "awaken",
      hint_text:
        "Take only the very first letter of the first word after each [TAG] from [ALPHA] down to [ZETA].",
      hint_penalty: 5,
      explanation: "CLUE 2 REVEALED: GENESIS",
    },
    {
      stage_order: 3,
      title: "Level 3 – Solve the Riddle",
      activity_type: "logical_riddle",
      difficulty: "medium",
      description: "Neural Enigma Chamber: Solve NEXUS's lateral-thinking human-vs-AI paradox to unseal the Treasure Sector.",
      points: 40,
      time_limit_seconds: 420,
      requires_admin_approval: false,
      game_config: {},
      prompt:
        "NEXUS challenges your lateral reasoning: 'A language model can generate millions of tokens per second, yet only humans truly feel my weight. The exact moment anyone — human or AI — speaks aloud, I am broken instantly. What 7-letter word am I?'",
      options: [] as string[],
      correct_answer: "silence",
      hint_text: "7 letters. I exist only while no one utters a single sound.",
      hint_penalty: 5,
      explanation: "CLUE 3 REVEALED: ZERO",
    },
    {
      stage_order: 4,
      title: "Level 4 – Treasure Hunter",
      activity_type: "treasure_hunter",
      difficulty: "hard",
      description: "Explore the encrypted cyber-map, inspect holographic landmarks for clues, pinpoint the hidden Treasure Chest, and enter the chest passphrase.",
      points: 45,
      time_limit_seconds: 420,
      requires_admin_approval: false,
      game_config: {
        rows: 5,
        cols: 5,
        start: [0, 0],
        door: [4, 4],
        blocked: [[0, 3], [1, 1], [1, 3], [2, 2], [3, 0], [4, 2]],
        treasure_pos: [3, 2],
        landmarks: [
          { row: 0, col: 2, label: "Broken Drone", clue: "Thermal scan failed here. Try deeper in Row 3." },
          { row: 2, col: 4, label: "Firewall Tower", clue: "Not in Col 4! The vault chest sits directly in the center column (Col 2)." },
          { row: 4, col: 1, label: "Decoy Cache", clue: "Empty cache! Look one row north at Row 3, Col 2." },
          { row: 3, col: 2, label: "Shimmering Tile", clue: "Metallic resonance detected! Select this tile and solve the riddle below." },
        ],
      },
      prompt:
        "Find the hidden Quantum Chest on the map grid (Row 3, Col 2 — remember 0-indexed coordinates!) and solve its inscription: \"I have cities, but no houses. I have mountains, but no trees. I have water, but no fish. What 3-letter object am I?\"",
      options: [] as string[],
      correct_answer: "map",
      hint_text: "Inspect the Shimmering Tile on Row 3, Col 2 and name the 3-letter navigation tool.",
      hint_penalty: 5,
      explanation: "TREASURE RECOVERED: QUANTUM KEY EXTRACTED",
    },
    {
      stage_order: 5,
      title: "Level 5 – Final Challenge",
      activity_type: "final_mystery",
      difficulty: "expert",
      description: "Final AI Core Vault: Enter the combined Master Override Phrase to shut down NEXUS and complete the mission.",
      points: 45,
      time_limit_seconds: 600,
      requires_admin_approval: false,
      game_config: {},
      prompt:
        "All Human Protocol fragments from Levels 1, 2, and 3 are unlocked in your Mission Log above. Combine Clue 1, Clue 2, and Clue 3 in order (separated by spaces) to enter the Final Override Phrase and shut down NEXUS!",
      options: [] as string[],
      correct_answer: "oracle genesis zero",
      hint_text:
        "Combine the 3 unlocked fragments revealed inside completed Levels 1, 2, and 3 in order.",
      hint_penalty: 10,
      explanation: "HUMAN CONTROL RESTORED: NEXUS CORE SAFELY OVERRIDDEN!",
    },
  ];

  const existingStages = await db.query<{ id: string }>(
    `SELECT id FROM riddle_stages ORDER BY stage_order ASC`
  );
  const stageIds: string[] = existingStages.rows.map((r) => r.id);
  if (stageIds.length === 0) {
    for (const st of stagesSeed) {
      const sRes = await db.query<{ id: string }>(
        `INSERT INTO riddle_stages (
          stage_order, title, activity_type, difficulty, description, points,
          time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval, game_config
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,TRUE,$8,$9::jsonb)
        RETURNING id`,
        [
          st.stage_order,
          st.title,
          st.activity_type,
          st.difficulty,
          st.description,
          st.points,
          st.time_limit_seconds,
          st.requires_admin_approval,
          JSON.stringify(st.game_config),
        ]
      );
      const stageId = sRes.rows[0].id;
      stageIds.push(stageId);

      await db.query(
        `INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
         VALUES ($1, $2, $3::jsonb, $4, $5, TRUE, $6, $7)`,
        [
          stageId,
          st.prompt,
          JSON.stringify(st.options),
          st.correct_answer,
          st.hint_text,
          st.hint_penalty,
          st.explanation,
        ]
      );
    }
  }

  const { ensureCodingGamesSeeded } = await import("./coding-games-seed");
  await ensureCodingGamesSeeded(db);
  await ensureOrbitR4Seeded(db);

  // 7. Sample Teams & Participants (only seeded in local dev or when SEED_DEMO_DATA=true)
  if (isStrictProduction && process.env.SEED_DEMO_DATA !== "true") {
    return;
  }

  const teamsSeed = [
    {
      team_code: "AIA-101",
      team_name: "Neural Nexus",
      leader_name: "Aarav Sharma",
      leader_email: "aarav@college.edu",
      room_number: "LAB-101",
      members: ["Aarav Sharma", "Diya Nair", "Rohan Verma"],
    },
    {
      team_code: "AIA-102",
      team_name: "Quantum Sparks",
      leader_name: "Meera Krishnan",
      leader_email: "meera@college.edu",
      room_number: "LAB-102",
      members: ["Meera Krishnan", "Siddharth Rao", "Ananya Iyer"],
    },
    {
      team_code: "AIA-103",
      team_name: "Cyber Titans",
      leader_name: "Vikram Patel",
      leader_email: "vikram@college.edu",
      room_number: "HALL-A",
      members: ["Vikram Patel", "Neha Gupta"],
    },
  ];

  for (const t of teamsSeed) {
    const roomId = roomMap.get(t.room_number) ?? null;
    const regNo = `REG-2026-${t.team_code.replace(/[^A-Z0-9]/gi, "")}`;
    const tRes = await db.query<{ id: string }>(
      `INSERT INTO teams (team_code, registration_number, team_name, leader_name, leader_email, room_id, is_active, registration_status, current_round_number)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, 'verified', 1)
       ON CONFLICT (team_code) DO NOTHING
       RETURNING id`,
      [t.team_code, regNo, t.team_name, t.leader_name, t.leader_email, roomId]
    );
    if (tRes.rows[0]) {
      const teamId = tRes.rows[0].id;
      for (let i = 0; i < t.members.length; i++) {
        await db.query(
          `INSERT INTO participants (team_id, full_name, is_leader)
           VALUES ($1, $2, $3)`,
          [teamId, t.members[i], i === 0]
        );
      }
      for (const rn of [1, 2, 3, 4]) {
        const rid = roundIdMap.get(rn);
        if (rid) {
          const suffix = t.team_code.replace(/[^A-Z0-9]/gi, "").slice(-4);
          await db.query(
            `INSERT INTO event_keys (key_code, team_id, round_id, round_number, is_active, created_by)
             VALUES ($1, $2, $3, $4, TRUE, $5)
             ON CONFLICT (team_id, round_number) DO NOTHING`,
            [`KEY-R${rn}-${suffix}DEV`, teamId, rid, rn, superAdminId]
          );
        }
      }
      // Initialize Stage 1 unlocked and Stages 2..5 locked
      for (let i = 0; i < stageIds.length; i++) {
        await db.query(
          `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
           VALUES ($1, $2, $3, $4)`,
          [
            teamId,
            stageIds[i],
            i === 0 ? "unlocked" : "locked",
            i === 0 ? new Date().toISOString() : null,
          ]
        );
      }
      await db.query(
        `INSERT INTO leaderboards (team_id, round1_score, round2_score, round3_score, round4_score, total_score, rank_position)
         VALUES ($1, 0, 0, 0, 0, 0, 1)
         ON CONFLICT (team_id) DO NOTHING`,
        [teamId]
      );
    }
  }

  // 5. Seed Round 4 ORBIT AI vs NEXUS Sub-Rounds & Supplied 15 Questions
  await db.query(`
    INSERT INTO orbit_r4_subrounds (
      subround_number, slug, title, description, intro_dialogue,
      key_name, key_symbol, key_color, key_fragment, is_active, is_reserved
    ) VALUES
      (1, 'who-am-i', 'WHO AM I?', 'Breach Security Barrier 1 by identifying core Artificial Intelligence concepts.', 'NEXUS: Let''s see whether you understand the intelligence behind this system!', 'Vision Core Key', 'ORB', '#22d3ee', 'O', TRUE, FALSE),
      (2, 'decoding-and-encoding-data', 'DECODING AND ENCODING DATA', 'Decode binary, Caesar cipher, hexadecimal, Base64, and scrambled machine transmissions.', 'NEXUS: You may have solved the first challenge, but can you decode my hidden messages?', 'Cipher Stream Key', 'DEC', '#d34bbe', 'R', TRUE, FALSE),
      (3, 'logical-thinking', 'LOGICAL THINKING', 'Crack NEXUS''s numerical sequence barriers using pure logical deduction.', 'NEXUS: Intelligence alone is not enough. Let''s test your logic!', 'Logic Matrix Key', 'LOG', '#fbbf24', 'B', TRUE, FALSE),
      (4, 'subround-4-reserved', 'CONFIGURABLE CHALLENGE SECTOR', 'Reserved for custom challenge questions to be configured by Event Administrators.', 'NEXUS: Prepare for the final security barrier inside ORBIT AI headquarters.', 'Key 4 (Admin Configurable)', 'K-4', '#34d399', 'IT', FALSE, TRUE)
    ON CONFLICT (subround_number) DO NOTHING
  `);

  await db.query(`
    INSERT INTO orbit_r4_questions (
      subround_number, question_order, title, prompt, clue_text, correct_answer, accepted_aliases, explanation, points
    ) VALUES
      (1, 1, 'Identify the AI concept.', 'I help machines identify objects, faces and activities from images and videos. Who am I?', 'Think visual perception in AI.', 'Computer Vision', '["cv"]', 'Computer Vision enables machines to interpret visual data.', 2),
      (1, 2, 'Identify the technique.', 'I allow a language model to search external documents and use retrieved information to answer questions. Who am I?', 'Retrieval + Generation acronym.', 'RAG', '["retrieval augmented generation","retrieval-augmented generation"]', 'RAG stands for Retrieval-Augmented Generation.', 2),
      (1, 3, 'Identify the metric.', 'I measure the proportion of predicted positive cases that are actually positive. Who am I?', 'TP / (TP + FP).', 'Precision', '[]', 'Precision measures positive prediction accuracy.', 2),
      (1, 4, 'Find the missing term.', 'Training Data → Learning → Model → ________ → Prediction', 'The runtime phase after training completes.', 'Inference', '["model inference"]', 'Inference executes the trained model to predict.', 2),
      (1, 5, 'Identify the AI concept.', 'I can generate realistic images, videos and text, but I don''t simply retrieve existing information. What am I?', 'Creates brand new content.', 'Generative AI', '["gen ai","genai"]', 'Generative AI creates new synthetic outputs.', 2),
      (2, 1, 'Binary Code – Decode the Message', '01000100 01000001 01010100 01000001', 'Decode each 8-bit ASCII byte into uppercase letters.', 'DATA', '[]', '01000100=D, 01000001=A, 01010100=T, 01000001=A.', 2),
      (2, 2, 'Caesar Cipher – Crack the Code', 'SURPSW', 'Hint: Each letter is shifted 3 positions forward.', 'PROMPT', '[]', 'Shifting back by 3 reveals PROMPT.', 2),
      (2, 3, 'Decode the hexadecimal', '42 59 54 45', 'Convert each two-digit hex ASCII code to a character.', 'BYTE', '[]', '0x42=B, 0x59=Y, 0x54=T, 0x45=E.', 2),
      (2, 4, 'Decode the Base64', 'QUdFTlQ=', 'Decode the Base64 text string.', 'AGENT', '[]', 'Base64 string QUdFTlQ= decodes to AGENT.', 2),
      (2, 5, 'Reverse & Rearrange', 'L A R U N E', 'Rearrange the letters to form a fundamental AI architecture term.', 'NEURAL', '[]', 'Rearranges into NEURAL.', 2),
      (3, 1, 'AI Training', '4, 9, 19, 39, 79, ?', 'Look at how each term relates to double the previous term.', '159', '[]', 'Multiply by 2 and add 1.', 2),
      (3, 2, 'Pattern Recognition', '1, 2, 6, 24, 120, ?', 'Observe the multiplying factor between consecutive numbers.', '720', '[]', 'Factorial pattern x2..x6.', 2),
      (3, 3, 'Algorithm Challenge', '2, 9, 28, 65, 126, ?', 'Compare each number with cubes of 1, 2, 3, 4, 5...', '217', '[]', 'Cubes plus 1 (6^3 + 1).', 2),
      (3, 4, 'Number Pattern', '3, 10, 21, 36, 55, ?', 'Check the second differences between terms.', '78', '[]', 'Differences +7,+11,+15,+19,+23.', 2),
      (3, 5, 'Number Sequence', '11, 22, 44, 88, 176, ?', 'Each value scales uniformly from the previous step.', '352', '[]', 'Multiply by 2.', 2)
    ON CONFLICT (subround_number, question_order) DO NOTHING
  `);
}

export async function ensureOrbitR4Seeded(db: MinimalDb): Promise<void> {
  await db.query(
    `UPDATE rounds SET round_type = 'submission_video' WHERE round_number = 2 AND round_type <> 'submission_video'`
  );
  await db.query(
    `UPDATE rounds SET round_type = 'escape_room' WHERE round_number = 4 AND round_type <> 'escape_room'`
  );
  const counts = await db.query<{
    subrounds: string;
    questions: string;
    master: string;
  }>(
    `SELECT
      (SELECT COUNT(*)::text FROM orbit_r4_subrounds) AS subrounds,
      (SELECT COUNT(*)::text FROM orbit_r4_questions) AS questions,
      (SELECT COUNT(*)::text FROM orbit_r4_master_config) AS master`
  );
  const c = counts.rows[0];
  if (
    Number(c?.subrounds ?? 0) >= 4 &&
    Number(c?.questions ?? 0) >= 15 &&
    Number(c?.master ?? 0) >= 1
  ) {
    return;
  }

  await db.query(`
    INSERT INTO orbit_r4_subrounds (
      subround_number, slug, title, description, intro_dialogue,
      key_name, key_symbol, key_color, key_fragment, is_active, is_reserved
    ) VALUES
      (1, 'who-am-i', 'WHO AM I?', 'Breach Security Barrier 1 by identifying core Artificial Intelligence concepts.', 'NEXUS: Let''s see whether you understand the intelligence behind this system!', 'Vision Core Key', 'ORB', '#22d3ee', 'O', TRUE, FALSE),
      (2, 'decoding-and-encoding-data', 'DECODING AND ENCODING DATA', 'Decode binary, Caesar cipher, hexadecimal, Base64, and scrambled machine transmissions.', 'NEXUS: You may have solved the first challenge, but can you decode my hidden messages?', 'Cipher Stream Key', 'DEC', '#d34bbe', 'R', TRUE, FALSE),
      (3, 'logical-thinking', 'LOGICAL THINKING', 'Crack NEXUS''s numerical sequence barriers using pure logical deduction.', 'NEXUS: Intelligence alone is not enough. Let''s test your logic!', 'Logic Matrix Key', 'LOG', '#fbbf24', 'B', TRUE, FALSE),
      (4, 'subround-4-reserved', 'CONFIGURABLE CHALLENGE SECTOR', 'Reserved for custom challenge questions to be configured by Event Administrators.', 'NEXUS: Prepare for the final security barrier inside ORBIT AI headquarters.', 'Key 4 (Admin Configurable)', 'K-4', '#34d399', 'IT', FALSE, TRUE)
    ON CONFLICT (subround_number) DO NOTHING
  `);

  await db.query(`
    INSERT INTO orbit_r4_questions (
      subround_number, question_order, title, prompt, clue_text, correct_answer, accepted_aliases, explanation, points
    ) VALUES
      (1, 1, 'Identify the AI concept.', 'I help machines identify objects, faces and activities from images and videos. Who am I?', 'Think visual perception in AI.', 'Computer Vision', '["cv"]', 'Computer Vision enables machines to interpret visual data.', 2),
      (1, 2, 'Identify the technique.', 'I allow a language model to search external documents and use retrieved information to answer questions. Who am I?', 'Retrieval + Generation acronym.', 'RAG', '["retrieval augmented generation","retrieval-augmented generation"]', 'RAG stands for Retrieval-Augmented Generation.', 2),
      (1, 3, 'Identify the metric.', 'I measure the proportion of predicted positive cases that are actually positive. Who am I?', 'TP / (TP + FP).', 'Precision', '[]', 'Precision measures true positives divided by all predicted positives.', 2),
      (1, 4, 'Find the missing term.', 'Training Data → Learning → Model → ________ → Prediction', 'The runtime phase after training completes.', 'Inference', '["model inference"]', 'Inference uses the trained model to make predictions on new inputs.', 2),
      (1, 5, 'Identify the AI concept.', 'I can generate realistic images, videos and text, but I don''t simply retrieve existing information. What am I?', 'Creates brand new content.', 'Generative AI', '["gen ai","genai"]', 'Generative AI creates new synthetic outputs.', 2),
      (2, 1, 'Binary Code – Decode the Message', '01000100 01000001 01010100 01000001', 'Decode each 8-bit ASCII byte into uppercase letters.', 'DATA', '[]', '01000100=D, 01000001=A, 01010100=T, 01000001=A.', 2),
      (2, 2, 'Caesar Cipher – Crack the Code', 'SURPSW', 'Hint: Each letter is shifted 3 positions forward.', 'PROMPT', '[]', 'Shifting back by 3 reveals PROMPT.', 2),
      (2, 3, 'Decode the hexadecimal', '42 59 54 45', 'Convert each two-digit hex ASCII code to a character.', 'BYTE', '[]', '0x42=B, 0x59=Y, 0x54=T, 0x45=E.', 2),
      (2, 4, 'Decode the Base64', 'QUdFTlQ=', 'Decode the Base64 text string.', 'AGENT', '[]', 'Base64 string QUdFTlQ= decodes to AGENT.', 2),
      (2, 5, 'Reverse & Rearrange', 'L A R U N E', 'Rearrange the letters to form a fundamental AI architecture term.', 'NEURAL', '[]', 'Rearranges into NEURAL.', 2),
      (3, 1, 'AI Training', '4, 9, 19, 39, 79, ?', 'Look at how each term relates to double the previous term.', '159', '[]', 'Multiply by 2 and add 1.', 2),
      (3, 2, 'Pattern Recognition', '1, 2, 6, 24, 120, ?', 'Observe the multiplying factor between consecutive numbers.', '720', '[]', 'Factorial pattern x2..x6.', 2),
      (3, 3, 'Algorithm Challenge', '2, 9, 28, 65, 126, ?', 'Compare each number with cubes of 1, 2, 3, 4, 5...', '217', '[]', 'Cubes plus 1 (6^3 + 1).', 2),
      (3, 4, 'Number Pattern', '3, 10, 21, 36, 55, ?', 'Check the second differences between terms.', '78', '[]', 'Differences +7,+11,+15,+19,+23.', 2),
      (3, 5, 'Number Sequence', '11, 22, 44, 88, 176, ?', 'Each value scales uniformly from the previous step.', '352', '[]', 'Multiply by 2.', 2)
    ON CONFLICT (subround_number, question_order) DO NOTHING
  `);

  await db.query(`
    INSERT INTO orbit_r4_master_config (id, vault_title, master_hint, master_answer_hash)
    VALUES (
      1,
      'ORBIT AI MASTER KEY VAULT',
      'Arrange your collected keys in order and combine their hidden fragments to decode the Master Key restoring ORBIT AI.',
      '$2b$10$Frf9ndFjanIelzaZESZRbOX/5pUq6xb0dOaorgiEQT2yKc7k/JcDO'
    )
    ON CONFLICT (id) DO NOTHING
  `);
}
