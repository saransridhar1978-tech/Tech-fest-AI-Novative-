-- Migration 008: Round 4 Interactive Game Levels (Route Finder & Treasure Hunter)
ALTER TABLE riddle_stages DROP CONSTRAINT IF EXISTS riddle_stages_activity_type_check;
ALTER TABLE riddle_stages
  ADD CONSTRAINT riddle_stages_activity_type_check
  CHECK (
    activity_type IN (
      'route_finder',
      'treasure_hunter',
      'technical_quiz',
      'logical_riddle',
      'physical_activity',
      'comedy_challenge',
      'final_mystery'
    )
  );

ALTER TABLE riddle_stages
  ADD COLUMN IF NOT EXISTS difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS game_config JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Upgrade existing Level 1 to interactive Route Finder (preserving ID and existing team_progress)
UPDATE riddle_stages
SET title = 'Level 1 – Find the Correct Route',
    activity_type = 'route_finder',
    difficulty = 'easy',
    description = 'Cyber Maze Navigation: Steer past NEXUS firewall blocks from START to the Exit Door and enter the calibration code.',
    game_config = '{
      "rows": 5,
      "cols": 5,
      "start": [0, 0],
      "door": [4, 4],
      "blocked": [[0, 2], [1, 2], [2, 0], [3, 2], [3, 3], [4, 1]],
      "landmarks": [
        { "row": 1, "col": 1, "label": "Relay Alpha", "clue": "Sequence buffer: +4, +6, +8, +10... keep advancing south-east." },
        { "row": 2, "col": 4, "label": "Gate Sensor", "clue": "Clear path ahead to [4,4]. Enter 30 + 12 at the exit door." }
      ]
    }'::jsonb
WHERE id = '55079159-097f-4816-a27b-779a333d9141';

-- Upgrade existing Level 2 to interactive Hidden Door Route Finder (preserving ID and progress)
UPDATE riddle_stages
SET title = 'Level 2 – Unlock the Hidden Door',
    activity_type = 'route_finder',
    difficulty = 'medium',
    description = 'Security Corridor: Trace a safe corridor around active lasers to the Hidden Vault Door and decode the acrostic password.',
    game_config = '{
      "rows": 5,
      "cols": 5,
      "start": [0, 4],
      "door": [4, 0],
      "blocked": [[0, 2], [1, 1], [1, 3], [3, 1], [3, 2], [4, 2]],
      "landmarks": [
        { "row": 0, "col": 3, "label": "Laser Matrix", "clue": "South along Col 4 or West at Row 2 unlocks the corridor." },
        { "row": 2, "col": 1, "label": "Vault Console", "clue": "Take the first letter of directives ALPHA through ZETA." }
      ]
    }'::jsonb
WHERE id = '3d45613f-cf3c-4b08-94d7-44eface7a740';

-- Upgrade existing Level 3 to Riddle Chamber
UPDATE riddle_stages
SET stage_order = 3,
    title = 'Level 3 – Solve the Riddle',
    difficulty = 'medium',
    description = 'Neural Enigma Chamber: Solve NEXUS''s lateral-thinking human-vs-AI paradox to unseal the Treasure Sector.'
WHERE id = 'e99aceaa-395c-4829-8de1-efa530716ff2';

-- Shift existing Final Challenge to Stage 5
UPDATE riddle_stages
SET stage_order = 5,
    title = 'Level 5 – Final Challenge',
    difficulty = 'expert',
    points = 45,
    description = 'Final AI Core Vault: Enter the combined Master Override Phrase to shut down NEXUS and complete the mission.'
WHERE id = 'b2bcf728-d398-4bd5-ab5b-8e4cb70b5dbb';

-- Insert Level 4 – Treasure Hunter if no treasure_hunter stage exists yet
DO $$
DECLARE
  existing_th UUID;
  new_th_id UUID;
BEGIN
  SELECT id INTO existing_th FROM riddle_stages WHERE activity_type = 'treasure_hunter' LIMIT 1;
  IF existing_th IS NULL THEN
    INSERT INTO riddle_stages (
      stage_order, title, activity_type, difficulty, description,
      points, time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval, game_config
    ) VALUES (
      4,
      'Level 4 – Treasure Hunter',
      'treasure_hunter',
      'hard',
      'Explore the encrypted cyber-map, inspect holographic landmarks for clues, pinpoint the hidden Treasure Chest, and enter the chest passphrase.',
      45,
      420,
      FALSE,
      TRUE,
      FALSE,
      '{
        "rows": 5,
        "cols": 5,
        "start": [0, 0],
        "door": [4, 4],
        "blocked": [[0, 3], [1, 1], [1, 3], [2, 2], [3, 0], [4, 2]],
        "treasure_pos": [3, 2],
        "landmarks": [
          { "row": 0, "col": 2, "label": "Broken Drone", "clue": "Thermal scan failed here. Try deeper in Row 3." },
          { "row": 2, "col": 4, "label": "Firewall Tower", "clue": "Not in Col 4! The vault chest sits directly in the center column (Col 2)." },
          { "row": 4, "col": 1, "label": "Decoy Cache", "clue": "Empty cache! Look one row north at Row 3, Col 2." },
          { "row": 3, "col": 2, "label": "Shimmering Tile", "clue": "Metallic resonance detected! Select this tile and solve the riddle below." }
        ]
      }'::jsonb
    )
    RETURNING id INTO new_th_id;

    INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty, explanation)
    VALUES (
      new_th_id,
      'Find the hidden Quantum Chest on the map grid (Row 3, Col 2 — remember 0-indexed coordinates!) and solve its inscription: "I have cities, but no houses. I have mountains, but no trees. I have water, but no fish. What 3-letter object am I?"',
      '[]'::jsonb,
      'map',
      'Inspect the Shimmering Tile on Row 3, Col 2 (4th row, 3rd column visually) and name the 3-letter chart used for navigation.',
      TRUE,
      5,
      'TREASURE RECOVERED: QUANTUM KEY EXTRACTED'
    );

    INSERT INTO team_progress (team_id, stage_id, status)
    SELECT t.id, new_th_id, 'locked'
    FROM teams t
    ON CONFLICT (team_id, stage_id) DO NOTHING;
  END IF;
END $$;
