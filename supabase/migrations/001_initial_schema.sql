-- ============================================================
-- AI ARENA - Complete PostgreSQL Database Schema
-- Compatible with Supabase PostgreSQL & Embedded PGlite
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Rooms
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_number VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  building VARCHAR(120) DEFAULT 'AI Innovation Block',
  capacity INTEGER NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Admin Users (RBAC: super_admin, admin, evaluator)
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'evaluator')),
  assigned_room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Teams
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_code VARCHAR(40) NOT NULL UNIQUE,
  team_name VARCHAR(150) NOT NULL UNIQUE,
  leader_name VARCHAR(150) NOT NULL,
  leader_email VARCHAR(255),
  leader_phone VARCHAR(40),
  room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  current_round_number INTEGER NOT NULL DEFAULT 1,
  escape_started_at TIMESTAMPTZ,
  escape_completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Participants (team members)
CREATE TABLE IF NOT EXISTS participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(40),
  department VARCHAR(120),
  is_leader BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Rounds (4 competition rounds)
CREATE TABLE IF NOT EXISTS rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number INTEGER NOT NULL UNIQUE CHECK (round_number BETWEEN 1 AND 4),
  slug VARCHAR(60) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  subtitle VARCHAR(255),
  theme TEXT,
  topic TEXT,
  description TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  submissions_open BOOLEAN NOT NULL DEFAULT FALSE,
  allow_resubmission BOOLEAN NOT NULL DEFAULT FALSE,
  duration_seconds INTEGER NOT NULL DEFAULT 1800,
  max_file_size_mb INTEGER NOT NULL DEFAULT 25,
  allowed_formats JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_duration_limit_sec INTEGER DEFAULT 90,
  max_score INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Round Instructions (ordered steps/rules per round)
CREATE TABLE IF NOT EXISTS round_instructions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL DEFAULT 1,
  title VARCHAR(180) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Reference Images / Videos / Example Assets
CREATE TABLE IF NOT EXISTS reference_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  caption TEXT,
  asset_type VARCHAR(30) NOT NULL DEFAULT 'image' CHECK (asset_type IN ('image', 'video', 'example_meme')),
  storage_path TEXT NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Timers (global & round synchronized timer + buzzer state)
CREATE TABLE IF NOT EXISTS timers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL UNIQUE REFERENCES rounds(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused', 'ended')),
  duration_seconds INTEGER NOT NULL DEFAULT 1800,
  remaining_seconds INTEGER NOT NULL DEFAULT 1800,
  started_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  buzzer_triggered_at TIMESTAMPTZ,
  buzzer_count INTEGER NOT NULL DEFAULT 0,
  auto_buzzer BOOLEAN NOT NULL DEFAULT TRUE,
  buzzer_message VARCHAR(255) DEFAULT 'TIME ALERT! Check stage instructions.',
  updated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Submissions (Rounds 1, 2, 3)
CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  title VARCHAR(200),
  prompt_text TEXT,
  explanation TEXT,
  file_path TEXT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  evaluator_comment TEXT,
  score NUMERIC(8,2) DEFAULT 0,
  marks_released BOOLEAN NOT NULL DEFAULT FALSE,
  allow_resubmit_override BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  evaluated_at TIMESTAMPTZ,
  evaluated_by UUID REFERENCES admin_users(id) ON DELETE SET NULL
);

-- 10. Scores (per team per round summary)
CREATE TABLE IF NOT EXISTS scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  points NUMERIC(8,2) NOT NULL DEFAULT 0,
  max_points NUMERIC(8,2) NOT NULL DEFAULT 100,
  remarks TEXT,
  is_released BOOLEAN NOT NULL DEFAULT FALSE,
  awarded_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, round_id)
);

-- 11. Riddle Stages (Round 4 Escape Room stages)
CREATE TABLE IF NOT EXISTS riddle_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_order INTEGER NOT NULL,
  title VARCHAR(180) NOT NULL,
  activity_type VARCHAR(40) NOT NULL CHECK (
    activity_type IN ('technical_quiz', 'logical_riddle', 'physical_activity', 'comedy_challenge', 'final_mystery')
  ),
  description TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 25,
  time_limit_seconds INTEGER NOT NULL DEFAULT 300,
  is_locked_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_admin_approval BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Riddles (content & backend-only answers for each stage)
CREATE TABLE IF NOT EXISTS riddles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_id UUID NOT NULL UNIQUE REFERENCES riddle_stages(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_answer TEXT NOT NULL DEFAULT '',
  hint_text TEXT,
  hint_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  hint_penalty INTEGER NOT NULL DEFAULT 5,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Team Progress (per-team Escape Room state)
CREATE TABLE IF NOT EXISTS team_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES riddle_stages(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL DEFAULT 'locked' CHECK (status IN ('locked', 'unlocked', 'awaiting_approval', 'completed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  hint_used BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_answer TEXT,
  points_earned INTEGER NOT NULL DEFAULT 0,
  unlocked_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  approved_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, stage_id)
);

-- 14. Leaderboards
CREATE TABLE IF NOT EXISTS leaderboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL UNIQUE REFERENCES teams(id) ON DELETE CASCADE,
  round1_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  round2_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  round3_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  round4_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  total_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  escape_completed BOOLEAN NOT NULL DEFAULT FALSE,
  escape_time_seconds INTEGER,
  rank_position INTEGER,
  is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  winner_title VARCHAR(120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Event Settings (global configuration, schedule, rules, announcement)
CREATE TABLE IF NOT EXISTS event_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name VARCHAR(120) NOT NULL DEFAULT 'AI ARENA',
  tagline VARCHAR(255) NOT NULL DEFAULT 'Think. Create. Innovate. Conquer.',
  intro_text TEXT NOT NULL,
  results_published BOOLEAN NOT NULL DEFAULT FALSE,
  winners_announced BOOLEAN NOT NULL DEFAULT FALSE,
  announcement_message TEXT,
  current_active_round INTEGER,
  schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_teams_room ON teams(room_id);
CREATE INDEX IF NOT EXISTS idx_teams_code ON teams(team_code);
CREATE INDEX IF NOT EXISTS idx_participants_team ON participants(team_id);
CREATE INDEX IF NOT EXISTS idx_submissions_team_round ON submissions(team_id, round_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_scores_team ON scores(team_id);
CREATE INDEX IF NOT EXISTS idx_team_progress_team ON team_progress(team_id);
CREATE INDEX IF NOT EXISTS idx_riddle_stages_order ON riddle_stages(stage_order);
==