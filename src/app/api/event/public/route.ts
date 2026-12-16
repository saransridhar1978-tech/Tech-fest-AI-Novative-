import { NextResponse } from "next/server";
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
  try {
    await syncExpiredTimers();

    const settings = await dbQueryOne(
      `SELECT id, event_name, tagline, intro_text, results_published,
              winners_announced, announcement_message, current_active_round,
              schedule, rules, contact_info, updated_at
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
      duration_seconds: number;
      max_score: number;
    }>(
      `SELECT id, round_number, slug, title, subtitle, theme, topic, description,
              is_enabled, is_active, submissions_open, duration_seconds, max_score
       FROM rounds
       WHERE round_number <= 4 AND is_enabled = TRUE
       ORDER BY round_number ASC`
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
      `SELECT t.*, r.round_number
       FROM timers t
       JOIN rounds r ON r.id = t.round_id`
    );

    const timerByRound = new Map(
      timers.map((t) => [t.round_id, computeLiveTimer(t)])
    );

    const stats = await dbQueryOne<{
      total_teams: string;
      active_teams: string;
      total_rooms: string;
      total_submissions: string;
    }>(
      `SELECT
        (SELECT COUNT(*)::text FROM teams) AS total_teams,
        (SELECT COUNT(*)::text FROM teams WHERE is_active = TRUE) AS active_teams,
        (SELECT COUNT(*)::text FROM rooms) AS total_rooms,
        (SELECT COUNT(*)::text FROM submissions) AS total_submissions`
    );

    let leaderboard: unknown[] = [];
    if (settings?.results_published) {
      leaderboard = await dbQuery(
        `SELECT l.id, l.team_id, t.team_code, t.team_name, t.leader_name,
                rm.room_number, l.round1_score, l.round2_score, l.round3_score,
                l.round4_score, l.total_score, l.escape_completed,
                l.escape_time_seconds, l.rank_position, l.is_winner, l.winner_title
         FROM leaderboards l
         JOIN teams t ON t.id = l.team_id
         LEFT JOIN rooms rm ON rm.id = t.room_id
         ORDER BY l.rank_position ASC NULLS LAST, l.total_score DESC`
      );
    }

    return NextResponse.json({
      settings,
      rounds: rounds.map((r) => ({
        ...r,
        timer: timerByRound.get(r.id) ?? null,
      })),
      stats: {
        total_teams: Number(stats?.total_teams ?? 0),
        active_teams: Number(stats?.active_teams ?? 0),
        total_rooms: Number(stats?.total_rooms ?? 0),
        total_submissions: Number(stats?.total_submissions ?? 0),
      },
      leaderboard,
      server_now: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Public event GET error:", error);
    return NextResponse.json(
      { error: "Failed to load event status." },
      { status: 500 }
    );
  }
}
