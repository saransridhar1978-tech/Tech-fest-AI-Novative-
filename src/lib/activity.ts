import crypto from "crypto";
import { dbExecute, dbQueryOne } from "./db";
import { publishRealtimeEvent } from "./realtime";

export interface ActivityLogInput {
  team_id?: string | null;
  team_code?: string | null;
  team_name?: string | null;
  actor_type: "admin" | "participant" | "system";
  actor_identity: string;
  activity_type: string;
  round_number?: number | null;
  status?: "success" | "failed" | "pending" | "approved" | "rejected" | "info";
  details?: Record<string, unknown>;
}

const KEY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates an unpredictable, team+round prefixed cryptographic Event Key:
 * e.g. KEY-R1-8K4M9QXP
 */
export async function generateUniqueEventKey(roundNumber: number): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const bytes = crypto.randomBytes(8);
    let suffix = "";
    for (let i = 0; i < 8; i++) {
      suffix += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
    }
    const code = `KEY-R${roundNumber}-${suffix}`;
    const existing = await dbQueryOne<{ id: string }>(
      `SELECT id FROM event_keys WHERE UPPER(TRIM(key_code)) = UPPER($1)`,
      [code]
    );
    if (!existing) return code;
  }
  return `KEY-R${roundNumber}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

/**
 * Persists an append-only audit log entry into PostgreSQL.
 * Never throws so audit failures cannot break primary workflows.
 */
export async function logActivity(entry: ActivityLogInput): Promise<void> {
  try {
    await dbExecute(
      `INSERT INTO activity_logs (
        team_id, team_code, team_name, actor_type, actor_identity,
        activity_type, round_number, status, details
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        entry.team_id ?? null,
        entry.team_code ?? null,
        entry.team_name ?? null,
        entry.actor_type,
        entry.actor_identity.slice(0, 250),
        entry.activity_type,
        entry.round_number ?? null,
        entry.status ?? "success",
        JSON.stringify(entry.details ?? {}),
      ]
    );
    publishRealtimeEvent("event_settings_updated", { activity: entry.activity_type });
  } catch (err) {
    console.error("Failed to persist activity log:", err);
  }
}

export function maskEventKey(keyCode: string): string {
  const clean = keyCode.trim();
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 8)}****${clean.slice(-2)}`;
}
