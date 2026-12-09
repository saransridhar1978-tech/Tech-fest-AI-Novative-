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
  room_id: string | null;
  room_number: string | null;
  room_name: string | null;
  is_active: boolean;
  registration_status: string;
  current_round_number: number;
  authorized_round: number;
  event_key_id: string;
  escape_started_at: string | null;
  escape_completed_at: string | null;
}

export async function getAuthenticatedParticipant(): Promise<VerifiedParticipantTeam | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken<ParticipantSessionPayload>(token);
  if (!payload || payload.kind !== "participant" || !payload.sub) return null;

  const team = await dbQueryOne<{
    id: string;
    team_code: string;
    registration_number: string | null;
    team_name: string;
    leader_name: string;
    room_id: string | null;
    room_number: string | null;
    room_name: string | null;
    is_active: boolean;
    registration_status: string;
    current_round_number: number;
    escape_started_at: string | null;
    escape_completed_at: string | null;
  }>(
    `SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name, t.room_id,
            r.room_number, r.name AS room_name, t.is_active, t.registration_status,
            t.current_round_number, t.escape_started_at, t.escape_completed_at
     FROM teams t
     LEFT JOIN rooms r ON r.id = t.room_id
     WHERE t.id = $1`,
    [payload.sub]
  );

  if (!team || !team.is_active || team.registration_status === "suspended") {
    return null;
  }

  // Verify the authorized Event Key for this session is still active & unexpired
  const authorizedRound = Number(payload.authorized_round || team.current_round_number || 1);
  if (payload.event_key_id) {
    const keyRow = await dbQueryOne<{
      id: string;
      is_active: boolean;
      expires_at: string | null;
      round_number: number;
    }>(
      `SELECT id, is_active, expires_at, round_number
       FROM event_keys WHERE id = $1 AND team_id = $2`,
      [payload.event_key_id, team.id]
    );
    if (
      !keyRow ||
      !keyRow.is_active ||
      (keyRow.expires_at && new Date(keyRow.expires_at).getTime() <= Date.now())
    ) {
      return null;
    }
  }

  return {
    ...team,
    authorized_round: authorizedRound,
    event_key_id: payload.event_key_id || "",
  };
}
