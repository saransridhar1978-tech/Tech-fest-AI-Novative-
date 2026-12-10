import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rooms = await dbQuery(
    `SELECT rm.*,
            COUNT(t.id)::int AS team_count,
            COUNT(t.id) FILTER (WHERE t.is_active = TRUE)::int AS active_team_count
     FROM rooms rm
     LEFT JOIN teams t ON t.room_id = rm.id
     GROUP BY rm.id
     ORDER BY rm.assigned_round_number ASC, rm.room_number ASC`
  );
  return NextResponse.json({ rooms });
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const roomNumber = String(body.room_number || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const building = String(body.building || "AI Innovation Block").trim();
    const capacity = Math.max(1, Number(body.capacity || 30));
    const assignedRound = Math.min(4, Math.max(1, Number(body.assigned_round_number || 1)));
    const isActive = body.is_active !== false;

    if (!roomNumber || !name) {
      return NextResponse.json(
        { error: "Room ID and room name are required." },
        { status: 400 }
      );
    }

    const room = await dbQueryOne<{ id: string; room_number: string }>(
      `INSERT INTO rooms (room_number, name, building, capacity, assigned_round_number, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [roomNumber, name, building, capacity, assignedRound, isActive]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ROOM_CREATED",
      round_number: assignedRound,
      status: "success",
      details: { room_number: roomNumber, capacity, is_active: isActive },
    });

    publishRealtimeEvent("team_updated", {});
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    console.error("Create room error:", error);
    return NextResponse.json(
      { error: "Failed to create Room ID (Room ID may already exist)." },
      { status: 400 }
    );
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
      return NextResponse.json({ error: "Room id is required." }, { status: 400 });
    }

    const existing = await dbQueryOne<{ id: string; room_number: string }>(
      `SELECT id, room_number FROM rooms WHERE id = $1`,
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    const nextRoomNumber = body.room_number
      ? String(body.room_number).trim().toUpperCase()
      : null;
    const nextRound =
      typeof body.assigned_round_number === "number"
        ? Math.min(4, Math.max(1, body.assigned_round_number))
        : null;

    const updated = await dbQueryOne<{
      id: string;
      room_number: string;
      assigned_round_number: number;
      is_active: boolean;
    }>(
      `UPDATE rooms
       SET room_number = COALESCE($2, room_number),
           name = COALESCE($3, name),
           building = COALESCE($4, building),
           capacity = COALESCE($5, capacity),
           assigned_round_number = COALESCE($6, assigned_round_number),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        nextRoomNumber,
        body.name ? String(body.name).trim() : null,
        body.building ? String(body.building).trim() : null,
        typeof body.capacity === "number" ? Math.max(1, body.capacity) : null,
        nextRound,
        typeof body.is_active === "boolean" ? body.is_active : null,
      ]
    );

    if (nextRoomNumber && nextRoomNumber !== existing.room_number) {
      await dbExecute(
        `UPDATE room_access_records SET room_number = $2 WHERE room_id = $1`,
        [id, nextRoomNumber]
      );
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ROOM_UPDATED",
      round_number: updated?.assigned_round_number ?? null,
      status: "success",
      details: {
        room_number: updated?.room_number,
        is_active: updated?.is_active,
        assigned_round_number: updated?.assigned_round_number,
      },
    });

    publishRealtimeEvent("team_updated", {});
    return NextResponse.json({ room: updated });
  } catch (error) {
    console.error("Update room error:", error);
    return NextResponse.json(
      { error: "Failed to update Room ID (Room ID may conflict with an existing one)." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Room id required" }, { status: 400 });
  }
  await dbExecute(`DELETE FROM rooms WHERE id = $1`, [id]);
  publishRealtimeEvent("team_updated", {});
  return NextResponse.json({ ok: true });
}
