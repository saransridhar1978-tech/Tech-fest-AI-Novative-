import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const invites = await dbQuery(
    `SELECT id, invite_code, role, is_active, expires_at, used_by, used_at, created_at
     FROM admin_invites
     ORDER BY created_at DESC
     LIMIT 50`
  );
  return NextResponse.json({ invites });
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json(
      { error: "Only Super Admins can issue administrator invitation codes." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const role = ["super_admin", "admin", "evaluator"].includes(body.role)
      ? body.role
      : "admin";
    const manualCode = String(body.invite_code || "").trim().toUpperCase();
    const code =
      manualCode ||
      `AI-ADM-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const expiresAt = body.expires_hours
      ? new Date(Date.now() + Number(body.expires_hours) * 3600_000).toISOString()
      : null;

    const invite = await dbQueryOne<{ id: string; invite_code: string }>(
      `INSERT INTO admin_invites (invite_code, role, is_active, expires_at, created_by)
       VALUES ($1, $2, TRUE, $3, $4)
       RETURNING *`,
      [code, role, expiresAt, admin.id]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ADMIN_INVITE_CREATED",
      status: "success",
      details: { role, invite_prefix: code.slice(0, 10) + "***" },
    });

    return NextResponse.json({ invite }, { status: 201 });
  } catch (error) {
    console.error("Create admin invite error:", error);
    return NextResponse.json(
      { error: "Failed to create invitation code (code may already exist)." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Invite id required" }, { status: 400 });
  }
  await dbExecute(`DELETE FROM admin_invites WHERE id = $1`, [id]);
  return NextResponse.json({ ok: true });
}
