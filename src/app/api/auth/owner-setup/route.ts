import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPrivateSetupGateConfigured(): {
  enabled: boolean;
  requiresToken: boolean;
} {
  const configuredToken = process.env.OWNER_SETUP_TOKEN?.trim() || "";
  if (configuredToken.length >= 16) {
    return { enabled: true, requiresToken: true };
  }
  const isLocalPrivateOptIn =
    process.env.VERCEL !== "1" &&
    process.env.ALLOW_LOCAL_OWNER_SETUP === "true";
  if (isLocalPrivateOptIn) {
    return { enabled: true, requiresToken: false };
  }
  return { enabled: false, requiresToken: true };
}

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const existing = await dbQueryOne<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM admin_users WHERE role = 'super_admin'`
    );
    const ownerExists = Number(existing?.cnt || 0) > 0;
    const gate = isPrivateSetupGateConfigured();

    return NextResponse.json({
      owner_exists: ownerExists,
      setup_available: !ownerExists && gate.enabled,
      requires_setup_token: !ownerExists && gate.enabled && gate.requiresToken,
      recovery_note:
        "Password recovery requests are logged safely for administrator review. Automated email reset is not enabled; keep owner credentials stored securely.",
    });
  } catch (error) {
    console.error("Owner setup status error:", error);
    return NextResponse.json(
      { error: "Unable to verify owner setup state." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`owner-setup:${ip}`, 10, 15 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many setup attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const gate = isPrivateSetupGateConfigured();
    if (!gate.enabled) {
      return NextResponse.json(
        {
          error:
            "Private one-time Owner setup is disabled in this environment.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const setupToken = String(body.setup_token || "").trim();
    if (gate.requiresToken) {
      const expected = process.env.OWNER_SETUP_TOKEN?.trim() || "";
      if (!setupToken || !timingSafeMatch(setupToken, expected)) {
        await logActivity({
          actor_type: "admin",
          actor_identity: ip,
          activity_type: "OWNER_SETUP_DENIED",
          status: "failed",
          details: { reason: "invalid_setup_token", ip },
        });
        return NextResponse.json(
          { error: "Invalid private setup token." },
          { status: 403 }
        );
      }
    }

    if (body.confirmed !== true) {
      return NextResponse.json(
        {
          error:
            "Please review and confirm your owner details before completing one-time registration.",
        },
        { status: 400 }
      );
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirm_password || "");

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: "Owner full name must be between 2 and 100 characters." },
        { status: 400 }
      );
    }
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid owner email address." },
        { status: 400 }
      );
    }
    if (
      password.length < 10 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      return NextResponse.json(
        {
          error:
            "Owner password must be at least 10 characters and include uppercase, lowercase, and a number.",
        },
        { status: 400 }
      );
    }
    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Password and Confirm Password do not match." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);

    const outcome = await dbTransaction(async (tx) => {
      // Lock table on Postgres when supported so two concurrent requests cannot create two owners
      try {
        await tx.query(`LOCK TABLE admin_users IN SHARE ROW EXCLUSIVE MODE`);
      } catch {
        // PGlite single-writer safe fallback
      }

      const ownerCheck = await tx.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM admin_users WHERE role = 'super_admin'`
      );
      if (Number(ownerCheck.rows[0]?.cnt || 0) > 0) {
        return { kind: "owner_exists" as const };
      }

      const dupEmail = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1 LIMIT 1`,
        [email]
      );
      if (dupEmail.rows.length > 0) {
        return { kind: "email_exists" as const };
      }

      const inserted = await tx.query<{ id: string; email: string; name: string }>(
        `INSERT INTO admin_users (email, name, password_hash, role, is_active)
         VALUES ($1, $2, $3, 'super_admin', TRUE)
         RETURNING id, email, name`,
        [email, name, passwordHash]
      );

      return { kind: "created" as const, owner: inserted.rows[0] };
    });

    if (outcome.kind === "owner_exists") {
      return NextResponse.json(
        {
          error:
            "An Owner / Super Admin account already exists. One-time setup is permanently disabled.",
        },
        { status: 409 }
      );
    }

    if (outcome.kind === "email_exists") {
      return NextResponse.json(
        {
          error:
            "That email is already assigned to an existing administrator account. Use a dedicated owner email.",
        },
        { status: 409 }
      );
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: outcome.owner.email,
      activity_type: "ONE_TIME_OWNER_SETUP_COMPLETED",
      status: "success",
      details: { owner_id: outcome.owner.id, ip },
    });

    return NextResponse.json(
      {
        ok: true,
        message:
          "One-time Owner / Super Admin registration completed. Setup is now permanently locked.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Owner setup error:", error);
    return NextResponse.json(
      { error: "Unable to complete one-time owner setup." },
      { status: 500 }
    );
  }
}
