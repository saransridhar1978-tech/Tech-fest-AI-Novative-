import { dbExecute, dbQuery, dbQueryOne } from "./db";

export type GameRoundConfigRow = {
  round_number: 1 | 2 | 3;
  game_key: "bridge_builder" | "snakes_ladders" | "bomb_defuse";
  title: string;
  language: string;
  description: string;
  hint_cost: number;
  wrong_penalty: number;
  timeout_penalty: number;
  question_time_limit_sec: number | null;
  is_enabled: boolean;
};

export interface GameQuestionPublic {
  id: string;
  round_number: 1 | 2 | 3;
  question_order: number;
  language: "python" | "java";
  difficulty: "easy" | "tricky";
  title: string;
  prompt: string;
  code_snippet: string;
  options: Array<{ key: "A" | "B" | "C" | "D"; text: string }>;
  points: number;
  available_points: number;
  checkpoint_meta: Record<string, unknown>;
  hint_used: boolean;
  hint_text: string | null;
  is_solved: boolean;
  question_closed: boolean;
  attempts: number;
  max_attempts: number;
  timeouts: number;
  points_awarded: number;
}

export interface TeamGameRoundStatePublic {
  round_number: 1 | 2 | 3;
  score_points: number;
  max_points: number;
  current_question_order: number;
  board_tile: number;
  hint_used_count: number;
  wrong_attempts: number;
  timeouts_count: number;
  status:
    | "locked"
    | "unlocked"
    | "in_progress"
    | "completed"
    | "timed_out"
    | "out_of_credits";
  deadline_at: string | null;
  bonus_seconds: number;
  shared_remaining_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface CodingGameRoundBundle {
  config: GameRoundConfigRow;
  state: TeamGameRoundStatePublic;
  questions: GameQuestionPublic[];
}

export const MAX_ATTEMPTS_PER_QUESTION = 3;

export function computeWrongDeduction(
  roundNumber: number,
  wrongAttempts: number
): number {
  if (wrongAttempts <= 0) return 0;
  if (roundNumber === 3) {
    // Bomb Defuse (4 pts): -1 on 1st wrong, -2 more (-3 total) on 2nd wrong
    return wrongAttempts === 1 ? 1 : 3;
  }
  // Bridge Builder & Snakes & Ladders (2 pts): -0 on 1st wrong, -1 on 2nd wrong
  return wrongAttempts === 1 ? 0 : 1;
}

export function computeQuestionAvailablePoints(
  roundNumber: number,
  maxPoints: number,
  hintUsed: boolean,
  wrongAttempts: number,
  questionClosed: boolean,
  isSolved: boolean,
  pointsAwarded: number,
  hintCost = 1
): number {
  if (isSolved) return Math.max(0, Number(pointsAwarded || 0));
  if (questionClosed || wrongAttempts >= MAX_ATTEMPTS_PER_QUESTION) return 0;
  const hintDed = hintUsed ? Math.max(0, hintCost) : 0;
  const wrongDed = computeWrongDeduction(roundNumber, wrongAttempts);
  return Math.max(0, maxPoints - hintDed - wrongDed);
}

export function isConcludedGameStatus(status?: string | null): boolean {
  return (
    status === "completed" ||
    status === "timed_out" ||
    status === "out_of_credits"
  );
}

export async function getParticipantCodingGamesBundle(
  teamId: string
): Promise<CodingGameRoundBundle[]> {
  const configs = await dbQuery<GameRoundConfigRow>(
    `SELECT round_number, game_key, title, language, description,
            hint_cost, wrong_penalty, timeout_penalty,
            question_time_limit_sec, is_enabled
     FROM game_round_configs
     ORDER BY round_number ASC`
  );

  const questions = await dbQuery<{
    id: string;
    round_number: 1 | 2 | 3;
    question_order: number;
    language: "python" | "java";
    difficulty: "easy" | "tricky";
    title: string;
    prompt: string;
    code_snippet: string;
    options: Array<{ key: "A" | "B" | "C" | "D"; text: string }>;
    hint_text: string;
    points: number;
    checkpoint_meta: Record<string, unknown>;
  }>(
    `SELECT id, round_number, question_order, language, difficulty, title,
            prompt, code_snippet, options, hint_text, points, checkpoint_meta
     FROM game_questions
     WHERE is_enabled = TRUE
     ORDER BY round_number ASC, question_order ASC`
  );

  let states = await dbQuery<{
    round_number: 1 | 2 | 3;
    score_points: number;
    current_question_order: number;
    board_tile: number;
    hint_used_count: number;
    wrong_attempts: number;
    timeouts_count: number;
    status: TeamGameRoundStatePublic["status"];
    deadline_at: string | null;
    bonus_seconds: number;
    started_at: string | null;
    completed_at: string | null;
  }>(
    `SELECT round_number, score_points, current_question_order,
            board_tile, hint_used_count, wrong_attempts, timeouts_count, status,
            deadline_at, bonus_seconds, started_at, completed_at
     FROM game_team_round_state
     WHERE team_id = $1`,
    [teamId]
  );

  // Lazy server-authoritative expiration if Round 3 shared timer expired while offline/refreshing
  const r3State = states.find((s) => s.round_number === 3);
  if (
    r3State &&
    r3State.status === "in_progress" &&
    r3State.deadline_at &&
    new Date(r3State.deadline_at).getTime() <= Date.now()
  ) {
    await dbExecute(
      `UPDATE game_team_round_state
       SET status = 'timed_out',
           timeouts_count = GREATEST(timeouts_count, 1),
           completed_at = COALESCE(completed_at, deadline_at, NOW()),
           updated_at = NOW()
       WHERE team_id = $1 AND round_number = 3 AND status = 'in_progress'`,
      [teamId]
    );
    await dbExecute(
      `UPDATE teams
       SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW()
       WHERE id = $1`,
      [teamId]
    );
    await dbExecute(
      `UPDATE team_round_access
       SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
       WHERE team_id = $1 AND round_number = 4`,
      [teamId]
    );
    await syncCodingGamesToLeaderboard(teamId);
    states = await dbQuery(
      `SELECT round_number, score_points, current_question_order,
              board_tile, hint_used_count, wrong_attempts, timeouts_count, status,
              deadline_at, bonus_seconds, started_at, completed_at
       FROM game_team_round_state
       WHERE team_id = $1`,
      [teamId]
    );
  }

  const progressRows = await dbQuery<{
    question_id: string;
    hint_used: boolean;
    is_solved: boolean;
    question_closed: boolean;
    attempts: number;
    timeouts: number;
    points_awarded: number;
  }>(
    `SELECT question_id, hint_used, is_solved, question_closed, attempts, timeouts, points_awarded
     FROM game_question_progress
     WHERE team_id = $1`,
    [teamId]
  );

  const stateMap = new Map(states.map((s) => [s.round_number, s]));
  const progMap = new Map(progressRows.map((p) => [p.question_id, p]));
  const nowMs = Date.now();

  return configs.map((cfg) => {
    const rawState = stateMap.get(cfg.round_number);
    const prevState =
      cfg.round_number > 1
        ? stateMap.get((cfg.round_number - 1) as 1 | 2 | 3)
        : undefined;
    const prevConcluded = isConcludedGameStatus(prevState?.status);

    const derivedStatus: TeamGameRoundStatePublic["status"] = rawState
      ? rawState.status
      : cfg.round_number === 1 || prevConcluded
      ? "unlocked"
      : "locked";

    let sharedRemainingSeconds: number | null = null;
    if (cfg.round_number === 3 && cfg.question_time_limit_sec) {
      if (isConcludedGameStatus(derivedStatus)) {
        sharedRemainingSeconds =
          rawState?.status === "timed_out"
            ? 0
            : rawState?.deadline_at
            ? Math.max(
                0,
                Math.ceil(
                  (new Date(rawState.deadline_at).getTime() -
                    new Date(rawState.completed_at || nowMs).getTime()) /
                    1000
                )
              )
            : 0;
      } else if (rawState?.deadline_at) {
        sharedRemainingSeconds = Math.max(
          0,
          Math.ceil((new Date(rawState.deadline_at).getTime() - nowMs) / 1000)
        );
      } else {
        sharedRemainingSeconds = cfg.question_time_limit_sec;
      }
    }

    const roundQsRaw = questions.filter((q) => q.round_number === cfg.round_number);
    const maxRoundPoints =
      roundQsRaw.reduce((acc, q) => acc + Number(q.points || 0), 0) ||
      (cfg.round_number === 3 ? 20 : 10);

    const roundState: TeamGameRoundStatePublic = {
      round_number: cfg.round_number,
      score_points: rawState?.score_points ?? 0,
      max_points: maxRoundPoints,
      current_question_order: rawState?.current_question_order ?? 1,
      board_tile: rawState?.board_tile ?? 1,
      hint_used_count: rawState?.hint_used_count ?? 0,
      wrong_attempts: rawState?.wrong_attempts ?? 0,
      timeouts_count: rawState?.timeouts_count ?? 0,
      status: derivedStatus,
      deadline_at: rawState?.deadline_at ?? null,
      bonus_seconds: rawState?.bonus_seconds ?? 0,
      shared_remaining_seconds: sharedRemainingSeconds,
      started_at: rawState?.started_at ?? null,
      completed_at: rawState?.completed_at ?? null,
    };

    const canViewQuestions = cfg.is_enabled && roundState.status !== "locked";

    const roundQuestions: GameQuestionPublic[] = roundQsRaw.map((q) => {
      const qp = progMap.get(q.id);
      const hintUsed = Boolean(qp?.hint_used);
      const isSolved = Boolean(qp?.is_solved);
      const attempts = qp?.attempts ?? 0;
      const questionClosed = Boolean(qp?.question_closed) || (!isSolved && attempts >= MAX_ATTEMPTS_PER_QUESTION);
      const pointsAwarded = qp?.points_awarded ?? 0;

      return {
        id: q.id,
        round_number: q.round_number,
        question_order: q.question_order,
        language: q.language,
        difficulty: q.difficulty,
        title: canViewQuestions ? q.title : `Locked Stage ${q.question_order}`,
        prompt: canViewQuestions
          ? q.prompt
          : "Complete the previous round to unlock this coding challenge.",
        code_snippet: canViewQuestions ? q.code_snippet : "",
        options: canViewQuestions && Array.isArray(q.options) ? q.options : [],
        points: q.points,
        available_points: computeQuestionAvailablePoints(
          q.round_number,
          q.points,
          hintUsed,
          attempts,
          questionClosed,
          isSolved,
          pointsAwarded,
          cfg.hint_cost ?? 1
        ),
        checkpoint_meta: q.checkpoint_meta || {},
        hint_used: hintUsed,
        // Strictly hide hint text until participant unlocks it!
        hint_text: canViewQuestions && hintUsed ? q.hint_text : null,
        is_solved: isSolved,
        question_closed: questionClosed,
        attempts,
        max_attempts: MAX_ATTEMPTS_PER_QUESTION,
        timeouts: qp?.timeouts ?? 0,
        points_awarded: pointsAwarded,
      };
    });

    return {
      config: {
        ...cfg,
        hint_cost: cfg.hint_cost ?? 1,
        question_time_limit_sec:
          cfg.round_number === 3 ? cfg.question_time_limit_sec ?? 30 : null,
      },
      state: roundState,
      questions: roundQuestions,
    };
  });
}

export async function syncCodingGamesToLeaderboard(teamId: string): Promise<void> {
  const round4 = await dbQueryOne<{ id: string; max_score: number }>(
    `SELECT id, max_score FROM rounds WHERE round_number = 4 OR round_type = 'escape_room' ORDER BY round_number DESC LIMIT 1`
  );
  if (!round4) return;

  const breakdown = await dbQueryOne<{
    bridge: string;
    snakes: string;
    bomb: string;
    total: string;
  }>(
    `SELECT
       COALESCE(MAX(CASE WHEN round_number = 1 THEN score_points END), 0)::text AS bridge,
       COALESCE(MAX(CASE WHEN round_number = 2 THEN score_points END), 0)::text AS snakes,
       COALESCE(MAX(CASE WHEN round_number = 3 THEN score_points END), 0)::text AS bomb,
       COALESCE(SUM(score_points), 0)::text AS total
     FROM game_team_round_state
     WHERE team_id = $1`,
    [teamId]
  );

  const bridgeScore = Math.max(0, Number(breakdown?.bridge ?? 0));
  const snakesScore = Math.max(0, Number(breakdown?.snakes ?? 0));
  const bombScore = Math.max(0, Number(breakdown?.bomb ?? 0));
  const totalScore = Math.max(0, Number(breakdown?.total ?? 0));

  await dbQueryOne(
    `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
     VALUES ($1, $2, $3, $4, 'AI Coding Games (3 Rounds) Total', TRUE, NOW())
     ON CONFLICT (team_id, round_id)
     DO UPDATE SET points = EXCLUDED.points, max_points = EXCLUDED.max_points, updated_at = NOW()
     RETURNING id`,
    [teamId, round4.id, totalScore, round4.max_score || 40]
  );

  const teamInfo = await dbQueryOne<{
    escape_started_at: string | null;
    escape_completed_at: string | null;
  }>(
    `SELECT escape_started_at, escape_completed_at FROM teams WHERE id = $1`,
    [teamId]
  );
  const otherScores = await dbQueryOne<{ r1: string; r2: string; r3: string }>(
    `SELECT
       COALESCE(MAX(CASE WHEN r.round_number = 1 THEN s.points END), 0)::text AS r1,
       COALESCE(MAX(CASE WHEN r.round_number = 2 THEN s.points END), 0)::text AS r2,
       COALESCE(MAX(CASE WHEN r.round_number = 3 THEN s.points END), 0)::text AS r3
     FROM scores s
     JOIN rounds r ON r.id = s.round_id
     WHERE s.team_id = $1`,
    [teamId]
  );
  const r1 = Math.max(0, Number(otherScores?.r1 ?? 0));
  const r2 = Math.max(0, Number(otherScores?.r2 ?? 0));
  const r3 = Math.max(0, Number(otherScores?.r3 ?? 0));
  const overall = r1 + r2 + r3 + totalScore;
  const escapeCompleted = Boolean(teamInfo?.escape_completed_at);
  const escapeTimeSec =
    teamInfo?.escape_started_at && teamInfo?.escape_completed_at
      ? Math.max(
          1,
          Math.round(
            (new Date(teamInfo.escape_completed_at).getTime() -
              new Date(teamInfo.escape_started_at).getTime()) /
              1000
          )
        )
      : null;

  await dbQueryOne(
    `INSERT INTO leaderboards (
       team_id, round1_score, round2_score, round3_score, round4_score,
       bridge_score, snakes_score, bomb_score,
       total_score, escape_completed, escape_time_seconds, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
     ON CONFLICT (team_id)
     DO UPDATE SET
       round1_score = EXCLUDED.round1_score,
       round2_score = EXCLUDED.round2_score,
       round3_score = EXCLUDED.round3_score,
       round4_score = EXCLUDED.round4_score,
       bridge_score = EXCLUDED.bridge_score,
       snakes_score = EXCLUDED.snakes_score,
       bomb_score = EXCLUDED.bomb_score,
       total_score = EXCLUDED.total_score,
       escape_completed = EXCLUDED.escape_completed,
       escape_time_seconds = EXCLUDED.escape_time_seconds,
       updated_at = NOW()
     RETURNING id`,
    [
      teamId,
      r1,
      r2,
      r3,
      totalScore,
      bridgeScore,
      snakesScore,
      bombScore,
      overall,
      escapeCompleted,
      escapeTimeSec,
    ]
  );

  // Single SQL window rank update
  await dbQuery(
    `UPDATE leaderboards l
     SET rank_position = ranked.rk
     FROM (
       SELECT id,
              ROW_NUMBER() OVER (
                ORDER BY total_score DESC, escape_completed DESC, COALESCE(escape_time_seconds, 999999) ASC
              ) AS rk
       FROM leaderboards
     ) ranked
     WHERE l.id = ranked.id`
  );
}
