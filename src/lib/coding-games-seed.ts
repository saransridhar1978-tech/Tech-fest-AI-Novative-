import type { QueryResultRow } from "./db";

interface SeedDb {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
}

export const DEFAULT_GAME_ROUND_CONFIGS = [
  {
    round_number: 1,
    game_key: "bridge_builder",
    title: "Round 1 – Bridge Builder",
    language: "Python",
    description:
      "Guide the cyber racer across 5 broken bridges! Answer beginner Python questions to snap bridge slabs back into place so the car drives safely across.",
    starting_credits: 10,
    hint_cost: 3,
    wrong_penalty: 1,
    timeout_penalty: 1,
    question_time_limit_sec: null as number | null,
    stop_on_zero_credits: true,
    is_enabled: true,
  },
  {
    round_number: 2,
    game_key: "snakes_ladders",
    title: "Round 2 – Snakes & Ladders",
    language: "Java",
    description:
      "Roll automatic adventure dice across a 30-tile jungle board! Answer Java questions at snake & ladder checkpoints to climb ladders or dodge snake bites.",
    starting_credits: 10,
    hint_cost: 3,
    wrong_penalty: 1,
    timeout_penalty: 1,
    question_time_limit_sec: null as number | null,
    stop_on_zero_credits: true,
    is_enabled: true,
  },
  {
    round_number: 3,
    game_key: "bomb_defuse",
    title: "Round 3 – Bomb Defuse",
    language: "Python + Java",
    description:
      "Beat the strict 30-second countdown on the Acme Glitter-Bomb Core! Solve mixed Python & Java puzzles before time runs out to turn every warning light green.",
    starting_credits: 10,
    hint_cost: 3,
    wrong_penalty: 1,
    timeout_penalty: 1,
    question_time_limit_sec: 30,
    stop_on_zero_credits: true,
    is_enabled: true,
  },
] as const;

export const DEFAULT_GAME_QUESTIONS = [
  // ========================
  // GAME ROUND 1: BRIDGE BUILDER (PYTHON)
  // ========================
  {
    round_number: 1,
    question_order: 1,
    language: "python",
    difficulty: "easy",
    title: "River Span 01 — Broken Bridge",
    prompt: "What will be the output of this Python code?",
    code_snippet: "x = 5\ny = 3\nprint(x + y)",
    options: [
      { key: "A", text: "2" },
      { key: "B", text: "8" },
      { key: "C", text: "15" },
      { key: "D", text: "53" },
    ],
    correct_option: "B",
    hint_text: "Python uses + to add two integer numbers together.",
    points: 2,
    checkpoint_meta: { scene_type: "broken_bridge", scene_name: "Neon Valley Bridge" },
  },
  {
    round_number: 1,
    question_order: 2,
    language: "python",
    difficulty: "easy",
    title: "Highway Check 02 — Police Checkpoint",
    prompt: "What will Python print to the screen?",
    code_snippet: 'name = "AI"\nprint(name * 2)',
    options: [
      { key: "A", text: "AI2" },
      { key: "B", text: "AIAI" },
      { key: "C", text: "Error" },
      { key: "D", text: "2AI" },
    ],
    correct_option: "B",
    hint_text: "Multiplying a text string by 2 repeats the exact word twice.",
    points: 2,
    checkpoint_meta: { scene_type: "police_checkpoint", scene_name: "Mountain Police Gate" },
  },
  {
    round_number: 1,
    question_order: 3,
    language: "python",
    difficulty: "easy",
    title: "Mountain Pass 03 — Rockslide Rescue",
    prompt: "What output is displayed by this if/else check?",
    code_snippet: 'score = 12\nif score > 10:\n    print("PASS")\nelse:\n    print("FAIL")',
    options: [
      { key: "A", text: "FAIL" },
      { key: "B", text: "12" },
      { key: "C", text: "PASS" },
      { key: "D", text: "score" },
    ],
    correct_option: "C",
    hint_text: "Compare 12 with 10 — since 12 > 10 is true, Python picks the first branch.",
    points: 2,
    checkpoint_meta: { scene_type: "rockslide_rescue", scene_name: "Rocky Cliff Pass" },
  },
  {
    round_number: 1,
    question_order: 4,
    language: "python",
    difficulty: "easy",
    title: "Autumn Meadow 04 — Animal Crossing",
    prompt: "Which value gets printed from the Python list?",
    code_snippet: "nums = [10, 20, 30]\nprint(nums[1])",
    options: [
      { key: "A", text: "10" },
      { key: "B", text: "20" },
      { key: "C", text: "30" },
      { key: "D", text: "1" },
    ],
    correct_option: "B",
    hint_text: "Python list positions start at index 0 (10 is at index 0).",
    points: 2,
    checkpoint_meta: { scene_type: "animal_crossing", scene_name: "Autumn Deer Trail" },
  },
  {
    round_number: 1,
    question_order: 5,
    language: "python",
    difficulty: "tricky",
    title: "Tech Plaza 05 — Destination Reached",
    prompt: "Carefully trace this Python loop! What is the final printed number?",
    code_snippet: "total = 0\nfor i in range(1, 4):\n    total += i\nprint(total)",
    options: [
      { key: "A", text: "3" },
      { key: "B", text: "6" },
      { key: "C", text: "10" },
      { key: "D", text: "4" },
    ],
    correct_option: "B",
    hint_text: "range(1, 4) loops over 1, 2, and 3 (it stops before 4).",
    points: 2,
    checkpoint_meta: { scene_type: "destination_reached", scene_name: "AI ARENA Tech Plaza" },
  },

  // ========================
  // GAME ROUND 2: SNAKES & LADDERS (JAVA)
  // ========================
  {
    round_number: 2,
    question_order: 1,
    language: "java",
    difficulty: "easy",
    title: "Checkpoint 1 (Tile 4 Ladder) — Java Addition",
    prompt: "What is the output of this Java snippet?",
    code_snippet: "int a = 10;\nint b = 5;\nSystem.out.println(a + b);",
    options: [
      { key: "A", text: "5" },
      { key: "B", text: "10" },
      { key: "C", text: "15" },
      { key: "D", text: "50" },
    ],
    correct_option: "C",
    hint_text: "Java adds the two int variables a and b before printing.",
    points: 2,
    checkpoint_meta: {
      checkpoint_type: "ladder",
      checkpoint_tile: 4,
      pass_tile: 9,
      fail_tile: 2,
    },
  },
  {
    round_number: 2,
    question_order: 2,
    language: "java",
    difficulty: "easy",
    title: "Checkpoint 2 (Tile 12 Snake) — Java Condition",
    prompt: "A purple jungle snake blocks Tile 12! What does this Java code print?",
    code_snippet:
      'int speed = 40;\nif (speed >= 50) {\n    System.out.println("FAST");\n} else {\n    System.out.println("SAFE");\n}',
    options: [
      { key: "A", text: "FAST" },
      { key: "B", text: "SAFE" },
      { key: "C", text: "40" },
      { key: "D", text: "50" },
    ],
    correct_option: "B",
    hint_text: "Check whether 40 is greater than or equal to 50. If false, else runs.",
    points: 2,
    checkpoint_meta: {
      checkpoint_type: "snake",
      checkpoint_tile: 12,
      pass_tile: 12,
      fail_tile: 6,
    },
  },
  {
    round_number: 2,
    question_order: 3,
    language: "java",
    difficulty: "easy",
    title: "Checkpoint 3 (Tile 15 Ladder) — Java While Loop",
    prompt: "Climb the bamboo ladder at Tile 15! What value of n gets printed?",
    code_snippet:
      "int n = 1;\nwhile (n < 4) {\n    n = n + 1;\n}\nSystem.out.println(n);",
    options: [
      { key: "A", text: "1" },
      { key: "B", text: "3" },
      { key: "C", text: "4" },
      { key: "D", text: "5" },
    ],
    correct_option: "C",
    hint_text: "The while loop stops the exact moment n reaches 4 (because 4 < 4 is false).",
    points: 2,
    checkpoint_meta: {
      checkpoint_type: "ladder",
      checkpoint_tile: 15,
      pass_tile: 22,
      fail_tile: 13,
    },
  },
  {
    round_number: 2,
    question_order: 4,
    language: "java",
    difficulty: "easy",
    title: "Checkpoint 4 (Tile 25 Snake) — Java Arrays",
    prompt: "Dodge the Viper at Tile 25! What does System.out.println output?",
    code_snippet:
      "int[] arr = {4, 8, 12};\nSystem.out.println(arr[0] + arr[2]);",
    options: [
      { key: "A", text: "12" },
      { key: "B", text: "16" },
      { key: "C", text: "20" },
      { key: "D", text: "8" },
    ],
    correct_option: "B",
    hint_text: "Java array positions start at 0, so arr[0] is 4 and arr[2] is 12.",
    points: 2,
    checkpoint_meta: {
      checkpoint_type: "snake",
      checkpoint_tile: 25,
      pass_tile: 25,
      fail_tile: 18,
    },
  },
  {
    round_number: 2,
    question_order: 5,
    language: "java",
    difficulty: "tricky",
    title: "Checkpoint 5 (Tile 27 Golden Ladder) — Java Loop Modulo",
    prompt: "Final Golden Ladder to Tile 30! How many times does count increase?",
    code_snippet:
      "int count = 0;\nfor (int i = 1; i <= 5; i++) {\n    if (i % 2 == 0) count++;\n}\nSystem.out.println(count);",
    options: [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
      { key: "C", text: "3" },
      { key: "D", text: "5" },
    ],
    correct_option: "B",
    hint_text: "i % 2 == 0 is true only for even numbers between 1 and 5.",
    points: 2,
    checkpoint_meta: {
      checkpoint_type: "ladder",
      checkpoint_tile: 27,
      pass_tile: 30,
      fail_tile: 21,
    },
  },

  // ========================
  // GAME ROUND 3: BOMB DEFUSE (PYTHON + JAVA)
  // ========================
  {
    round_number: 3,
    question_order: 1,
    language: "python",
    difficulty: "easy",
    title: "Wire Lock 01 (Python) — Range Sequence",
    prompt: "What is the output of this Python loop?",
    code_snippet: 'for i in range(3):\n    print(i, end=" ")',
    options: [
      { key: "A", text: "1 2 3" },
      { key: "B", text: "0 1 2" },
      { key: "C", text: "0 1 2 3" },
      { key: "D", text: "3 2 1" },
    ],
    correct_option: "B",
    hint_text: "range(3) starts from 0 and prints 3 numbers total.",
    points: 4,
    checkpoint_meta: { circuit_name: "Cyan Spark Circuit", wire_color: "cyan" },
  },
  {
    round_number: 3,
    question_order: 2,
    language: "java",
    difficulty: "easy",
    title: "Wire Lock 02 (Java) — String Length",
    prompt: "Defuse the Java lock! What number is printed?",
    code_snippet:
      'String code = "JAVA";\nSystem.out.println(code.length());',
    options: [
      { key: "A", text: "3" },
      { key: "B", text: "4" },
      { key: "C", text: "5" },
      { key: "D", text: "JAVA" },
    ],
    correct_option: "B",
    hint_text: 'Count the total number of letters in "JAVA".',
    points: 4,
    checkpoint_meta: { circuit_name: "Amber Pulse Circuit", wire_color: "amber" },
  },
  {
    round_number: 3,
    question_order: 3,
    language: "python",
    difficulty: "easy",
    title: "Wire Lock 03 (Python) — List Append & Len",
    prompt: "Quick! What does len(bits) print after append?",
    code_snippet: "bits = [1, 0]\nbits.append(1)\nprint(len(bits))",
    options: [
      { key: "A", text: "2" },
      { key: "B", text: "3" },
      { key: "C", text: "4" },
      { key: "D", text: "1" },
    ],
    correct_option: "B",
    hint_text: "append(1) adds one new element to the 2-item list.",
    points: 4,
    checkpoint_meta: { circuit_name: "Emerald Pulse Wire", wire_color: "emerald" },
  },
  {
    round_number: 3,
    question_order: 4,
    language: "java",
    difficulty: "easy",
    title: "Wire Lock 04 (Java) — Operator Order",
    prompt: "Watch operator precedence in Java! What is printed?",
    code_snippet: "int x = 2 + 3 * 4;\nSystem.out.println(x);",
    options: [
      { key: "A", text: "20" },
      { key: "B", text: "14" },
      { key: "C", text: "24" },
      { key: "D", text: "9" },
    ],
    correct_option: "B",
    hint_text: "Java evaluates multiplication (*) before addition (+).",
    points: 4,
    checkpoint_meta: { circuit_name: "Purple Relay Wire", wire_color: "purple" },
  },
  {
    round_number: 3,
    question_order: 5,
    language: "python",
    difficulty: "tricky",
    title: "Master Core Lock 05 (Python) — Final Override",
    prompt: "Final 30s Core Disarm! What word does this Python condition print?",
    code_snippet:
      'n = 6\nif n % 3 == 0 and n % 2 == 0:\n    print("DEFUSE")\nelif n % 2 == 0:\n    print("RETRY")\nelse:\n    print("WAIT")',
    options: [
      { key: "A", text: "RETRY" },
      { key: "B", text: "DEFUSE" },
      { key: "C", text: "WAIT" },
      { key: "D", text: "6" },
    ],
    correct_option: "B",
    hint_text: "Check whether 6 divides evenly by both 3 and 2 in the very first if condition.",
    points: 4,
    checkpoint_meta: { circuit_name: "Master Overdrive Core", wire_color: "rose" },
  },
] as const;

export async function ensureCodingGamesSeeded(db: SeedDb): Promise<void> {
  for (const cfg of DEFAULT_GAME_ROUND_CONFIGS) {
    await db.query(
      `INSERT INTO game_round_configs (
         round_number, game_key, title, language, description,
         starting_credits, hint_cost, wrong_penalty, timeout_penalty,
         question_time_limit_sec, stop_on_zero_credits, is_enabled
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (round_number) DO NOTHING`,
      [
        cfg.round_number,
        cfg.game_key,
        cfg.title,
        cfg.language,
        cfg.description,
        cfg.starting_credits,
        cfg.hint_cost,
        cfg.wrong_penalty,
        cfg.timeout_penalty,
        cfg.question_time_limit_sec,
        cfg.stop_on_zero_credits,
        cfg.is_enabled,
      ]
    );
  }

  for (const q of DEFAULT_GAME_QUESTIONS) {
    await db.query(
      `INSERT INTO game_questions (
         round_number, question_order, language, difficulty, title,
         prompt, code_snippet, options, correct_option, hint_text,
         points, checkpoint_meta, is_enabled
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12::jsonb,TRUE)
       ON CONFLICT (round_number, question_order) DO NOTHING`,
      [
        q.round_number,
        q.question_order,
        q.language,
        q.difficulty,
        q.title,
        q.prompt,
        q.code_snippet,
        JSON.stringify(q.options),
        q.correct_option,
        q.hint_text,
        q.points,
        JSON.stringify(q.checkpoint_meta),
      ]
    );
  }
}
