import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { computeLiveTimer, publishRealtimeEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const roundId = String(body.roundId || "");
    const action = String(body.action || "");

    const timer = await dbQueryOne<{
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
       JOIN rounds r ON r.id = t.round_id
       WHERE t.round_id = $1`,
      [roundId]
    );

    if (!timer) {
      return NextResponse.json({ error: "Timer not found for round" }, { status: 404 });
    }

    const live = computeLiveTimer(timer);
    const now = new Date();

    if (action === "set_duration") {
      const secs = Math.max(10, Number(body.durationSeconds || 1800));
      await dbExecute(
        `UPDATE timers
         SET duration_seconds = $2,
             remaining_seconds = $2,
             status = 'idle',
             started_at = NULL,
             paused_at = NULL,
             ends_at = NULL,
             updated_by = $3,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, secs, admin.id]
      );
      await dbExecute(
        `UPDATE rounds SET duration_seconds = $2, updated_at = NOW() WHERE id = $1`,
        [roundId, secs]
      );
    } else if (action === "start") {
      const dur = Number(body.durationSeconds || timer.duration_seconds || 1800);
      const endsAt = new Date(now.getTime() + dur * 1000).toISOString();
      await dbExecute(
        `UPDATE timers
         SET status = 'running',
             duration_seconds = $2,
             remaining_seconds = $2,
             started_at = NOW(),
             paused_at = NULL,
             ends_at = $3,
             updated_by = $4,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, dur, endsAt, admin.id]
      );
      await dbExecute(`UPDATE rounds SET is_active = FALSE WHERE id <> $1`, [roundId]);
      await dbExecute(
        `UPDATE rounds
         SET is_enabled = TRUE, is_active = TRUE, submissions_open = TRUE, updated_at = NOW()
         WHERE id = $1`,
        [roundId]
      );
      await dbExecute(
        `UPDATE event_settings SET current_active_round = $1, updated_at = NOW() WHERE id = 1`,
        [timer.round_number]
      );
    } else if (action === "pause") {
      if (live.status === "running") {
        await dbExecute(
          `UPDATE timers
           SET status = 'paused',
               remaining_seconds = $2,
               paused_at = NOW(),
               ends_at = NULL,
               updated_by = $3,
               updated_at = NOW()
           WHERE id = $1`,
          [timer.id, live.computed_remaining_seconds, admin.id]
        );
      }
    } else if (action === "resume") {
      const rem = Math.max(1, live.computed_remaining_seconds || timer.duration_seconds);
      const endsAt = new Date(now.getTime() + rem * 1000).toISOString();
      await dbExecute(
        `UPDATE timers
         SET status = 'running',
             remaining_seconds = $2,
             paused_at = NULL,
             ends_at = $3,
             updated_by = $4,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, rem, endsAt, admin.id]
      );
    } else if (action === "reset") {
      await dbExecute(
        `UPDATE timers
         SET status = 'idle',
             remaining_seconds = duration_seconds,
             started_at = NULL,
             paused_at = NULL,
             ends_at = NULL,
             updated_by = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, admin.id]
      );
    } else if (action === "end") {
      await dbExecute(
        `UPDATE timers
         SET status = 'ended',
             remaining_seconds = 0,
             ends_at = NOW(),
             buzzer_triggered_at = CASE WHEN auto_buzzer THEN NOW() ELSE buzzer_triggered_at END,
             buzzer_count = CASE WHEN auto_buzzer THEN buzzer_count + 1 ELSE buzzer_count END,
             updated_by = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, admin.id]
      );
      await dbExecute(
        `UPDATE rounds SET submissions_open = FALSE, updated_at = NOW() WHERE id = $1`,
        [roundId]
      );
    } else if (action === "trigger_buzzer") {
      const msg =
        String(body.buzzerMessage || "").trim() ||
        `ARENA BUZZER: Attention Round ${timer.round_number} teams!`;
      await dbExecute(
        `UPDATE timers
         SET buzzer_triggered_at = NOW(),
             buzzer_count = buzzer_count + 1,
             buzzer_message = $2,
             updated_by = $3,
             updated_at = NOW()
         WHERE id = $1`,
        [timer.id, msg, admin.id]
      );
      publishRealtimeEvent("buzzer_triggered", {
        round_id: roundId,
        round_number: timer.round_number,
        message: msg,
      });
    } else if (action === "toggle_auto_buzzer") {
      await dbExecute(
        `UPDATE timers SET auto_buzzer = $2, updated_by = $3, updated_at = NOW() WHERE id = $1`,
        [timer.id, Boolean(body.autoBuzzer), admin.id]
      );
    } else {
      return NextResponse.json({ error: "Invalid timer action" }, { status: 400 });
    }

    const updated = await dbQueryOne<typeof timer>(
      `SELECT t.*, r.round_number FROM timers t JOIN rounds r ON r.id = t.round_id WHERE t.id = $1`,
      [timer.id]
    );
    const liveUpdated = updated ? computeLiveTimer(updated) : null;

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: action === "trigger_buzzer" ? "BUZZER_TRIGGERED" : "TIMER_UPDATED",
      round_number: timer.round_number,
      status: "success",
      details: { action, status: liveUpdated?.status, message: body.buzzerMessage ?? undefined },
    });

    publishRealtimeEvent("timer_updated", {
      round_id: roundId,
      timer: liveUpdated,
    });
    publishRealtimeEvent("round_updated", { round_id: roundId });

    return NextResponse.json({ timer: liveUpdated });
  } catch (error) {
    console.error("Timer control error:", error);
    return NextResponse.json(
      { error: "Failed to execute timer action." },
      { status: 500 }
    );
  }
}
