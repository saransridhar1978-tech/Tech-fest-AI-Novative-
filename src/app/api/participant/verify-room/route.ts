import { NextRequest, NextResponse } from "next/server";
import { dbExecute, dbQueryOne } from "@/lib/db";
import {
  getAuthenticatedParticipant,
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant({ allowUnverifiedRoom: true });
  if (!team) {
    return NextResponse.json({ error: "Unauthorized. Please log in first." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const roomInput = String(body.room_number || body.room_id || "")
      .trim()
      .toUpperCase();

    if (!roomInput) {
      return NextResponse.json(
        { error: "Please enter your assigned Room ID." },
        { status: 400 }
      );
    }

    // Consolidated query fetching Room + its assigned Round + current room occupancy
    const roomCtx = await dbQueryOne<{
      id: string;
      room_number: string;
      name: string;
      capacity: number;
      assigned_round_number: number;
      room_active: boolean;
      round_id: string | null;
      round_title: string | null;
      round_enabled: boolean | null;
      occupied_count: number;
    }>(
      `SELECT rm.id, rm.room_number, rm.name, rm.capacity,
              rm.assigned_round_number, rm.is_active AS room_active,
              rd.id AS round_id, rd.title AS round_title, rd.is_enabled AS round_enabled,
              (SELECT COUNT(*)::int FROM teams t WHERE t.room_id = rm.id AND t.id <> $2) AS occupied_count
       FROM rooms rm
       LEFT JOIN rounds rd ON rd.round_number = rm.assigned_round_number
       WHERE UPPER(TRIM(rm.room_number)) = $1
       LIMIT 1`,
      [roomInput, team.id]
    );

    if (!roomCtx) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ROOM_VERIFY_FAILED",
        status: "failed",
        details: { room_input: roomInput, reason: "invalid_room_id" },
      });
      return NextResponse.json(
        { error: "Invalid Room ID. Please check with your administrator." },
        { status: 404 }
      );
    }

    if (!roomCtx.room_active) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ROOM_VERIFY_FAILED",
        round_number: roomCtx.assigned_round_number,
        status: "failed",
        details: { room_number: roomCtx.room_number, reason: "room_inactive" },
      });
      return NextResponse.json(
        {
          error:
            "This room is not currently available (deactivated by an administrator).",
        },
        { status: 403 }
      );
    }

    if (!roomCtx.round_id || !roomCtx.round_enabled) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ROOM_VERIFY_FAILED",
        round_number: roomCtx.assigned_round_number,
        status: "failed",
        details: { room_number: roomCtx.room_number, reason: "round_closed" },
      });
      return NextResponse.json(
        {
          error: `Round ${roomCtx.assigned_round_number} assigned to room ${roomCtx.room_number} is currently closed.`,
        },
        { status: 403 }
      );
    }

    if (roomCtx.occupied_count >= roomCtx.capacity) {
      return NextResponse.json(
        {
          error: `Room ${roomCtx.room_number} has reached its capacity (${roomCtx.capacity} teams). Contact your administrator.`,
        },
        { status: 409 }
      );
    }

    // Single atomic CTE write: assign room, mark verified, record room access, enter round, & log activity
    await dbExecute(
      `WITH
         t_up AS (
           UPDATE teams
           SET room_id = $2,
               current_round_number = $3,
               registration_status = 'verified',
               updated_at = NOW()
           WHERE id = $1
         ),
         rar AS (
           INSERT INTO room_access_records (team_id, room_id, room_number, round_number, verified_at)
           VALUES ($1, $2, $4, $3, NOW())
           ON CONFLICT (team_id, room_id, round_number)
           DO UPDATE SET verified_at = NOW()
         ),
         tra AS (
           INSERT INTO team_round_access (team_id, round_number, entered_at, status)
           VALUES ($1, $3, NOW(), 'entered')
           ON CONFLICT (team_id, round_number)
           DO UPDATE SET entered_at = NOW()
         )
       INSERT INTO activity_logs (
         team_id, team_code, team_name, actor_type, actor_identity,
         activity_type, round_number, status, details
       ) VALUES ($1, $5, $6, 'participant', $7, 'ROOM_VERIFIED', $3, 'success', $8::jsonb)`,
      [
        team.id,
        roomCtx.id,
        roomCtx.assigned_round_number,
        roomCtx.room_number,
        team.team_code,
        team.team_name,
        team.leader_name,
        JSON.stringify({ room_number: roomCtx.room_number, round_number: roomCtx.assigned_round_number }),
      ]
    );

    publishRealtimeEvent("team_updated", { team_id: team.id });

    const token = await signParticipantToken({
      sub: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      leader_name: team.leader_name,
      room_verified: true,
      verified_room_id: roomCtx.id,
      verified_room_number: roomCtx.room_number,
      authorized_round: roomCtx.assigned_round_number,
      event_key_id: team.event_key_id || "",
    });

    const res = NextResponse.json({
      ok: true,
      room_number: roomCtx.room_number,
      room_name: roomCtx.name,
      round_number: roomCtx.assigned_round_number,
      round_title: roomCtx.round_title,
      redirect: "/portal",
    });

    res.cookies.set(PARTICIPANT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch (error) {
    console.error("Verify room error:", error);
    return NextResponse.json(
      { error: "Failed to verify Room ID." },
      { status: 500 }
    );
  }
}
