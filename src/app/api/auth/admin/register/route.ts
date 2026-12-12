import { NextRequest, NextResponse } from "next/server";
import { dbTransaction } from "@/lib/db";
import {
  getAuthenticatedAdmin,
  hashPassword,
  isAuthorizedSuperAdminEmail,
  verifyOwnerReauth,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_ADDITIONAL_ADMINS = 5;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const superAdmin = await getAuthenticatedAdmin(["super_admin"]);
    if (!superAdmin) {
      await logActivity({
        actor_type: "admin",
        actor_identity: ip,
        activity_type: "ADMIN_UNAUTHORIZED_REGISTER_ATTEMPT",
        status: "failed",
        details: { ip },
      });
      return NextResponse.json(
        {
          error:
            "Forbidden: Only the Super Admin (Owner) can register or authorize administrator accounts.",
        },
        { status: 403 }
      );
    }

    const rl = checkRateLimit(`admin-reg:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Retry in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const reauth = await verifyOwnerReauth(
      superAdmin,
      body.owner_password || req.headers.get("x-owner-reauth")
    );
    if (!reauth.ok) {
      return NextResponse.json(
        {
          error:
            reauth.reason === "invalid_password"
              ? "Incorrect Super Admin reauthentication password."
              : "Super Admin reauthentication is required to create administrator accounts.",
          code: "OWNER_REAUTH_REQUIRED",
        },
        { status: reauth.reason === "invalid_password" ? 401 : 428 }
      );
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirm_password || "");
    const requestedRole = String(body.role || "admin");

    if (requestedRole === "super_admin" || isAuthorizedSuperAdminEmail(email)) {
      return NextResponse.json(
        { error: "Only one Super Admin (Owner) account is permitted." },
        { status: 403 }
      );
    }
    const role: "admin" | "evaluator" =
      requestedRole === "evaluator" ? "evaluator" : "admin";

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
      // Serialize concurrent admin creation on the single owner row
      await tx.query(
        `SELECT id FROM admin_users WHERE role = 'super_admin' FOR UPDATE`
      );

      const countRes = await tx.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM admin_users WHERE role <> 'super_admin'`
      );
      const currentCount = Number(countRes.rows[0]?.cnt ?? 0);
      if (currentCount >= MAX_ADDITIONAL_ADMINS) {
        return {
          error: `Maximum limit of ${MAX_ADDITIONAL_ADMINS} additional administrators has been reached.`,
          status: 409 as const,
        };
      }

      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
        [email]
      );
      if (existing.rows.length > 0) {
        return {
          error: "An administrator account with this email is already registered.",
          status: 409 as const,
        };
      }

      const participantCollision = await tx.query<{ id: string }>(
        `SELECT id FROM teams WHERE LOWER(TRIM(leader_email)) = $1`,
        [email]
      );
      if (participantCollision.rows.length > 0) {
        return {
          error:
            "This email is already registered as a participant team account. Use a separate administrator email.",
          status: 409 as const,
        };
      }

      const inserted = await tx.query<{
        id: string;
        name: string;
        email: string;
        role: "admin" | "evaluator";
      }>(
        `INSERT INTO admin_users (email, name, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         RETURNING id, name, email, role`,
        [email, name, passwordHash, role]
      );

      return { admin: inserted.rows[0], status: 201 as const };
    });

    if ("error" in outcome) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status }
      );
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: superAdmin.email,
      activity_type: "ADMIN_ACCOUNT_CREATED",
      status: "success",
      details: { created_email: outcome.admin.email, role: outcome.admin.role, ip },
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Administrator account created successfully.",
        admin: outcome.admin,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin registration error:", error);
    return NextResponse.json(
      { error: "Unable to create administrator account right now." },
      { status: 500 }
    );
  }
}
