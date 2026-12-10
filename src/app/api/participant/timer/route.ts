import { NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQuery } from "@/lib/db";
import { computeLiveTimer } from "@/lib/realtime";

export const dynamic = "force-dynamic";

type RawTimerRow = {
  id: string;
  round_id: string;
  round_number: number;
  is_active: boolean;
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
};

declare global {
  var __aiArenaTimerSnap:
    | { rows: RawTimerRow[]; expiresAt: number }
    | undefined;
}

export async function GET() {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = Date.now();
    let rows: RawTimerRow[];

    if (
      globalThis.__aiArenaTimerSnap &&
      globalThis.__aiArenaTimerSnap.expiresAt > now
    ) {
      rows = globalThis.__aiArenaTimerSnap.rows;
    } else {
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

      rows = await dbQuery<RawTimerRow>(
        `SELECT t.*, r.round_number, r.is_active
         FROM timers t
         JOIN rounds r ON r.id = t.round_id
         ORDER BY r.round_number ASC`
      );
      globalThis.__aiArenaTimerSnap = { rows, expiresAt: now + 450 };
    }

    const activeRow = rows.find((r) => r.is_active) ?? rows[0] ?? null;
    const computed = rows.map((r) => computeLiveTimer(r));

    return NextResponse.json(
      {
        timers: computed,
        active_round_number: activeRow?.round_number ?? null,
        server_now: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Participant timer GET error:", error);
    return NextResponse.json(
      { error: "Failed to sync arena timers." },
      { status: 500 }
    );
  }
}
