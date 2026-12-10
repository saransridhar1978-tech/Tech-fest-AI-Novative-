import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { AdminRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const row = await dbQueryOne<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM admin_users`
  );
  const count = row?.cnt ?? 0;
  return NextResponse.json({
    registration_open: count === 0,
    admin_exists: count > 0,
    admin_count: count,
  });
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`admin-reg:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many registration attempts. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirm_password || "");

    if (!name || !email || !password || !confirmPassword) {
      return NextResponse.json(
        {
          error:
            "Administrator full name, email address, password, and confirm password are required.",
        },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid administrator email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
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
      // Serialize initial-admin registration so concurrent requests cannot race.
      await tx.query(`SELECT pg_advisory_xact_lock(918273)`);

      const countRes = await tx.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM admin_users`
      );
      const existingAdmins = countRes.rows[0]?.cnt ?? 0;

      if (existingAdmins > 0) {
        return {
          error:
            "Initial administrator is already registered. Public administrator registration is disabled. Additional administrators must be created inside the authenticated Admin Portal.",
          status: 403 as const,
        };
      }

      const existingEmail = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
        [email]
      );
      if (existingEmail.rows[0]) {
        return {
          error: "An administrator account with this email is already registered.",
          status: 409 as const,
        };
      }

      const participantCollision = await tx.query<{ id: string }>(
        `SELECT id FROM teams WHERE LOWER(TRIM(leader_email)) = $1`,
        [email]
      );
      if (participantCollision.rows[0]) {
        return {
          error:
            "This email is already used by a participant team. Administrator accounts must use a separate email.",
          status: 409 as const,
        };
      }

      const assignedRole: AdminRole = "super_admin";
      const createdRes = await tx.query<{
        id: string;
        email: string;
        name: string;
        role: AdminRole;
        created_at: string;
      }>(
        `INSERT INTO admin_users (email, name, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING id, email, name, role, created_at`,
        [email, name, passwordHash, assignedRole]
      );

      return { created: createdRes.rows[0], status: 201 as const };
    });

    if ("error" in outcome) {
      await logActivity({
        actor_type: "admin",
        actor_identity: email,
        activity_type: "ADMIN_REGISTER_FAILED",
        status: "failed",
        details: { reason: outcome.error, ip },
      });
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: outcome.created.email,
      activity_type: "ADMIN_REGISTERED",
      status: "success",
      details: { role: outcome.created.role, ip },
    });

    return NextResponse.json(
      {
        ok: true,
        admin: outcome.created,
        message:
          "Administrator registered successfully! You can now log in with your email and password.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin register error:", error);
    return NextResponse.json(
      { error: "Failed to register administrator." },
      { status: 500 }
    );
  }
}
