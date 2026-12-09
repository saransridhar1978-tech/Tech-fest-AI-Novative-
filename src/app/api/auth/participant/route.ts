import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbQueryOne } from "@/lib/db";
import {
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
  getAuthenticatedParticipant,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teamName = String(body.team_name || "").trim();
    const leaderName = String(body.leader_name || "").trim();
    const teamCode = String(body.team_code || "").trim();
    const roomNumber = String(body.room_number || "").trim();

    if (!teamName || !leaderName || !teamCode || !roomNumber) {
      return NextResponse.json(
        {
          error:
            "All four fields are required: Team Name, Team Leader Name, Team ID, and Assigned Room Number.",
        },
        { status: 400 }
      );
    }

    const team = await dbQueryOne<{
      id: string;
      team_code: string;
      team_name: string;
      leader_name: string;
      room_id: string | null;
      room_number: string | null;
      room_name: string | null;
      is_active: boolean;
    }>(
      `SELECT t.id, t.team_code, t.team_name, t.leader_name, t.room_id,
              r.room_number, r.name AS room_name, t.is_active
       FROM teams t
       LEFT JOIN rooms r ON r.id = t.room_id
       WHERE UPPER(TRIM(t.team_code)) = UPPER($1)
         AND LOWER(TRIM(t.team_name)) = LOWER($2)
         AND LOWER(TRIM(t.leader_name)) = LOWER($3)
         AND UPPER(TRIM(COALESCE(r.room_number, ''))) = UPPER($4)`,
      [teamCode, teamName, leaderName, roomNumber]
    );

    if (!team) {
      return NextResponse.json(
        {
          error:
            "Verification failed. Ensure Team Name, Team Leader Name, Team ID, and Assigned Room Number match your official registration.",
        },
        { status: 401 }
      );
    }

    if (!team.is_active) {
      return NextResponse.json(
        {
          error:
            "Access for this team is currently disabled by an Arena Administrator.",
        },
        { status: 403 }
      );
    }

    const token = await signParticipantToken({
      sub: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      leader_name: team.leader_name,
    });

    const res = NextResponse.json({ team });
    res.cookies.set(PARTICIPANT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (error) {
    console.error("Participant login error:", error);
    return NextResponse.json(
      { error: "Participant authentication failed." },
      { status: 500 }
    );
  }
}

export async function GET() {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const members = await dbQuery(
    `SELECT id, full_name, email, department, is_leader
     FROM participants WHERE team_id = $1 ORDER BY is_leader DESC, created_at ASC`,
    [team.id]
  );
  return NextResponse.json({ team: { ...team, participants: members } });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(PARTICIPANT_COOKIE_NAME);
  return res;
}
