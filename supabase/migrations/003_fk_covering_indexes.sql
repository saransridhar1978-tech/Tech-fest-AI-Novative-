-- Add covering indexes for all foreign keys (Supabase Performance Advisor recommendation)
CREATE INDEX IF NOT EXISTS idx_admin_users_assigned_room ON admin_users(assigned_room_id);
CREATE INDEX IF NOT EXISTS idx_reference_images_round ON reference_images(round_id);
CREATE INDEX IF NOT EXISTS idx_reference_images_uploaded_by ON reference_images(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_round_instructions_round ON round_instructions(round_id);
CREATE INDEX IF NOT EXISTS idx_scores_awarded_by ON scores(awarded_by);
CREATE INDEX IF NOT EXISTS idx_scores_round ON scores(round_id);
CREATE INDEX IF NOT EXISTS idx_submissions_evaluated_by ON submissions(evaluated_by);
CREATE INDEX IF NOT EXISTS idx_submissions_round ON submissions(round_id);
CREATE INDEX IF NOT EXISTS idx_team_progress_approved_by ON team_progress(approved_by);
CREATE INDEX IF NOT EXISTS idx_team_progress_stage ON team_progress(stage_id);
CREATE INDEX IF NOT EXISTS idx_timers_updated_by ON timers(updated_by);
