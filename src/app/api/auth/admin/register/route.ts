import { NextRequest, NextResponse } from "next/server";
import { dbTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { AdminRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rl = checkRateLimit(`admin-reg:${ip}`, 25, 60_000);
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
            "Administrator Full Name, Email Address, Password, and Confirm Password are required.",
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
      const existingEmail = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
        [email]
      );
      if (existingEmail.rows[0]) {
        return {
          error:
            "This email address is already registered as an administrator. Please log in instead.",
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
            "This email address is already registered as a participant team. Use a separate email for administrator accounts.",
          status: 409 as const,
        };
      }

      const assignedRole: AdminRole = "admin";
      const createdRes = await tx.query<{
        id: string;
        email: string;
        name: string;
        role: AdminRole;
        is_active: boolean;
        created_at: string;
      }>(
        `INSERT INTO admin_users (email, name, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING id, email, name, role, is_active, created_at`,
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
        message: "Admin Registration Successful!",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin register error:", error);
    const code = (error as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json(
        {
          error:
            "This email address is already registered as an administrator. Please log in instead.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to register administrator account." },
      { status: 500 }
    );
  }
}
