import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await dbQueryOne(`SELECT id FROM teams WHERE id = $1`, [id]);
    if (!existing) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    await dbExecute(
      `UPDATE teams
       SET team_name = COALESCE($2, team_name),
           leader_name = COALESCE($3, leader_name),
           leader_email = COALESCE($4, leader_email),
           leader_phone = COALESCE($5, leader_phone),
           room_id = CASE WHEN $6::boolean THEN $7::uuid ELSE room_id END,
           is_active = COALESCE($8, is_active),
           current_round_number = COALESCE($9, current_round_number),
           team_code = COALESCE($10, team_code),
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        body.team_name ?? null,
        body.leader_name ?? null,
        body.leader_email ?? null,
        body.leader_phone ?? null,
        "room_id" in body,
        body.room_id || null,
        typeof body.is_active === "boolean" ? body.is_active : null,
        typeof body.current_round_number === "number"
          ? body.current_round_number
          : null,
        body.team_code ? String(body.team_code).trim().toUpperCase() : null,
      ]
    );

    if (Array.isArray(body.members)) {
      const leaderName = String(body.leader_name || "").trim();
      await dbExecute(`DELETE FROM participants WHERE team_id = $1`, [id]);
      if (leaderName) {
        await dbExecute(
          `INSERT INTO participants (team_id, full_name, email, phone, is_leader)
           VALUES ($1, $2, $3, $4, TRUE)`,
          [id, leaderName, body.leader_email ?? null, body.leader_phone ?? null]
        );
      }
      for (const m of body.members) {
        const name = String(m).trim();
        if (!name || name.toLowerCase() === leaderName.toLowerCase()) continue;
        await dbExecute(
          `INSERT INTO participants (team_id, full_name, is_leader) VALUES ($1, $2, FALSE)`,
          [id, name]
        );
      }
    }

    publishRealtimeEvent("team_updated", { team_id: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update team error:", error);
    return NextResponse.json(
      { error: "Failed to update team." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  await dbExecute(`DELETE FROM teams WHERE id = $1`, [id]);
  await recalculateLeaderboard();
  publishRealtimeEvent("team_updated", { team_id: id });
  return NextResponse.json({ ok: true });
}
