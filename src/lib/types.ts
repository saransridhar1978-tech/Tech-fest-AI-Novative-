export type AdminRole = "super_admin" | "admin" | "evaluator";

export interface Room {
  id: string;
  room_number: string;
  name: string;
  building: string;
  capacity: number;
  assigned_round_number: number;
  is_active: boolean;
  created_at: string;
}

export interface RoomAccessRecord {
  id: string;
  team_id: string;
  team_name?: string;
  team_code?: string;
  room_id: string;
  room_number: string;
  round_number: number;
  verified_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  assigned_room_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Participant {
  id: string;
  team_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  department: string | null;
  is_leader: boolean;
  created_at: string;
}

export interface Team {
  id: string;
  team_code: string;
  registration_number: string | null;
  team_name: string;
  leader_name: string;
  leader_email: string | null;
  leader_phone: string | null;
  room_id: string | null;
  room_number?: string;
  room_name?: string;
  is_active: boolean;
  registration_status: "registered" | "verified" | "suspended" | "checked_in";
  current_round_number: number;
  last_login_at: string | null;
  escape_started_at: string | null;
  escape_completed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  participants?: Participant[];
  event_keys?: EventKey[];
}

export interface EventKey {
  id: string;
  key_code: string;
  team_id: string;
  team_code?: string;
  team_name?: string;
  round_id: string;
  round_number: number;
  round_title?: string;
  is_active: boolean;
  expires_at: string | null;
  usage_count: number;
  last_used_at: string | null;
  last_used_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  team_id: string | null;
  team_code: string | null;
  team_name: string | null;
  actor_type: "admin" | "participant" | "system";
  actor_identity: string;
  activity_type: string;
  round_number: number | null;
  status: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface RoundInstruction {
  id: string;
  round_id: string;
  step_order: number;
  title: string;
  content: string;
}

export interface ReferenceAsset {
  id: string;
  round_id: string;
  title: string;
  caption: string | null;
  asset_type: "image" | "video" | "example_meme";
  storage_path: string;
  mime_type: string;
  file_size: number;
  is_active: boolean;
  created_at: string;
}

export interface TimerState {
  id: string;
  round_id: string;
  round_number?: number;
  status: "idle" | "running" | "paused" | "ended";
  duration_seconds: number;
  remaining_seconds: number;
  computed_remaining_seconds: number;
  started_at: string | null;
  paused_at: string | null;
  ends_at: string | null;
  buzzer_triggered_at: string | null;
  buzzer_count: number;
  auto_buzzer: boolean;
  buzzer_message: string | null;
  server_now: string;
  updated_at: string;
}

export type RoundType =
  | "submission_image"
  | "submission_video"
  | "escape_room"
  | "innovation_pitch";

export type SecurityKeySlug =
  | "creativity_key"
  | "vision_key"
  | "intelligence_key"
  | "cipher_key"
  | "mastermind_key";

export interface TeamSecurityKeyPublic {
  round_number: 1 | 2 | 3 | 4 | 5;
  key_slug: SecurityKeySlug;
  key_name: string;
  chapter_title: string;
  earned: boolean;
  revoked: boolean;
  key_token: string | null;
  awarded_reason: string | null;
  awarded_at: string | null;
  // Revealed ONLY after all 5 keys are earned & placed in the Final Vault sequence
  revealed_symbol: string | null;
  revealed_label: string | null;
  revealed_clue: string | null;
}

export interface NexusBlacksiteLevelPublic {
  level_number: 1 | 2 | 3 | 4 | 5;
  environment:
    | "abandoned_lab"
    | "encrypted_corridor"
    | "algorithm_trap"
    | "ai_detective_room"
    | "final_lock";
  title: string;
  subtitle: string;
  story_intro: string;
  question_prompt: string;
  code_snippet?: string;
  statements?: Array<{ speaker: string; text: string }>;
  clue_note?: string;
  options: Array<{ key: "A" | "B" | "C" | "D"; text: string }>;
  max_points: number;
  chamber_key_name?: string;
  chamber_key_earned?: boolean;
  unlocked: boolean;
  completed: boolean;
  attempts: number;
  success_badge?: string | null;
  explanation?: string | null;
}

export interface NexusBlacksiteStatePublic {
  started: boolean;
  started_at: string | null;
  deadline_at: string | null;
  remaining_seconds: number;
  current_level: number;
  completed_levels: number[];
  wrong_attempts: number;
  score_points: number;
  max_points: number;
  is_completed: boolean;
  timed_out: boolean;
  completed_at: string | null;
  levels: NexusBlacksiteLevelPublic[];
}

export interface NexusVaultBundlePublic {
  vault_title: string;
  is_finale_enabled: boolean;
  all_five_keys_earned: boolean;
  earned_keys_count: number;
  sequence_verified: boolean;
  vault_status: "locked" | "sequence_ready" | "unlocked";
  unlocked_at: string | null;
  attempts: number;
  inserted_sequence: SecurityKeySlug[];
  master_password_hint: string | null;
  slot_clues: Array<{
    slot: number;
    key_slug: SecurityKeySlug;
    symbol: string;
    label: string;
    clue: string;
  }>;
}

export interface PortalCustomSection {
  id: string;
  title: string;
  content: string;
  visible: boolean;
}

export interface PortalConfig {
  show_banner: boolean;
  banner_title: string;
  banner_message: string;
  show_team_card: boolean;
  show_progress_strip: boolean;
  show_instructions: boolean;
  show_reference_assets: boolean;
  show_submissions_history: boolean;
  allow_submissions: boolean;
  custom_sections: PortalCustomSection[];
}

export interface Round {
  id: string;
  round_number: number;
  slug: string;
  round_type?: RoundType;
  title: string;
  subtitle: string | null;
  theme: string | null;
  topic: string | null;
  description: string | null;
  is_enabled: boolean;
  is_active: boolean;
  submissions_open: boolean;
  allow_resubmission: boolean;
  duration_seconds: number;
  max_file_size_mb: number;
  allowed_formats: string[];
  video_duration_limit_sec: number | null;
  max_score: number;
  is_unlocked_for_team?: boolean;
  locked_reason?: string | null;
  instructions?: RoundInstruction[];
  reference_assets?: ReferenceAsset[];
  timer?: TimerState | null;
}

export interface Submission {
  id: string;
  team_id: string;
  team_name?: string;
  team_code?: string;
  room_number?: string;
  round_id: string;
  round_number?: number;
  round_title?: string;
  title: string | null;
  prompt_text: string | null;
  explanation: string | null;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  status: "pending" | "accepted" | "rejected";
  evaluator_comment: string | null;
  score: number;
  marks_released: boolean;
  allow_resubmit_override: boolean;
  submitted_at: string;
  evaluated_at: string | null;
}

export type EscapeActivityType =
  | "route_finder"
  | "treasure_hunter"
  | "technical_quiz"
  | "logical_riddle"
  | "physical_activity"
  | "comedy_challenge"
  | "final_mystery";

export interface GameLandmark {
  row: number;
  col: number;
  label: string;
  clue: string;
}

export interface EscapeGameConfig {
  rows?: number;
  cols?: number;
  start?: [number, number];
  door?: [number, number];
  blocked?: [number, number][];
  treasure_pos?: [number, number];
  landmarks?: GameLandmark[];
}

export interface RiddleStagePublic {
  id: string;
  stage_order: number;
  title: string;
  activity_type: EscapeActivityType;
  difficulty?: "easy" | "medium" | "hard" | "expert";
  game_config?: Omit<EscapeGameConfig, "treasure_pos">;
  revealed_treasure_pos?: [number, number] | null;
  description: string;
  points: number;
  time_limit_seconds: number;
  is_locked_by_admin: boolean;
  is_enabled: boolean;
  requires_admin_approval: boolean;
  prompt: string | null;
  options: string[];
  hint_enabled: boolean;
  hint_penalty: number;
  hint_text: string | null;
  progress_status: "locked" | "unlocked" | "awaiting_approval" | "completed";
  attempts: number;
  hint_used: boolean;
  revealed_clue?: string | null;
  points_earned: number;
  unlocked_at: string | null;
  completed_at: string | null;
}

export interface RiddleStageAdmin extends Omit<RiddleStagePublic, "game_config"> {
  game_config?: EscapeGameConfig;
  correct_answer: string;
  explanation: string | null;
}

export interface LeaderboardEntry {
  id: string;
  team_id: string;
  team_code: string;
  team_name: string;
  leader_name: string;
  room_number: string | null;
  round1_score: number;
  round2_score: number;
  round3_score: number;
  round4_score: number;
  round5_score?: number;
  bridge_score?: number;
  snakes_score?: number;
  bomb_score?: number;
  total_score: number;
  escape_completed: boolean;
  escape_time_seconds: number | null;
  rank_position: number;
  is_winner: boolean;
  winner_title: string | null;
  updated_at: string;
}

export interface ScheduleItem {
  time: string;
  title: string;
  description: string;
  round?: number;
}

export interface ContactInfo {
  coordinator_name: string;
  email: string;
  phone: string;
  venue: string;
  department: string;
}

export interface EventSettings {
  id: number;
  event_name: string;
  tagline: string;
  intro_text: string;
  results_published: boolean;
  winners_announced: boolean;
  announcement_message: string | null;
  current_active_round: number | null;
  schedule: ScheduleItem[];
  rules: string[];
  contact_info: ContactInfo;
  portal_config?: PortalConfig;
  updated_at: string;
}

export interface RealtimeEvent {
  type:
    | "connected"
    | "timer_updated"
    | "buzzer_triggered"
    | "round_updated"
    | "submission_updated"
    | "escape_progress_updated"
    | "leaderboard_updated"
    | "team_updated"
    | "event_settings_updated";
  payload?: Record<string, unknown>;
  timestamp: string;
}
