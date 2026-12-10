-- Migration 007: Full Admin Control over Rounds & Participant Portal Content
ALTER TABLE rounds DROP CONSTRAINT IF EXISTS rounds_round_number_check;
ALTER TABLE rounds ADD CONSTRAINT rounds_round_number_check CHECK (round_number >= 1);
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS round_type VARCHAR(40) NOT NULL DEFAULT 'submission_image';

UPDATE rounds
SET round_type = CASE
  WHEN round_number = 2 THEN 'submission_video'
  WHEN round_number = 4 THEN 'escape_room'
  ELSE 'submission_image'
END
WHERE round_type IS NULL OR round_type = 'submission_image';

ALTER TABLE event_settings
  ADD COLUMN IF NOT EXISTS portal_config JSONB NOT NULL DEFAULT '{
    "show_banner": true,
    "banner_title": "AI ARENA Live Control",
    "banner_message": "Welcome to AI ARENA! Access your enabled competition rounds below and submit before the admin deadline.",
    "show_team_card": true,
    "show_progress_strip": true,
    "show_instructions": true,
    "show_reference_assets": true,
    "show_submissions_history": true,
    "allow_submissions": true,
    "custom_sections": []
  }'::jsonb;

CREATE INDEX IF NOT EXISTS idx_rounds_number_asc ON rounds(round_number ASC);
