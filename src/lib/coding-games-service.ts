import { dbQuery, dbQueryOne } from "./db";
import { recalculateLeaderboard } from "./leaderboard";

export type GameRoundConfigRow = {
  round_number: 1 | 2 | 3;
  game_key: "bridge_builder" | "snakes_ladders" | "bomb_defuse";
  title: string;
  language: string;
  description: string;
  starting_credits: number;
  hint_cost: number;
  wrong_penalty: number;
  timeout_penalty: number;
  question_time_limit_sec: number | null;
  stop_on_zero_credits: boolean;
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
  checkpoint_meta: Record<string, unknown>;
  hint_used: boolean;
  hint_text: string | null;
  is_solved: boolean;
  attempts: number;
  timeouts: number;
  points_awarded: number;
}

export interface TeamGameRoundStatePublic {
  round_number: 1 | 2 | 3;
  remaining_credits: number;
  score_points: number;
  current_question_order: number;
  board_tile: number;
  hint_used_count: number;
  wrong_attempts: number;
  timeouts_count: number;
  status: "locked" | "unlocked" | "in_progress" | "completed" | "out_of_credits";
  active_question_started_at: string | null;
  question_remaining_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface CodingGameRoundBundle {
  config: GameRoundConfigRow;
  state: TeamGameRoundStatePublic;
  questions: GameQuestionPublic[];
}

export async function getParticipantCodingGamesBundle(
  teamId: string
): Promise<CodingGameRoundBundle[]> {
  const configs = await dbQuery<GameRoundConfigRow>(
    `SELECT round_number, game_key, title, language, description,
            starting_credits, hint_cost, wrong_penalty, timeout_penalty,
            question_time_limit_sec, stop_on_zero_credits, is_enabled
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

  const states = await dbQuery<{
    round_number: 1 | 2 | 3;
    remaining_credits: number;
    score_points: number;
    current_question_order: number;
    board_tile: number;
    hint_used_count: number;
    wrong_attempts: number;
    timeouts_count: number;
    status: "locked" | "unlocked" | "in_progress" | "completed" | "out_of_credits";
    active_question_started_at: string | null;
    started_at: string | null;
    completed_at: string | null;
  }>(
    `SELECT round_number, remaining_credits, score_points, current_question_order,
            board_tile, hint_used_count, wrong_attempts, timeouts_count, status,
            active_question_started_at, started_at, completed_at
     FROM game_team_round_state
     WHERE team_id = $1`,
    [teamId]
  );

  const progressRows = await dbQuery<{
    question_id: string;
    hint_used: boolean;
    is_solved: boolean;
    attempts: number;
    timeouts: number;
    points_awarded: number;
  }>(
    `SELECT question_id, hint_used, is_solved, attempts, timeouts, points_awarded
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
    const prevConcluded =
      prevState?.status === "completed" || prevState?.status === "out_of_credits";

    const derivedStatus: TeamGameRoundStatePublic["status"] = rawState
      ? rawState.status
      : cfg.round_number === 1 || prevConcluded
      ? "unlocked"
      : "locked";

    let questionRemainingSeconds: number | null = null;
    if (cfg.question_time_limit_sec) {
      if (rawState?.active_question_started_at) {
        const elapsed = Math.floor(
          (nowMs - new Date(rawState.active_question_started_at).getTime()) / 1000
        );
        questionRemainingSeconds = Math.max(0, cfg.question_time_limit_sec - elapsed);
      } else {
        questionRemainingSeconds = cfg.question_time_limit_sec;
      }
    }

    const roundState: TeamGameRoundStatePublic = {
      round_number: cfg.round_number,
      remaining_credits: rawState?.remaining_credits ?? cfg.starting_credits,
      score_points: rawState?.score_points ?? 0,
      current_question_order: rawState?.current_question_order ?? 1,
      board_tile: rawState?.board_tile ?? 1,
      hint_used_count: rawState?.hint_used_count ?? 0,
      wrong_attempts: rawState?.wrong_attempts ?? 0,
      timeouts_count: rawState?.timeouts_count ?? 0,
      status: derivedStatus,
      active_question_started_at: rawState?.active_question_started_at ?? null,
      question_remaining_seconds: questionRemainingSeconds,
      started_at: rawState?.started_at ?? null,
      completed_at: rawState?.completed_at ?? null,
    };

    const canViewQuestions =
      cfg.is_enabled && roundState.status !== "locked";

    const roundQuestions: GameQuestionPublic[] = questions
      .filter((q) => q.round_number === cfg.round_number)
      .map((q) => {
        const qp = progMap.get(q.id);
        const hintUsed = Boolean(qp?.hint_used);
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
          checkpoint_meta: q.checkpoint_meta || {},
          hint_used: hintUsed,
          // Strictly hide hint text until participant pays the hint credit cost!
          hint_text: canViewQuestions && hintUsed ? q.hint_text : null,
          is_solved: Boolean(qp?.is_solved),
          attempts: qp?.attempts ?? 0,
          timeouts: qp?.timeouts ?? 0,
          points_awarded: qp?.points_awarded ?? 0,
        };
      });

    return {
      config: cfg,
      state: roundState,
      questions: roundQuestions,
    };
  });
}

export async function syncCodingGamesToLeaderboard(teamId: string): Promise<void> {
  const round4 = await dbQueryOne<{ id: string; max_score: number }>(
    `SELECT id, max_score FROM rounds WHERE round_number = 4 OR round_type = 'escape_room' ORDER BY round_number DESC LIMIT 1`
  );
  if (round4) {
    const ptsRes = await dbQueryOne<{ total: string }>(
      `SELECT COALESCE(SUM(score_points), 0)::text AS total
       FROM game_team_round_state
       WHERE team_id = $1`,
      [teamId]
    );
    const totalScore = Number(ptsRes?.total ?? 0);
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
    const r1 = Number(otherScores?.r1 ?? 0);
    const r2 = Number(otherScores?.r2 ?? 0);
    const r3 = Number(otherScores?.r3 ?? 0);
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
         total_score, escape_completed, escape_time_seconds, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (team_id)
       DO UPDATE SET
         round1_score = EXCLUDED.round1_score,
         round2_score = EXCLUDED.round2_score,
         round3_score = EXCLUDED.round3_score,
         round4_score = EXCLUDED.round4_score,
         total_score = EXCLUDED.total_score,
         escape_completed = EXCLUDED.escape_completed,
         escape_time_seconds = EXCLUDED.escape_time_seconds,
         updated_at = NOW()
       RETURNING id`,
      [teamId, r1, r2, r3, totalScore, overall, escapeCompleted, escapeTimeSec]
    );

    // Single SQL window rank update (O(1) network round trip instead of N updates)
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
    return;
  }
  await recalculateLeaderboard();
}
