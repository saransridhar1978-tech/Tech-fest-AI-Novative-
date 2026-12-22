import type { QueryResultRow } from "./db";

interface DbLike {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
}

export interface ParticipantCleanupCounts {
  teams: number;
  participants: number;
  event_keys: number;
  submissions: number;
  scores: number;
  leaderboards: number;
  team_progress: number;
  team_round_access: number;
  team_security_keys: number;
  room_access_records: number;
  round4_challenge_progress: number;
  game_team_round_state: number;
  game_question_progress: number;
  game_question_attempts: number;
  nexus_blacksite_progress: number;
  nexus_blacksite_attempts: number;
  nexus_vault_unlocks: number;
  orbit_r4_team_state: number;
  orbit_r4_question_attempts: number;
  participant_activity_logs: number;
}

export interface PreservedCounts {
  admin_users: number;
  rounds: number;
  round_instructions: number;
  reference_images: number;
  rooms: number;
  timers: number;
  riddle_stages: number;
  game_questions: number;
  orbit_r4_questions: number;
  orbit_r4_subrounds: number;
  non_participant_logs: number;
}

const ORDERED_PARTICIPANT_DELETES = [
  "orbit_r4_question_attempts",
  "orbit_r4_team_state",
  "nexus_vault_unlocks",
  "nexus_blacksite_attempts",
  "nexus_blacksite_progress",
  "game_question_attempts",
  "game_question_progress",
  "game_team_round_state",
  "round4_challenge_progress",
  "room_access_records",
  "team_security_keys",
  "team_round_access",
  "team_progress",
  "leaderboards",
  "scores",
  "submissions",
  "event_keys",
  "participants",
  "teams",
] as const;

export async function getParticipantCleanupCounts(db: DbLike): Promise<{
  cleanup: ParticipantCleanupCounts;
  preserved: PreservedCounts;
  submission_storage_paths: string[];
}> {
  const safeCount = async (sql: string): Promise<number> => {
    try {
      const r = await db.query<{ cnt: string }>(sql);
      return Number(r.rows[0]?.cnt || 0);
    } catch {
      return 0;
    }
  };

  const [
    teams,
    participants,
    event_keys,
    submissions,
    scores,
    leaderboards,
    team_progress,
    team_round_access,
    team_security_keys,
    room_access_records,
    round4_challenge_progress,
    game_team_round_state,
    game_question_progress,
    game_question_attempts,
    nexus_blacksite_progress,
    nexus_blacksite_attempts,
    nexus_vault_unlocks,
    orbit_r4_team_state,
    orbit_r4_question_attempts,
    participant_activity_logs,
    admin_users,
    rounds,
    round_instructions,
    reference_images,
    rooms,
    timers,
    riddle_stages,
    game_questions,
    orbit_r4_questions,
    orbit_r4_subrounds,
    non_participant_logs,
  ] = await Promise.all([
    safeCount(`SELECT COUNT(*)::text AS cnt FROM teams`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM participants`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM event_keys`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM submissions`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM scores`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM leaderboards`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM team_progress`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM team_round_access`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM team_security_keys`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM room_access_records`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM round4_challenge_progress`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM game_team_round_state`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM game_question_progress`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM game_question_attempts`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM nexus_blacksite_progress`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM nexus_blacksite_attempts`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM nexus_vault_unlocks`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM orbit_r4_team_state`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM orbit_r4_question_attempts`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM activity_logs WHERE actor_type = 'participant'`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM admin_users`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM rounds`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM round_instructions`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM reference_images`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM rooms`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM timers`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM riddle_stages`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM game_questions`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM orbit_r4_questions`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM orbit_r4_subrounds`),
    safeCount(`SELECT COUNT(*)::text AS cnt FROM activity_logs WHERE actor_type <> 'participant'`),
  ]);

  let submission_storage_paths: string[] = [];
  try {
    const res = await db.query<{ file_path: string | null }>(
      `SELECT file_path FROM submissions WHERE file_path IS NOT NULL`
    );
    submission_storage_paths = res.rows
      .map((r) => String(r.file_path || "").trim())
      .filter(Boolean);
  } catch {
    submission_storage_paths = [];
  }

  return {
    cleanup: {
      teams,
      participants,
      event_keys,
      submissions,
      scores,
      leaderboards,
      team_progress,
      team_round_access,
      team_security_keys,
      room_access_records,
      round4_challenge_progress,
      game_team_round_state,
      game_question_progress,
      game_question_attempts,
      nexus_blacksite_progress,
      nexus_blacksite_attempts,
      nexus_vault_unlocks,
      orbit_r4_team_state,
      orbit_r4_question_attempts,
      participant_activity_logs,
    },
    preserved: {
      admin_users,
      rounds,
      round_instructions,
      reference_images,
      rooms,
      timers,
      riddle_stages,
      game_questions,
      orbit_r4_questions,
      orbit_r4_subrounds,
      non_participant_logs,
    },
    submission_storage_paths,
  };
}

export async function clearAllParticipantData(
  tx: DbLike
): Promise<Record<string, number>> {
  const deletedCounts: Record<string, number> = {};
  for (const table of ORDERED_PARTICIPANT_DELETES) {
    try {
      const res = await tx.query(`DELETE FROM ${table}`);
      deletedCounts[table] = res.rowCount;
    } catch {
      deletedCounts[table] = 0;
    }
  }
  try {
    const logRes = await tx.query(
      `DELETE FROM activity_logs WHERE actor_type = 'participant'`
    );
    deletedCounts.participant_activity_logs = logRes.rowCount;
  } catch {
    deletedCounts.participant_activity_logs = 0;
  }
  return deletedCounts;
}
