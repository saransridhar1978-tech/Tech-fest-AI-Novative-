import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedAdmin,
  hashPassword,
  isAuthorizedSuperAdminEmail,
  verifyOwnerReauth,
} from "@/lib/auth";
import { dbExecute, dbQueryOne, dbTransaction } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime";
import { logActivity } from "@/lib/activity";

const MAX_ADDITIONAL_ADMINS = 5;

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();

    // Admin account edit (Super Admin / Owner ONLY + reauthentication)
    if (body.admin_id) {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            error:
              "Forbidden: Only the Super Admin (Owner) can modify administrator accounts.",
          },
          { status: 403 }
        );
      }

      const reauth = await verifyOwnerReauth(
        admin,
        body.owner_password || req.headers.get("x-owner-reauth")
      );
      if (!reauth.ok) {
        return NextResponse.json(
          {
            error:
              reauth.reason === "invalid_password"
                ? "Incorrect Super Admin reauthentication password."
                : "Super Admin reauthentication required to modify administrator accounts.",
            code: "OWNER_REAUTH_REQUIRED",
          },
          { status: reauth.reason === "invalid_password" ? 401 : 428 }
        );
      }

      const targetId = String(body.admin_id);
      const target = await dbQueryOne<{
        id: string;
        email: string;
        role: string;
      }>(`SELECT id, email, role FROM admin_users WHERE id = $1`, [targetId]);

      if (!target) {
        return NextResponse.json(
          { error: "Administrator account not found." },
          { status: 404 }
        );
      }

      if (target.role === "super_admin" || isAuthorizedSuperAdminEmail(target.email)) {
        if (body.is_active === false || (body.role && body.role !== "super_admin")) {
          return NextResponse.json(
            {
              error:
                "Owner Super Admin privileges cannot be downgraded or deactivated.",
            },
            { status: 403 }
          );
        }
        if (typeof body.password === "string" && body.password.length > 0) {
          return NextResponse.json(
            {
              error:
                "Super Admin password must be updated through the verified current-password security form.",
            },
            { status: 403 }
          );
        }
      }

      if (body.role === "super_admin" && target.role !== "super_admin") {
        return NextResponse.json(
          {
            error:
              "Forbidden: Cannot promote additional admins to Super Admin (Owner).",
          },
          { status: 403 }
        );
      }

      const nextHash =
        typeof body.password === "string" && body.password.length >= 8
          ? await hashPassword(body.password)
          : null;

      const requestedRole =
        target.role === "super_admin"
          ? null
          : body.role && ["admin", "evaluator"].includes(String(body.role))
          ? String(body.role)
          : null;

      await dbExecute(
        `UPDATE admin_users
         SET name = COALESCE($2, name),
             role = COALESCE($3, role),
             is_active = COALESCE($4, is_active),
             password_hash = COALESCE($5, password_hash),
             updated_at = NOW()
         WHERE id = $1`,
        [
          targetId,
          body.name ? String(body.name).trim() : null,
          requestedRole,
          typeof body.is_active === "boolean" ? body.is_active : null,
          nextHash,
        ]
      );

      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ADMIN_ACCOUNT_UPDATED",
        status: "success",
        details: { target_admin_id: targetId },
      });

      return NextResponse.json({ ok: true });
    }

    // Owner-only event configuration fields
    const touchesOwnerConfig =
      "event_name" in body ||
      "tagline" in body ||
      "intro_text" in body ||
      "schedule" in body ||
      "rules" in body ||
      "contact_info" in body;

    if (touchesOwnerConfig) {
      if (admin.role !== "super_admin") {
        return NextResponse.json(
          {
            error:
              "Forbidden: Only the Super Admin (Owner) can modify owner-level event configuration.",
          },
          { status: 403 }
        );
      }
      const reauth = await verifyOwnerReauth(
        admin,
        body.owner_password || req.headers.get("x-owner-reauth")
      );
      if (!reauth.ok) {
        return NextResponse.json(
          {
            error:
              reauth.reason === "invalid_password"
                ? "Incorrect Super Admin reauthentication password."
                : "Super Admin reauthentication required to update owner configuration.",
            code: "OWNER_REAUTH_REQUIRED",
          },
          { status: reauth.reason === "invalid_password" ? 401 : 428 }
        );
      }
    }

    // Event & Participant Portal Settings update
    const hasPortalConfig = Boolean(
      body.portal_config && typeof body.portal_config === "object"
    );

    await dbExecute(
      `UPDATE event_settings
       SET event_name = COALESCE($1, event_name),
           tagline = COALESCE($2, tagline),
           intro_text = COALESCE($3, intro_text),
           schedule = CASE WHEN $4::boolean THEN $5::jsonb ELSE schedule END,
           rules = CASE WHEN $6::boolean THEN $7::jsonb ELSE rules END,
           contact_info = CASE WHEN $8::boolean THEN $9::jsonb ELSE contact_info END,
           portal_config = CASE WHEN $10::boolean THEN $11::jsonb ELSE portal_config END,
           results_published = COALESCE($12, results_published),
           announcement_message = CASE WHEN $13::boolean THEN $14 ELSE announcement_message END,
           updated_at = NOW()
       WHERE id = 1`,
      [
        body.event_name ?? null,
        body.tagline ?? null,
        body.intro_text ?? null,
        Array.isArray(body.schedule),
        JSON.stringify(Array.isArray(body.schedule) ? body.schedule : []),
        Array.isArray(body.rules),
        JSON.stringify(Array.isArray(body.rules) ? body.rules : []),
        Boolean(body.contact_info && typeof body.contact_info === "object"),
        JSON.stringify(body.contact_info || {}),
        hasPortalConfig,
        JSON.stringify(hasPortalConfig ? body.portal_config : {}),
        typeof body.results_published === "boolean" ? body.results_published : null,
        "announcement_message" in body,
        body.announcement_message ?? null,
      ]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: hasPortalConfig
        ? "PARTICIPANT_PORTAL_CONFIG_UPDATED"
        : "EVENT_SETTINGS_UPDATED",
      status: "success",
    });

    publishRealtimeEvent("event_settings_updated", {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update settings error:", error);
    return NextResponse.json(
      { error: "Failed to update settings." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "Forbidden: Only the Super Admin (Owner) can add or authorize administrator accounts.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const reauth = await verifyOwnerReauth(
      admin,
      body.owner_password || req.headers.get("x-owner-reauth")
    );
    if (!reauth.ok) {
      return NextResponse.json(
        {
          error:
            reauth.reason === "invalid_password"
              ? "Incorrect Super Admin reauthentication password."
              : "Super Admin reauthentication required to create administrator accounts.",
          code: "OWNER_REAUTH_REQUIRED",
        },
        { status: reauth.reason === "invalid_password" ? 401 : 428 }
      );
    }

    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const confirmPassword =
      body.confirm_password !== undefined
        ? String(body.confirm_password || "")
        : password;
    const requestedRole = String(body.role || "admin");

    if (requestedRole === "super_admin" || isAuthorizedSuperAdminEmail(email)) {
      return NextResponse.json(
        { error: "Exactly one Super Admin (Owner) account is permitted." },
        { status: 403 }
      );
    }

    const role: "admin" | "evaluator" =
      requestedRole === "evaluator" ? "evaluator" : "admin";
    const assignedRoomId = body.assigned_room_id
      ? String(body.assigned_room_id)
      : null;

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Valid administrator full name and email address are required." },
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

      const existingAdmin = await tx.query<{ id: string }>(
        `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
        [email]
      );
      if (existingAdmin.rows.length > 0) {
        return {
          error: "An administrator account with this email already exists.",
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
            "This email is registered to a participant team. Administrator accounts must use a separate email.",
          status: 409 as const,
        };
      }

      const inserted = await tx.query(
        `INSERT INTO admin_users (email, name, password_hash, role, assigned_room_id, is_active)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         RETURNING id, email, name, role, assigned_room_id, is_active, created_at`,
        [email, name, passwordHash, role, assignedRoomId]
      );

      return { admin_user: inserted.rows[0], status: 201 as const };
    });

    if ("error" in outcome) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status }
      );
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ADMIN_ACCOUNT_CREATED",
      status: "success",
      details: { created_email: email, role },
    });

    return NextResponse.json(
      { admin_user: outcome.admin_user },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create admin user error:", error);
    return NextResponse.json(
      { error: "Failed to create administrator account." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "Forbidden: Only the Super Admin (Owner) can remove administrator accounts.",
      },
      { status: 403 }
    );
  }

  const reauth = await verifyOwnerReauth(admin, req.headers.get("x-owner-reauth"));
  if (!reauth.ok) {
    return NextResponse.json(
      {
        error:
          reauth.reason === "invalid_password"
            ? "Incorrect Super Admin reauthentication password."
            : "Super Admin reauthentication required to remove administrator accounts.",
        code: "OWNER_REAUTH_REQUIRED",
      },
      { status: reauth.reason === "invalid_password" ? 401 : 428 }
    );
  }

  const adminId = req.nextUrl.searchParams.get("adminId");
  if (!adminId) {
    return NextResponse.json({ error: "adminId is required" }, { status: 400 });
  }

  const target = await dbQueryOne<{ id: string; role: string }>(
    `SELECT id, role FROM admin_users WHERE id = $1`,
    [adminId]
  );
  if (!target) {
    return NextResponse.json(
      { error: "Administrator account not found." },
      { status: 404 }
    );
  }
  if (target.role === "super_admin" || target.id === admin.id) {
    return NextResponse.json(
      { error: "The Super Admin (Owner) account cannot be deleted." },
      { status: 403 }
    );
  }

  await dbExecute(`DELETE FROM admin_users WHERE id = $1`, [adminId]);
  await logActivity({
    actor_type: "admin",
    actor_identity: admin.email,
    activity_type: "ADMIN_ACCOUNT_DELETED",
    status: "info",
    details: { deleted_admin_id: adminId },
  });
  return NextResponse.json({ ok: true });
}
