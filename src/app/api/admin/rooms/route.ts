import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime";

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
    const capacity = Number(body.capacity || 30);

    if (!roomNumber || !name) {
      return NextResponse.json(
        { error: "Room number and room name are required." },
        { status: 400 }
      );
    }

    const room = await dbQueryOne(
      `INSERT INTO rooms (room_number, name, building, capacity)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [roomNumber, name, building, capacity]
    );

    publishRealtimeEvent("team_updated", {});
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    console.error("Create room error:", error);
    return NextResponse.json(
      { error: "Failed to create room (room number may already exist)." },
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
