import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { dbQueryOne } from "./db";
import type { AdminRole } from "./types";

export const ADMIN_COOKIE_NAME = "ai_arena_admin_session";
export const OWNER_REAUTH_COOKIE_NAME = "ai_arena_owner_reauth";
export const PARTICIPANT_COOKIE_NAME = "ai_arena_participant_session";
export const SUPER_ADMIN_OWNER_EMAIL = "saransridhar1978@gmail.com";

export function isAuthorizedSuperAdminEmail(email?: string | null): boolean {
  return String(email || "").trim().toLowerCase() === SUPER_ADMIN_OWNER_EMAIL;
}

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

export interface OwnerReauthPayload {
  sub: string;
  email: string;
  kind: "owner_reauth";
}

export async function signOwnerReauthToken(
  sub: string,
  email: string
): Promise<string> {
  return new SignJWT({ sub, email: email.trim().toLowerCase(), kind: "owner_reauth" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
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

  // Enforce exclusive owner check: only saransridhar1978@gmail.com can ever hold super_admin privileges
  const effectiveRole: AdminRole =
    admin.role === "super_admin" && isAuthorizedSuperAdminEmail(admin.email)
      ? "super_admin"
      : admin.role === "super_admin"
      ? "admin"
      : admin.role;

  if (allowedRoles && !allowedRoles.includes(effectiveRole)) return null;

  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: effectiveRole,
    assigned_room_id: admin.assigned_room_id,
  };
}

export async function hasValidOwnerReauthCookie(ownerId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const reauthToken = cookieStore.get(OWNER_REAUTH_COOKIE_NAME)?.value;
  if (!reauthToken) return false;
  const payload = await verifySessionToken<OwnerReauthPayload>(reauthToken);
  return Boolean(
    payload &&
      payload.kind === "owner_reauth" &&
      payload.sub === ownerId &&
      isAuthorizedSuperAdminEmail(payload.email)
  );
}

export async function verifyOwnerReauth(
  owner: VerifiedAdmin,
  providedPassword?: string | null
): Promise<{ ok: true } | { ok: false; reason: "not_owner" | "invalid_password" | "reauth_required" }> {
  if (owner.role !== "super_admin" || !isAuthorizedSuperAdminEmail(owner.email)) {
    return { ok: false, reason: "not_owner" };
  }

  if (await hasValidOwnerReauthCookie(owner.id)) {
    return { ok: true };
  }

  const pwd = String(providedPassword || "");
  if (!pwd) {
    return { ok: false, reason: "reauth_required" };
  }

  const rec = await dbQueryOne<{ password_hash: string }>(
    `SELECT password_hash FROM admin_users WHERE id = $1 AND role = 'super_admin'`,
    [owner.id]
  );
  if (!rec) return { ok: false, reason: "not_owner" };
  const matches = await verifyPassword(pwd, rec.password_hash);
  if (!matches) return { ok: false, reason: "invalid_password" };

  return { ok: true };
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
  void opts;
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
    is_active: boolean;
    registration_status: string;
    current_round_number: number;
    escape_started_at: string | null;
    escape_completed_at: string | null;
  }>(
    `SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name, t.leader_email, t.room_id,
            r.room_number, r.name AS room_name,
            t.is_active, t.registration_status,
            t.current_round_number, t.escape_started_at, t.escape_completed_at
     FROM teams t
     LEFT JOIN rooms r ON r.id = t.room_id
     WHERE t.id = $1`,
    [payload.sub]
  );

  if (!row || !row.is_active || row.registration_status === "suspended") {
    return null;
  }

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
    room_verified: true,
    room_active: true,
    is_active: row.is_active,
    registration_status: row.registration_status,
    current_round_number: row.current_round_number,
    authorized_round: Number(row.current_round_number || 1),
    event_key_id: "",
    escape_started_at: row.escape_started_at,
    escape_completed_at: row.escape_completed_at,
  };
}
