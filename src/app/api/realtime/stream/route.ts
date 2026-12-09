import { dbQueryOne } from "@/lib/db";
import { subscribeRealtimeEvents } from "@/lib/realtime";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type DbFingerprint = {
  timers_ts: string | null;
  buzzer_sum: string | null;
  rounds_ts: string | null;
  submissions_ts: string | null;
  submissions_count: string | null;
  progress_ts: string | null;
  leaderboard_ts: string | null;
  teams_ts: string | null;
  teams_count: string | null;
  settings_ts: string | null;
};

declare global {
  var __aiArenaFingerprintCache:
    | { data: DbFingerprint | null; expiresAt: number }
    | undefined;
}

async function fetchDbFingerprint(): Promise<DbFingerprint | null> {
  const now = Date.now();
  if (
    globalThis.__aiArenaFingerprintCache &&
    globalThis.__aiArenaFingerprintCache.expiresAt > now
  ) {
    return globalThis.__aiArenaFingerprintCache.data;
  }
  try {
    const data = await dbQueryOne<DbFingerprint>(`
      SELECT
        (SELECT MAX(updated_at)::text FROM timers) AS timers_ts,
        (SELECT COALESCE(SUM(buzzer_count), 0)::text FROM timers) AS buzzer_sum,
        (SELECT MAX(updated_at)::text FROM rounds) AS rounds_ts,
        (SELECT MAX(COALESCE(evaluated_at, submitted_at))::text FROM submissions) AS submissions_ts,
        (SELECT COUNT(*)::text FROM submissions) AS submissions_count,
        (SELECT MAX(updated_at)::text FROM team_progress) AS progress_ts,
        (SELECT MAX(updated_at)::text FROM leaderboards) AS leaderboard_ts,
        (SELECT MAX(updated_at)::text FROM teams) AS teams_ts,
        (SELECT COUNT(*)::text FROM teams) AS teams_count,
        (SELECT updated_at::text FROM event_settings WHERE id = 1) AS settings_ts
    `);
    globalThis.__aiArenaFingerprintCache = { data, expiresAt: now + 1500 };
    return data;
  } catch {
    return null;
  }
}

export async function GET() {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let dbPoller: ReturnType<typeof setInterval> | null = null;
  let gracefulCloseTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const stopTimers = () => {
    if (heartbeat) clearInterval(heartbeat);
    if (dbPoller) clearInterval(dbPoller);
    if (gracefulCloseTimer) clearTimeout(gracefulCloseTimer);
    if (cleanup) cleanup();
    heartbeat = null;
    dbPoller = null;
    gracefulCloseTimer = null;
    cleanup = null;
  };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
          stopTimers();
        }
      };

      // Instruct EventSource clients to reconnect after 1s when stream rotates
      try {
        controller.enqueue(encoder.encode("retry: 1000\n\n"));
      } catch {
        closed = true;
        return;
      }

      send({
        type: "connected",
        payload: { server_now: new Date().toISOString() },
        timestamp: new Date().toISOString(),
      });

      cleanup = subscribeRealtimeEvents((event) => {
        send(event);
      });

      // Cross-isolate PostgreSQL change detection for Vercel Serverless
      let prev = await fetchDbFingerprint();
      dbPoller = setInterval(async () => {
        if (closed) return;
        const next = await fetchDbFingerprint();
        if (!next || !prev) {
          prev = next;
          return;
        }
        const nowIso = new Date().toISOString();
        if (next.buzzer_sum !== prev.buzzer_sum) {
          send({ type: "buzzer_triggered", timestamp: nowIso });
        }
        if (next.timers_ts !== prev.timers_ts) {
          send({ type: "timer_updated", timestamp: nowIso });
        }
        if (next.rounds_ts !== prev.rounds_ts) {
          send({ type: "round_updated", timestamp: nowIso });
        }
        if (
          next.submissions_ts !== prev.submissions_ts ||
          next.submissions_count !== prev.submissions_count
        ) {
          send({ type: "submission_updated", timestamp: nowIso });
        }
        if (next.progress_ts !== prev.progress_ts) {
          send({ type: "escape_progress_updated", timestamp: nowIso });
        }
        if (next.leaderboard_ts !== prev.leaderboard_ts) {
          send({ type: "leaderboard_updated", timestamp: nowIso });
        }
        if (
          next.teams_ts !== prev.teams_ts ||
          next.teams_count !== prev.teams_count
        ) {
          send({ type: "team_updated", timestamp: nowIso });
        }
        if (next.settings_ts !== prev.settings_ts) {
          send({ type: "event_settings_updated", timestamp: nowIso });
        }
        prev = next;
      }, 2000);

      heartbeat = setInterval(() => {
        send({
          type: "connected",
          payload: { heartbeat: true, server_now: new Date().toISOString() },
          timestamp: new Date().toISOString(),
        });
      }, 15000);

      // Rotate stream gracefully at 50s before Vercel's 60s serverless function timeout
      gracefulCloseTimer = setTimeout(() => {
        closed = true;
        stopTimers();
        try {
          controller.close();
        } catch {
          // already closed
        }
      }, 50000);
    },
    cancel() {
      closed = true;
      stopTimers();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
