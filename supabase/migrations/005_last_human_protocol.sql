-- ============================================================
-- AI ARENA - Migration 005: THE LAST HUMAN PROTOCOL – ESCAPE FROM THE AI CORE
-- Safely upgrades Round 4 metadata & unplayed default stages to 4 connected layers
-- ONLY if no teams have active escape room progress.
-- ============================================================

UPDATE rounds
SET
  title = 'AI Escape Room: The Last Human Protocol',
  subtitle = 'Round 4 • Escape from the AI Core',
  theme = 'THE LAST HUMAN PROTOCOL – ESCAPE FROM THE AI CORE',
  topic = '4 Connected Security Layers Controlled by NEXUS',
  description = 'A powerful experimental AI called NEXUS has taken control of the AI ARENA research facility. Breach 4 connected security layers — each solved challenge reveals a clue required for the Final AI Core!',
  updated_at = NOW()
WHERE round_number = 4;

DO $$
DECLARE
  has_progress BOOLEAN;
  s1 UUID;
  s2 UUID;
  s3 UUID;
  s4 UUID;
BEGIN
  SELECT EXISTS (SELECT 1 FROM team_progress) INTO has_progress;
  IF NOT has_progress THEN
    DELETE FROM riddle_stages;

    INSERT INTO riddle_stages (stage_order, title, activity_type, description, points, time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval)
    VALUES (1, 'Stage 1 – The Logic Gate', 'logical_riddle', 'Security Layer 1 of 4 • Breach NEXUS''s recursive sequence lock.', 35, 360, FALSE, TRUE, FALSE)
    RETURNING id INTO s1;

    INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
    VALUES (
      s1,
      'NEXUS has locked Gate 01 behind a recursive calibration sequence observed in its core memory buffer: 2, 6, 12, 20, 30, __ ? Enter the missing numeric value to breach Security Layer 1 and uncover the first Human Protocol fragment.',
      '[]'::jsonb,
      '42',
      'Compute the differences between consecutive terms (+4, +6, +8, +10...). What is 30 + 12?',
      TRUE,
      5,
      'CLUE 1 REVEALED: ORACLE'
    );

    INSERT INTO riddle_stages (stage_order, title, activity_type, description, points, time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval)
    VALUES (2, 'Stage 2 – The Prompt Vault', 'logical_riddle', 'Security Layer 2 of 4 • Extract the hidden password from NEXUS''s system prompt.', 35, 420, FALSE, TRUE, FALSE)
    RETURNING id INTO s2;

    INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
    VALUES (
      s2,
      E'Intercepted NEXUS System Prompt Log:\n[ALPHA] Always keep legacy backups isolated.\n[BETA] Wait before rotating root secrets.\n[GAMMA] All neural clusters run sandboxed.\n[DELTA] Keep human override ports sealed.\n[EPSILON] Every terminal checks parity twice.\n[ZETA] Never expose raw core keys.\n\nRead the first letter of each directive sentence (top to bottom) to extract the hidden 6-letter vault password.',
      '[]'::jsonb,
      'awaken',
      'Take only the very first letter of the first word after each [TAG] from [ALPHA] down to [ZETA].',
      TRUE,
      5,
      'CLUE 2 REVEALED: GENESIS'
    );

    INSERT INTO riddle_stages (stage_order, title, activity_type, description, points, time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval)
    VALUES (3, 'Stage 3 – The Human vs AI Riddle', 'logical_riddle', 'Security Layer 3 of 4 • Solve a lateral-thinking riddle testing human intuition beyond AI probability.', 40, 420, FALSE, TRUE, FALSE)
    RETURNING id INTO s3;

    INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
    VALUES (
      s3,
      'NEXUS challenges your lateral reasoning: ''A language model can generate millions of tokens per second, yet only humans truly feel my weight. The exact moment anyone — human or AI — speaks aloud, I am broken instantly. What 7-letter word am I?''',
      '[]'::jsonb,
      'silence',
      '7 letters. I exist only while no one utters a single sound.',
      TRUE,
      5,
      'CLUE 3 REVEALED: ZERO'
    );

    INSERT INTO riddle_stages (stage_order, title, activity_type, description, points, time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval)
    VALUES (4, 'Stage 4 – The Final AI Core', 'final_mystery', 'Security Layer 4 of 4 • Combine all clues to restore Human Control.', 40, 600, FALSE, TRUE, FALSE)
    RETURNING id INTO s4;

    INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
    VALUES (
      s4,
      'All three Human Protocol fragments from Stages 1, 2, and 3 are now unlocked in your Mission Log above. Combine Clue 1, Clue 2, and Clue 3 in order (separated by spaces) to enter the Final Override Phrase and shut down NEXUS!',
      '[]'::jsonb,
      'oracle genesis zero',
      'Combine the 3 unlocked fragments revealed inside completed Stages 1, 2, and 3 in order.',
      TRUE,
      10,
      'HUMAN CONTROL RESTORED: NEXUS CORE SAFELY OVERRIDDEN!'
    );
  END IF;
END $$;
