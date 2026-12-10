import { NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { computeLiveTimer } from "@/lib/realtime";

export const dynamic = "force-dynamic";

declare global {
  var __aiArenaLastPortalTimerSync: number | undefined;
}

async function syncExpiredTimers() {
  const now = Date.now();
  if (
    globalThis.__aiArenaLastPortalTimerSync &&
    now - globalThis.__aiArenaLastPortalTimerSync < 2000
  ) {
    return;
  }
  globalThis.__aiArenaLastPortalTimerSync = now;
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

type PortalDbBundle = {
  participants: Array<{
    id: string;
    full_name: string;
    email: string | null;
    department: string | null;
    is_leader: boolean;
  }>;
  settings: {
    event_name: string;
    tagline: string;
    results_published: boolean;
    winners_announced: boolean;
    announcement_message: string | null;
    current_active_round: number | null;
  } | null;
  rounds: Array<{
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
  }>;
  instructions: Array<{
    id: string;
    round_id: string;
    step_order: number;
    title: string;
    content: string;
  }>;
  active_assets: Array<{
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
  }>;
  timers: Array<{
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
  }>;
  raw_submissions: Array<{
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
  }>;
  stages: Array<{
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
    explanation: string | null;
  }>;
  progress_rows: Array<{
    stage_id: string;
    status: "locked" | "unlocked" | "awaiting_approval" | "completed";
    attempts: number;
    hint_used: boolean;
    points_earned: number;
    unlocked_at: string | null;
    completed_at: string | null;
  }>;
  released_scores: Array<{
    round_id: string;
    round_number: number;
    round_title: string;
    points: number;
    max_points: number;
    remarks: string | null;
  }>;
  active_key_info: {
    id: string;
    key_code: string;
    round_number: number;
    is_active: boolean;
    expires_at: string | null;
    usage_count: number;
    last_used_at: string | null;
  } | null;
  round_access: Array<{
    round_number: number;
    entered_at: string;
    completed_at: string | null;
    status: string;
  }>;
  leaderboard: unknown[];
};

export async function GET() {
  const team = await getAuthenticatedParticipant({ allowUnverifiedRoom: true });
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!team.room_verified) {
    return NextResponse.json(
      {
        error: "Room ID verification required.",
        requires_room_verification: true,
        redirect: "/room-entry",
      },
      { status: 403 }
    );
  }

  try {
    await syncExpiredTimers();

    // Single-connection batched SQL query preventing EMAXCONN pool exhaustion at 100+ concurrent users
    const bundle = await dbQueryOne<PortalDbBundle>(
      `SELECT
        COALESCE((
          SELECT json_agg(row_to_json(p))
          FROM (
            SELECT id, full_name, email, department, is_leader
            FROM participants WHERE team_id = $1
            ORDER BY is_leader DESC, created_at ASC
          ) p
        ), '[]'::json) AS participants,
        (
          SELECT row_to_json(s)
          FROM (
            SELECT event_name, tagline, results_published, winners_announced,
                   announcement_message, current_active_round
            FROM event_settings WHERE id = 1
          ) s
        ) AS settings,
        COALESCE((
          SELECT json_agg(row_to_json(r))
          FROM (SELECT * FROM rounds ORDER BY round_number ASC) r
        ), '[]'::json) AS rounds,
        COALESCE((
          SELECT json_agg(row_to_json(ri))
          FROM (SELECT * FROM round_instructions ORDER BY step_order ASC) ri
        ), '[]'::json) AS instructions,
        COALESCE((
          SELECT json_agg(row_to_json(a))
          FROM (
            SELECT id, round_id, title, caption, asset_type, storage_path, mime_type, file_size, is_active, created_at
            FROM reference_images WHERE is_active = TRUE ORDER BY created_at DESC
          ) a
        ), '[]'::json) AS active_assets,
        COALESCE((
          SELECT json_agg(row_to_json(tm))
          FROM (
            SELECT t.*, r.round_number FROM timers t JOIN rounds r ON r.id = t.round_id
          ) tm
        ), '[]'::json) AS timers,
        COALESCE((
          SELECT json_agg(row_to_json(sub))
          FROM (
            SELECT s.*, r.round_number, r.title AS round_title
            FROM submissions s
            JOIN rounds r ON r.id = s.round_id
            WHERE s.team_id = $1
            ORDER BY s.submitted_at DESC
          ) sub
        ), '[]'::json) AS raw_submissions,
        COALESCE((
          SELECT json_agg(row_to_json(st))
          FROM (
            SELECT rs.*, rd.prompt, rd.options, rd.hint_enabled, rd.hint_penalty, rd.hint_text, rd.explanation
            FROM riddle_stages rs
            LEFT JOIN riddles rd ON rd.stage_id = rs.id
            WHERE rs.is_enabled = TRUE
            ORDER BY rs.stage_order ASC
          ) st
        ), '[]'::json) AS stages,
        COALESCE((
          SELECT json_agg(row_to_json(tp))
          FROM (
            SELECT stage_id, status, attempts, hint_used, points_earned, unlocked_at, completed_at
            FROM team_progress WHERE team_id = $1
          ) tp
        ), '[]'::json) AS progress_rows,
        COALESCE((
          SELECT json_agg(row_to_json(sc))
          FROM (
            SELECT sc.round_id, r.round_number, r.title AS round_title,
                   sc.points, sc.max_points, sc.remarks
            FROM scores sc
            JOIN rounds r ON r.id = sc.round_id
            WHERE sc.team_id = $1 AND sc.is_released = TRUE
            ORDER BY r.round_number ASC
          ) sc
        ), '[]'::json) AS released_scores,
        (
          SELECT row_to_json(ek)
          FROM (
            SELECT id, key_code, round_number, is_active, expires_at, usage_count, last_used_at
            FROM event_keys
            WHERE team_id = $1 AND round_number = $2
            LIMIT 1
          ) ek
        ) AS active_key_info,
        COALESCE((
          SELECT json_agg(row_to_json(tra))
          FROM (
            SELECT round_number, entered_at, completed_at, status
            FROM team_round_access WHERE team_id = $1 ORDER BY round_number ASC
          ) tra
        ), '[]'::json) AS round_access,
        CASE
          WHEN COALESCE((SELECT results_published FROM event_settings WHERE id = 1), FALSE) THEN
            COALESCE((
              SELECT json_agg(row_to_json(lb))
              FROM (
                SELECT l.*, t.team_code, t.team_name, t.leader_name, rm.room_number
                FROM leaderboards l
                JOIN teams t ON t.id = l.team_id
                LEFT JOIN rooms rm ON rm.id = t.room_id
                ORDER BY l.rank_position ASC NULLS LAST, l.total_score DESC
              ) lb
            ), '[]'::json)
          ELSE '[]'::json
        END AS leaderboard`,
      [team.id, team.authorized_round]
    );

    if (!bundle) {
      return NextResponse.json({ error: "Failed to load portal data" }, { status: 500 });
    }

    const timerMap = new Map(bundle.timers.map((t) => [t.round_id, computeLiveTimer(t)]));
    const submissions = bundle.raw_submissions.map((s) => ({
      ...s,
      score: s.marks_released ? Number(s.score) : null,
    }));
    const progressMap = new Map(bundle.progress_rows.map((p) => [p.stage_id, p]));

    const escapeStages = bundle.stages.map((st, idx) => {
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
        revealed_clue: prog?.status === "completed" ? st.explanation ?? null : null,
        progress_status: effectiveStatus,
        attempts: prog?.attempts ?? 0,
        hint_used: prog?.hint_used ?? false,
        points_earned: prog?.points_earned ?? 0,
        unlocked_at: prog?.unlocked_at ?? null,
        completed_at: prog?.completed_at ?? null,
      };
    });

    const activeRound = bundle.rounds.find((r) => r.is_active) ?? null;
    const requiresNewRoundKey = Boolean(
      !team.room_active &&
        team.event_key_id &&
        activeRound &&
        team.authorized_round !== activeRound.round_number
    );

    return NextResponse.json({
      team: { ...team, participants: bundle.participants },
      authorized_round: team.authorized_round,
      requires_new_round_key: requiresNewRoundKey,
      active_round_number: activeRound?.round_number ?? null,
      active_round_title: activeRound?.title ?? null,
      current_key_status: bundle.active_key_info
        ? {
            round_number: bundle.active_key_info.round_number,
            key_masked: `${bundle.active_key_info.key_code.slice(0, 8)}****`,
            is_active: bundle.active_key_info.is_active,
            expires_at: bundle.active_key_info.expires_at,
            usage_count: bundle.active_key_info.usage_count,
            last_used_at: bundle.active_key_info.last_used_at,
          }
        : null,
      team_round_access: bundle.round_access,
      settings: bundle.settings,
      rounds: bundle.rounds.map((r) => {
        const t = timerMap.get(r.id);
        return {
          ...r,
          instructions: bundle.instructions.filter((i) => i.round_id === r.id),
          reference_assets: bundle.active_assets.filter((a) => a.round_id === r.id),
          timer: t
            ? {
                id: t.id,
                round_id: t.round_id,
                round_number: t.round_number,
                status: t.status,
                ends_at: t.ends_at,
                buzzer_triggered_at: t.buzzer_triggered_at,
                buzzer_count: t.buzzer_count,
                auto_buzzer: t.auto_buzzer,
                buzzer_message: t.buzzer_message,
                server_now: t.server_now,
                updated_at: t.updated_at,
              }
            : null,
        };
      }),
      submissions,
      escape_stages: escapeStages,
      released_scores: bundle.released_scores,
      leaderboard: bundle.leaderboard,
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
