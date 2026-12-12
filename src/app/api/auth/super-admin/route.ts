import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  isAuthorizedSuperAdminEmail,
  PARTICIPANT_COOKIE_NAME,
  signAdminToken,
  verifyPassword,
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

    const rlIp = checkRateLimit(`super-admin-ip:${ip}`, 30, 60_000);
    const rlPair = checkRateLimit(`super-admin:${ip}:${email}`, 12, 60_000);
    if (!rlIp.allowed || !rlPair.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Retry in ${
            rlPair.retryAfterSec || rlIp.retryAfterSec
          }s.`,
        },
        { status: 429 }
      );
    }

    const lockKey = `super-admin-fail:${ip}:${email || "blank"}`;
    const lockState = checkLoginFailureLock(lockKey);
    if (lockState.locked) {
      return NextResponse.json(
        {
          error: `Super Admin login temporarily locked due to repeated failures. Retry in ${Math.ceil(
            lockState.retryAfterSec / 60
          )}m.`,
        },
        { status: 429 }
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "Owner email and password are required." },
        { status: 400 }
      );
    }

    if (!isAuthorizedSuperAdminEmail(email)) {
      recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: email,
        activity_type: "SUPER_ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "not_exclusive_owner_email", ip },
      });
      return NextResponse.json(
        { error: "Invalid Super Admin credentials." },
        { status: 401 }
      );
    }

    const owner = await dbQueryOne<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: AdminRole;
      assigned_room_id: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, name, password_hash, role, assigned_room_id, is_active
       FROM admin_users
       WHERE LOWER(TRIM(email)) = $1 AND role = 'super_admin'`,
      [email]
    );

    if (!owner || !owner.is_active) {
      recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: email,
        activity_type: "SUPER_ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "unauthorized_or_not_owner", ip },
      });
      return NextResponse.json(
        { error: "Invalid Super Admin credentials." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, owner.password_hash);
    if (!valid) {
      const failRes = recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: owner.email,
        activity_type: "SUPER_ADMIN_LOGIN_FAILED",
        status: "failed",
        details: { reason: "invalid_password", ip, locked: failRes.locked },
      });
      return NextResponse.json(
        { error: "Invalid Super Admin credentials." },
        { status: 401 }
      );
    }

    clearLoginFailures(lockKey);

    const token = await signAdminToken({
      sub: owner.id,
      email: owner.email,
      name: owner.name,
      role: "super_admin",
    });

    await logActivity({
      actor_type: "admin",
      actor_identity: owner.email,
      activity_type: "SUPER_ADMIN_LOGIN_SUCCESS",
      status: "success",
      details: { role: "super_admin", ip },
    });

    const res = NextResponse.json({
      ok: true,
      role: "super_admin",
      redirect: "/admin",
      admin: {
        id: owner.id,
        email: owner.email,
        name: owner.name,
        role: owner.role,
        assigned_room_id: owner.assigned_room_id,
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
    console.error("Super Admin login error:", error);
    return NextResponse.json(
      { error: "Authentication service error." },
      { status: 500 }
    );
  }
}
