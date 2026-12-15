import crypto from "crypto";
import bcrypt from "bcryptjs";
import { dbExecute, dbQuery, dbQueryOne, dbTransaction } from "./db";
import { recalculateLeaderboard } from "./leaderboard";
import { logActivity } from "./activity";
import { publishRealtimeEvent } from "./realtime";
import type {
  NexusBlacksiteLevelPublic,
  NexusBlacksiteStatePublic,
  NexusVaultBundlePublic,
  SecurityKeySlug,
  TeamSecurityKeyPublic,
} from "./types";

export const BLACKSITE_DURATION_SECONDS = 3000; // 50 minutes

export const SECURITY_KEY_CATALOG: Array<{
  round_number: 1 | 2 | 3 | 4 | 5;
  key_slug: SecurityKeySlug;
  key_name: string;
  chapter_title: string;
}> = [
  {
    round_number: 1,
    key_slug: "creativity_key",
    key_name: "CREATIVITY KEY",
    chapter_title: "CREATE – MEMEGEN",
  },
  {
    round_number: 2,
    key_slug: "vision_key",
    key_name: "VISION KEY",
    chapter_title: "PRODUCE – AI VIDEOVERSE",
  },
  {
    round_number: 3,
    key_slug: "intelligence_key",
    key_name: "INTELLIGENCE KEY",
    chapter_title: "THINK – AI BRAINSTORM",
  },
  {
    round_number: 4,
    key_slug: "cipher_key",
    key_name: "CIPHER KEY",
    chapter_title: "DECODE – AI ESCAPE RIDDLE ROOM",
  },
  {
    round_number: 5,
    key_slug: "mastermind_key",
    key_name: "MASTERMIND KEY",
    chapter_title: "INNOVATE – AI INNOVATION PITCH",
  },
];

interface BlacksiteLevelDef {
  level_number: 1 | 2 | 3 | 4 | 5;
  environment: NexusBlacksiteLevelPublic["environment"];
  title: string;
  subtitle: string;
  story_intro: string;
  question_prompt: string;
  code_snippet?: string;
  statements?: Array<{ speaker: string; text: string }>;
  clue_note?: string;
  options: Array<{ key: "A" | "B" | "C" | "D"; text: string }>;
  correct_option: "A" | "B" | "C" | "D";
  max_points: number;
  chamber_key_name: string;
  success_badge: string;
  explanation: string;
  wrong_taunts: string[];
}

export const NEXUS_BLACKSITE_LEVELS: BlacksiteLevelDef[] = [
  {
    level_number: 1,
    environment: "abandoned_lab",
    title: "LEVEL 1 – WHO AM I? RIDDLES",
    subtitle: "Location: Mystery Chamber • Identity Lock",
    story_intro:
      "The Mystery Chamber blast door seals behind you. NEXUS projects glowing identity clues across the walls — crack the riddle to claim the Intelligence Key.",
    question_prompt:
      '"I can speak without a mouth. I can answer without a brain. You ask me questions, and I respond. What am I?"',
    options: [
      { key: "A", text: "Robot" },
      { key: "B", text: "Artificial Intelligence" },
      { key: "C", text: "Computer Mouse" },
      { key: "D", text: "Calculator" },
    ],
    correct_option: "B",
    max_points: 8,
    chamber_key_name: "Intelligence Key",
    success_badge: "INTELLIGENCE KEY ACQUIRED • MYSTERY CHAMBER CLEARED",
    explanation:
      "Mystery Chamber lights ignite! The Intelligence Key emerges and unlocks a hidden passage leading toward the Encrypted Data Chamber.",
    wrong_taunts: [
      'NEXUS: "Wrong node, Guardians. The Mystery Chamber stays sealed."',
      'NEXUS: "Think deeper — what answers every query without a brain?"',
    ],
  },
  {
    level_number: 2,
    environment: "encrypted_corridor",
    title: "LEVEL 2 – DECODING THE DATA",
    subtitle: "Location: Encrypted Data Chamber • ASCII Cipher",
    story_intro:
      "Cascading binary digits fill the Encrypted Data Chamber while NEXUS attempts to cloak the terminal. Decode the machine message to seize the Wisdom Key.",
    question_prompt:
      "Convert this binary code into text:\n01001000 01000101 01010010 01001111",
    options: [
      { key: "A", text: "HACK" },
      { key: "B", text: "HERO" },
      { key: "C", text: "CODE" },
      { key: "D", text: "ZERO" },
    ],
    correct_option: "B",
    max_points: 8,
    chamber_key_name: "Wisdom Key",
    success_badge: "WISDOM KEY ACQUIRED • ENCRYPTED DATA DECODED",
    explanation:
      "01001000=H, 01000101=E, 01010010=R, 01001111=O! The decoded HERO stream reveals a holographic map to the Intelligence Chamber.",
    wrong_taunts: [
      'NEXUS: "Decryption checksum failed! Recount those 8-bit bytes!"',
      'NEXUS: "Hint: 01000001 is 65 (A) — decode each byte carefully."',
    ],
  },
  {
    level_number: 3,
    environment: "algorithm_trap",
    title: "LEVEL 3 – LOGICAL THINKING",
    subtitle: "Location: Intelligence Chamber • Rotating Gears & Logic Gate",
    story_intro:
      "Giant interlocking gears spin inside NEXUS's Intelligence Chamber, guarding the laser puzzle door. Deduce the missing number in the gear sequence to earn the Survival Key.",
    question_prompt:
      "Find the missing number to unlock the holographic gear gate:\n2, 6, 12, 20, 30, ?",
    clue_note: "Pattern Hint: Observe the step differences (+4, +6, +8, +10, ...) between consecutive gears.",
    options: [
      { key: "A", text: "38" },
      { key: "B", text: "42" },
      { key: "C", text: "40" },
      { key: "D", text: "44" },
    ],
    correct_option: "B",
    max_points: 8,
    chamber_key_name: "Survival Key",
    success_badge: "SURVIVAL KEY ACQUIRED • LOGIC DEFENCE DISARMED",
    explanation:
      "Each step increases by +2 (+4, +6, +8, +10, +12): 30 + 12 = 42! The gears lock, optical traps power down, and an ORBIT AI incident file appears.",
    wrong_taunts: [
      'NEXUS: "Guessing fails inside the Intelligence Chamber! Check the step growth."',
      'NEXUS: "Look at the differences between adjacent gears: 4, 6, 8, 10..."',
    ],
  },
  {
    level_number: 4,
    environment: "ai_detective_room",
    title: "LEVEL 4 – SCENARIO-BASED INVESTIGATION",
    subtitle: "Location: Detective Chamber • ORBIT AI Incident Forensics",
    story_intro:
      "Security logs inside ORBIT AI headquarters point to tampering during the NEXUS breach. Separate truth from deception across the three suspect logs to unlock the Detective Key.",
    question_prompt: "Who tampered with the ORBIT AI firewall?",
    statements: [
      { speaker: "Assistant A", text: '"Assistant B is the culprit."' },
      { speaker: "Assistant B", text: '"I am not the culprit."' },
      { speaker: "Assistant C", text: '"Assistant A is not the culprit."' },
    ],
    clue_note: "Clue: Exactly ONE of these three assistants is telling the truth.",
    options: [
      { key: "A", text: "Assistant A" },
      { key: "B", text: "Assistant B" },
      { key: "C", text: "Assistant C" },
      { key: "D", text: "Cannot be determined" },
    ],
    correct_option: "A",
    max_points: 8,
    chamber_key_name: "Detective Key",
    success_badge: "DETECTIVE KEY ACQUIRED • ROUTE TO CONTROL CORE UNCOVERED",
    explanation:
      "If Assistant A is the culprit: A is FALSE, B is TRUE, and C is FALSE — exactly ONE truth! A holographic route points straight to the Final Override Chamber.",
    wrong_taunts: [
      'NEXUS: "Misled by noise! Test each suspect assuming ONLY ONE statement is true."',
      'NEXUS: "Wrong suspect flagged! Re-read all three statements carefully."',
    ],
  },
  {
    level_number: 5,
    environment: "final_lock",
    title: "LEVEL 5 – TECHNICAL AND CODING CHALLENGES",
    subtitle: "Location: Final Override Chamber • Python + Java Core Lock",
    story_intro:
      "Two colossal holographic screens run NEXUS's final dual-language Python and Java vault check. Compute the exact combined output to claim the Master Access Key and CIPHER KEY!",
    question_prompt: "What does the combined Python + Java vault system print?",
    code_snippet:
      "// Step 1 (Python Module)\nx = 5\ny = 3\ncore = x * y + 2\n\n// Step 2 (Java Output Node)\nint bonus = 10;\nSystem.out.println(core + bonus);",
    options: [
      { key: "A", text: "25" },
      { key: "B", text: "27" },
      { key: "C", text: "17" },
      { key: "D", text: "32" },
    ],
    correct_option: "B",
    max_points: 8,
    chamber_key_name: "Master Access Key",
    success_badge: "MASTER ACCESS KEY + CIPHER KEY RECOVERED • BLACKSITE CONQUERED",
    explanation:
      "Excellent work, Guardians! Python sets core = 5 * 3 + 2 = 17, and Java outputs 17 + 10 = 27! You have conquered all five security barriers of NEXUS BLACKSITE and recovered the CIPHER KEY. Your final override awaits.",
    wrong_taunts: [
      'NEXUS: "Syntax trace error! Remember multiplication runs before addition."',
      'NEXUS: "Re-trace both the Python core variable and Java bonus addition!"',
    ],
  },
];

export async function ensureNexusVaultConfig(): Promise<{
  vault_title: string;
  master_password_hash: string;
  master_password_hint: string;
  key_sequence: SecurityKeySlug[];
  key_clues: Record<
    string,
    { symbol: string; label: string; clue: string }
  >;
  is_finale_enabled: boolean;
}> {
  const existing = await dbQueryOne<{
    vault_title: string;
    master_password_hash: string;
    master_password_hint: string;
    key_sequence: SecurityKeySlug[];
    key_clues: Record<string, { symbol: string; label: string; clue: string }>;
    is_finale_enabled: boolean;
  }>(`SELECT * FROM nexus_vault_config WHERE id = 1`);

  if (existing) {
    return existing;
  }

  const defaultHash = await bcrypt.hash("ORBIT", 10);
  const defaultSeq: SecurityKeySlug[] = [
    "creativity_key",
    "vision_key",
    "intelligence_key",
    "cipher_key",
    "mastermind_key",
  ];
  const defaultClues = {
    creativity_key: {
      symbol: "O",
      label: "ORBIT Root Sector • Slot 1",
      clue: "Key 1 reveals the Origin letter of the locked headquarters.",
    },
    vision_key: {
      symbol: "R",
      label: "Relay Optics Node • Slot 2",
      clue: "Key 2 aligns the Relay Frequency across ORBIT AI vision feeds.",
    },
    intelligence_key: {
      symbol: "B",
      label: "Brainstorm Synapse • Slot 3",
      clue: "Key 3 unlocks the Binary Cortex bridge inside ORBIT AI.",
    },
    cipher_key: {
      symbol: "I",
      label: "Blacksite Iron Seal • Slot 4",
      clue: "Key 4 decrypts the Blacksite Isolation layer.",
    },
    mastermind_key: {
      symbol: "T",
      label: "Terminal Core Apex • Slot 5",
      clue: "Key 5 completes the final Terminal Override signature.",
    },
  };
  const defaultHint =
    "Combine the hidden letter released by each inserted Security Key in slot order (Slots 1 through 5) to reconstruct the Company access code.";

  await dbExecute(
    `INSERT INTO nexus_vault_config (
       id, vault_title, master_password_hash, master_password_hint,
       key_sequence, key_clues, is_finale_enabled
     ) VALUES (1, 'THE FINAL OVERRIDE – DEFEAT NEXUS', $1, $2, $3::jsonb, $4::jsonb, TRUE)
     ON CONFLICT (id) DO NOTHING`,
    [
      defaultHash,
      defaultHint,
      JSON.stringify(defaultSeq),
      JSON.stringify(defaultClues),
    ]
  );

  return {
    vault_title: "THE FINAL OVERRIDE – DEFEAT NEXUS",
    master_password_hash: defaultHash,
    master_password_hint: defaultHint,
    key_sequence: defaultSeq,
    key_clues: defaultClues,
    is_finale_enabled: true,
  };
}

export async function awardTeamSecurityKey(
  teamId: string,
  roundNumber: 1 | 2 | 3 | 4 | 5,
  reason = "Round completion verified"
): Promise<TeamSecurityKeyPublic | null> {
  const meta = SECURITY_KEY_CATALOG.find((k) => k.round_number === roundNumber);
  if (!meta) return null;

  const generatedToken = `ORB-R${roundNumber}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const row = await dbQueryOne<{
    round_number: 1 | 2 | 3 | 4 | 5;
    key_slug: SecurityKeySlug;
    key_name: string;
    key_token: string;
    awarded_reason: string;
    awarded_at: string;
    revoked: boolean;
  }>(
    `INSERT INTO team_security_keys (
       team_id, round_number, key_slug, key_name, key_token, awarded_reason, revoked
     ) VALUES ($1, $2, $3, $4, $5, $6, FALSE)
     ON CONFLICT (team_id, round_number)
     DO UPDATE SET
       revoked = FALSE,
       awarded_reason = EXCLUDED.awarded_reason
     RETURNING round_number, key_slug, key_name, key_token, awarded_reason, awarded_at, revoked`,
    [teamId, roundNumber, meta.key_slug, meta.key_name, generatedToken, reason]
  );

  if (!row) return null;

  await logActivity({
    team_id: teamId,
    actor_type: "system",
    actor_identity: "ORBIT-KEY-AUTHORITY",
    activity_type: "SECURITY_KEY_AWARDED",
    round_number: roundNumber,
    status: "success",
    details: { key_slug: meta.key_slug, key_name: meta.key_name, reason },
  });
  publishRealtimeEvent("escape_progress_updated", { team_id: teamId });

  return {
    round_number: meta.round_number,
    key_slug: meta.key_slug,
    key_name: meta.key_name,
    chapter_title: meta.chapter_title,
    earned: !row.revoked,
    revoked: row.revoked,
    key_token: row.key_token,
    awarded_reason: row.awarded_reason,
    awarded_at: row.awarded_at,
    // Strictly hidden during non-finale rounds!
    revealed_symbol: null,
    revealed_label: null,
    revealed_clue: null,
  };
}

export async function getTeamSecurityKeysPublic(
  teamId: string
): Promise<TeamSecurityKeyPublic[]> {
  const [rows, unlockRow, cfg] = await Promise.all([
    dbQuery<{
      round_number: number;
      key_slug: SecurityKeySlug;
      key_name: string;
      key_token: string;
      awarded_reason: string;
      awarded_at: string;
      revoked: boolean;
    }>(
      `SELECT round_number, key_slug, key_name, key_token, awarded_reason, awarded_at, revoked
       FROM team_security_keys
       WHERE team_id = $1`,
      [teamId]
    ),
    dbQueryOne<{ sequence_verified: boolean; vault_status: string }>(
      `SELECT sequence_verified, vault_status FROM nexus_vault_unlocks WHERE team_id = $1`,
      [teamId]
    ),
    ensureNexusVaultConfig(),
  ]);

  const byRound = new Map(rows.map((r) => [r.round_number, r]));
  const allFiveOwned = SECURITY_KEY_CATALOG.every((k) => {
    const r = byRound.get(k.round_number);
    return Boolean(r && !r.revoked);
  });

  // Never expose hidden key symbols during Rounds 1-4; only reveal after all 5 keys are earned & sequence verified in Finale
  const canRevealClues = Boolean(
    allFiveOwned &&
      (unlockRow?.sequence_verified || unlockRow?.vault_status === "unlocked")
  );

  return SECURITY_KEY_CATALOG.map((meta) => {
    const r = byRound.get(meta.round_number);
    const earned = Boolean(r && !r.revoked);
    const clueMeta = cfg.key_clues?.[meta.key_slug];

    return {
      round_number: meta.round_number,
      key_slug: meta.key_slug,
      key_name: meta.key_name,
      chapter_title: meta.chapter_title,
      earned,
      revoked: Boolean(r?.revoked),
      key_token: earned ? r!.key_token : null,
      awarded_reason: earned ? r!.awarded_reason : null,
      awarded_at: earned ? r!.awarded_at : null,
      revealed_symbol: canRevealClues && clueMeta ? clueMeta.symbol : null,
      revealed_label: canRevealClues && clueMeta ? clueMeta.label : null,
      revealed_clue: canRevealClues && clueMeta ? clueMeta.clue : null,
    };
  });
}

export async function computeRoundUnlockMapForTeam(
  teamId: string
): Promise<
  Map<
    number,
    { unlocked: boolean; blocked_by_round: number | null; reason: string | null }
  >
> {
  const [enabledRounds, keyRows] = await Promise.all([
    dbQuery<{ round_number: number; title: string }>(
      `SELECT round_number, title FROM rounds WHERE is_enabled = TRUE ORDER BY round_number ASC`
    ),
    dbQuery<{ round_number: number }>(
      `SELECT round_number FROM team_security_keys WHERE team_id = $1 AND revoked = FALSE`,
      [teamId]
    ),
  ]);

  const earnedSet = new Set(keyRows.map((k) => Number(k.round_number)));
  const map = new Map<
    number,
    { unlocked: boolean; blocked_by_round: number | null; reason: string | null }
  >();

  let firstIncomplete: { round_number: number; title: string } | null = null;
  for (const r of enabledRounds) {
    if (!firstIncomplete) {
      map.set(r.round_number, {
        unlocked: true,
        blocked_by_round: null,
        reason: null,
      });
      if (!earnedSet.has(r.round_number)) {
        firstIncomplete = r;
      }
    } else {
      const reqKey =
        SECURITY_KEY_CATALOG.find(
          (k) => k.round_number === firstIncomplete!.round_number
        )?.key_name || `Chapter ${firstIncomplete.round_number} Key`;
      map.set(r.round_number, {
        unlocked: false,
        blocked_by_round: firstIncomplete.round_number,
        reason: `Chapter ${r.round_number} is locked! Complete Chapter ${firstIncomplete.round_number} (${firstIncomplete.title}) first to earn the ${reqKey}.`,
      });
    }
  }

  return map;
}

export async function assertRoundUnlockedForTeam(
  teamId: string,
  roundNumber: number
): Promise<{ unlocked: boolean; blocked_by_round: number | null; reason: string | null }> {
  const map = await computeRoundUnlockMapForTeam(teamId);
  const entry = map.get(roundNumber);
  if (!entry) {
    return { unlocked: true, blocked_by_round: null, reason: null };
  }
  return entry;
}

function buildBlacksiteStatePublic(
  row: {
    started_at: string | null;
    deadline_at: string | null;
    current_level: number;
    completed_levels: number[];
    level_attempts: Record<string, number>;
    wrong_attempts: number;
    score_points: number | string;
    is_completed: boolean;
    timed_out: boolean;
    completed_at: string | null;
  } | null
): NexusBlacksiteStatePublic {
  const completedSet = new Set(
    Array.isArray(row?.completed_levels) ? row!.completed_levels.map(Number) : []
  );
  const attemptsMap = row?.level_attempts || {};
  const curLevel = row?.current_level ?? 1;

  const remainingSec = !row
    ? BLACKSITE_DURATION_SECONDS
    : row.is_completed || row.timed_out
    ? 0
    : row.deadline_at
    ? Math.max(
        0,
        Math.ceil((new Date(row.deadline_at).getTime() - Date.now()) / 1000)
      )
    : BLACKSITE_DURATION_SECONDS;

  const levels: NexusBlacksiteLevelPublic[] = NEXUS_BLACKSITE_LEVELS.map((def) => {
    const completed = completedSet.has(def.level_number);
    const unlocked =
      Boolean(row) &&
      (completed || def.level_number <= curLevel) &&
      !row?.timed_out;

    return {
      level_number: def.level_number,
      environment: def.environment,
      title: def.title,
      subtitle: def.subtitle,
      story_intro: unlocked
        ? def.story_intro
        : "Breach previous NEXUS BLACKSITE lock to unlock this sector.",
      question_prompt: unlocked ? def.question_prompt : "",
      code_snippet: unlocked ? def.code_snippet : undefined,
      statements: unlocked ? def.statements : undefined,
      clue_note: unlocked ? def.clue_note : undefined,
      options: unlocked ? def.options : [],
      max_points: def.max_points,
      chamber_key_name: def.chamber_key_name,
      chamber_key_earned: completed,
      unlocked,
      completed,
      attempts: Number(attemptsMap[String(def.level_number)] ?? 0),
      success_badge: completed ? def.success_badge : null,
      explanation: completed ? def.explanation : null,
    };
  });

  return {
    started: Boolean(row),
    started_at: row?.started_at ?? null,
    deadline_at: row?.deadline_at ?? null,
    remaining_seconds: remainingSec,
    current_level: curLevel,
    completed_levels: Array.from(completedSet),
    wrong_attempts: row?.wrong_attempts ?? 0,
    score_points: Number(row?.score_points ?? 0),
    max_points: 40,
    is_completed: Boolean(row?.is_completed),
    timed_out: Boolean(row?.timed_out),
    completed_at: row?.completed_at ?? null,
    levels,
  };
}

export async function getNexusBlacksiteState(
  teamId: string
): Promise<NexusBlacksiteStatePublic> {
  let row = await dbQueryOne<{
    started_at: string;
    deadline_at: string;
    current_level: number;
    completed_levels: number[];
    level_attempts: Record<string, number>;
    wrong_attempts: number;
    score_points: number | string;
    is_completed: boolean;
    timed_out: boolean;
    completed_at: string | null;
  }>(`SELECT * FROM nexus_blacksite_progress WHERE team_id = $1`, [teamId]);

  if (
    row &&
    !row.is_completed &&
    !row.timed_out &&
    row.deadline_at &&
    new Date(row.deadline_at).getTime() <= Date.now()
  ) {
    await dbExecute(
      `UPDATE nexus_blacksite_progress
       SET timed_out = TRUE, completed_at = COALESCE(completed_at, deadline_at, NOW()), updated_at = NOW()
       WHERE team_id = $1 AND is_completed = FALSE AND timed_out = FALSE`,
      [teamId]
    );
    await syncBlacksiteToLeaderboard(teamId, Number(row.score_points || 0));
    row = await dbQueryOne(`SELECT * FROM nexus_blacksite_progress WHERE team_id = $1`, [
      teamId,
    ]);
  }

  return buildBlacksiteStatePublic(row);
}

async function syncBlacksiteToLeaderboard(
  teamId: string,
  scorePoints: number
): Promise<void> {
  const round4 = await dbQueryOne<{ id: string; max_score: number }>(
    `SELECT id, max_score FROM rounds WHERE round_number = 4 LIMIT 1`
  );
  if (round4) {
    await dbExecute(
      `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
       VALUES ($1, $2, $3, $4, 'NEXUS BLACKSITE – The Five Locks', TRUE, NOW())
       ON CONFLICT (team_id, round_id)
       DO UPDATE SET points = EXCLUDED.points, max_points = EXCLUDED.max_points, updated_at = NOW()`,
      [teamId, round4.id, scorePoints, round4.max_score || 40]
    );
  }
  await recalculateLeaderboard();
}

export async function enterNexusBlacksite(
  teamId: string
): Promise<NexusBlacksiteStatePublic> {
  const round4 = await dbQueryOne<{ duration_seconds: number }>(
    `SELECT duration_seconds FROM rounds WHERE round_number = 4`
  );
  const durSec = Math.max(300, Number(round4?.duration_seconds || BLACKSITE_DURATION_SECONDS));
  const deadlineIso = new Date(Date.now() + durSec * 1000).toISOString();

  await dbExecute(
    `UPDATE teams
     SET escape_started_at = COALESCE(escape_started_at, NOW()), updated_at = NOW()
     WHERE id = $1`,
    [teamId]
  );

  await dbExecute(
    `INSERT INTO team_round_access (team_id, round_number, status)
     VALUES ($1, 4, 'entered')
     ON CONFLICT (team_id, round_number) DO NOTHING`,
    [teamId]
  );

  await dbExecute(
    `INSERT INTO nexus_blacksite_progress (
       team_id, started_at, deadline_at, current_level, completed_levels, level_attempts, score_points
     ) VALUES ($1, NOW(), $2::timestamptz, 1, '[]'::jsonb, '{}'::jsonb, 0)
     ON CONFLICT (team_id) DO NOTHING`,
    [teamId, deadlineIso]
  );

  return getNexusBlacksiteState(teamId);
}

export async function submitNexusBlacksiteAnswer(
  teamId: string,
  levelNumber: number,
  selectedOption: string | null,
  clientTimeout = false
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  correct?: boolean;
  timed_out?: boolean;
  already_completed?: boolean;
  points_awarded?: number;
  score_points?: number;
  message?: string;
  explanation?: string;
  success_badge?: string;
  round_completed?: boolean;
  awarded_key?: TeamSecurityKeyPublic | null;
  blacksite?: NexusBlacksiteStatePublic;
}> {
  const def = NEXUS_BLACKSITE_LEVELS.find((l) => l.level_number === levelNumber);
  if (!def) {
    return { ok: false, status: 400, error: "Invalid Blacksite level number." };
  }

  const txOutcome = await dbTransaction(async (tx) => {
    await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [teamId]);

    const progRes = await tx.query<{
      started_at: string;
      deadline_at: string;
      current_level: number;
      completed_levels: number[];
      level_attempts: Record<string, number>;
      wrong_attempts: number;
      score_points: number | string;
      is_completed: boolean;
      timed_out: boolean;
    }>(
      `SELECT * FROM nexus_blacksite_progress WHERE team_id = $1 FOR UPDATE`,
      [teamId]
    );

    const prog = progRes.rows[0];
    if (!prog) {
      return {
        ok: false,
        status: 403,
        error: "Enter NEXUS BLACKSITE first before submitting answers.",
      };
    }

    if (prog.is_completed) {
      return {
        ok: true,
        status: 200,
        already_completed: true,
        correct: true,
        score_points: Number(prog.score_points || 0),
        round_completed: true,
        message: "NEXUS BLACKSITE already conquered!",
      };
    }

    if (prog.timed_out) {
      return {
        ok: true,
        status: 200,
        timed_out: true,
        correct: false,
        score_points: Number(prog.score_points || 0),
        message: "NEXUS BLACKSITE timer expired. Earned points saved!",
      };
    }

    const nowMs = Date.now();
    const deadlineMs = new Date(prog.deadline_at).getTime();
    const isExpired =
      nowMs >= deadlineMs || (clientTimeout && nowMs >= deadlineMs - 1500);

    if (isExpired) {
      await tx.query(
        `UPDATE nexus_blacksite_progress
         SET timed_out = TRUE, completed_at = NOW(), updated_at = NOW()
         WHERE team_id = $1`,
        [teamId]
      );
      await tx.query(
        `INSERT INTO nexus_blacksite_attempts (team_id, level_number, selected_option, is_correct, is_timeout, points_awarded)
         VALUES ($1, $2, $3, FALSE, TRUE, 0)`,
        [teamId, levelNumber, selectedOption]
      );
      return {
        ok: true,
        status: 200,
        timed_out: true,
        correct: false,
        score_points: Number(prog.score_points || 0),
        message:
          'NEXUS: "Your 50-minute breach window collapsed! ORBIT AI locks remain active."',
      };
    }

    const completedArr = Array.isArray(prog.completed_levels)
      ? prog.completed_levels.map(Number)
      : [];

    if (completedArr.includes(levelNumber)) {
      return {
        ok: true,
        status: 200,
        already_completed: true,
        correct: true,
        score_points: Number(prog.score_points || 0),
        message: `Level ${levelNumber} already unlocked — duplicate reward blocked.`,
      };
    }

    if (levelNumber !== prog.current_level) {
      return {
        ok: false,
        status: 400,
        error: `Clear Level ${prog.current_level} first! Skipping levels is blocked.`,
      };
    }

    const attemptsObj = { ...(prog.level_attempts || {}) };
    const prevWrongForLevel = Number(attemptsObj[String(levelNumber)] ?? 0);
    const opt = String(selectedOption || "").trim().toUpperCase();
    const isCorrect = opt === def.correct_option;

    if (!isCorrect) {
      const nextLevelAttempts = prevWrongForLevel + 1;
      attemptsObj[String(levelNumber)] = nextLevelAttempts;

      await tx.query(
        `UPDATE nexus_blacksite_progress
         SET level_attempts = $2::jsonb,
             wrong_attempts = wrong_attempts + 1,
             updated_at = NOW()
         WHERE team_id = $1`,
        [teamId, JSON.stringify(attemptsObj)]
      );

      await tx.query(
        `INSERT INTO nexus_blacksite_attempts (team_id, level_number, selected_option, is_correct, is_timeout, points_awarded)
         VALUES ($1, $2, $3, FALSE, FALSE, 0)`,
        [teamId, levelNumber, opt]
      );

      const taunt =
        def.wrong_taunts[nextLevelAttempts % def.wrong_taunts.length];
      return {
        ok: true,
        status: 200,
        correct: false,
        points_awarded: 0,
        score_points: Number(prog.score_points || 0),
        message: taunt,
      };
    }

    // Correct! Award points safely without duplicate rewards (8 pts minus 2 per prior wrong attempt on this level, min 2)
    const awarded = Math.max(2, def.max_points - prevWrongForLevel * 2);
    const nextCompleted = [...completedArr, levelNumber];
    const nextScore = Math.min(40, Number(prog.score_points || 0) + awarded);
    const roundFinished = levelNumber === 5;
    const nextLevel = roundFinished ? 6 : levelNumber + 1;

    await tx.query(
      `UPDATE nexus_blacksite_progress
       SET current_level = $2,
           completed_levels = $3::jsonb,
           score_points = $4,
           is_completed = $5,
           completed_at = CASE WHEN $5::boolean THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE team_id = $1`,
      [teamId, nextLevel, JSON.stringify(nextCompleted), nextScore, roundFinished]
    );

    await tx.query(
      `INSERT INTO nexus_blacksite_attempts (team_id, level_number, selected_option, is_correct, is_timeout, points_awarded)
       VALUES ($1, $2, $3, TRUE, FALSE, $4)`,
      [teamId, levelNumber, opt, awarded]
    );

    if (roundFinished) {
      await tx.query(
        `UPDATE teams
         SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW()
         WHERE id = $1`,
        [teamId]
      );
      await tx.query(
        `UPDATE team_round_access
         SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
         WHERE team_id = $1 AND round_number = 4`,
        [teamId]
      );
    }

    return {
      ok: true,
      status: 200,
      correct: true,
      points_awarded: awarded,
      score_points: nextScore,
      round_completed: roundFinished,
      explanation: def.explanation,
      success_badge: def.success_badge,
      message: roundFinished
        ? def.explanation
        : `Lock ${levelNumber}/5 breached! +${awarded} pts awarded.`,
    };
  });

  if (!txOutcome.ok) return txOutcome;

  let awardedKey: TeamSecurityKeyPublic | null = null;
  if (txOutcome.round_completed && !txOutcome.already_completed) {
    awardedKey = await awardTeamSecurityKey(
      teamId,
      4,
      "All 5 locks of NEXUS BLACKSITE breached"
    );
  }
  if (txOutcome.correct || txOutcome.timed_out) {
    await syncBlacksiteToLeaderboard(teamId, txOutcome.score_points ?? 0);
  }

  await logActivity({
    team_id: teamId,
    actor_type: "participant",
    actor_identity: teamId,
    activity_type: txOutcome.correct
      ? `BLACKSITE_LEVEL_${levelNumber}_SOLVED`
      : txOutcome.timed_out
      ? "BLACKSITE_TIMEOUT"
      : `BLACKSITE_LEVEL_${levelNumber}_WRONG`,
    round_number: 4,
    status: txOutcome.correct ? "success" : "failed",
    details: { level: levelNumber, points_awarded: txOutcome.points_awarded ?? 0 },
  });

  publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
  const fresh = await getNexusBlacksiteState(teamId);

  return {
    ...txOutcome,
    awarded_key: awardedKey,
    blacksite: fresh,
  };
}

export async function getNexusVaultBundle(
  teamId: string
): Promise<NexusVaultBundlePublic> {
  const [cfg, keys, unlock] = await Promise.all([
    ensureNexusVaultConfig(),
    getTeamSecurityKeysPublic(teamId),
    dbQueryOne<{
      inserted_sequence: SecurityKeySlug[];
      sequence_verified: boolean;
      attempts: number;
      vault_status: "locked" | "sequence_ready" | "unlocked";
      unlocked_at: string | null;
    }>(`SELECT * FROM nexus_vault_unlocks WHERE team_id = $1`, [teamId]),
  ]);

  const earnedKeysCount = keys.filter((k) => k.earned).length;
  const allFive = earnedKeysCount === 5;
  const seqVerified = Boolean(
    allFive && (unlock?.sequence_verified || unlock?.vault_status === "unlocked")
  );

  // Reveal decoding symbols & final password hint ONLY when all 5 keys are earned AND properly placed in the Final Vault!
  const slotClues = seqVerified
    ? cfg.key_sequence.map((slug, idx) => {
        const cm = cfg.key_clues?.[slug] || {
          symbol: "?",
          label: `Slot ${idx + 1}`,
          clue: "",
        };
        return {
          slot: idx + 1,
          key_slug: slug,
          symbol: cm.symbol,
          label: cm.label,
          clue: cm.clue,
        };
      })
    : [];

  return {
    vault_title: cfg.vault_title,
    is_finale_enabled: cfg.is_finale_enabled,
    all_five_keys_earned: allFive,
    earned_keys_count: earnedKeysCount,
    sequence_verified: seqVerified,
    vault_status: unlock?.vault_status || "locked",
    unlocked_at: unlock?.unlocked_at ?? null,
    attempts: unlock?.attempts ?? 0,
    inserted_sequence: Array.isArray(unlock?.inserted_sequence)
      ? unlock!.inserted_sequence
      : [],
    master_password_hint: seqVerified ? cfg.master_password_hint : null,
    slot_clues: slotClues,
  };
}

export async function verifyVaultKeySequence(
  teamId: string,
  submittedSequence: SecurityKeySlug[]
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  message?: string;
  vault?: NexusVaultBundlePublic;
}> {
  const [cfg, keys] = await Promise.all([
    ensureNexusVaultConfig(),
    getTeamSecurityKeysPublic(teamId),
  ]);

  if (!cfg.is_finale_enabled) {
    return {
      ok: false,
      status: 403,
      error: "The Final Override Vault is not yet opened by Arena Command.",
    };
  }

  const ownedSlugs = new Set(keys.filter((k) => k.earned).map((k) => k.key_slug));
  if (ownedSlugs.size < 5) {
    return {
      ok: false,
      status: 403,
      error: `All 5 Security Keys are required to activate The Final Override Vault (${ownedSlugs.size}/5 earned).`,
    };
  }

  if (
    !Array.isArray(submittedSequence) ||
    submittedSequence.length !== 5 ||
    !submittedSequence.every((s) => ownedSlugs.has(s)) ||
    new Set(submittedSequence).size !== 5
  ) {
    return {
      ok: false,
      status: 400,
      error: "Insert all 5 unique earned Security Keys owned by your team.",
    };
  }

  const expected = cfg.key_sequence;
  const matches = expected.every((slug, idx) => submittedSequence[idx] === slug);

  if (!matches) {
    await dbExecute(
      `INSERT INTO nexus_vault_unlocks (team_id, inserted_sequence, sequence_verified, attempts, vault_status)
       VALUES ($1, $2::jsonb, FALSE, 1, 'locked')
       ON CONFLICT (team_id)
       DO UPDATE SET
         attempts = nexus_vault_unlocks.attempts + 1,
         updated_at = NOW()`,
      [teamId, JSON.stringify(submittedSequence)]
    );
    return {
      ok: false,
      status: 400,
      error:
        'NEXUS: "Incorrect key sequence! Align your 5 Security Keys across Chapters 1 → 5 (Create, Produce, Think, Decode, Innovate)."',
    };
  }

  await dbExecute(
    `INSERT INTO nexus_vault_unlocks (team_id, inserted_sequence, sequence_verified, vault_status, updated_at)
     VALUES ($1, $2::jsonb, TRUE, 'sequence_ready', NOW())
     ON CONFLICT (team_id)
     DO UPDATE SET
       inserted_sequence = EXCLUDED.inserted_sequence,
       sequence_verified = TRUE,
       vault_status = CASE
         WHEN nexus_vault_unlocks.vault_status = 'unlocked' THEN 'unlocked'
         ELSE 'sequence_ready'
       END,
       updated_at = NOW()`,
    [teamId, JSON.stringify(submittedSequence)]
  );

  await logActivity({
    team_id: teamId,
    actor_type: "participant",
    actor_identity: teamId,
    activity_type: "VAULT_SEQUENCE_VERIFIED",
    round_number: 5,
    status: "success",
  });

  const vault = await getNexusVaultBundle(teamId);
  return {
    ok: true,
    status: 200,
    message:
      "All 5 Security Keys locked cleanly! Each key has released its hidden decoding symbol.",
    vault,
  };
}

export async function attemptVaultMasterUnlock(
  teamId: string,
  submittedPassword: string
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  unlocked?: boolean;
  message?: string;
  vault?: NexusVaultBundlePublic;
}> {
  const [cfg, keys, unlock] = await Promise.all([
    ensureNexusVaultConfig(),
    getTeamSecurityKeysPublic(teamId),
    dbQueryOne<{
      sequence_verified: boolean;
      vault_status: string;
    }>(`SELECT sequence_verified, vault_status FROM nexus_vault_unlocks WHERE team_id = $1`, [
      teamId,
    ]),
  ]);

  if (!cfg.is_finale_enabled) {
    return {
      ok: false,
      status: 403,
      error: "The Final Override Vault is closed by Arena Command.",
    };
  }

  const ownedCount = keys.filter((k) => k.earned).length;
  if (ownedCount < 5 || !unlock?.sequence_verified) {
    return {
      ok: false,
      status: 403,
      error:
        "Complete all 5 rounds and verify all 5 keys in sequence before entering the master password.",
    };
  }

  if (unlock.vault_status === "unlocked") {
    const vault = await getNexusVaultBundle(teamId);
    return {
      ok: true,
      status: 200,
      unlocked: true,
      message:
        "MISSION COMPLETED, GUARDIANS! You have defeated NEXUS, recovered ORBIT AI, and restored the company's digital network. You are no longer just participants. YOU ARE THE GUARDIANS OF INNOVATION.",
      vault,
    };
  }

  const cleanRaw = String(submittedPassword || "").trim();
  if (!cleanRaw) {
    return {
      ok: false,
      status: 400,
      error: "Enter the decoded master access password.",
    };
  }

  const valid =
    (await bcrypt.compare(cleanRaw, cfg.master_password_hash)) ||
    (await bcrypt.compare(cleanRaw.toUpperCase(), cfg.master_password_hash));

  if (!valid) {
    await dbExecute(
      `UPDATE nexus_vault_unlocks
       SET attempts = attempts + 1, updated_at = NOW()
       WHERE team_id = $1`,
      [teamId]
    );
    await logActivity({
      team_id: teamId,
      actor_type: "participant",
      actor_identity: teamId,
      activity_type: "VAULT_UNLOCK_FAILED",
      round_number: 5,
      status: "failed",
    });
    return {
      ok: false,
      status: 400,
      error:
        'NEXUS: "SECURITY OVERRIDE DENIED! Combine the hidden symbols from Slots 1 → 5 carefully."',
    };
  }

  await dbExecute(
    `UPDATE nexus_vault_unlocks
     SET vault_status = 'unlocked',
         unlocked_at = COALESCE(unlocked_at, NOW()),
         updated_at = NOW()
     WHERE team_id = $1`,
    [teamId]
  );

  await logActivity({
    team_id: teamId,
    actor_type: "participant",
    actor_identity: teamId,
    activity_type: "NEXUS_DEFEATED_VAULT_UNLOCKED",
    round_number: 5,
    status: "success",
  });
  publishRealtimeEvent("escape_progress_updated", { team_id: teamId });

  const vault = await getNexusVaultBundle(teamId);
  return {
    ok: true,
    status: 200,
    unlocked: true,
    message:
      "MISSION COMPLETED, GUARDIANS! You have defeated NEXUS, recovered ORBIT AI, and restored the company's digital network. You are no longer just participants. YOU ARE THE GUARDIANS OF INNOVATION.",
    vault,
  };
}
