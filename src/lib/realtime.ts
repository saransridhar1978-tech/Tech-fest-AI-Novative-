import { EventEmitter } from "events";
import type { RealtimeEvent, TimerState } from "./types";

declare global {
  var __aiArenaEventBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__aiArenaEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalThis.__aiArenaEventBus = emitter;
  }
  return globalThis.__aiArenaEventBus;
}

export function publishRealtimeEvent(
  type: RealtimeEvent["type"],
  payload?: Record<string, unknown>
): void {
  const event: RealtimeEvent = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };
  getBus().emit("ai-arena-event", event);
}

export function subscribeRealtimeEvents(
  listener: (event: RealtimeEvent) => void
): () => void {
  const bus = getBus();
  bus.on("ai-arena-event", listener);
  return () => {
    bus.off("ai-arena-event", listener);
  };
}

export function computeLiveTimer(row: {
  id: string;
  round_id: string;
  round_number?: number;
  status: "idle" | "running" | "paused" | "ended";
  duration_seconds: number;
  remaining_seconds: number;
  started_at: string | Date | null;
  paused_at: string | Date | null;
  ends_at: string | Date | null;
  buzzer_triggered_at: string | Date | null;
  buzzer_count: number;
  auto_buzzer: boolean;
  buzzer_message: string | null;
  updated_at: string | Date;
}): TimerState {
  const nowMs = Date.now();
  let computedRemaining = Number(row.remaining_seconds ?? 0);
  let effectiveStatus = row.status;

  if (row.status === "running" && row.ends_at) {
    const endsMs = new Date(row.ends_at).getTime();
    computedRemaining = Math.max(0, Math.ceil((endsMs - nowMs) / 1000));
    if (computedRemaining <= 0) {
      effectiveStatus = "ended";
      computedRemaining = 0;
    }
  } else if (row.status === "ended") {
    computedRemaining = 0;
  }

  return {
    id: row.id,
    round_id: row.round_id,
    round_number: row.round_number,
    status: effectiveStatus,
    duration_seconds: Number(row.duration_seconds),
    remaining_seconds: Number(row.remaining_seconds),
    computed_remaining_seconds: computedRemaining,
    started_at: row.started_at ? new Date(row.started_at).toISOString() : null,
    paused_at: row.paused_at ? new Date(row.paused_at).toISOString() : null,
    ends_at: row.ends_at ? new Date(row.ends_at).toISOString() : null,
    buzzer_triggered_at: row.buzzer_triggered_at
      ? new Date(row.buzzer_triggered_at).toISOString()
      : null,
    buzzer_count: Number(row.buzzer_count ?? 0),
    auto_buzzer: Boolean(row.auto_buzzer),
    buzzer_message: row.buzzer_message ?? null,
    server_now: new Date(nowMs).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}
