import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { computeLiveTimer } from "@/lib/realtime";
import { getPublicRound4Games } from "@/lib/round4-games";
import { ensureNexusVaultConfig } from "@/lib/nexus-service";
import { getOrbitR4AdminBundle } from "@/lib/orbit-r4-service";

export const dynamic = "force-dynamic";

async function syncExpiredTimers() {
  const expired = await dbQuery<{ id: string; round_id: string }>(
    `SELECT id, round_id FROM timers
     WHERE status = 'running' AND ends_at IS NOT NULL AND ends_at <= NOW()`
  );
  for (const row of expired) {
    await dbExecute(
      `UPDATE timers
       SET status = 'ended',
           remaining_seconds = 0,
           buzzer_triggered_at = CASE WHEN auto_buzzer THEN NOW() ELSE buzzer_triggered_at END,
           buzzer_count = CASE WHEN auto_buzzer THEN buzzer_count + 1 ELSE buzzer_count END,
           updated_at = NOW()
       WHERE id = $1`,
      [row.id]
    );
    await dbExecute(
      `UPDATE rounds SET submissions_open = FALSE, updated_at = NOW() WHERE id = $1`,
      [row.round_id]
    );
  }
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await syncExpiredTimers();

    const settings = await dbQueryOne(`SELECT * FROM event_settings WHERE id = 1`);
    const rooms = await dbQuery(
      `SELECT rm.*,
              COUNT(t.id)::int AS team_count,
              COUNT(t.id) FILTER (WHERE t.is_active = TRUE)::int AS active_team_count
       FROM rooms rm
       LEFT JOIN teams t ON t.room_id = rm.id
       GROUP BY rm.id
       ORDER BY rm.room_number ASC`
    );

    const teams = await dbQuery<{
      id: string;
      team_code: string;
      team_name: string;
      leader_name: string;
      leader_email: string | null;
      leader_phone: string | null;
      room_id: string | null;
      room_number: string | null;
      room_name: string | null;
      is_active: boolean;
      current_round_number: number;
      escape_started_at: string | null;
      escape_completed_at: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name,
              t.leader_email, t.leader_phone, t.room_id, t.is_active, t.registration_status,
              t.current_round_number, t.last_login_at, t.escape_started_at, t.escape_completed_at,
              t.notes, t.created_at, t.updated_at, rm.room_number, rm.name AS room_name
       FROM teams t
       LEFT JOIN rooms rm ON rm.id = t.room_id
       ORDER BY t.created_at ASC`
    );

    const participants = await dbQuery<{
      id: string;
      team_id: string;
      full_name: string;
      email: string | null;
      phone: string | null;
      department: string | null;
      is_leader: boolean;
    }>(`SELECT * FROM participants ORDER BY is_leader DESC, created_at ASC`);

    const participantsByTeam = new Map<string, typeof participants>();
    for (const p of participants) {
      const list = participantsByTeam.get(p.team_id) || [];
      list.push(p);
      participantsByTeam.set(p.team_id, list);
    }

    const rounds = await dbQuery<{
      id: string;
      round_number: number;
      slug: string;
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
    }>(`SELECT * FROM rounds ORDER BY round_number ASC`);

    const instructions = await dbQuery<{
      id: string;
      round_id: string;
      step_order: number;
      title: string;
      content: string;
    }>(`SELECT * FROM round_instructions ORDER BY step_order ASC`);

    const assets = await dbQuery<{
      id: string;
      round_id: string;
      title: string;
      caption: string | null;
      asset_type: string;
      storage_path: string;
      mime_type: string;
      file_size: number;
      is_active: boolean;
      created_at: string;
    }>(`SELECT * FROM reference_images ORDER BY created_at DESC`);

    const timers = await dbQuery<{
      id: string;
      round_id: string;
      round_number: number;
      status: "idle" | "running" | "paused" | "ended";
      duration_seconds: number;
      remaining_seconds: number;
      started_at: string | null;
      paused_at: string | null;
      ends_at: string | null;
      buzzer_triggered_at: string | null;
      buzzer_count: number;
      auto_buzzer: boolean;
      buzzer_message: string | null;
      updated_at: string;
    }>(
      `SELECT t.*, r.round_number FROM timers t JOIN rounds r ON r.id = t.round_id`
    );

    const timerMap = new Map(
      timers.map((t) => [t.round_id, computeLiveTimer(t)])
    );

    const submissions = await dbQuery(
      `SELECT s.*, t.team_name, t.team_code, rm.room_number,
              r.round_number, r.title AS round_title
       FROM submissions s
       JOIN teams t ON t.id = s.team_id
       LEFT JOIN rooms rm ON rm.id = t.room_id
       JOIN rounds r ON r.id = s.round_id
       ORDER BY s.submitted_at DESC`
    );

    const escapeStages = await dbQuery(
      `SELECT rs.*, rd.prompt, rd.options, rd.correct_answer, rd.hint_text,
              rd.hint_enabled, rd.hint_penalty, rd.explanation
       FROM riddle_stages rs
       LEFT JOIN riddles rd ON rd.stage_id = rs.id
       ORDER BY rs.stage_order ASC`
    );

    const teamProgress = await dbQuery(
      `SELECT tp.*, t.team_name, t.team_code, rm.room_number,
              rs.stage_order, rs.title AS stage_title, rs.activity_type
       FROM team_progress tp
       JOIN teams t ON t.id = tp.team_id
       LEFT JOIN rooms rm ON rm.id = t.room_id
       JOIN riddle_stages rs ON rs.id = tp.stage_id
       ORDER BY t.team_code ASC, rs.stage_order ASC`
    );

    const round4Progress = await dbQuery(
      `SELECT r4.*, t.team_name, t.team_code, rm.room_number
       FROM round4_challenge_progress r4
       JOIN teams t ON t.id = r4.team_id
       LEFT JOIN rooms rm ON rm.id = t.room_id
       ORDER BY t.team_code ASC, r4.game_number ASC, r4.challenge_number ASC`
    );

    const leaderboard = await dbQuery(
      `SELECT l.*, t.team_code, t.team_name, t.leader_name, rm.room_number
       FROM leaderboards l
       JOIN teams t ON t.id = l.team_id
       LEFT JOIN rooms rm ON rm.id = t.room_id
       ORDER BY l.rank_position ASC NULLS LAST, l.total_score DESC`
    );

    const [
      codingGameConfigs,
      codingGameQuestions,
      codingGameTeamStates,
      codingGameQuestionProgress,
      codingGameAttempts,
    ] = await Promise.all([
      dbQuery(`SELECT * FROM game_round_configs ORDER BY round_number ASC`),
      dbQuery(
        `SELECT * FROM game_questions ORDER BY round_number ASC, question_order ASC`
      ),
      dbQuery(
        `SELECT g.*, t.team_name, t.team_code
         FROM game_team_round_state g
         JOIN teams t ON t.id = g.team_id
         ORDER BY t.team_code ASC, g.round_number ASC`
      ),
      dbQuery(
        `SELECT * FROM game_question_progress ORDER BY round_number ASC, question_order ASC`
      ),
      dbQuery(
        `SELECT qa.*, t.team_name, t.team_code, gq.title AS question_title
         FROM game_question_attempts qa
         JOIN teams t ON t.id = qa.team_id
         JOIN game_questions gq ON gq.id = qa.question_id
         ORDER BY qa.created_at DESC
         LIMIT 80`
      ),
    ]);

    const adminUsers =
      admin.role === "super_admin"
        ? await dbQuery(
            `SELECT a.id, a.email, a.name, a.role, a.assigned_room_id,
                    rm.room_number AS assigned_room_number, a.is_active, a.created_at
             FROM admin_users a
             LEFT JOIN rooms rm ON rm.id = a.assigned_room_id
             ORDER BY a.created_at ASC`
          )
        : [];

    const activeRound = rounds.find((r) => r.is_active) ?? rounds[0] ?? null;
    const pendingSubmissionsCount = submissions.filter(
      (s: Record<string, unknown>) => s.status === "pending"
    ).length;
    const completedTeamsCount = teams.filter(
      (t) => Boolean(t.escape_completed_at)
    ).length;

    const eventKeys = await dbQuery(
      `SELECT ek.*, t.team_code, t.team_name, r.title AS round_title
       FROM event_keys ek
       JOIN teams t ON t.id = ek.team_id
       JOIN rounds r ON r.id = ek.round_id
       ORDER BY ek.round_number ASC, t.team_code ASC`
    );

    const activityLogs =
      admin.role === "super_admin"
        ? await dbQuery(
            `SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 60`
          )
        : await dbQuery(
            `SELECT * FROM activity_logs
             WHERE NOT (
               activity_type LIKE 'SUPER_ADMIN_%'
               OR COALESCE(details->>'role', '') = 'super_admin'
               OR LOWER(actor_identity) IN (
                 SELECT LOWER(email) FROM admin_users WHERE role = 'super_admin'
               )
             )
             ORDER BY created_at DESC LIMIT 60`
          );

    const roomAccessRecords = await dbQuery(
      `SELECT rar.*, t.team_name, t.team_code
       FROM room_access_records rar
       JOIN teams t ON t.id = rar.team_id
       ORDER BY rar.verified_at DESC LIMIT 100`
    );

    const [
      nexusCfg,
      nexusTeamKeys,
      nexusBlacksiteRows,
      nexusVaultUnlocks,
      orbitR4Admin,
    ] = await Promise.all([
      ensureNexusVaultConfig(),
      dbQuery(
        `SELECT tsk.id, tsk.team_id, tsk.round_number, tsk.key_slug, tsk.key_name,
                tsk.key_token, tsk.awarded_reason, tsk.awarded_at, tsk.revoked,
                t.team_name, t.team_code
         FROM team_security_keys tsk
         JOIN teams t ON t.id = tsk.team_id
         ORDER BY t.team_code ASC, tsk.round_number ASC`
      ),
      dbQuery(
        `SELECT nbp.*, t.team_name, t.team_code
         FROM nexus_blacksite_progress nbp
         JOIN teams t ON t.id = nbp.team_id
         ORDER BY t.team_code ASC`
      ),
      dbQuery(
        `SELECT nvu.*, t.team_name, t.team_code
         FROM nexus_vault_unlocks nvu
         JOIN teams t ON t.id = nvu.team_id
         ORDER BY nvu.unlocked_at DESC NULLS LAST, t.team_code ASC`
      ),
      getOrbitR4AdminBundle(),
    ]);

    const activeTimer = activeRound ? timerMap.get(activeRound.id) : null;
    const completedRoundsCount = timers.filter((t) => t.status === "ended").length;
    const eventStatus =
      settings?.winners_announced
        ? "Winners Announced"
        : activeTimer?.status === "running"
        ? `Round ${activeRound?.round_number} Live`
        : activeTimer?.status === "paused"
        ? `Round ${activeRound?.round_number} Paused`
        : activeRound
        ? `Round ${activeRound.round_number} Ready`
        : "Standby";

    return NextResponse.json({
      admin,
      overview: {
        total_teams: teams.length,
        total_participants: participants.length,
        active_teams: teams.filter((t) => t.is_active).length,
        completed_teams: completedTeamsCount,
        completed_rounds: completedRoundsCount,
        current_active_round: activeRound?.round_number ?? null,
        pending_submissions: pendingSubmissionsCount,
        total_submissions: submissions.length,
        event_status: eventStatus,
      },
      rooms,
      teams: teams.map((t) => ({
        ...t,
        participants: participantsByTeam.get(t.id) || [],
        event_keys: eventKeys.filter((ek: Record<string, unknown>) => ek.team_id === t.id),
      })),
      participants,
      event_keys: eventKeys,
      activity_logs: activityLogs,
      room_access_records: roomAccessRecords,
      rounds: rounds.map((r) => ({
        ...r,
        instructions: instructions.filter((i) => i.round_id === r.id),
        reference_assets: assets.filter((a) => a.round_id === r.id),
        timer: timerMap.get(r.id) ?? null,
      })),
      submissions,
      escape_stages: escapeStages,
      team_progress: teamProgress,
      round4_games: getPublicRound4Games(),
      round4_progress: round4Progress,
      coding_games_admin: {
        configs: codingGameConfigs,
        questions: codingGameQuestions,
        team_states: codingGameTeamStates,
        question_progress: codingGameQuestionProgress,
        recent_attempts: codingGameAttempts,
      },
      nexus_admin: {
        vault_config: {
          vault_title: nexusCfg.vault_title,
          master_password_hint: nexusCfg.master_password_hint,
          key_sequence: nexusCfg.key_sequence,
          key_clues: nexusCfg.key_clues,
          is_finale_enabled: nexusCfg.is_finale_enabled,
        },
        team_keys: nexusTeamKeys,
        blacksite_progress: nexusBlacksiteRows,
        vault_unlocks: nexusVaultUnlocks,
      },
      orbit_r4_admin: orbitR4Admin,
      leaderboard,
      settings,
      admin_users: adminUsers,
      server_now: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json(
      { error: "Failed to load admin overview." },
      { status: 500 }
    );
  }
}
