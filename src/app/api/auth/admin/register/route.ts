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
    setup_required: count === 0,
    requires_invite_code: count > 0,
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
    const inviteCode = String(body.invite_code || "").trim().toUpperCase();

    if (!name || !email || !password || !confirmPassword) {
      return NextResponse.json(
        { error: "Full name, email, password, and confirm password are required." },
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
        { error: "Password and confirm password do not match." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);

    const outcome = await dbTransaction(async (tx) => {
      const countRes = await tx.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM admin_users`
      );
      const existingAdmins = countRes.rows[0]?.cnt ?? 0;

      const existingEmail = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
        [email]
      );
      if (existingEmail.rows[0]) {
        return { error: "An administrator account with this email is already registered.", status: 409 as const };
      }

      let assignedRole: AdminRole = "super_admin";
      let usedInviteId: string | null = null;

      if (existingAdmins > 0) {
        if (!inviteCode) {
          return {
            error:
              "Public administrator registration is restricted. Enter a valid Administrator Invitation Code issued by a Super Admin.",
            status: 403 as const,
          };
        }

        const envInvite = process.env.ADMIN_INVITE_CODE?.trim().toUpperCase();
        if (envInvite && inviteCode === envInvite) {
          assignedRole = "admin";
        } else {
          const invRes = await tx.query<{
            id: string;
            role: AdminRole;
            is_active: boolean;
            expires_at: string | null;
            used_by: string | null;
          }>(
            `SELECT id, role, is_active, expires_at::text AS expires_at, used_by
             FROM admin_invites
             WHERE UPPER(TRIM(invite_code)) = $1
             FOR UPDATE`,
            [inviteCode]
          );
          const inv = invRes.rows[0];
          if (
            !inv ||
            !inv.is_active ||
            inv.used_by ||
            (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now())
          ) {
            return {
              error: "Invalid, expired, or already used Administrator Invitation Code.",
              status: 403 as const,
            };
          }
          assignedRole = inv.role;
          usedInviteId = inv.id;
        }
      }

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
      const created = createdRes.rows[0];

      if (usedInviteId) {
        await tx.query(
          `UPDATE admin_invites
           SET used_by = $2, used_at = NOW(), is_active = FALSE
           WHERE id = $1`,
          [usedInviteId, created.id]
        );
      }

      return { created, status: 201 as const };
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
        message: "Administrator account created successfully! Please log in with your email and password.",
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
