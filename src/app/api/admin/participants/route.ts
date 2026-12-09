import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const teamId = String(body.team_id || "");
    const fullName = String(body.full_name || "").trim();
    const email = String(body.email || "").trim() || null;
    const phone = String(body.phone || "").trim() || null;
    const department = String(body.department || "").trim() || null;
    const isLeader = Boolean(body.is_leader);

    if (!teamId || !fullName) {
      return NextResponse.json(
        { error: "team_id and full_name are required." },
        { status: 400 }
      );
    }

    const team = await dbQueryOne<{ id: string; team_code: string; team_name: string }>(
      `SELECT id, team_code, team_name FROM teams WHERE id = $1`,
      [teamId]
    );
    if (!team) {
      return NextResponse.json({ error: "Team not found." }, { status: 404 });
    }

    const participant = await dbQueryOne(
      `INSERT INTO participants (team_id, full_name, email, phone, department, is_leader)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [team.id, fullName, email, phone, department, isLeader]
    );

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "PARTICIPANT_REGISTERED",
      status: "success",
      details: { participant_name: fullName, email, is_leader: isLeader },
    });

    publishRealtimeEvent("team_updated", { team_id: team.id });
    return NextResponse.json({ participant }, { status: 201 });
  } catch (error) {
    console.error("Add participant error:", error);
    return NextResponse.json({ error: "Failed to add participant." }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) {
      return NextResponse.json({ error: "Participant id required." }, { status: 400 });
    }

    const updated = await dbQueryOne<{
      id: string;
      team_id: string;
      full_name: string;
    }>(
      `UPDATE participants
       SET full_name = COALESCE($2, full_name),
           email = CASE WHEN $3::boolean THEN $4 ELSE email END,
           phone = CASE WHEN $5::boolean THEN $6 ELSE phone END,
           department = CASE WHEN $7::boolean THEN $8 ELSE department END
       WHERE id = $1
       RETURNING id, team_id, full_name`,
      [
        id,
        body.full_name ? String(body.full_name).trim() : null,
        "email" in body,
        body.email ? String(body.email).trim() : null,
        "phone" in body,
        body.phone ? String(body.phone).trim() : null,
        "department" in body,
        body.department ? String(body.department).trim() : null,
      ]
    );

    if (!updated) {
      return NextResponse.json({ error: "Participant not found." }, { status: 404 });
    }

    const team = await dbQueryOne<{ team_code: string; team_name: string }>(
      `SELECT team_code, team_name FROM teams WHERE id = $1`,
      [updated.team_id]
    );

    await logActivity({
      team_id: updated.team_id,
      team_code: team?.team_code ?? null,
      team_name: team?.team_name ?? null,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "PARTICIPANT_UPDATED",
      status: "success",
      details: { participant_id: updated.id, full_name: updated.full_name },
    });

    publishRealtimeEvent("team_updated", { team_id: updated.team_id });
    return NextResponse.json({ participant: updated });
  } catch (error) {
    console.error("Update participant error:", error);
    return NextResponse.json({ error: "Failed to update participant." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Participant id required." }, { status: 400 });
  }

  const existing = await dbQueryOne<{
    team_id: string;
    full_name: string;
    is_leader: boolean;
  }>(`SELECT team_id, full_name, is_leader FROM participants WHERE id = $1`, [id]);

  if (!existing) {
    return NextResponse.json({ error: "Participant not found." }, { status: 404 });
  }
  if (existing.is_leader) {
    return NextResponse.json(
      { error: "Cannot delete the Team Leader directly; edit the Team Leader in Team Management instead." },
      { status: 400 }
    );
  }

  await dbExecute(`DELETE FROM participants WHERE id = $1`, [id]);
  const team = await dbQueryOne<{ team_code: string; team_name: string }>(
    `SELECT team_code, team_name FROM teams WHERE id = $1`,
    [existing.team_id]
  );

  await logActivity({
    team_id: existing.team_id,
    team_code: team?.team_code ?? null,
    team_name: team?.team_name ?? null,
    actor_type: "admin",
    actor_identity: admin.email,
    activity_type: "PARTICIPANT_REMOVED",
    status: "info",
    details: { participant_name: existing.full_name },
  });

  publishRealtimeEvent("team_updated", { team_id: existing.team_id });
  return NextResponse.json({ ok: true });
}
