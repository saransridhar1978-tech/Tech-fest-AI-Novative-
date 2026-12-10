import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, hashPassword } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { deleteStoredFile } from "@/lib/storage";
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

    const existing = await dbQueryOne<{
      id: string;
      team_code: string;
      team_name: string;
      room_id: string | null;
    }>(`SELECT id, team_code, team_name, room_id FROM teams WHERE id = $1`, [id]);
    if (!existing) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    let nextRoomNumber: string | null = null;
    if ("room_id" in body && body.room_id && body.room_id !== existing.room_id) {
      const roomInfo = await dbQueryOne<{ room_number: string; capacity: number; current_count: number }>(
        `SELECT rm.room_number, rm.capacity, COUNT(t.id)::int AS current_count
         FROM rooms rm
         LEFT JOIN teams t ON t.room_id = rm.id AND t.id <> $2
         WHERE rm.id = $1
         GROUP BY rm.id`,
        [body.room_id, id]
      );
      if (!roomInfo) {
        return NextResponse.json({ error: "Selected room not found." }, { status: 404 });
      }
      if (!body.allow_over_capacity && roomInfo.current_count >= roomInfo.capacity) {
        return NextResponse.json(
          {
            error: `Room ${roomInfo.room_number} is at full capacity (${roomInfo.current_count}/${roomInfo.capacity}).`,
          },
          { status: 409 }
        );
      }
      nextRoomNumber = roomInfo.room_number;
    }

    const nextRegStatus =
      body.registration_status &&
      ["registered", "verified", "suspended", "checked_in"].includes(
        String(body.registration_status)
      )
        ? String(body.registration_status)
        : null;

    const nextPasswordHash =
      typeof body.password === "string" && body.password.length >= 8
        ? await hashPassword(body.password)
        : null;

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
           registration_number = COALESCE($11, registration_number),
           registration_status = COALESCE($12, registration_status),
           password_hash = COALESCE($13, password_hash),
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        body.team_name ?? null,
        body.leader_name ?? null,
        body.leader_email ? String(body.leader_email).trim().toLowerCase() : null,
        body.leader_phone ?? null,
        "room_id" in body,
        body.room_id || null,
        typeof body.is_active === "boolean" ? body.is_active : null,
        typeof body.current_round_number === "number"
          ? body.current_round_number
          : null,
        body.team_code ? String(body.team_code).trim().toUpperCase() : null,
        body.registration_number
          ? String(body.registration_number).trim().toUpperCase()
          : null,
        nextRegStatus,
        nextPasswordHash,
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

    await logActivity({
      team_id: id,
      team_code: existing.team_code,
      team_name: body.team_name ?? existing.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: nextRoomNumber ? "ROOM_ALLOCATED" : "TEAM_UPDATED",
      status: "success",
      details: {
        room_number: nextRoomNumber ?? undefined,
        is_active: typeof body.is_active === "boolean" ? body.is_active : undefined,
        registration_status: nextRegStatus ?? undefined,
      },
    });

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
  const existing = await dbQueryOne<{ team_code: string; team_name: string }>(
    `SELECT team_code, team_name FROM teams WHERE id = $1`,
    [id]
  );

  // Clean up team submission files from private Supabase Storage before cascade delete
  const subFiles = await dbQuery<{ file_path: string }>(
    `SELECT file_path FROM submissions WHERE team_id = $1`,
    [id]
  );
  for (const sf of subFiles) {
    if (sf.file_path) {
      await deleteStoredFile(sf.file_path).catch(() => {});
    }
  }

  await dbExecute(`DELETE FROM teams WHERE id = $1`, [id]);
  await recalculateLeaderboard();

  if (existing) {
    await logActivity({
      team_code: existing.team_code,
      team_name: existing.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "TEAM_DELETED",
      status: "info",
    });
  }

  publishRealtimeEvent("team_updated", { team_id: id });
  return NextResponse.json({ ok: true });
}
