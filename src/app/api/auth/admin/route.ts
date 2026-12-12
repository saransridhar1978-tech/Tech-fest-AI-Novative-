import { NextRequest, NextResponse } from "next/server";
import { dbExecute, dbQueryOne } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  OWNER_REAUTH_COOKIE_NAME,
  PARTICIPANT_COOKIE_NAME,
  hashPassword,
  signAdminToken,
  verifyPassword,
  getAuthenticatedAdmin,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import {
  checkLoginFailureLock,
  checkRateLimit,
  clearLoginFailures,
  getClientIp,
  recordLoginFailure,
} from "@/lib/rate-limit";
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

    const lockKey = `admin-fail:${ip}:${email || "blank"}`;
    const lockState = checkLoginFailureLock(lockKey);
    if (lockState.locked) {
      return NextResponse.json(
        {
          error: `Account login temporarily locked due to too many failed attempts. Retry in ${Math.ceil(
            lockState.retryAfterSec / 60
          )}m.`,
        },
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
      recordLoginFailure(lockKey);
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
      const failRes = recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "invalid_password", ip, locked: failRes.locked },
      });
      return NextResponse.json(
        { error: "Invalid administrator credentials." },
        { status: 401 }
      );
    }

    // Keep Super Admin login strictly separate from ordinary Admin login (after password check to prevent owner email enumeration)
    if (admin.role === "super_admin") {
      recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: email,
        activity_type: "ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "wrong_portal_for_super_admin", ip },
      });
      return NextResponse.json(
        {
          error:
            "Owner / Super Admin accounts must sign in through the separate Super Admin portal.",
          code: "USE_SUPER_ADMIN_PORTAL",
        },
        { status: 403 }
      );
    }

    clearLoginFailures(lockKey);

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

export async function PATCH(req: NextRequest) {
  const session = await getAuthenticatedAdmin();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const currentPassword = String(body.current_password || "");
    const newPassword = String(body.new_password || "");
    const confirmPassword = String(body.confirm_password || "");

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json(
        { error: "Current password, new password, and confirmation are required." },
        { status: 400 }
      );
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "New password and confirmation do not match." },
        { status: 400 }
      );
    }

    const record = await dbQueryOne<{ id: string; password_hash: string }>(
      `SELECT id, password_hash FROM admin_users WHERE id = $1`,
      [session.id]
    );
    if (!record) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    const ok = await verifyPassword(currentPassword, record.password_hash);
    if (!ok) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 401 }
      );
    }

    const nextHash = await hashPassword(newPassword);
    await dbExecute(
      `UPDATE admin_users SET password_hash = $1 WHERE id = $2`,
      [nextHash, session.id]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: session.email,
      activity_type: "ADMIN_PASSWORD_CHANGED",
      status: "success",
      details: { role: session.role },
    });

    return NextResponse.json({
      ok: true,
      message: "Password updated securely.",
    });
  } catch (error) {
    console.error("Admin self-password change error:", error);
    return NextResponse.json(
      { error: "Failed to update password." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  res.cookies.delete(OWNER_REAUTH_COOKIE_NAME);
  return res;
}
