-- ============================================================
-- AI ARENA - Migration 004: Event Keys, Round Access & Daily Activity Logs
-- Supports team-specific per-round Event Keys, append-only audit logs,
-- high-concurrency indexes, and THE LAST HUMAN PROTOCOL Escape Room.
-- ============================================================

-- 1. Extend teams with registration metadata & login tracking
ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS registration_number VARCHAR(60) UNIQUE,
  ADD COLUMN IF NOT EXISTS registration_status VARCHAR(30) NOT NULL DEFAULT 'registered',
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teams_registration_status_check'
  ) THEN
    ALTER TABLE teams
      ADD CONSTRAINT teams_registration_status_check
      CHECK (registration_status IN ('registered', 'verified', 'suspended', 'checked_in'));
  END IF;
END $$;

UPDATE teams
SET registration_number = 'REG-2026-' || REGEXP_REPLACE(UPPER(team_code), '[^A-Z0-9]', '', 'g')
WHERE registration_number IS NULL;

-- 2. Event Keys (Round-specific, team-specific cryptographic access keys)
CREATE TABLE IF NOT EXISTS event_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_code VARCHAR(64) NOT NULL UNIQUE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 4),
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

-- 3. Team Round Access tracking
CREATE TABLE IF NOT EXISTS team_round_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 4),
  event_key_id UUID REFERENCES event_keys(id) ON DELETE SET NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status VARCHAR(30) NOT NULL DEFAULT 'entered' CHECK (status IN ('entered', 'submitted', 'completed')),
  UNIQUE (team_id, round_number)
);

-- 4. Daily Activity Records (Append-only PostgreSQL audit trail)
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

-- 5. Enable RLS (strictly deny anon/authenticated PostgREST access)
ALTER TABLE event_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_round_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- 6. Concurrency & FK indexes (50-100 simultaneous participants)
CREATE INDEX IF NOT EXISTS idx_event_keys_code_upper ON event_keys (UPPER(TRIM(key_code)));
CREATE INDEX IF NOT EXISTS idx_event_keys_round_id ON event_keys (round_id);
CREATE INDEX IF NOT EXISTS idx_event_keys_created_by ON event_keys (created_by);
CREATE INDEX IF NOT EXISTS idx_team_round_access_event_key ON team_round_access (event_key_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_team_id ON activity_logs (team_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_type_created ON activity_logs (activity_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_round_num ON activity_logs (round_number);
CREATE INDEX IF NOT EXISTS idx_teams_name_lower ON teams (LOWER(TRIM(team_name)));
CREATE INDEX IF NOT EXISTS idx_submissions_team_round ON submissions (team_id, round_id);
