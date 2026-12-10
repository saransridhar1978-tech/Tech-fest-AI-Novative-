import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, hashPassword } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime";
import { logActivity } from "@/lib/activity";

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();

    // Admin account edit (toggle active, role, password reset) if body.admin_id is specified
    if (body.admin_id) {
      const targetId = String(body.admin_id);
      if (targetId === admin.id && body.is_active === false) {
        return NextResponse.json(
          { error: "You cannot deactivate your own active administrator account." },
          { status: 400 }
        );
      }

      const nextHash =
        typeof body.password === "string" && body.password.length >= 8
          ? await hashPassword(body.password)
          : null;

      const requestedRole =
        body.role && ["super_admin", "admin", "evaluator"].includes(String(body.role))
          ? String(body.role)
          : null;
      const safeRole =
        requestedRole === "super_admin" && admin.role !== "super_admin"
          ? "admin"
          : requestedRole;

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
          safeRole,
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

    // Event & Participant Portal Settings update
    const hasPortalConfig =
      Boolean(body.portal_config && typeof body.portal_config === "object");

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
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json(
      { error: "Only authenticated administrators can create additional admin accounts." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const confirmPassword =
      body.confirm_password !== undefined ? String(body.confirm_password || "") : password;
    const requestedRole = ["super_admin", "admin", "evaluator"].includes(body.role)
      ? String(body.role)
      : "admin";
    const role =
      requestedRole === "super_admin" && admin.role !== "super_admin"
        ? "admin"
        : requestedRole;
    const assignedRoomId = body.assigned_room_id ? String(body.assigned_room_id) : null;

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

    const existingAdmin = await dbQueryOne<{ id: string }>(
      `SELECT id FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
      [email]
    );
    if (existingAdmin) {
      return NextResponse.json(
        { error: "An administrator account with this email already exists." },
        { status: 409 }
      );
    }

    const participantCollision = await dbQueryOne<{ id: string }>(
      `SELECT id FROM teams WHERE LOWER(TRIM(leader_email)) = $1`,
      [email]
    );
    if (participantCollision) {
      return NextResponse.json(
        {
          error:
            "This email is registered to a participant team. Administrator accounts must use a separate email.",
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const created = await dbQueryOne(
      `INSERT INTO admin_users (email, name, password_hash, role, assigned_room_id, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id, email, name, role, assigned_room_id, is_active, created_at`,
      [email, name, passwordHash, role, assignedRoomId]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ADMIN_ACCOUNT_CREATED",
      status: "success",
      details: { created_email: email, role },
    });

    return NextResponse.json({ admin_user: created }, { status: 201 });
  } catch (error) {
    console.error("Create admin user error:", error);
    return NextResponse.json(
      { error: "Failed to create administrator account." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const adminId = req.nextUrl.searchParams.get("adminId");
  if (!adminId) {
    return NextResponse.json({ error: "adminId is required" }, { status: 400 });
  }
  if (adminId === admin.id) {
    return NextResponse.json(
      { error: "You cannot delete your own active administrator account." },
      { status: 400 }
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
