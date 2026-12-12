-- ============================================================
-- AI ARENA - Migration 007:
-- 1. Database-level exclusive Super Admin enforcement (saransridhar1978@gmail.com ONLY)
-- 2. Database-level max 5 additional admins trigger
-- 3. Bomb Defuse shared countdown increased from 30s to 60s
-- Safe & non-destructive: preserves all existing teams, admins, scores, and submissions.
-- ============================================================

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE admin_users FROM anon, authenticated;

ALTER TABLE admin_users
  DROP CONSTRAINT IF EXISTS admin_users_exclusive_super_admin_chk;

ALTER TABLE admin_users
  ADD CONSTRAINT admin_users_exclusive_super_admin_chk
  CHECK (role <> 'super_admin' OR LOWER(TRIM(email)) = 'saransridhar1978@gmail.com');

CREATE OR REPLACE FUNCTION enforce_ai_arena_admin_security()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_additional_count INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'super_admin' OR LOWER(TRIM(OLD.email)) = 'saransridhar1978@gmail.com' THEN
      RAISE EXCEPTION 'Owner Super Admin account cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.role = 'super_admin' AND LOWER(TRIM(NEW.email)) <> 'saransridhar1978@gmail.com' THEN
    RAISE EXCEPTION 'Only saransridhar1978@gmail.com is authorized to hold Super Admin privileges.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'super_admin' OR LOWER(TRIM(OLD.email)) = 'saransridhar1978@gmail.com' THEN
      IF LOWER(TRIM(NEW.email)) <> 'saransridhar1978@gmail.com' THEN
        RAISE EXCEPTION 'Owner Super Admin email cannot be changed.';
      END IF;
      IF NEW.role <> 'super_admin' THEN
        RAISE EXCEPTION 'Owner Super Admin privileges cannot be downgraded.';
      END IF;
      IF NEW.is_active = FALSE THEN
        RAISE EXCEPTION 'Owner Super Admin account cannot be deactivated.';
      END IF;
    END IF;
  END IF;

  IF NEW.role <> 'super_admin' THEN
    SELECT COUNT(*)::int INTO v_additional_count
    FROM admin_users
    WHERE role <> 'super_admin'
      AND (TG_OP = 'INSERT' OR id <> NEW.id);

    IF v_additional_count >= 5 THEN
      RAISE EXCEPTION 'Maximum limit of 5 additional administrators has been reached.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ai_arena_admin_security ON admin_users;

CREATE TRIGGER trg_enforce_ai_arena_admin_security
  BEFORE INSERT OR UPDATE OR DELETE ON admin_users
  FOR EACH ROW
  EXECUTE FUNCTION enforce_ai_arena_admin_security();

-- Update Bomb Defuse shared timer from 30 seconds to 60 seconds
UPDATE game_round_configs
SET
  question_time_limit_sec = 60,
  description = 'Solve 5 mixed Python & Java puzzles (4 pts each, max 20 pts) before one shared 60-second countdown hits zero! Correct answers add +5 seconds.',
  updated_at = NOW()
WHERE round_number = 3 OR game_key = 'bomb_defuse';
