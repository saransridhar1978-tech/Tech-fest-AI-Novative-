import path from "path";
import fs from "fs";
import type { Pool as PgPoolType } from "pg";
import type { PGlite as PGliteType } from "@electric-sql/pglite";

export interface QueryResultRow {
  [key: string]: unknown;
}

interface DbTx {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
  exec(sql: string): Promise<void>;
}

interface DbAdapter extends DbTx {
  kind: "pg" | "pglite";
  transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T>;
}

declare global {
  var __aiArenaDbAdapter: DbAdapter | undefined;
  var __aiArenaInitPromise: Promise<DbAdapter> | undefined;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_number VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  building VARCHAR(120) DEFAULT 'AI Innovation Block',
  capacity INTEGER NOT NULL DEFAULT 30,
  assigned_round_number INTEGER NOT NULL DEFAULT 1 CHECK (assigned_round_number BETWEEN 1 AND 4),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rooms ADD COLUMN IF NOT EXISTS assigned_round_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'evaluator')),
  CONSTRAINT admin_users_exclusive_super_admin_chk CHECK (role <> 'super_admin' OR LOWER(TRIM(email)) = 'saransridhar1978@gmail.com'),
  assigned_room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_code VARCHAR(40) NOT NULL UNIQUE,
  registration_number VARCHAR(60) UNIQUE,
  team_name VARCHAR(150) NOT NULL UNIQUE,
  leader_name VARCHAR(150) NOT NULL,
  leader_email VARCHAR(255),
  leader_phone VARCHAR(40),
  password_hash TEXT,
  room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  registration_status VARCHAR(30) NOT NULL DEFAULT 'registered' CHECK (registration_status IN ('registered', 'verified', 'suspended', 'checked_in')),
  current_round_number INTEGER NOT NULL DEFAULT 1,
  last_login_at TIMESTAMPTZ,
  escape_started_at TIMESTAMPTZ,
  escape_completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE teams ADD COLUMN IF NOT EXISTS registration_number VARCHAR(60) UNIQUE;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS registration_status VARCHAR(30) NOT NULL DEFAULT 'registered';
ALTER TABLE teams ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS password_hash TEXT;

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

CREATE TABLE IF NOT EXISTS rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number INTEGER NOT NULL UNIQUE CHECK (round_number >= 1),
  slug VARCHAR(60) NOT NULL UNIQUE,
  round_type VARCHAR(40) NOT NULL DEFAULT 'submission_image',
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

CREATE TABLE IF NOT EXISTS round_instructions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL DEFAULT 1,
  title VARCHAR(180) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS riddle_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_order INTEGER NOT NULL,
  title VARCHAR(180) NOT NULL,
  activity_type VARCHAR(40) NOT NULL CHECK (
    activity_type IN ('route_finder', 'treasure_hunter', 'technical_quiz', 'logical_riddle', 'physical_activity', 'comedy_challenge', 'final_mystery')
  ),
  difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
  description TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 25,
  time_limit_seconds INTEGER NOT NULL DEFAULT 300,
  is_locked_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  requires_admin_approval BOOLEAN NOT NULL DEFAULT FALSE,
  game_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE riddle_stages DROP CONSTRAINT IF EXISTS riddle_stages_activity_type_check;
ALTER TABLE riddle_stages ADD CONSTRAINT riddle_stages_activity_type_check CHECK (activity_type IN ('route_finder', 'treasure_hunter', 'technical_quiz', 'logical_riddle', 'physical_activity', 'comedy_challenge', 'final_mystery'));
ALTER TABLE riddle_stages ADD COLUMN IF NOT EXISTS difficulty VARCHAR(20) NOT NULL DEFAULT 'medium';
ALTER TABLE riddle_stages ADD COLUMN IF NOT EXISTS game_config JSONB NOT NULL DEFAULT '{}'::jsonb;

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

CREATE TABLE IF NOT EXISTS event_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name VARCHAR(120) NOT NULL DEFAULT 'AI NOVATIVE',
  tagline VARCHAR(255) NOT NULL DEFAULT 'Think. Create. Innovate. Conquer.',
  intro_text TEXT NOT NULL,
  results_published BOOLEAN NOT NULL DEFAULT FALSE,
  winners_announced BOOLEAN NOT NULL DEFAULT FALSE,
  announcement_message TEXT,
  current_active_round INTEGER,
  schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  portal_config JSONB NOT NULL DEFAULT '{"show_banner":true,"banner_title":"AI NOVATIVE Live Control","banner_message":"Welcome to AI NOVATIVE! Access your enabled competition rounds below and submit before the admin deadline.","show_team_card":true,"show_progress_strip":true,"show_instructions":true,"show_reference_assets":true,"show_submissions_history":true,"allow_submissions":true,"custom_sections":[]}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rounds DROP CONSTRAINT IF EXISTS rounds_round_number_check;
ALTER TABLE rounds ADD CONSTRAINT rounds_round_number_check CHECK (round_number >= 1);
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS round_type VARCHAR(40) NOT NULL DEFAULT 'submission_image';
ALTER TABLE event_settings ADD COLUMN IF NOT EXISTS portal_config JSONB NOT NULL DEFAULT '{"show_banner":true,"banner_title":"AI NOVATIVE Live Control","banner_message":"Welcome to AI NOVATIVE! Access your enabled competition rounds below and submit before the admin deadline.","show_team_card":true,"show_progress_strip":true,"show_instructions":true,"show_reference_assets":true,"show_submissions_history":true,"allow_submissions":true,"custom_sections":[]}'::jsonb;

CREATE TABLE IF NOT EXISTS event_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_code VARCHAR(64) NOT NULL UNIQUE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  last_used_by VARCHAR(150),
  created_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, round_number)
);

CREATE TABLE IF NOT EXISTS team_round_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  event_key_id UUID REFERENCES event_keys(id) ON DELETE SET NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status VARCHAR(30) NOT NULL DEFAULT 'entered' CHECK (status IN ('entered', 'submitted', 'completed')),
  UNIQUE (team_id, round_number)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  team_code VARCHAR(40),
  team_name VARCHAR(150),
  actor_type VARCHAR(20) NOT NULL CHECK (actor_type IN ('admin', 'participant', 'system')),
  actor_identity VARCHAR(255) NOT NULL,
  activity_type VARCHAR(60) NOT NULL,
  round_number INTEGER,
  status VARCHAR(30) NOT NULL DEFAULT 'success',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS room_access_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  room_number VARCHAR(50) NOT NULL,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, room_id, round_number)
);

CREATE TABLE IF NOT EXISTS admin_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code VARCHAR(64) NOT NULL UNIQUE,
  role VARCHAR(30) NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'evaluator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  used_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ,
  created_by UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_leader_email_unique
  ON teams (LOWER(TRIM(leader_email)))
  WHERE leader_email IS NOT NULL AND TRIM(leader_email) <> '';
CREATE INDEX IF NOT EXISTS idx_rooms_number_upper ON rooms(UPPER(TRIM(room_number)));
CREATE INDEX IF NOT EXISTS idx_room_access_team ON room_access_records(team_id);
CREATE INDEX IF NOT EXISTS idx_room_access_room ON room_access_records(room_id);
CREATE INDEX IF NOT EXISTS idx_admin_invites_code_upper ON admin_invites(UPPER(TRIM(invite_code)));
CREATE INDEX IF NOT EXISTS idx_admin_invites_created_by ON admin_invites(created_by);
CREATE INDEX IF NOT EXISTS idx_admin_invites_used_by ON admin_invites(used_by);

CREATE INDEX IF NOT EXISTS idx_teams_room ON teams(room_id);
CREATE INDEX IF NOT EXISTS idx_teams_code ON teams(team_code);
CREATE INDEX IF NOT EXISTS idx_teams_name_lower ON teams(LOWER(TRIM(team_name)));
CREATE INDEX IF NOT EXISTS idx_participants_team ON participants(team_id);
CREATE INDEX IF NOT EXISTS idx_submissions_team_round ON submissions(team_id, round_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_scores_team ON scores(team_id);
CREATE INDEX IF NOT EXISTS idx_team_progress_team ON team_progress(team_id);
CREATE INDEX IF NOT EXISTS idx_riddle_stages_order ON riddle_stages(stage_order);
CREATE INDEX IF NOT EXISTS idx_event_keys_code_upper ON event_keys(UPPER(TRIM(key_code)));
CREATE INDEX IF NOT EXISTS idx_event_keys_round_id ON event_keys(round_id);
CREATE INDEX IF NOT EXISTS idx_event_keys_created_by ON event_keys(created_by);
CREATE INDEX IF NOT EXISTS idx_team_round_access_event_key ON team_round_access(event_key_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_team_id ON activity_logs(team_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_type_created ON activity_logs(activity_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_round_num ON activity_logs(round_number);

ALTER TABLE leaderboards ADD COLUMN IF NOT EXISTS bridge_score NUMERIC(8,2) NOT NULL DEFAULT 0;
ALTER TABLE leaderboards ADD COLUMN IF NOT EXISTS snakes_score NUMERIC(8,2) NOT NULL DEFAULT 0;
ALTER TABLE leaderboards ADD COLUMN IF NOT EXISTS bomb_score NUMERIC(8,2) NOT NULL DEFAULT 0;
ALTER TABLE game_team_round_state ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ;
ALTER TABLE game_team_round_state ADD COLUMN IF NOT EXISTS bonus_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_question_progress ADD COLUMN IF NOT EXISTS question_closed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE leaderboards ADD COLUMN IF NOT EXISTS round5_score NUMERIC(8,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS team_security_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  key_slug VARCHAR(40) NOT NULL,
  key_name VARCHAR(80) NOT NULL,
  key_token VARCHAR(64) NOT NULL,
  awarded_reason VARCHAR(160) NOT NULL DEFAULT 'Round requirement verified',
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (team_id, round_number),
  UNIQUE (team_id, key_slug)
);

CREATE TABLE IF NOT EXISTS nexus_blacksite_progress (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ NOT NULL,
  current_level INTEGER NOT NULL DEFAULT 1,
  completed_levels JSONB NOT NULL DEFAULT '[]'::jsonb,
  level_attempts JSONB NOT NULL DEFAULT '{}'::jsonb,
  wrong_attempts INTEGER NOT NULL DEFAULT 0,
  score_points NUMERIC(8,2) NOT NULL DEFAULT 0,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  timed_out BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nexus_blacksite_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  level_number INTEGER NOT NULL,
  selected_option VARCHAR(10),
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  is_timeout BOOLEAN NOT NULL DEFAULT FALSE,
  points_awarded NUMERIC(8,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nexus_vault_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  vault_title VARCHAR(160) NOT NULL DEFAULT 'THE FINAL OVERRIDE – DEFEAT NEXUS',
  master_password_hash TEXT NOT NULL,
  master_password_hint TEXT NOT NULL,
  key_sequence JSONB NOT NULL DEFAULT '["creativity_key","vision_key","intelligence_key","cipher_key","mastermind_key"]'::jsonb,
  key_clues JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_finale_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nexus_vault_unlocks (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  inserted_sequence JSONB NOT NULL DEFAULT '[]'::jsonb,
  sequence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INTEGER NOT NULL DEFAULT 0,
  vault_status VARCHAR(30) NOT NULL DEFAULT 'locked',
  unlocked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orbit_r4_subrounds (
  subround_number INTEGER PRIMARY KEY CHECK (subround_number BETWEEN 1 AND 4),
  slug VARCHAR(64) NOT NULL UNIQUE,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  intro_dialogue TEXT NOT NULL DEFAULT '',
  key_name VARCHAR(80) NOT NULL,
  key_symbol VARCHAR(24) NOT NULL,
  key_color VARCHAR(32) NOT NULL DEFAULT '#22d3ee',
  key_fragment VARCHAR(40) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orbit_r4_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subround_number INTEGER NOT NULL REFERENCES orbit_r4_subrounds(subround_number) ON DELETE CASCADE,
  question_order INTEGER NOT NULL CHECK (question_order >= 1),
  title VARCHAR(160) NOT NULL,
  prompt TEXT NOT NULL,
  clue_text TEXT,
  correct_answer TEXT NOT NULL,
  accepted_aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 2 CHECK (points >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subround_number, question_order)
);

CREATE TABLE IF NOT EXISTS orbit_r4_master_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  vault_title VARCHAR(160) NOT NULL DEFAULT 'ORBIT AI MASTER KEY VAULT',
  master_hint TEXT NOT NULL DEFAULT 'Combine all collected key fragments in order from Barrier 1 through the active final barrier to forge the Master Key.',
  master_answer_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orbit_r4_team_state (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  story_started BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ,
  deadline_at TIMESTAMPTZ,
  current_subround INTEGER NOT NULL DEFAULT 1 CHECK (current_subround BETWEEN 1 AND 5),
  solved_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_subrounds JSONB NOT NULL DEFAULT '[]'::jsonb,
  earned_keys JSONB NOT NULL DEFAULT '{}'::jsonb,
  wrong_attempts INTEGER NOT NULL DEFAULT 0,
  question_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  master_bonus_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  total_score NUMERIC(8,2) NOT NULL DEFAULT 0,
  master_key_submitted TEXT,
  master_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  master_unlocked_at TIMESTAMPTZ,
  timed_out BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orbit_r4_question_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  subround_number INTEGER NOT NULL,
  question_id UUID REFERENCES orbit_r4_questions(id) ON DELETE SET NULL,
  submitted_answer TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  points_awarded NUMERIC(8,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export interface SafeDbDiagnostics {
  mode: "postgresql" | "pglite_local";
  user: string | null;
  host: string | null;
  port: number | null;
  database: string | null;
  has_project_ref_in_user: boolean;
  pw_length: number;
  pw_wrapped_in_brackets: boolean;
  parse_error: string | null;
}

interface ParsedPgConfig {
  user: string;
  password: string;
  host: string;
  port: number;
  database: string;
  rawPassword: string;
}

function parsePostgresUrl(rawUrl: string): {
  config: ParsedPgConfig | null;
  error: string | null;
} {
  const clean = rawUrl.trim().replace(/^["']|["']$/g, "").trim();
  if (!/^postgres(?:ql)?:\/\//i.test(clean)) {
    return { config: null, error: "URL must start with postgresql:// or postgres://" };
  }

  const withoutScheme = clean.replace(/^postgres(?:ql)?:\/\//i, "");
  const lastAt = withoutScheme.lastIndexOf("@");
  if (lastAt === -1) {
    return { config: null, error: "Missing @ separator between credentials and host" };
  }

  const authPart = withoutScheme.slice(0, lastAt);
  const targetPart = withoutScheme.slice(lastAt + 1);

  const firstColon = authPart.indexOf(":");
  if (firstColon === -1) {
    return { config: null, error: "Missing : separator between user and password" };
  }

  const rawUser = authPart.slice(0, firstColon);
  const rawPassword = authPart.slice(firstColon + 1);

  let user = rawUser;
  try {
    user = decodeURIComponent(rawUser);
  } catch {
    user = rawUser;
  }

  let password = rawPassword;
  try {
    password = decodeURIComponent(rawPassword);
  } catch {
    password = rawPassword;
  }

  const [pathSection] = targetPart.split("?");
  const firstSlash = pathSection.indexOf("/");
  const hostPort = firstSlash === -1 ? pathSection : pathSection.slice(0, firstSlash);
  const dbPart = firstSlash === -1 ? "postgres" : pathSection.slice(firstSlash + 1) || "postgres";

  const colonInHost = hostPort.lastIndexOf(":");
  const host = colonInHost === -1 ? hostPort : hostPort.slice(0, colonInHost);
  const port = colonInHost === -1 ? 5432 : Number(hostPort.slice(colonInHost + 1) || 5432);

  if (!host || !user || Number.isNaN(port)) {
    return { config: null, error: "Invalid host, user, or port in DATABASE_URL" };
  }

  return {
    config: { user, password, host, port, database: dbPart, rawPassword },
    error: null,
  };
}

export function getSafeDbDiagnostics(): SafeDbDiagnostics {
  const raw = process.env.DATABASE_URL?.trim().replace(/^["']|["']$/g, "").trim();
  if (!raw) {
    return {
      mode: "pglite_local",
      user: null,
      host: null,
      port: null,
      database: null,
      has_project_ref_in_user: false,
      pw_length: 0,
      pw_wrapped_in_brackets: false,
      parse_error: null,
    };
  }
  const parsed = parsePostgresUrl(raw);
  if (!parsed.config) {
    return {
      mode: "postgresql",
      user: null,
      host: null,
      port: null,
      database: null,
      has_project_ref_in_user: false,
      pw_length: 0,
      pw_wrapped_in_brackets: false,
      parse_error: parsed.error,
    };
  }
  return {
    mode: "postgresql",
    user: parsed.config.user,
    host: parsed.config.host,
    port: parsed.config.port,
    database: parsed.config.database,
    has_project_ref_in_user: parsed.config.user.includes("."),
    pw_length: parsed.config.password.length,
    pw_wrapped_in_brackets:
      parsed.config.rawPassword.startsWith("[") &&
      parsed.config.rawPassword.endsWith("]"),
    parse_error: null,
  };
}

async function createAdapter(): Promise<DbAdapter> {
  if (globalThis.__aiArenaDbAdapter) {
    return globalThis.__aiArenaDbAdapter;
  }

  const databaseUrl = process.env.DATABASE_URL
    ?.trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  const isStrictProduction =
    process.env.VERCEL === "1" ||
    process.env.REQUIRE_EXTERNAL_SERVICES === "true";

  if (isStrictProduction && !databaseUrl) {
    throw new Error(
      "DATABASE_URL is required in Vercel/production. Local PGlite fallback is disabled."
    );
  }

  if (databaseUrl) {
    const parsed = parsePostgresUrl(databaseUrl);
    if (!parsed.config) {
      throw new Error(`Invalid DATABASE_URL format: ${parsed.error}`);
    }

    const { host, port, user, password, database } = parsed.config;
    const isLocalHost = host === "localhost" || host === "127.0.0.1";

    const { Pool } = await import("pg");
    const isServerless = process.env.VERCEL === "1";
    const pool: PgPoolType = new Pool({
      host,
      port,
      user,
      password,
      database,
      max: isServerless ? 3 : 10,
      idleTimeoutMillis: isServerless ? 5000 : 20000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: isServerless,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
    });

    const adapter: DbAdapter = {
      kind: "pg",
      async query<T extends QueryResultRow = QueryResultRow>(
        sql: string,
        params: unknown[] = []
      ) {
        const res = await pool.query<T>(sql, params);
        return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
      },
      async exec(sql: string) {
        await pool.query(sql);
      },
      async transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const tx: DbTx = {
            async query<R extends QueryResultRow = QueryResultRow>(
              sql: string,
              params: unknown[] = []
            ) {
              const res = await client.query<R>(sql, params);
              return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
            },
            async exec(sql: string) {
              await client.query(sql);
            },
          };
          const out = await fn(tx);
          await client.query("COMMIT");
          return out;
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
    };

    let needsInit = false;
    try {
      const quickCheck = await adapter.query<{ ok: boolean }>(`
        SELECT (
          to_regclass('public.event_keys') IS NOT NULL
          AND to_regclass('public.activity_logs') IS NOT NULL
          AND to_regclass('public.room_access_records') IS NOT NULL
          AND to_regclass('public.admin_invites') IS NOT NULL
          AND EXISTS (SELECT 1 FROM event_settings WHERE id = 1)
          AND (SELECT COUNT(*) FROM rounds) >= 4
          AND (SELECT COUNT(*) FROM riddle_stages) >= 1
        ) AS ok
      `);
      needsInit = !quickCheck.rows[0]?.ok;
    } catch {
      needsInit = true;
    }

    if (needsInit) {
      const lockClient = await pool.connect();
      try {
        await lockClient.query("BEGIN");
        await lockClient.query("SELECT pg_advisory_xact_lock(884422)");

        const lockedAdapter: DbAdapter = {
          kind: "pg",
          async query<T extends QueryResultRow = QueryResultRow>(
            sql: string,
            params: unknown[] = []
          ) {
            const res = await lockClient.query<T>(sql, params);
            return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
          },
          async exec(sql: string) {
            await lockClient.query(sql);
          },
          async transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
            return fn(lockedAdapter);
          },
        };

        const tableCheck = await lockedAdapter.query<{ tbl: string | null }>(
          `SELECT to_regclass('public.event_keys')::text AS tbl`
        );
        if (!tableCheck.rows[0]?.tbl) {
          await lockedAdapter.exec(SCHEMA_SQL);
        }
        const { ensureDatabaseSeeded } = await import("./seed");
        await ensureDatabaseSeeded(lockedAdapter);
        await lockClient.query("COMMIT");
      } catch (err) {
        await lockClient.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        lockClient.release();
      }
    }
    globalThis.__aiArenaDbAdapter = adapter;
    return adapter;
  }

  const dataDir = path.resolve(
    process.cwd(),
    process.env.PGLITE_DATA_DIR || ".data/pgdata"
  );
  fs.mkdirSync(path.dirname(dataDir), { recursive: true });

  const { PGlite } = await import("@electric-sql/pglite");
  const pglite: PGliteType = new PGlite(dataDir);
  await pglite.waitReady;

  const adapter: DbAdapter = {
    kind: "pglite",
    async query<T extends QueryResultRow = QueryResultRow>(
      sql: string,
      params: unknown[] = []
    ) {
      const res = await pglite.query<T>(sql, params);
      return {
        rows: res.rows,
        rowCount: res.affectedRows ?? res.rows.length,
      };
    },
    async exec(sql: string) {
      await pglite.exec(sql);
    },
    async transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
      await pglite.exec("BEGIN");
      try {
        const out = await fn(adapter);
        await pglite.exec("COMMIT");
        return out;
      } catch (err) {
        await pglite.exec("ROLLBACK").catch(() => {});
        throw err;
      }
    },
  };

  await adapter.exec(SCHEMA_SQL);
  globalThis.__aiArenaDbAdapter = adapter;
  const { ensureDatabaseSeeded } = await import("./seed");
  await ensureDatabaseSeeded(adapter);
  return adapter;
}

export async function getDb(): Promise<DbAdapter> {
  if (globalThis.__aiArenaDbAdapter) {
    return globalThis.__aiArenaDbAdapter;
  }
  if (!globalThis.__aiArenaInitPromise) {
    globalThis.__aiArenaInitPromise = createAdapter().catch((err) => {
      globalThis.__aiArenaInitPromise = undefined;
      throw err;
    });
  }
  return globalThis.__aiArenaInitPromise;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const db = await getDb();
  const res = await db.query<T>(sql, params);
  return res.rows;
}

export async function dbQueryOne<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await dbQuery<T>(sql, params);
  return rows[0] ?? null;
}

export async function dbExecute(
  sql: string,
  params: unknown[] = []
): Promise<number> {
  const db = await getDb();
  const res = await db.query(sql, params);
  return res.rowCount;
}

export async function dbTransaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(fn);
}
