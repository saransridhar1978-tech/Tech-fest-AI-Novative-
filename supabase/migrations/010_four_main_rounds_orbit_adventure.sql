-- ============================================================
-- AI NOVATIVE – ORBIT AI VS NEXUS (4 MAIN ROUNDS + R4 INTERNAL SUB-ROUNDS)
-- Migration 010:
--   1. Preserve all existing teams, users, submissions, scores, and logs.
--   2. Enforce 4 active Main Rounds (disable Round 5 non-destructively).
--   3. Create Round 4 internal sub-rounds, question bank (server-only RLS),
--      configurable keys, team progress, and Master Key validation tables.
-- ============================================================

-- 1. Non-destructively disable Round 5 so competition has EXACTLY 4 main rounds
UPDATE rounds
SET is_enabled = FALSE,
    is_active = FALSE,
    submissions_open = FALSE,
    updated_at = NOW()
WHERE round_number >= 5;

-- 2. Align Official AI NOVATIVE 4 Main Rounds & Event Settings
UPDATE event_settings
SET event_name = 'AI NOVATIVE',
    tagline = 'THINK • CREATE • DECODE • INNOVATE',
    intro_text = 'A rogue intelligence named NEXUS has defeated ORBIT AI''s protector and locked headquarters behind four security barriers. Complete all four main rounds as Team Guardians to defeat NEXUS and restore ORBIT AI!',
    current_active_round = LEAST(COALESCE(current_active_round, 1), 4),
    updated_at = NOW()
WHERE id = 1;

UPDATE rounds SET
  title = 'MEMEGEN',
  subtitle = 'ROUND 1 • CREATE',
  round_type = 'submission_image',
  max_score = 10,
  is_enabled = TRUE,
  updated_at = NOW()
WHERE round_number = 1;

UPDATE rounds SET
  title = 'AI VIDEOVERSE',
  subtitle = 'ROUND 2 • PRODUCE',
  round_type = 'submission_video',
  max_score = 20,
  is_enabled = TRUE,
  updated_at = NOW()
WHERE round_number = 2;

UPDATE rounds SET
  title = 'AI BRAINSTORM',
  subtitle = 'ROUND 3 • THINK',
  round_type = 'submission_image',
  max_score = 30,
  is_enabled = TRUE,
  updated_at = NOW()
WHERE round_number = 3;

UPDATE rounds SET
  title = 'AI ESCAPE RIDDLE ROOM',
  subtitle = 'ROUND 4 • DECODE (ORBIT AI VS NEXUS)',
  round_type = 'escape_room',
  max_score = 40,
  duration_seconds = 3000,
  is_enabled = TRUE,
  updated_at = NOW()
WHERE round_number = 4;

-- 3. Round 4 Internal Sub-Rounds (Sub-rounds 1-3 active with 15 supplied questions; Sub-round 4 RESERVED)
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

INSERT INTO orbit_r4_subrounds (
  subround_number, slug, title, description, intro_dialogue,
  key_name, key_symbol, key_color, key_fragment, is_active, is_reserved
) VALUES
  (
    1,
    'who-am-i',
    'WHO AM I?',
    'Breach Security Barrier 1 by identifying core Artificial Intelligence concepts.',
    'NEXUS: Let''s see whether you understand the intelligence behind this system!',
    'Vision Core Key',
    'ORB',
    '#22d3ee',
    'O',
    TRUE,
    FALSE
  ),
  (
    2,
    'decoding-and-encoding-data',
    'DECODING AND ENCODING DATA',
    'Decode binary, Caesar cipher, hexadecimal, Base64, and scrambled machine transmissions.',
    'NEXUS: You may have solved the first challenge, but can you decode my hidden messages?',
    'Cipher Stream Key',
    'DEC',
    '#d34bbe',
    'R',
    TRUE,
    FALSE
  ),
  (
    3,
    'logical-thinking',
    'LOGICAL THINKING',
    'Crack NEXUS''s numerical sequence barriers using pure logical deduction.',
    'NEXUS: Intelligence alone is not enough. Let''s test your logic!',
    'Logic Matrix Key',
    'LOG',
    '#fbbf24',
    'B',
    TRUE,
    FALSE
  ),
  (
    4,
    'subround-4-reserved',
    'CONFIGURABLE CHALLENGE SECTOR',
    'Reserved for custom challenge questions to be configured by Event Administrators.',
    'NEXUS: Prepare for the final security barrier inside ORBIT AI headquarters.',
    'Key 4 (Admin Configurable)',
    'K-4',
    '#34d399',
    'IT',
    FALSE,
    TRUE
  )
ON CONFLICT (subround_number) DO NOTHING;

-- 4. Round 4 Internal Questions Bank (correct_answer & explanation strictly server-side!)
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

-- Seed exact 15 supplied questions for Sub-Rounds 1, 2, and 3 (Zero dummy questions in Sub-Round 4!)
INSERT INTO orbit_r4_questions (
  subround_number, question_order, title, prompt, clue_text, correct_answer, accepted_aliases, explanation, points
) VALUES
  -- SUB-ROUND 1 – WHO AM I?
  (1, 1, 'Identify the AI concept.', 'I help machines identify objects, faces and activities from images and videos. Who am I?', 'Think visual perception in AI.', 'Computer Vision', '["cv"]', 'Computer Vision enables machines to interpret visual data from images and video.', 2),
  (1, 2, 'Identify the technique.', 'I allow a language model to search external documents and use retrieved information to answer questions. Who am I?', 'Retrieval + Generation acronym.', 'RAG', '["retrieval augmented generation","retrieval-augmented generation"]', 'RAG stands for Retrieval-Augmented Generation.', 2),
  (1, 3, 'Identify the metric.', 'I measure the proportion of predicted positive cases that are actually positive. Who am I?', 'TP / (TP + FP).', 'Precision', '[]', 'Precision measures true positives divided by all predicted positives.', 2),
  (1, 4, 'Find the missing term.', 'Training Data → Learning → Model → ________ → Prediction', 'The runtime phase after training completes.', 'Inference', '["model inference"]', 'Inference uses the trained model to make predictions on new inputs.', 2),
  (1, 5, 'Identify the AI concept.', 'I can generate realistic images, videos and text, but I don''t simply retrieve existing information. What am I?', 'Creates brand new content.', 'Generative AI', '["gen ai","genai"]', 'Generative AI creates new synthetic outputs such as images, video, and text.', 2),

  -- SUB-ROUND 2 – DECODING AND ENCODING DATA
  (2, 1, 'Binary Code – Decode the Message', '01000100 01000001 01010100 01000001', 'Decode each 8-bit ASCII byte into uppercase letters.', 'DATA', '[]', '01000100=D, 01000001=A, 01010100=T, 01000001=A.', 2),
  (2, 2, 'Caesar Cipher – Crack the Code', 'SURPSW', 'Hint: Each letter is shifted 3 positions forward.', 'PROMPT', '[]', 'Shifting each letter back by 3: S→P, U→R, R→O, P→M, S→P, W→T = PROMPT.', 2),
  (2, 3, 'Decode the hexadecimal', '42 59 54 45', 'Convert each two-digit hex ASCII code to a character.', 'BYTE', '[]', '0x42=B, 0x59=Y, 0x54=T, 0x45=E.', 2),
  (2, 4, 'Decode the Base64', 'QUdFTlQ=', 'Decode the Base64 text string.', 'AGENT', '[]', 'Base64 string QUdFTlQ= decodes to AGENT.', 2),
  (2, 5, 'Reverse & Rearrange', 'L A R U N E', 'Rearrange the letters to form a fundamental AI architecture term.', 'NEURAL', '[]', 'The letters L-A-R-U-N-E rearrange into NEURAL.', 2),

  -- SUB-ROUND 3 – LOGICAL THINKING
  (3, 1, 'AI Training', '4, 9, 19, 39, 79, ?', 'Look at how each term relates to double the previous term.', '159', '[]', 'Multiply by 2 and add 1: 79 × 2 + 1 = 159.', 2),
  (3, 2, 'Pattern Recognition', '1, 2, 6, 24, 120, ?', 'Observe the multiplying factor between consecutive numbers.', '720', '[]', 'Factorial pattern – multiply successively by 2, 3, 4, 5 and 6 (120 × 6 = 720).', 2),
  (3, 3, 'Algorithm Challenge', '2, 9, 28, 65, 126, ?', 'Compare each number with cubes of 1, 2, 3, 4, 5...', '217', '[]', 'Cubes plus 1: 6³ + 1 = 216 + 1 = 217.', 2),
  (3, 4, 'Number Pattern', '3, 10, 21, 36, 55, ?', 'Check the second differences between terms.', '78', '[]', 'Differences are +7, +11, +15, +19, and +23 (55 + 23 = 78).', 2),
  (3, 5, 'Number Sequence', '11, 22, 44, 88, 176, ?', 'Each value scales uniformly from the previous step.', '352', '[]', 'Multiply by 2: 176 × 2 = 352.', 2)
ON CONFLICT (subround_number, question_order) DO NOTHING;

-- 5. Round 4 Master Key Config (Admin configurable, salted bcrypt answer hash)
CREATE TABLE IF NOT EXISTS orbit_r4_master_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  vault_title VARCHAR(160) NOT NULL DEFAULT 'ORBIT AI MASTER KEY VAULT',
  master_hint TEXT NOT NULL DEFAULT 'Combine all collected key fragments in order from Barrier 1 through the active final barrier to forge the Master Key.',
  master_answer_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default master keyword ORBIT (hash identical format; admins can update via Admin Portal anytime)
INSERT INTO orbit_r4_master_config (id, vault_title, master_hint, master_answer_hash)
VALUES (
  1,
  'ORBIT AI MASTER KEY VAULT',
  'Arrange your collected keys in order and combine their hidden fragments to decode the Master Key restoring ORBIT AI.',
  '$2b$10$Frf9ndFjanIelzaZESZRbOX/5pUq6xb0dOaorgiEQT2yKc7k/JcDO'
)
ON CONFLICT (id) DO NOTHING;

-- 6. Per-Team Round 4 Adventure State (Story intro seen, active sub-round, solved question IDs, earned keys, Master Key victory)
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

CREATE INDEX IF NOT EXISTS idx_orbit_r4_attempts_team
  ON orbit_r4_question_attempts(team_id, created_at DESC);

-- Enable strict Row-Level Security on ALL new tables so participant browsers cannot query answers directly
ALTER TABLE orbit_r4_subrounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbit_r4_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbit_r4_master_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbit_r4_team_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbit_r4_question_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE orbit_r4_subrounds FROM anon, authenticated;
REVOKE ALL ON TABLE orbit_r4_questions FROM anon, authenticated;
REVOKE ALL ON TABLE orbit_r4_master_config FROM anon, authenticated;
REVOKE ALL ON TABLE orbit_r4_team_state FROM anon, authenticated;
REVOKE ALL ON TABLE orbit_r4_question_attempts FROM anon, authenticated;
