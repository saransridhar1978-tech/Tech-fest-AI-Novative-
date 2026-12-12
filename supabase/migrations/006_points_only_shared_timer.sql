-- ============================================================
-- AI ARENA - Migration 006: Points-Only Scoring & Shared 30s Bomb Defuse Timer
-- Safely preserves all existing tables, teams, rounds, and scores.
-- ============================================================

ALTER TABLE game_team_round_state
  ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bonus_seconds INTEGER NOT NULL DEFAULT 0;

ALTER TABLE game_team_round_state
  DROP CONSTRAINT IF EXISTS game_team_round_state_status_check;

ALTER TABLE game_team_round_state
  ADD CONSTRAINT game_team_round_state_status_check
  CHECK (status IN ('locked', 'unlocked', 'in_progress', 'completed', 'timed_out', 'out_of_credits'));

ALTER TABLE game_question_progress
  ADD COLUMN IF NOT EXISTS question_closed BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE leaderboards
  ADD COLUMN IF NOT EXISTS bridge_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS snakes_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bomb_score NUMERIC(8,2) NOT NULL DEFAULT 0;

-- Update game_round_configs to points-only hint cost (1 pt) and Bomb Defuse shared 30s timer
UPDATE game_round_configs
SET
  hint_cost = 1,
  wrong_penalty = CASE WHEN round_number = 3 THEN 1 ELSE 0 END,
  timeout_penalty = CASE WHEN round_number = 3 THEN 4 ELSE 0 END,
  question_time_limit_sec = CASE WHEN round_number = 3 THEN 30 ELSE NULL END,
  stop_on_zero_credits = FALSE,
  description = CASE
    WHEN round_number = 1 THEN
      'Drive one continuous mountain-road adventure! Answer 5 beginner Python questions (2 pts each, max 10 pts) to clear obstacles along the way.'
    WHEN round_number = 2 THEN
      'Climb ladders and dodge jungle snakes across a 30-tile board! Answer 5 Java questions (2 pts each, max 10 pts) to reach the finish.'
    WHEN round_number = 3 THEN
      'Solve 5 mixed Python & Java puzzles (4 pts each, max 20 pts) before one shared 30-second countdown hits zero! Correct answers add +5 seconds.'
    ELSE description
  END,
  updated_at = NOW();

-- Backfill existing R4 sub-game scores onto leaderboards without erasing any team score
UPDATE leaderboards l
SET
  bridge_score = COALESCE(s1.score_points, 0),
  snakes_score = COALESCE(s2.score_points, 0),
  bomb_score = COALESCE(s3.score_points, 0)
FROM teams t
LEFT JOIN game_team_round_state s1 ON s1.team_id = t.id AND s1.round_number = 1
LEFT JOIN game_team_round_state s2 ON s2.team_id = t.id AND s2.round_number = 2
LEFT JOIN game_team_round_state s3 ON s3.team_id = t.id AND s3.round_number = 3
WHERE l.team_id = t.id;
