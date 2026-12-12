-- ============================================================
-- AI ARENA - Three Coding Game Rounds Architecture
-- 1. Round 1: Bridge Builder (Python)
-- 2. Round 2: Snakes & Ladders (Java)
-- 3. Round 3: Bomb Defuse (Python + Java)
-- ============================================================

CREATE TABLE IF NOT EXISTS game_round_configs (
  round_number INTEGER PRIMARY KEY CHECK (round_number BETWEEN 1 AND 3),
  game_key VARCHAR(40) NOT NULL UNIQUE CHECK (
    game_key IN ('bridge_builder', 'snakes_ladders', 'bomb_defuse')
  ),
  title VARCHAR(160) NOT NULL,
  language VARCHAR(40) NOT NULL,
  description TEXT NOT NULL,
  starting_credits INTEGER NOT NULL DEFAULT 10,
  hint_cost INTEGER NOT NULL DEFAULT 3,
  wrong_penalty INTEGER NOT NULL DEFAULT 1,
  timeout_penalty INTEGER NOT NULL DEFAULT 1,
  question_time_limit_sec INTEGER,
  stop_on_zero_credits BOOLEAN NOT NULL DEFAULT TRUE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 3),
  question_order INTEGER NOT NULL CHECK (question_order BETWEEN 1 AND 10),
  language VARCHAR(20) NOT NULL CHECK (language IN ('python', 'java')),
  difficulty VARCHAR(20) NOT NULL DEFAULT 'easy' CHECK (difficulty IN ('easy', 'tricky')),
  title VARCHAR(180) NOT NULL,
  prompt TEXT NOT NULL,
  code_snippet TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_option VARCHAR(4) NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  hint_text TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 20,
  checkpoint_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (round_number, question_order)
);

CREATE TABLE IF NOT EXISTS game_team_round_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 3),
  remaining_credits INTEGER NOT NULL DEFAULT 10,
  score_points INTEGER NOT NULL DEFAULT 0,
  current_question_order INTEGER NOT NULL DEFAULT 1,
  board_tile INTEGER NOT NULL DEFAULT 1,
  hint_used_count INTEGER NOT NULL DEFAULT 0,
  wrong_attempts INTEGER NOT NULL DEFAULT 0,
  timeouts_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(25) NOT NULL DEFAULT 'locked' CHECK (
    status IN ('locked', 'unlocked', 'in_progress', 'completed', 'out_of_credits')
  ),
  active_question_started_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, round_number)
);

CREATE TABLE IF NOT EXISTS game_question_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 3),
  question_id UUID NOT NULL REFERENCES game_questions(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL,
  hint_used BOOLEAN NOT NULL DEFAULT FALSE,
  is_solved BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INTEGER NOT NULL DEFAULT 0,
  timeouts INTEGER NOT NULL DEFAULT 0,
  credits_spent INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  solved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, question_id)
);

CREATE TABLE IF NOT EXISTS game_question_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 3),
  question_id UUID NOT NULL REFERENCES game_questions(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL,
  selected_option VARCHAR(10),
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  is_timeout BOOLEAN NOT NULL DEFAULT FALSE,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  hint_used BOOLEAN NOT NULL DEFAULT FALSE,
  credits_deducted INTEGER NOT NULL DEFAULT 0,
  remaining_credits_after INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_team_round_state_team
  ON game_team_round_state (team_id, round_number);

CREATE INDEX IF NOT EXISTS idx_game_question_progress_team
  ON game_question_progress (team_id, round_number, question_order);

CREATE INDEX IF NOT EXISTS idx_game_question_attempts_team
  ON game_question_attempts (team_id, round_number, created_at DESC);

ALTER TABLE game_round_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_team_round_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_question_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_question_attempts ENABLE ROW LEVEL SECURITY;
