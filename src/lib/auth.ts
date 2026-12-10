import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { dbQueryOne } from "./db";
import type { AdminRole } from "./types";

export const ADMIN_COOKIE_NAME = "ai_arena_admin_session";
export const PARTICIPANT_COOKIE_NAME = "ai_arena_participant_session";

function getJwtSecret(): Uint8Array {
  const isStrictProduction =
    process.env.VERCEL === "1" ||
    process.env.REQUIRE_EXTERNAL_SERVICES === "true";
  const envSecret = process.env.JWT_SECRET?.trim();

  if (isStrictProduction) {
    if (
      !envSecret ||
      envSecret.length < 24 ||
      envSecret.includes("replace-with") ||
      envSecret.includes("local-dev")
    ) {
      throw new Error(
        "A strong JWT_SECRET (min 24 chars) is required in Vercel/production."
      );
    }
    return new TextEncoder().encode(envSecret);
  }

  const secret =
    envSecret || "ai-arena-dev-fallback-secret-please-set-JWT_SECRET-in-env";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export interface AdminSessionPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  kind: "admin";
}

export interface ParticipantSessionPayload {
  sub: string;
  team_code: string;
  team_name: string;
  leader_name: string;
  room_verified?: boolean;
  verified_room_id?: string | null;
  verified_room_number?: string | null;
  authorized_round: number;
  event_key_id: string;
  kind: "participant";
}

export async function signAdminToken(
  payload: Omit<AdminSessionPayload, "kind">
): Promise<string> {
  return new SignJWT({ ...payload, kind: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getJwtSecret());
}

export async function signParticipantToken(
  payload: Omit<ParticipantSessionPayload, "kind">
): Promise<string> {
  return new SignJWT({ ...payload, kind: "participant" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getJwtSecret());
}

export async function verifySessionToken<T>(token: string): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload as unknown as T;
  } catch {
    return null;
  }
}

export interface VerifiedAdmin {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  assigned_room_id: string | null;
}

export async function getAuthenticatedAdmin(
  allowedRoles?: AdminRole[]
): Promise<VerifiedAdmin | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken<AdminSessionPayload>(token);
  if (!payload || payload.kind !== "admin" || !payload.sub) return null;

  const admin = await dbQueryOne<{
    id: string;
    email: string;
    name: string;
    role: AdminRole;
    assigned_room_id: string | null;
    is_active: boolean;
  }>(
    `SELECT id, email, name, role, assigned_room_id, is_active
     FROM admin_users WHERE id = $1`,
    [payload.sub]
  );

  if (!admin || !admin.is_active) return null;
  if (allowedRoles && !allowedRoles.includes(admin.role)) return null;

  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
    assigned_room_id: admin.assigned_room_id,
  };
}

export interface VerifiedParticipantTeam {
  id: string;
  team_code: string;
  registration_number: string | null;
  team_name: string;
  leader_name: string;
  leader_email: string | null;
  room_id: string | null;
  room_number: string | null;
  room_name: string | null;
  room_verified: boolean;
  room_active: boolean;
  is_active: boolean;
  registration_status: string;
  current_round_number: number;
  authorized_round: number;
  event_key_id: string;
  escape_started_at: string | null;
  escape_completed_at: string | null;
}

export async function getAuthenticatedParticipant(opts?: {
  allowUnverifiedRoom?: boolean;
}): Promise<VerifiedParticipantTeam | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken<ParticipantSessionPayload>(token);
  if (!payload || payload.kind !== "participant" || !payload.sub) return null;

  const row = await dbQueryOne<{
    id: string;
    team_code: string;
    registration_number: string | null;
    team_name: string;
    leader_name: string;
    leader_email: string | null;
    room_id: string | null;
    room_number: string | null;
    room_name: string | null;
    room_is_active: boolean | null;
    room_round_number: number | null;
    is_active: boolean;
    registration_status: string;
    current_round_number: number;
    escape_started_at: string | null;
    escape_completed_at: string | null;
    ek_id: string | null;
    ek_active: boolean | null;
    ek_expires_at: string | null;
  }>(
    `SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name, t.leader_email, t.room_id,
            r.room_number, r.name AS room_name, r.is_active AS room_is_active,
            r.assigned_round_number AS room_round_number,
            t.is_active, t.registration_status,
            t.current_round_number, t.escape_started_at, t.escape_completed_at,
            ek.id AS ek_id, ek.is_active AS ek_active, ek.expires_at::text AS ek_expires_at
     FROM teams t
     LEFT JOIN rooms r ON r.id = t.room_id
     LEFT JOIN event_keys ek ON ek.id = $2 AND ek.team_id = t.id
     WHERE t.id = $1`,
    [payload.sub, payload.event_key_id || null]
  );

  if (!row || !row.is_active || row.registration_status === "suspended") {
    return null;
  }

  if (payload.event_key_id) {
    if (
      !row.ek_id ||
      !row.ek_active ||
      (row.ek_expires_at && new Date(row.ek_expires_at).getTime() <= Date.now())
    ) {
      return null;
    }
  }

  const hasValidRoom = Boolean(
    payload.room_verified &&
      row.room_id &&
      row.room_is_active &&
      (!payload.verified_room_id || payload.verified_room_id === row.room_id)
  );
  const hasLegacyKeySession = Boolean(payload.event_key_id && payload.authorized_round);
  const isVerifiedForPortal = hasValidRoom || hasLegacyKeySession;

  if (!opts?.allowUnverifiedRoom && !isVerifiedForPortal) {
    return null;
  }

  const effectiveRound = hasValidRoom
    ? Number(row.room_round_number || payload.authorized_round || row.current_round_number || 1)
    : Number(payload.authorized_round || 0);

  return {
    id: row.id,
    team_code: row.team_code,
    registration_number: row.registration_number,
    team_name: row.team_name,
    leader_name: row.leader_name,
    leader_email: row.leader_email,
    room_id: row.room_id,
    room_number: row.room_number,
    room_name: row.room_name,
    room_verified: isVerifiedForPortal,
    room_active: Boolean(row.room_is_active),
    is_active: row.is_active,
    registration_status: row.registration_status,
    current_round_number: row.current_round_number,
    authorized_round: effectiveRound,
    event_key_id: payload.event_key_id || "",
    escape_started_at: row.escape_started_at,
    escape_completed_at: row.escape_completed_at,
  };
}
