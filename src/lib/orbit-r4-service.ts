import crypto from "crypto";
import bcrypt from "bcryptjs";
import { dbExecute, dbQuery, dbQueryOne, dbTransaction } from "./db";
import { recalculateLeaderboard } from "./leaderboard";
import { logActivity } from "./activity";
import { publishRealtimeEvent } from "./realtime";

export const ORBIT_R4_DURATION_SECONDS = 3000; // 50 minutes

export type OrbitR4SubroundRow = {
  subround_number: number;
  slug: string;
  title: string;
  description: string;
  intro_dialogue: string;
  key_name: string;
  key_symbol: string;
  key_color: string;
  key_fragment: string;
  is_active: boolean;
  is_reserved: boolean;
};

export type OrbitR4QuestionPublic = {
  id: string;
  subround_number: number;
  question_order: number;
  title: string;
  prompt: string;
  clue_text: string | null;
  points: number;
  solved: boolean;
};

export type OrbitR4QuestionAdmin = OrbitR4QuestionPublic & {
  correct_answer: string;
  accepted_aliases: string[];
  explanation: string;
  is_active: boolean;
};

export interface OrbitR4SubroundPublic {
  subround_number: number;
  slug: string;
  title: string;
  description: string;
  intro_dialogue: string;
  key_name: string;
  key_symbol: string;
  key_color: string;
  is_active: boolean;
  is_reserved: boolean;
  unlocked: boolean;
  completed: boolean;
  key_earned: boolean;
  key_token: string | null;
  // Fragment ONLY revealed when Master Key stage is ready!
  key_fragment: string | null;
  questions: OrbitR4QuestionPublic[];
}

export interface OrbitR4StatePublic {
  story_started: boolean;
  started_at: string | null;
  deadline_at: string | null;
  remaining_seconds: number;
  current_subround: number;
  completed_subrounds: number[];
  solved_question_ids: string[];
  wrong_attempts: number;
  question_score: number;
  master_bonus_score: number;
  total_score: number;
  max_score: number;
  all_active_subrounds_completed: boolean;
  master_stage_unlocked: boolean;
  master_unlocked: boolean;
  master_unlocked_at: string | null;
  master_vault_title: string;
  master_hint: string | null;
  timed_out: boolean;
  subrounds: OrbitR4SubroundPublic[];
}

function normalizeAnswer(val: string): string {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

async function ensureDefaultMasterConfig() {
  const existing = await dbQueryOne<{
    id: number;
    vault_title: string;
    master_hint: string;
    master_answer_hash: string;
  }>(`SELECT * FROM orbit_r4_master_config WHERE id = 1`);
  if (existing) return existing;

  const hash = await bcrypt.hash("ORBIT", 10);
  await dbExecute(
    `INSERT INTO orbit_r4_master_config (id, vault_title, master_hint, master_answer_hash)
     VALUES (1, 'ORBIT AI MASTER KEY VAULT', 'Arrange your collected keys in order and combine their hidden fragments to decode the Master Key restoring ORBIT AI.', $1)
     ON CONFLICT (id) DO NOTHING`,
    [hash]
  );
  return {
    id: 1,
    vault_title: "ORBIT AI MASTER KEY VAULT",
    master_hint:
      "Arrange your collected keys in order and combine their hidden fragments to decode the Master Key restoring ORBIT AI.",
    master_answer_hash: hash,
  };
}

export async function getOrbitR4ParticipantState(
  teamId: string
): Promise<OrbitR4StatePublic> {
  const [subrounds, questions, stateRow, masterCfg] = await Promise.all([
    dbQuery<OrbitR4SubroundRow>(
      `SELECT subround_number, slug, title, description, intro_dialogue,
              key_name, key_symbol, key_color, key_fragment, is_active, is_reserved
       FROM orbit_r4_subrounds
       ORDER BY subround_number ASC`
    ),
    dbQuery<{
      id: string;
      subround_number: number;
      question_order: number;
      title: string;
      prompt: string;
      clue_text: string | null;
      points: number;
    }>(
      // NOTE: correct_answer, accepted_aliases, and explanation are NEVER selected here!
      `SELECT id, subround_number, question_order, title, prompt, clue_text, points
       FROM orbit_r4_questions
       WHERE is_active = TRUE
       ORDER BY subround_number ASC, question_order ASC`
    ),
    dbQueryOne<{
      story_started: boolean;
      started_at: string | null;
      deadline_at: string | null;
      current_subround: number;
      solved_question_ids: string[];
      completed_subrounds: number[];
      earned_keys: Record<string, { token: string; key_name: string; awarded_at: string }>;
      wrong_attempts: number;
      question_score: string | number;
      master_bonus_score: string | number;
      total_score: string | number;
      master_unlocked: boolean;
      master_unlocked_at: string | null;
      timed_out: boolean;
    }>(`SELECT * FROM orbit_r4_team_state WHERE team_id = $1`, [teamId]),
    ensureDefaultMasterConfig(),
  ]);

  let currentRow = stateRow;
  if (
    currentRow &&
    currentRow.story_started &&
    !currentRow.master_unlocked &&
    !currentRow.timed_out &&
    currentRow.deadline_at &&
    new Date(currentRow.deadline_at).getTime() <= Date.now()
  ) {
    await dbExecute(
      `UPDATE orbit_r4_team_state SET timed_out = TRUE, updated_at = NOW() WHERE team_id = $1`,
      [teamId]
    );
    currentRow = { ...currentRow, timed_out: true };
  }

  const completedSet = new Set(
    Array.isArray(currentRow?.completed_subrounds)
      ? currentRow!.completed_subrounds.map(Number)
      : []
  );
  const solvedSet = new Set(
    Array.isArray(currentRow?.solved_question_ids)
      ? currentRow!.solved_question_ids.map(String)
      : []
  );
  const earnedKeysMap = currentRow?.earned_keys || {};

  // Active playable subrounds (excludes Reserved Sub-Round 4 while unpopulated/inactive)
  const playableSubrounds = subrounds.filter((sr) => {
    const hasQs = questions.some((q) => q.subround_number === sr.subround_number);
    return sr.is_active && hasQs;
  });

  const allActiveCompleted =
    playableSubrounds.length > 0 &&
    playableSubrounds.every((sr) => completedSet.has(sr.subround_number));

  const masterStageUnlocked = Boolean(
    currentRow?.story_started &&
      allActiveCompleted &&
      !currentRow?.timed_out
  );

  const remainingSeconds = !currentRow?.story_started
    ? ORBIT_R4_DURATION_SECONDS
    : currentRow.master_unlocked || currentRow.timed_out
    ? 0
    : currentRow.deadline_at
    ? Math.max(
        0,
        Math.ceil(
          (new Date(currentRow.deadline_at).getTime() - Date.now()) / 1000
        )
      )
    : ORBIT_R4_DURATION_SECONDS;

  let prevPlayableCompleted = true;
  const subroundsPublic: OrbitR4SubroundPublic[] = subrounds.map((sr) => {
    const srQuestions = questions.filter(
      (q) => q.subround_number === sr.subround_number
    );
    const isPlayable = sr.is_active && srQuestions.length > 0;
    const completed = completedSet.has(sr.subround_number);
    const unlocked = Boolean(
      currentRow?.story_started &&
        !currentRow?.timed_out &&
        isPlayable &&
        (completed || prevPlayableCompleted)
    );
    if (isPlayable && !completed) {
      prevPlayableCompleted = false;
    }

    const earnedMeta = earnedKeysMap[String(sr.subround_number)] || null;
    const keyEarned = Boolean(completed && earnedMeta);

    return {
      subround_number: sr.subround_number,
      slug: sr.slug,
      title: sr.title,
      description: sr.description,
      intro_dialogue: sr.intro_dialogue,
      key_name: sr.key_name,
      key_symbol: sr.key_symbol,
      key_color: sr.key_color,
      is_active: sr.is_active,
      is_reserved: sr.is_reserved,
      unlocked,
      completed,
      key_earned: keyEarned,
      key_token: keyEarned ? earnedMeta!.token : null,
      // Strict fragment security: never send fragments until ALL required sub-rounds are completed!
      key_fragment: masterStageUnlocked && keyEarned ? sr.key_fragment : null,
      questions: unlocked
        ? srQuestions.map((q) => ({
            id: q.id,
            subround_number: q.subround_number,
            question_order: q.question_order,
            title: q.title,
            prompt: q.prompt,
            clue_text: q.clue_text,
            points: Number(q.points),
            solved: solvedSet.has(q.id),
          }))
        : [],
    };
  });

  return {
    story_started: Boolean(currentRow?.story_started),
    started_at: currentRow?.started_at ?? null,
    deadline_at: currentRow?.deadline_at ?? null,
    remaining_seconds: remainingSeconds,
    current_subround: currentRow?.current_subround ?? 1,
    completed_subrounds: Array.from(completedSet),
    solved_question_ids: Array.from(solvedSet),
    wrong_attempts: currentRow?.wrong_attempts ?? 0,
    question_score: Number(currentRow?.question_score ?? 0),
    master_bonus_score: Number(currentRow?.master_bonus_score ?? 0),
    total_score: Number(currentRow?.total_score ?? 0),
    max_score: 40,
    all_active_subrounds_completed: allActiveCompleted,
    master_stage_unlocked: masterStageUnlocked || Boolean(currentRow?.master_unlocked),
    master_unlocked: Boolean(currentRow?.master_unlocked),
    master_unlocked_at: currentRow?.master_unlocked_at ?? null,
    master_vault_title: masterCfg.vault_title,
    master_hint:
      masterStageUnlocked || currentRow?.master_unlocked
        ? masterCfg.master_hint
        : null,
    timed_out: Boolean(currentRow?.timed_out),
    subrounds: subroundsPublic,
  };
}

export async function startOrbitR4Mission(
  teamId: string
): Promise<OrbitR4StatePublic> {
  const existing = await dbQueryOne<{ team_id: string; story_started: boolean }>(
    `SELECT team_id, story_started FROM orbit_r4_team_state WHERE team_id = $1`,
    [teamId]
  );

  if (!existing || !existing.story_started) {
    await dbExecute(
      `INSERT INTO orbit_r4_team_state (
         team_id, story_started, started_at, deadline_at, current_subround
       ) VALUES ($1, TRUE, NOW(), NOW() + ($2 || ' seconds')::interval, 1)
       ON CONFLICT (team_id)
       DO UPDATE SET
         story_started = TRUE,
         started_at = COALESCE(orbit_r4_team_state.started_at, NOW()),
         deadline_at = COALESCE(orbit_r4_team_state.deadline_at, NOW() + ($2 || ' seconds')::interval),
         updated_at = NOW()`,
      [teamId, String(ORBIT_R4_DURATION_SECONDS)]
    );

    await dbExecute(
      `UPDATE teams
       SET escape_started_at = COALESCE(escape_started_at, NOW()), updated_at = NOW()
       WHERE id = $1`,
      [teamId]
    );
    await dbExecute(
      `INSERT INTO team_round_access (team_id, round_number, status, entered_at)
       VALUES ($1, 4, 'entered', NOW())
       ON CONFLICT (team_id, round_number) DO NOTHING`,
      [teamId]
    );

    await logActivity({
      team_id: teamId,
      actor_type: "participant",
      actor_identity: teamId,
      activity_type: "ORBIT_R4_MISSION_STARTED",
      round_number: 4,
      status: "success",
    });
    publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
  }

  return getOrbitR4ParticipantState(teamId);
}

async function syncOrbitR4ScoreToLeaderboard(teamId: string, scorePoints: number) {
  const r4 = await dbQueryOne<{ id: string }>(
    `SELECT id FROM rounds WHERE round_number = 4`
  );
  if (r4) {
    await dbExecute(
      `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
       VALUES ($1, $2, $3, 40, 'Round 4: ORBIT AI vs NEXUS', TRUE, NOW())
       ON CONFLICT (team_id, round_id)
       DO UPDATE SET
         points = EXCLUDED.points,
         max_points = 40,
         is_released = TRUE,
         updated_at = NOW()`,
      [teamId, r4.id, scorePoints]
    );
  }
  await recalculateLeaderboard();
}

export async function submitOrbitR4QuestionAnswer(
  teamId: string,
  questionId: string,
  submittedAnswer: string
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  correct?: boolean;
  already_solved?: boolean;
  subround_completed?: boolean;
  awarded_key?: { subround_number: number; key_name: string; token: string } | null;
  points_awarded?: number;
  message?: string;
  state?: OrbitR4StatePublic;
}> {
  const cleanSubmitted = normalizeAnswer(submittedAnswer);
  if (!cleanSubmitted) {
    return { ok: false, status: 400, error: "Please enter an answer before submitting." };
  }

  const txResult = await dbTransaction(async (tx) => {
    await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [teamId]);

    const stateRes = await tx.query<{
      story_started: boolean;
      deadline_at: string | null;
      current_subround: number;
      solved_question_ids: string[];
      completed_subrounds: number[];
      earned_keys: Record<string, { token: string; key_name: string; awarded_at: string }>;
      question_score: string | number;
      master_bonus_score: string | number;
      total_score: string | number;
      master_unlocked: boolean;
      timed_out: boolean;
    }>(`SELECT * FROM orbit_r4_team_state WHERE team_id = $1 FOR UPDATE`, [teamId]);

    const state = stateRes.rows[0];
    if (!state || !state.story_started) {
      return {
        ok: false,
        status: 403,
        error: "Press START MISSION first to enter NEXUS headquarters.",
      };
    }

    if (state.timed_out || (state.deadline_at && new Date(state.deadline_at).getTime() <= Date.now())) {
      await tx.query(
        `UPDATE orbit_r4_team_state SET timed_out = TRUE, updated_at = NOW() WHERE team_id = $1`,
        [teamId]
      );
      return {
        ok: false,
        status: 403,
        error: "Round 4 timer expired! Your earned score has been recorded.",
      };
    }

    const qRes = await tx.query<{
      id: string;
      subround_number: number;
      correct_answer: string;
      accepted_aliases: string[];
      points: number;
      is_active: boolean;
    }>(`SELECT * FROM orbit_r4_questions WHERE id = $1`, [questionId]);
    const q = qRes.rows[0];
    if (!q || !q.is_active) {
      return { ok: false, status: 404, error: "Question not found or inactive." };
    }

    const srRes = await tx.query<OrbitR4SubroundRow>(
      `SELECT * FROM orbit_r4_subrounds ORDER BY subround_number ASC`
    );
    const allQsRes = await tx.query<{ id: string; subround_number: number }>(
      `SELECT id, subround_number FROM orbit_r4_questions WHERE is_active = TRUE`
    );

    const completedSet = new Set(
      Array.isArray(state.completed_subrounds)
        ? state.completed_subrounds.map(Number)
        : []
    );

    // Check sequential unlock across active sub-rounds
    for (const sr of srRes.rows) {
      const hasQs = allQsRes.rows.some(
        (x) => x.subround_number === sr.subround_number
      );
      if (sr.is_active && hasQs && sr.subround_number < q.subround_number && !completedSet.has(sr.subround_number)) {
        return {
          ok: false,
          status: 403,
          error: `Complete Sub-Round ${sr.subround_number} (${sr.title}) first!`,
        };
      }
    }

    const solvedArr = Array.isArray(state.solved_question_ids)
      ? state.solved_question_ids.map(String)
      : [];
    if (solvedArr.includes(q.id)) {
      return {
        ok: true,
        status: 200,
        correct: true,
        already_solved: true,
        points_awarded: 0,
        message: "Question already solved — duplicate points prevented.",
      };
    }

    const acceptedSet = new Set<string>([
      normalizeAnswer(q.correct_answer),
      ...(Array.isArray(q.accepted_aliases)
        ? q.accepted_aliases.map(normalizeAnswer)
        : []),
    ]);

    const isCorrect = acceptedSet.has(cleanSubmitted);
    if (!isCorrect) {
      await tx.query(
        `UPDATE orbit_r4_team_state
         SET wrong_attempts = wrong_attempts + 1, updated_at = NOW()
         WHERE team_id = $1`,
        [teamId]
      );
      await tx.query(
        `INSERT INTO orbit_r4_question_attempts (team_id, subround_number, question_id, submitted_answer, is_correct, points_awarded)
         VALUES ($1, $2, $3, $4, FALSE, 0)`,
        [teamId, q.subround_number, q.id, submittedAnswer]
      );
      return {
        ok: true,
        status: 200,
        correct: false,
        points_awarded: 0,
        message:
          'NEXUS: "Incorrect! Check the clue carefully and try again, Guardian."',
      };
    }

    const nextSolved = [...solvedArr, q.id];
    const nextSolvedSet = new Set(nextSolved);
    const srQuestions = allQsRes.rows.filter(
      (x) => x.subround_number === q.subround_number
    );
    const subroundNowDone =
      srQuestions.length > 0 && srQuestions.every((x) => nextSolvedSet.has(x.id));

    const nextCompleted = subroundNowDone && !completedSet.has(q.subround_number)
      ? [...Array.from(completedSet), q.subround_number]
      : Array.from(completedSet);

    const nextKeys = { ...(state.earned_keys || {}) };
    let awardedKey: { subround_number: number; key_name: string; token: string } | null = null;
    if (subroundNowDone && !nextKeys[String(q.subround_number)]) {
      const srMeta = srRes.rows.find(
        (s) => s.subround_number === q.subround_number
      );
      const token = `ORB-K${q.subround_number}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;
      awardedKey = {
        subround_number: q.subround_number,
        key_name: srMeta?.key_name || `Key ${q.subround_number}`,
        token,
      };
      nextKeys[String(q.subround_number)] = {
        token,
        key_name: awardedKey.key_name,
        awarded_at: new Date().toISOString(),
      };
    }

    const nextQuestionScore = Math.min(
      40,
      Number(state.question_score || 0) + Number(q.points || 0)
    );
    const nextTotalScore = Math.min(
      40,
      nextQuestionScore + Number(state.master_bonus_score || 0)
    );

    const nextSubround = subroundNowDone
      ? Math.min(5, q.subround_number + 1)
      : state.current_subround;

    await tx.query(
      `UPDATE orbit_r4_team_state
       SET solved_question_ids = $2::jsonb,
           completed_subrounds = $3::jsonb,
           earned_keys = $4::jsonb,
           current_subround = $5,
           question_score = $6,
           total_score = $7,
           updated_at = NOW()
       WHERE team_id = $1`,
      [
        teamId,
        JSON.stringify(nextSolved),
        JSON.stringify(nextCompleted),
        JSON.stringify(nextKeys),
        nextSubround,
        nextQuestionScore,
        nextTotalScore,
      ]
    );

    await tx.query(
      `INSERT INTO orbit_r4_question_attempts (team_id, subround_number, question_id, submitted_answer, is_correct, points_awarded)
       VALUES ($1, $2, $3, $4, TRUE, $5)`,
      [teamId, q.subround_number, q.id, submittedAnswer, Number(q.points || 0)]
    );

    return {
      ok: true,
      status: 200,
      correct: true,
      subround_completed: subroundNowDone,
      awarded_key: awardedKey,
      points_awarded: Number(q.points || 0),
      next_total_score: nextTotalScore,
      message: subroundNowDone
        ? `Sub-Round ${q.subround_number} cleared! ${awardedKey?.key_name || "Key"} acquired!`
        : `Correct! +${q.points} pts awarded.`,
    };
  });

  if (!txResult.ok) return txResult;

  if (txResult.correct && typeof txResult.next_total_score === "number") {
    await syncOrbitR4ScoreToLeaderboard(teamId, txResult.next_total_score);
    publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
  }

  const fresh = await getOrbitR4ParticipantState(teamId);
  return {
    ...txResult,
    state: fresh,
  };
}

export async function submitOrbitR4MasterKey(
  teamId: string,
  submittedAnswer: string,
  arrangedOrder?: number[]
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  unlocked?: boolean;
  message?: string;
  state?: OrbitR4StatePublic;
}> {
  const cleanRaw = String(submittedAnswer || "").trim();
  if (!cleanRaw) {
    return { ok: false, status: 400, error: "Enter the decoded Master Key to override NEXUS." };
  }

  const [publicState, cfg, stateRow] = await Promise.all([
    getOrbitR4ParticipantState(teamId),
    ensureDefaultMasterConfig(),
    dbQueryOne<{
      question_score: string | number;
      master_unlocked: boolean;
      earned_keys: Record<string, { token: string }>;
    }>(`SELECT question_score, master_unlocked, earned_keys FROM orbit_r4_team_state WHERE team_id = $1`, [
      teamId,
    ]),
  ]);

  if (!publicState.master_stage_unlocked) {
    return {
      ok: false,
      status: 403,
      error: "Complete all active Round 4 sub-rounds and collect the required keys first.",
    };
  }

  if (stateRow?.master_unlocked) {
    return {
      ok: true,
      status: 200,
      unlocked: true,
      message: "ORBIT AI ALREADY RESTORED! Mission Completed!",
      state: publicState,
    };
  }

  // Validate key slot order when supplied
  const requiredNums = publicState.subrounds
    .filter((sr) => sr.is_active && sr.completed)
    .map((sr) => sr.subround_number);
  if (
    Array.isArray(arrangedOrder) &&
    arrangedOrder.length > 0 &&
    JSON.stringify(arrangedOrder) !== JSON.stringify(requiredNums)
  ) {
    await dbExecute(
      `UPDATE orbit_r4_team_state SET wrong_attempts = wrong_attempts + 1, updated_at = NOW() WHERE team_id = $1`,
      [teamId]
    );
    return {
      ok: false,
      status: 400,
      error: "Arrange all collected barrier keys in exact ascending barrier order (1 → 2 → 3...) first!",
    };
  }

  const valid =
    (await bcrypt.compare(cleanRaw, cfg.master_answer_hash)) ||
    (await bcrypt.compare(cleanRaw.toUpperCase(), cfg.master_answer_hash));

  if (!valid) {
    await dbExecute(
      `UPDATE orbit_r4_team_state SET wrong_attempts = wrong_attempts + 1, updated_at = NOW() WHERE team_id = $1`,
      [teamId]
    );
    return {
      ok: false,
      status: 400,
      error: 'NEXUS: "Master Key Override Denied! Combine the decoded key fragments carefully."',
    };
  }

  const qScore = Number(stateRow?.question_score ?? 0);
  const bonus = Math.max(0, 40 - qScore);
  const finalTotal = Math.min(40, qScore + bonus);

  await dbExecute(
    `UPDATE orbit_r4_team_state
     SET master_key_submitted = $2,
         master_bonus_score = $3,
         total_score = $4,
         master_unlocked = TRUE,
         master_unlocked_at = COALESCE(master_unlocked_at, NOW()),
         updated_at = NOW()
     WHERE team_id = $1`,
    [teamId, cleanRaw.toUpperCase(), bonus, finalTotal]
  );

  await dbExecute(
    `UPDATE teams SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW() WHERE id = $1`,
    [teamId]
  );
  await dbExecute(
    `INSERT INTO team_round_access (team_id, round_number, status, entered_at, completed_at)
     VALUES ($1, 4, 'completed', NOW(), NOW())
     ON CONFLICT (team_id, round_number)
     DO UPDATE SET status = 'completed', completed_at = COALESCE(team_round_access.completed_at, NOW())`,
    [teamId]
  );

  await syncOrbitR4ScoreToLeaderboard(teamId, finalTotal);
  await logActivity({
    team_id: teamId,
    actor_type: "participant",
    actor_identity: teamId,
    activity_type: "ORBIT_R4_MASTER_KEY_VICTORY",
    round_number: 4,
    status: "success",
  });
  publishRealtimeEvent("escape_progress_updated", { team_id: teamId });

  const fresh = await getOrbitR4ParticipantState(teamId);
  return {
    ok: true,
    status: 200,
    unlocked: true,
    message:
      "CONGRATULATIONS, GUARDIAN! YOU COLLECTED EVERY KEY, DEFEATED NEXUS, AND RESTORED ORBIT AI!",
    state: fresh,
  };
}

export async function getOrbitR4AdminBundle() {
  const [subrounds, questions, teamStates, masterCfg] = await Promise.all([
    dbQuery<OrbitR4SubroundRow>(
      `SELECT * FROM orbit_r4_subrounds ORDER BY subround_number ASC`
    ),
    dbQuery<OrbitR4QuestionAdmin>(
      `SELECT id, subround_number, question_order, title, prompt, clue_text,
              correct_answer, accepted_aliases, explanation, points, is_active
       FROM orbit_r4_questions
       ORDER BY subround_number ASC, question_order ASC`
    ),
    dbQuery(
      `SELECT s.*, t.team_name, t.team_code
       FROM orbit_r4_team_state s
       JOIN teams t ON t.id = s.team_id
       ORDER BY s.total_score DESC, s.updated_at DESC`
    ),
    ensureDefaultMasterConfig(),
  ]);

  return {
    subrounds,
    questions,
    team_states: teamStates,
    master_config: {
      vault_title: masterCfg.vault_title,
      master_hint: masterCfg.master_hint,
    },
  };
}
