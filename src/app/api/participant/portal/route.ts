import { NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { computeLiveTimer } from "@/lib/realtime";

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
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await syncExpiredTimers();

    const participants = await dbQuery(
      `SELECT id, full_name, email, department, is_leader
       FROM participants WHERE team_id = $1 ORDER BY is_leader DESC, created_at ASC`,
      [team.id]
    );

    const settings = await dbQueryOne(
      `SELECT event_name, tagline, results_published, winners_announced,
              announcement_message, current_active_round
       FROM event_settings WHERE id = 1`
    );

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

    const activeAssets = await dbQuery<{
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
    }>(
      `SELECT id, round_id, title, caption, asset_type, storage_path, mime_type, file_size, is_active, created_at
       FROM reference_images WHERE is_active = TRUE ORDER BY created_at DESC`
    );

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
    const timerMap = new Map(timers.map((t) => [t.round_id, computeLiveTimer(t)]));

    // Submissions strictly scoped to this team; hide score unless marks_released = TRUE
    const rawSubmissions = await dbQuery<{
      id: string;
      team_id: string;
      round_id: string;
      round_number: number;
      round_title: string;
      title: string | null;
      prompt_text: string | null;
      explanation: string | null;
      file_path: string;
      file_name: string;
      mime_type: string;
      file_size: number;
      status: string;
      evaluator_comment: string | null;
      score: string;
      marks_released: boolean;
      allow_resubmit_override: boolean;
      submitted_at: string;
      evaluated_at: string | null;
    }>(
      `SELECT s.*, r.round_number, r.title AS round_title
       FROM submissions s
       JOIN rounds r ON r.id = s.round_id
       WHERE s.team_id = $1
       ORDER BY s.submitted_at DESC`,
      [team.id]
    );

    const submissions = rawSubmissions.map((s) => ({
      ...s,
      score: s.marks_released ? Number(s.score) : null,
    }));

    // Ensure progress rows exist for all enabled escape stages
    const stages = await dbQuery<{
      id: string;
      stage_order: number;
      title: string;
      activity_type: string;
      description: string;
      points: number;
      time_limit_seconds: number;
      is_locked_by_admin: boolean;
      is_enabled: boolean;
      requires_admin_approval: boolean;
      prompt: string;
      options: string[];
      hint_enabled: boolean;
      hint_penalty: number;
      hint_text: string | null;
    }>(
      `SELECT rs.*, rd.prompt, rd.options, rd.hint_enabled, rd.hint_penalty, rd.hint_text
       FROM riddle_stages rs
       LEFT JOIN riddles rd ON rd.stage_id = rs.id
       WHERE rs.is_enabled = TRUE
       ORDER BY rs.stage_order ASC`
    );

    const progressRows = await dbQuery<{
      stage_id: string;
      status: "locked" | "unlocked" | "awaiting_approval" | "completed";
      attempts: number;
      hint_used: boolean;
      points_earned: number;
      unlocked_at: string | null;
      completed_at: string | null;
    }>(
      `SELECT stage_id, status, attempts, hint_used, points_earned, unlocked_at, completed_at
       FROM team_progress WHERE team_id = $1`,
      [team.id]
    );
    const progressMap = new Map(progressRows.map((p) => [p.stage_id, p]));

    // Never leak prompt/options/hint for locked stages, and NEVER send correct_answer!
    const escapeStages = stages.map((st, idx) => {
      const prog = progressMap.get(st.id);
      const rawStatus =
        prog?.status ?? (idx === 0 ? "unlocked" : "locked");
      const effectiveStatus = st.is_locked_by_admin ? "locked" : rawStatus;
      const canViewContent = effectiveStatus !== "locked";

      return {
        id: st.id,
        stage_order: st.stage_order,
        title: st.title,
        activity_type: st.activity_type,
        description: canViewContent
          ? st.description
          : "Complete the previous stage to decrypt this mission gate.",
        points: st.points,
        time_limit_seconds: st.time_limit_seconds,
        is_locked_by_admin: st.is_locked_by_admin,
        is_enabled: st.is_enabled,
        requires_admin_approval: st.requires_admin_approval,
        prompt: canViewContent ? st.prompt : null,
        options: canViewContent && Array.isArray(st.options) ? st.options : [],
        hint_enabled: st.hint_enabled,
        hint_penalty: st.hint_penalty,
        hint_text: canViewContent && prog?.hint_used ? st.hint_text : null,
        progress_status: effectiveStatus,
        attempts: prog?.attempts ?? 0,
        hint_used: prog?.hint_used ?? false,
        points_earned: prog?.points_earned ?? 0,
        unlocked_at: prog?.unlocked_at ?? null,
        completed_at: prog?.completed_at ?? null,
      };
    });

    const releasedScores = await dbQuery(
      `SELECT sc.round_id, r.round_number, r.title AS round_title,
              sc.points, sc.max_points, sc.remarks
       FROM scores sc
       JOIN rounds r ON r.id = sc.round_id
       WHERE sc.team_id = $1 AND sc.is_released = TRUE
       ORDER BY r.round_number ASC`,
      [team.id]
    );

    let leaderboard: unknown[] = [];
    if (settings?.results_published) {
      leaderboard = await dbQuery(
        `SELECT l.*, t.team_code, t.team_name, t.leader_name, rm.room_number
         FROM leaderboards l
         JOIN teams t ON t.id = l.team_id
         LEFT JOIN rooms rm ON rm.id = t.room_id
         ORDER BY l.rank_position ASC NULLS LAST, l.total_score DESC`
      );
    }

    return NextResponse.json({
      team: { ...team, participants },
      settings,
      rounds: rounds.map((r) => ({
        ...r,
        instructions: instructions.filter((i) => i.round_id === r.id),
        reference_assets: activeAssets.filter((a) => a.round_id === r.id),
        timer: timerMap.get(r.id) ?? null,
      })),
      submissions,
      escape_stages: escapeStages,
      released_scores: releasedScores,
      leaderboard,
      server_now: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Participant portal GET error:", error);
    return NextResponse.json(
      { error: "Failed to load participant portal." },
      { status: 500 }
    );
  }
}
