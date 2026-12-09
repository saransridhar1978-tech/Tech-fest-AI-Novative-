import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbQueryOne, dbTransaction } from "@/lib/db";
import {
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
  getAuthenticatedParticipant,
} from "@/lib/auth";
import { logActivity, maskEventKey } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const teamName = String(body.team_name || "").trim();
    const leaderName = String(body.leader_name || "").trim();
    const eventKeyInput = String(body.event_key || "").trim().toUpperCase();

    // Generous per-IP limit for college Wi-Fi NAT + tighter per-(ip,team) brute-force cap
    const ipLimit = checkRateLimit(`part-ip:${ip}`, 300, 60_000);
    const pairLimit = checkRateLimit(
      `part-pair:${ip}:${teamName.toLowerCase()}`,
      20,
      60_000
    );
    if (!ipLimit.allowed || !pairLimit.allowed) {
      return NextResponse.json(
        {
          error: `Too many verification attempts. Please wait ${
            pairLimit.retryAfterSec || ipLimit.retryAfterSec
          }s.`,
        },
        { status: 429 }
      );
    }

    if (!teamName || !leaderName || !eventKeyInput) {
      return NextResponse.json(
        {
          error:
            "All three fields are required: Team Name, Team Leader Name, and Event Key.",
        },
        { status: 400 }
      );
    }

    // 1. Validate registered team + leader
    const team = await dbQueryOne<{
      id: string;
      team_code: string;
      registration_number: string | null;
      team_name: string;
      leader_name: string;
      room_id: string | null;
      room_number: string | null;
      room_name: string | null;
      is_active: boolean;
      registration_status: string;
    }>(
      `SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name,
              t.room_id, rm.room_number, rm.name AS room_name,
              t.is_active, t.registration_status
       FROM teams t
       LEFT JOIN rooms rm ON rm.id = t.room_id
       WHERE LOWER(TRIM(t.team_name)) = LOWER($1)
         AND LOWER(TRIM(t.leader_name)) = LOWER($2)`,
      [teamName, leaderName]
    );

    if (!team) {
      await logActivity({
        team_name: teamName,
        actor_type: "participant",
        actor_identity: leaderName,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: {
          reason: "team_or_leader_not_found",
          key_prefix: maskEventKey(eventKeyInput),
          ip,
        },
      });
      return NextResponse.json(
        {
          error:
            "Team verification failed. Check Team Name and Team Leader Name against your registration.",
        },
        { status: 401 }
      );
    }

    if (!team.is_active || team.registration_status === "suspended") {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "team_inactive_or_suspended", ip },
      });
      return NextResponse.json(
        {
          error:
            "Access for this team is currently suspended or disabled by an Arena Administrator.",
        },
        { status: 403 }
      );
    }

    // 2. Validate Event Key ownership, active state, expiry, and currently active round
    const activeRound = await dbQueryOne<{
      id: string;
      round_number: number;
      title: string;
      is_enabled: boolean;
    }>(
      `SELECT id, round_number, title, is_enabled
       FROM rounds
       WHERE is_active = TRUE
       ORDER BY round_number ASC
       LIMIT 1`
    );

    if (!activeRound || !activeRound.is_enabled) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "no_active_open_round", ip },
      });
      return NextResponse.json(
        {
          error:
            "No competition round is currently open for participation. Wait for the Arena Admin to activate a round.",
        },
        { status: 403 }
      );
    }

    const keyRow = await dbQueryOne<{
      id: string;
      key_code: string;
      team_id: string;
      round_id: string;
      round_number: number;
      is_active: boolean;
      expires_at: string | null;
    }>(
      `SELECT id, key_code, team_id, round_id, round_number, is_active, expires_at
       FROM event_keys
       WHERE UPPER(TRIM(key_code)) = UPPER($1)`,
      [eventKeyInput]
    );

    if (!keyRow || keyRow.team_id !== team.id) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        round_number: activeRound.round_number,
        status: "failed",
        details: {
          reason: !keyRow ? "invalid_event_key" : "key_belongs_to_another_team",
          key_prefix: maskEventKey(eventKeyInput),
          ip,
        },
      });
      return NextResponse.json(
        {
          error:
            "Invalid Event Key for this team. Enter the exact Event Key issued by the Arena Admin.",
        },
        { status: 401 }
      );
    }

    if (!keyRow.is_active) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        round_number: keyRow.round_number,
        status: "failed",
        details: { reason: "event_key_deactivated", key_id: keyRow.id, ip },
      });
      return NextResponse.json(
        {
          error:
            "This Event Key has been deactivated by an Administrator.",
        },
        { status: 403 }
      );
    }

    if (keyRow.expires_at && new Date(keyRow.expires_at).getTime() <= Date.now()) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        round_number: keyRow.round_number,
        status: "failed",
        details: { reason: "event_key_expired", key_id: keyRow.id, ip },
      });
      return NextResponse.json(
        {
          error: "This Event Key has expired. Request a valid key from the Arena Admin.",
        },
        { status: 403 }
      );
    }

    if (keyRow.round_number !== activeRound.round_number) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "LOGIN_FAILED",
        round_number: activeRound.round_number,
        status: "failed",
        details: {
          reason: "wrong_round_event_key",
          key_round: keyRow.round_number,
          active_round: activeRound.round_number,
          ip,
        },
      });
      return NextResponse.json(
        {
          error: `Access denied: Your Event Key is for Round ${keyRow.round_number}, but Round ${activeRound.round_number} (${activeRound.title}) is currently active. Previous round keys cannot authorize a new round.`,
        },
        { status: 403 }
      );
    }

    // 3. Atomically record key usage, round entry, and login timestamp inside a DB transaction
    await dbTransaction(async (tx) => {
      await tx.query(
        `UPDATE event_keys
         SET usage_count = usage_count + 1,
             last_used_at = NOW(),
             last_used_by = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [keyRow.id, team.leader_name]
      );

      await tx.query(
        `UPDATE teams
         SET current_round_number = $2,
             last_login_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [team.id, activeRound.round_number]
      );

      await tx.query(
        `INSERT INTO team_round_access (team_id, round_number, event_key_id, entered_at, status)
         VALUES ($1, $2, $3, NOW(), 'entered')
         ON CONFLICT (team_id, round_number)
         DO UPDATE SET event_key_id = EXCLUDED.event_key_id, entered_at = NOW()`,
        [team.id, activeRound.round_number, keyRow.id]
      );
    });

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_name,
      activity_type: "LOGIN_SUCCESS",
      round_number: activeRound.round_number,
      status: "success",
      details: {
        event_key_id: keyRow.id,
        key_prefix: maskEventKey(keyRow.key_code),
        room_number: team.room_number,
        ip,
      },
    });

    const token = await signParticipantToken({
      sub: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      leader_name: team.leader_name,
      authorized_round: activeRound.round_number,
      event_key_id: keyRow.id,
    });

    const res = NextResponse.json({
      team: {
        ...team,
        authorized_round: activeRound.round_number,
      },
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
    `SELECT id, full_name, email, phone, department, is_leader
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
