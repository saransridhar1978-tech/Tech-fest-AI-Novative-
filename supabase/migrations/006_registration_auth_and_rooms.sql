-- ============================================================
-- AI ARENA - Migration 006: Registration Auth, Room ID Verification & Admin Invites
-- Non-destructive upgrade preserving all existing production data.
-- ============================================================

-- 1. Teams: add password_hash & unique email index
ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_leader_email_unique
  ON teams (LOWER(TRIM(leader_email)))
  WHERE leader_email IS NOT NULL AND TRIM(leader_email) <> '';

-- 2. Rooms: bind Room IDs to rounds with active/inactive state
ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS assigned_round_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rooms_assigned_round_number_check'
  ) THEN
    ALTER TABLE rooms
      ADD CONSTRAINT rooms_assigned_round_number_check
      CHECK (assigned_round_number BETWEEN 1 AND 4);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_rooms_number_upper
  ON rooms (UPPER(TRIM(room_number)));

-- 3. Room Access & Verification Records
CREATE TABLE IF NOT EXISTS room_access_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  room_number VARCHAR(50) NOT NULL,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 4),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, room_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_room_access_team ON room_access_records(team_id);
CREATE INDEX IF NOT EXISTS idx_room_access_room ON room_access_records(room_id);

ALTER TABLE room_access_records ENABLE ROW LEVEL SECURITY;

-- 4. Admin Invitation Codes (prevents unrestricted public admin registration)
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

CREATE INDEX IF NOT EXISTS idx_admin_invites_code_upper ON admin_invites(UPPER(TRIM(invite_code)));
CREATE INDEX IF NOT EXISTS idx_admin_invites_created_by ON admin_invites(created_by);
CREATE INDEX IF NOT EXISTS idx_admin_invites_used_by ON admin_invites(used_by);

ALTER TABLE admin_invites ENABLE ROW LEVEL SECURITY;
