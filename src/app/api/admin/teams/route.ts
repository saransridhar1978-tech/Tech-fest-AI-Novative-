import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, hashPassword } from "@/lib/auth";
import { dbQuery, dbQueryOne, dbTransaction } from "@/lib/db";
import { generateUniqueEventKey, logActivity, maskEventKey } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

async function generateUniqueTeamCode(): Promise<string> {
  for (let i = 0; i < 15; i++) {
    const num = crypto.randomInt(100, 999);
    const code = `AIA-${num}`;
    const existing = await dbQueryOne(
      `SELECT id FROM teams WHERE UPPER(team_code) = UPPER($1)`,
      [code]
    );
    if (!existing) return code;
  }
  return `AIA-${Date.now().toString().slice(-4)}`;
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const teamName = String(body.team_name || "").trim();
    const leaderName = String(body.leader_name || "").trim();
    const leaderEmail = String(body.leader_email || "").trim().toLowerCase() || null;
    const leaderPhone = String(body.leader_phone || "").trim() || null;
    const rawPassword = String(body.password || "");
    const passwordHash =
      rawPassword.length >= 8 ? await hashPassword(rawPassword) : null;
    const roomId = body.room_id ? String(body.room_id) : null;
    const rawCode = String(body.team_code || "").trim().toUpperCase();
    const teamCode = rawCode || (await generateUniqueTeamCode());
    const rawRegNo = String(body.registration_number || "").trim().toUpperCase();
    const regNo =
      rawRegNo || `REG-2026-${teamCode.replace(/[^A-Z0-9]/g, "")}`;
    const regStatus = String(body.registration_status || "registered");
    const autoGenerateRound1Key = body.auto_generate_key === true;
    const members: string[] = Array.isArray(body.members)
      ? body.members.map((m: unknown) => String(m).trim()).filter(Boolean)
      : [];

    if (!teamName || !leaderName) {
      return NextResponse.json(
        { error: "Team Name and Team Leader Name are required." },
        { status: 400 }
      );
    }

    // Check room capacity restriction before assigning
    let roomInfo: { room_number: string; capacity: number; current_count: number } | null = null;
    if (roomId) {
      roomInfo = await dbQueryOne<{ room_number: string; capacity: number; current_count: number }>(
        `SELECT rm.room_number, rm.capacity, COUNT(t.id)::int AS current_count
         FROM rooms rm
         LEFT JOIN teams t ON t.room_id = rm.id
         WHERE rm.id = $1
         GROUP BY rm.id`,
        [roomId]
      );
      if (!roomInfo) {
        return NextResponse.json({ error: "Assigned room not found." }, { status: 404 });
      }
      if (!body.allow_over_capacity && roomInfo.current_count >= roomInfo.capacity) {
        return NextResponse.json(
          {
            error: `Room ${roomInfo.room_number} is already at capacity (${roomInfo.current_count}/${roomInfo.capacity} teams). Select another room or increase room capacity.`,
          },
          { status: 409 }
        );
      }
    }

    const stages = await dbQuery<{ id: string; stage_order: number }>(
      `SELECT id, stage_order FROM riddle_stages ORDER BY stage_order ASC`
    );

    const activeOrRound1 = await dbQueryOne<{ id: string; round_number: number }>(
      `SELECT id, round_number FROM rounds WHERE is_active = TRUE ORDER BY round_number ASC LIMIT 1`
    );
    const defaultRound =
      activeOrRound1 ??
      (await dbQueryOne<{ id: string; round_number: number }>(
        `SELECT id, round_number FROM rounds WHERE round_number = 1`
      ));

    const round1Key = autoGenerateRound1Key && defaultRound
      ? await generateUniqueEventKey(defaultRound.round_number)
      : null;

    const team = await dbTransaction(async (tx) => {
      const inserted = await tx.query<{
        id: string;
        team_code: string;
        registration_number: string;
        team_name: string;
        leader_name: string;
      }>(
        `INSERT INTO teams (
          team_code, registration_number, team_name, leader_name,
          leader_email, leader_phone, password_hash, room_id, is_active, registration_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)
        RETURNING id, team_code, registration_number, team_name, leader_name, leader_email, leader_phone, room_id, is_active, registration_status, current_round_number, created_at, updated_at`,
        [
          teamCode,
          regNo,
          teamName,
          leaderName,
          leaderEmail,
          leaderPhone,
          passwordHash,
          roomId,
          ["registered", "verified", "suspended", "checked_in"].includes(regStatus)
            ? regStatus
            : "registered",
        ]
      );
      const tRow = inserted.rows[0];

      await tx.query(
        `INSERT INTO participants (team_id, full_name, email, phone, is_leader)
         VALUES ($1, $2, $3, $4, TRUE)`,
        [tRow.id, leaderName, leaderEmail, leaderPhone]
      );

      for (const memberName of members) {
        if (memberName.toLowerCase() === leaderName.toLowerCase()) continue;
        await tx.query(
          `INSERT INTO participants (team_id, full_name, is_leader)
           VALUES ($1, $2, FALSE)`,
          [tRow.id, memberName]
        );
      }

      for (let i = 0; i < stages.length; i++) {
        await tx.query(
          `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (team_id, stage_id) DO NOTHING`,
          [
            tRow.id,
            stages[i].id,
            i === 0 ? "unlocked" : "locked",
            i === 0 ? new Date().toISOString() : null,
          ]
        );
      }

      if (round1Key && defaultRound) {
        await tx.query(
          `INSERT INTO event_keys (key_code, team_id, round_id, round_number, is_active, created_by)
           VALUES ($1, $2, $3, $4, TRUE, $5)
           ON CONFLICT (team_id, round_number) DO NOTHING`,
          [round1Key, tRow.id, defaultRound.id, defaultRound.round_number, admin.id]
        );
      }

      return tRow;
    });

    await recalculateLeaderboard();
    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "TEAM_REGISTERED",
      round_number: defaultRound?.round_number ?? 1,
      status: "success",
      details: {
        registration_number: team.registration_number,
        room_number: roomInfo?.room_number ?? null,
        key_prefix: round1Key ? maskEventKey(round1Key) : null,
      },
    });

    publishRealtimeEvent("team_updated", { team_id: team.id });

    return NextResponse.json(
      {
        team,
        event_key: round1Key
          ? { key_code: round1Key, round_number: defaultRound?.round_number ?? 1 }
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Register team error:", error);
    return NextResponse.json(
      { error: "Could not register team (Team Name, Registration No, or Team ID may already exist)." },
      { status: 400 }
    );
  }
}
