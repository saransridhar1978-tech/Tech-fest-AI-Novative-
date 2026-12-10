import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  PARTICIPANT_COOKIE_NAME,
  signAdminToken,
  verifyPassword,
  getAuthenticatedAdmin,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { AdminRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const rl = checkRateLimit(`admin-login:${ip}:${email}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const admin = await dbQueryOne<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: AdminRole;
      assigned_room_id: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, name, password_hash, role, assigned_room_id, is_active
       FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
      [email]
    );

    if (!admin || !admin.is_active) {
      await logActivity({
        actor_type: "admin",
        actor_identity: email,
        activity_type: "ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "unknown_or_inactive", ip },
      });
      return NextResponse.json(
        { error: "Invalid administrator credentials or inactive account." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, admin.password_hash);
    if (!valid) {
      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "invalid_password", ip },
      });
      return NextResponse.json(
        { error: "Invalid administrator credentials." },
        { status: 401 }
      );
    }

    const token = await signAdminToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    });

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ADMIN_LOGIN_SUCCESS",
      status: "success",
      details: { role: admin.role, ip },
    });

    const res = NextResponse.json({
      ok: true,
      role: "admin",
      redirect: "/admin",
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        assigned_room_id: admin.assigned_room_id,
      },
    });

    res.cookies.delete(PARTICIPANT_COOKIE_NAME);
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (error) {
    console.error("Admin login error:", error);
    return NextResponse.json(
      { error: "Authentication service error." },
      { status: 500 }
    );
  }
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ admin });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}
