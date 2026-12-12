-- ============================================================
-- AI ARENA - Round 4: Four Playable Games Progress Tracking
-- 4 Games x 5 Challenges = 20 Challenges Total
-- ============================================================

CREATE TABLE IF NOT EXISTS round4_challenge_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 4),
  game_key VARCHAR(40) NOT NULL CHECK (
    game_key IN ('bridge_builder', 'robot_rescue', 'bomb_defuse', 'final_boss')
  ),
  challenge_number INTEGER NOT NULL CHECK (challenge_number BETWEEN 1 AND 5),
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('unlocked', 'completed')),
  attempts INTEGER NOT NULL DEFAULT 1,
  score_awarded INTEGER NOT NULL DEFAULT 0,
  submission_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, game_number, challenge_number)
);

CREATE INDEX IF NOT EXISTS idx_r4_progress_team
  ON round4_challenge_progress (team_id, game_number, challenge_number);

ALTER TABLE round4_challenge_progress ENABLE ROW LEVEL SECURITY;
