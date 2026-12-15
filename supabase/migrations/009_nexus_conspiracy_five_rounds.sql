-- ============================================================
-- AI INNOVATION ARENA – THE NEXUS CONSPIRACY
-- Migration 009: 5-Round Progression, 5 Unique Security Keys,
-- Round 4 NEXUS BLACKSITE Progress, and Final Five-Key Vault
-- Completely preserves all existing users, teams, submissions, scores, and records.
-- ============================================================

-- 1. Widen existing 1..4 round_number checks safely to 1..5
ALTER TABLE team_round_access DROP CONSTRAINT IF EXISTS team_round_access_round_number_check;
ALTER TABLE team_round_access ADD CONSTRAINT team_round_access_round_number_check CHECK (round_number BETWEEN 1 AND 5);

ALTER TABLE event_keys DROP CONSTRAINT IF EXISTS event_keys_round_number_check;
ALTER TABLE event_keys ADD CONSTRAINT event_keys_round_number_check CHECK (round_number BETWEEN 1 AND 5);

ALTER TABLE room_access_records DROP CONSTRAINT IF EXISTS room_access_records_round_number_check;
ALTER TABLE room_access_records ADD CONSTRAINT room_access_records_round_number_check CHECK (round_number BETWEEN 1 AND 5);

-- 2. Add Round 5 score column on leaderboards safely
ALTER TABLE leaderboards
  ADD COLUMN IF NOT EXISTS round5_score NUMERIC(8,2) NOT NULL DEFAULT 0;

-- 3. Per-team Security Keys table (backend-authoritative ownership & hidden finale clues)
CREATE TABLE IF NOT EXISTS team_security_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  key_slug VARCHAR(40) NOT NULL CHECK (
    key_slug IN ('creativity_key', 'vision_key', 'intelligence_key', 'cipher_key', 'mastermind_key')
  ),
  key_name VARCHAR(80) NOT NULL,
  key_token VARCHAR(64) NOT NULL,
  awarded_reason VARCHAR(160) NOT NULL DEFAULT 'Round requirement verified',
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (team_id, round_number),
  UNIQUE (team_id, key_slug)
);

CREATE INDEX IF NOT EXISTS idx_team_security_keys_team ON team_security_keys(team_id);

-- 4. Round 4: NEXUS BLACKSITE - THE FIVE LOCKS dedicated progression & audit
CREATE TABLE IF NOT EXISTS nexus_blacksite_progress (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ NOT NULL,
  current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 6),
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
  level_number INTEGER NOT NULL CHECK (level_number BETWEEN 1 AND 5),
  selected_option VARCHAR(10),
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  is_timeout BOOLEAN NOT NULL DEFAULT FALSE,
  points_awarded NUMERIC(8,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nexus_blacksite_attempts_team
  ON nexus_blacksite_attempts(team_id, created_at DESC);

-- 5. Admin-configurable Final Five-Key Vault rules (salted bcrypt master password hash)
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

INSERT INTO nexus_vault_config (
  id,
  vault_title,
  master_password_hash,
  master_password_hint,
  key_sequence,
  key_clues,
  is_finale_enabled
) VALUES (
  1,
  'THE FINAL OVERRIDE – DEFEAT NEXUS',
  '$2b$10$Frf9ndFjanIelzaZESZRbOX/5pUq6xb0dOaorgiEQT2yKc7k/JcDO',
  'Combine the hidden letter released by each inserted Security Key in slot order (Slots 1 through 5) to reconstruct the Company access code.',
  '["creativity_key","vision_key","intelligence_key","cipher_key","mastermind_key"]'::jsonb,
  '{
    "creativity_key": {"symbol": "O", "label": "ORBIT Root Sector • Slot 1", "clue": "Key 1 reveals the Origin letter of the locked headquarters."},
    "vision_key": {"symbol": "R", "label": "Relay Optics Node • Slot 2", "clue": "Key 2 aligns the Relay Frequency across ORBIT AI vision feeds."},
    "intelligence_key": {"symbol": "B", "label": "Brainstorm Synapse • Slot 3", "clue": "Key 3 unlocks the Binary Cortex bridge inside ORBIT AI."},
    "cipher_key": {"symbol": "I", "label": "blacksite Iron Seal • Slot 4", "clue": "Key 4 decrypts the Blacksite Isolation layer."},
    "mastermind_key": {"symbol": "T", "label": "Terminal Core Apex • Slot 5", "clue": "Key 5 completes the final Terminal Override signature."}
  }'::jsonb,
  TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 6. Per-team Final Vault Unlock tracking
CREATE TABLE IF NOT EXISTS nexus_vault_unlocks (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  inserted_sequence JSONB NOT NULL DEFAULT '[]'::jsonb,
  sequence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INTEGER NOT NULL DEFAULT 0,
  vault_status VARCHAR(30) NOT NULL DEFAULT 'locked' CHECK (vault_status IN ('locked', 'sequence_ready', 'unlocked')),
  unlocked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS & prevent direct client table access
ALTER TABLE team_security_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE nexus_blacksite_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE nexus_blacksite_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nexus_vault_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE nexus_vault_unlocks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE team_security_keys FROM anon, authenticated;
REVOKE ALL ON TABLE nexus_blacksite_progress FROM anon, authenticated;
REVOKE ALL ON TABLE nexus_blacksite_attempts FROM anon, authenticated;
REVOKE ALL ON TABLE nexus_vault_config FROM anon, authenticated;
REVOKE ALL ON TABLE nexus_vault_unlocks FROM anon, authenticated;

-- 7. Update event identity & 5-round chapter metadata without deleting any existing records
UPDATE event_settings
SET
  event_name = 'AI INNOVATION ARENA – THE NEXUS CONSPIRACY',
  intro_text = 'A rogue intelligence named NEXUS has seized ORBIT AI Headquarters and sealed all five neural sectors. Complete all 5 chapters as Team Guardians to earn the 5 Security Keys and trigger The Final Override!',
  updated_at = NOW()
WHERE id = 1;

UPDATE rounds SET
  title = 'CREATE – MEMEGEN',
  subtitle = 'Chapter 1 • Earn the CREATIVITY KEY',
  theme = COALESCE(theme, 'Outsmarting NEXUS with Generative Humor'),
  description = 'Breach Sector 1 by crafting an original AI meme to rally the ORBIT AI resistance. Valid submission awards the CREATIVITY KEY.',
  updated_at = NOW()
WHERE round_number = 1;

UPDATE rounds SET
  title = 'PRODUCE – AI VIDEOVERSE',
  subtitle = 'Chapter 2 • Earn the VISION KEY',
  theme = COALESCE(theme, 'ORBIT AI Transmission: Reclaim the Visual Grid'),
  description = 'Synthesize an AI micro-film transmission exposing the NEXUS takeover. Valid video upload awards the VISION KEY.',
  updated_at = NOW()
WHERE round_number = 2;

UPDATE rounds SET
  title = 'THINK – AI BRAINSTORM',
  subtitle = 'Chapter 3 • Earn the INTELLIGENCE KEY',
  theme = COALESCE(theme, 'Neural Prompt Reconstruction & Ideation'),
  description = 'Reverse-engineer ORBIT AI''s encrypted visual blueprint and prompt logic. Valid submission awards the INTELLIGENCE KEY.',
  updated_at = NOW()
WHERE round_number = 3;

UPDATE rounds SET
  title = 'DECODE – AI ESCAPE RIDDLE ROOM',
  subtitle = 'Chapter 4 • NEXUS BLACKSITE – THE FIVE LOCKS',
  theme = 'NEXUS BLACKSITE – THE FIVE LOCKS',
  topic = '50-Minute Five-Lock Security Breach',
  description = 'Infiltrate NEXUS BLACKSITE and crack all five interactive security chambers (Abandoned Lab, Encrypted Corridor, Algorithm Trap, AI Detective Room, and Final Lock) within 50 minutes to capture the CIPHER KEY.',
  duration_seconds = 3000,
  updated_at = NOW()
WHERE round_number = 4;

-- Insert Round 5 (INNOVATE - AI INNOVATION PITCH) safely if not already present
INSERT INTO rounds (
  round_number, slug, round_type, title, subtitle, theme, topic, description,
  is_enabled, is_active, submissions_open, allow_resubmission,
  duration_seconds, max_file_size_mb, allowed_formats, video_duration_limit_sec, max_score
) VALUES (
  5,
  'ai-innovation-pitch',
  'innovation_pitch',
  'INNOVATE – AI INNOVATION PITCH',
  'Chapter 5 • Earn the MASTERMIND KEY',
  'Design the Next-Gen Defense Architecture for ORBIT AI',
  'Final Innovation Concept, Architecture & Pitch Submission',
  'Present your flagship AI solution to safeguard ORBIT AI permanently. Submit your pitch title, architectural summary, and pitch visual/PDF deck to unlock the MASTERMIND KEY.',
  TRUE,
  FALSE,
  TRUE,
  FALSE,
  2700,
  25,
  '["pdf","png","jpg","jpeg","webp"]'::jsonb,
  NULL,
  50
)
ON CONFLICT (round_number) DO UPDATE SET
  round_type = EXCLUDED.round_type,
  title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle,
  description = EXCLUDED.description,
  allowed_formats = EXCLUDED.allowed_formats,
  updated_at = NOW();

INSERT INTO timers (round_id, status, duration_seconds, remaining_seconds, auto_buzzer)
SELECT id, 'idle', duration_seconds, duration_seconds, TRUE
FROM rounds
WHERE round_number = 5
ON CONFLICT (round_id) DO NOTHING;

INSERT INTO round_instructions (round_id, step_order, title, content)
SELECT id, 1, 'Design the ORBIT AI Defense Solution', 'Formulate an innovative AI architecture explaining how ORBIT AI prevents rogue takeovers and delivers real-world impact.'
FROM rounds WHERE round_number = 5
ON CONFLICT DO NOTHING;

INSERT INTO round_instructions (round_id, step_order, title, content)
SELECT id, 2, 'Submit Pitch Deck & Summary', 'Enter your Pitch Title, summarize your AI innovation, and upload a slide/poster (PDF, PNG, JPG, or WEBP) to claim the MASTERMIND KEY.'
FROM rounds WHERE round_number = 5
ON CONFLICT DO NOTHING;
