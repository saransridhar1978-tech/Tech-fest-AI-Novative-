import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne } from "@/lib/db";
import {
  getAuthenticatedAdmin,
  hasValidOwnerReauthCookie,
  isAuthorizedSuperAdminEmail,
  OWNER_REAUTH_COOKIE_NAME,
  signOwnerReauthToken,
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

export async function GET() {
  const owner = await getAuthenticatedAdmin(["super_admin"]);
  if (!owner || !isAuthorizedSuperAdminEmail(owner.email)) {
    return NextResponse.json({ reauthenticated: false }, { status: 403 });
  }
  const reauthenticated = await hasValidOwnerReauthCookie(owner.id);
  return NextResponse.json({ reauthenticated });
}

export async function POST(req: NextRequest) {
  const owner = await getAuthenticatedAdmin(["super_admin"]);
  if (!owner || !isAuthorizedSuperAdminEmail(owner.email)) {
    return NextResponse.json(
      { error: "Forbidden: Only the verified Super Admin (Owner) can reauthenticate." },
      { status: 403 }
    );
  }

  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`owner-reauth:${ip}:${owner.id}`, 12, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many verification attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const lockKey = `owner-reauth-fail:${ip}:${owner.id}`;
    const lockState = checkLoginFailureLock(lockKey);
    if (lockState.locked) {
      return NextResponse.json(
        {
          error: `Owner verification temporarily locked. Retry in ${Math.ceil(
            lockState.retryAfterSec / 60
          )}m.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const password = String(body.password || "");
    if (!password) {
      return NextResponse.json(
        { error: "Super Admin password is required for reauthentication." },
        { status: 400 }
      );
    }

    const rec = await dbQueryOne<{ id: string; password_hash: string; is_active: boolean }>(
      `SELECT id, password_hash, is_active FROM admin_users WHERE id = $1 AND role = 'super_admin'`,
      [owner.id]
    );

    if (!rec || !rec.is_active) {
      return NextResponse.json({ error: "Owner account unavailable." }, { status: 403 });
    }

    const valid = await verifyPassword(password, rec.password_hash);
    if (!valid) {
      recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "admin",
        actor_identity: owner.email,
        activity_type: "OWNER_REAUTH_FAILED",
        status: "failed",
        details: { ip },
      });
      return NextResponse.json(
        { error: "Incorrect Super Admin password." },
        { status: 401 }
      );
    }

    clearLoginFailures(lockKey);
    const token = await signOwnerReauthToken(owner.id, owner.email);

    await logActivity({
      actor_type: "admin",
      actor_identity: owner.email,
      activity_type: "OWNER_REAUTH_SUCCESS",
      status: "success",
      details: { ip },
    });

    const res = NextResponse.json({
      ok: true,
      reauthenticated: true,
      expires_in_seconds: 600,
    });
    res.cookies.set(OWNER_REAUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return res;
  } catch (error) {
    console.error("Owner reauth error:", error);
    return NextResponse.json(
      { error: "Owner reauthentication error." },
      { status: 500 }
    );
  }
}
