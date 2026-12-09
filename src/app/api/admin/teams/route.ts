import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

async function generateUniqueTeamCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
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
    const leaderEmail = String(body.leader_email || "").trim() || null;
    const leaderPhone = String(body.leader_phone || "").trim() || null;
    const roomId = body.room_id ? String(body.room_id) : null;
    const rawCode = String(body.team_code || "").trim().toUpperCase();
    const teamCode = rawCode || (await generateUniqueTeamCode());
    const members: string[] = Array.isArray(body.members)
      ? body.members.map((m: unknown) => String(m).trim()).filter(Boolean)
      : [];

    if (!teamName || !leaderName) {
      return NextResponse.json(
        { error: "Team Name and Team Leader Name are required." },
        { status: 400 }
      );
    }

    const team = await dbQueryOne<{ id: string }>(
      `INSERT INTO teams (team_code, team_name, leader_name, leader_email, leader_phone, room_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING *`,
      [teamCode, teamName, leaderName, leaderEmail, leaderPhone, roomId]
    );

    if (!team) {
      return NextResponse.json(
        { error: "Failed to register team." },
        { status: 500 }
      );
    }

    // Add leader + additional members to participants table
    await dbExecute(
      `INSERT INTO participants (team_id, full_name, email, phone, is_leader)
       VALUES ($1, $2, $3, $4, TRUE)`,
      [team.id, leaderName, leaderEmail, leaderPhone]
    );

    for (const memberName of members) {
      if (memberName.toLowerCase() === leaderName.toLowerCase()) continue;
      await dbExecute(
        `INSERT INTO participants (team_id, full_name, is_leader)
         VALUES ($1, $2, FALSE)`,
        [team.id, memberName]
      );
    }

    // Initialize escape room progress for all existing stages
    const stages = await dbQuery<{ id: string; stage_order: number }>(
      `SELECT id, stage_order FROM riddle_stages ORDER BY stage_order ASC`
    );
    for (let i = 0; i < stages.length; i++) {
      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (team_id, stage_id) DO NOTHING`,
        [
          team.id,
          stages[i].id,
          i === 0 ? "unlocked" : "locked",
          i === 0 ? new Date().toISOString() : null,
        ]
      );
    }

    await recalculateLeaderboard();
    publishRealtimeEvent("team_updated", { team_id: team.id });

    return NextResponse.json({ team }, { status: 201 });
  } catch (error) {
    console.error("Register team error:", error);
    return NextResponse.json(
      { error: "Could not register team (Team Name or Team ID may already exist)." },
      { status: 400 }
    );
  }
}
