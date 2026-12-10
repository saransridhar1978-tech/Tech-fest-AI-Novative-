import { NextRequest, NextResponse } from "next/server";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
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

    // 1. Single consolidated round-trip read for team, active round, and Event Key
    const ctx = await dbQueryOne<{
      team_id: string | null;
      team_code: string | null;
      registration_number: string | null;
      team_name: string | null;
      leader_name: string | null;
      room_id: string | null;
      room_number: string | null;
      room_name: string | null;
      team_active: boolean | null;
      registration_status: string | null;
      active_round_id: string | null;
      active_round_number: number | null;
      active_round_title: string | null;
      active_round_enabled: boolean | null;
      key_id: string | null;
      key_code: string | null;
      key_team_id: string | null;
      key_round_number: number | null;
      key_active: boolean | null;
      key_expires_at: string | null;
    }>(
      `WITH
         t AS (
           SELECT t.id, t.team_code, t.registration_number, t.team_name, t.leader_name,
                  t.room_id, rm.room_number, rm.name AS room_name,
                  t.is_active, t.registration_status
           FROM teams t
           LEFT JOIN rooms rm ON rm.id = t.room_id
           WHERE LOWER(TRIM(t.team_name)) = LOWER($1)
             AND LOWER(TRIM(t.leader_name)) = LOWER($2)
           LIMIT 1
         ),
         ar AS (
           SELECT id, round_number, title, is_enabled
           FROM rounds WHERE is_active = TRUE
           ORDER BY round_number ASC LIMIT 1
         ),
         ek AS (
           SELECT id, key_code, team_id, round_number, is_active, expires_at
           FROM event_keys
           WHERE UPPER(TRIM(key_code)) = UPPER($3)
           LIMIT 1
         )
       SELECT
         (SELECT id FROM t) AS team_id,
         (SELECT team_code FROM t) AS team_code,
         (SELECT registration_number FROM t) AS registration_number,
         (SELECT team_name FROM t) AS team_name,
         (SELECT leader_name FROM t) AS leader_name,
         (SELECT room_id FROM t) AS room_id,
         (SELECT room_number FROM t) AS room_number,
         (SELECT room_name FROM t) AS room_name,
         (SELECT is_active FROM t) AS team_active,
         (SELECT registration_status FROM t) AS registration_status,
         (SELECT id FROM ar) AS active_round_id,
         (SELECT round_number FROM ar) AS active_round_number,
         (SELECT title FROM ar) AS active_round_title,
         (SELECT is_enabled FROM ar) AS active_round_enabled,
         (SELECT id FROM ek) AS key_id,
         (SELECT key_code FROM ek) AS key_code,
         (SELECT team_id FROM ek) AS key_team_id,
         (SELECT round_number FROM ek) AS key_round_number,
         (SELECT is_active FROM ek) AS key_active,
         (SELECT expires_at::text FROM ek) AS key_expires_at`,
      [teamName, leaderName, eventKeyInput]
    );

    if (!ctx?.team_id) {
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

    if (!ctx.team_active || ctx.registration_status === "suspended") {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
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

    if (!ctx.active_round_id || !ctx.active_round_enabled || !ctx.active_round_number) {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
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

    if (!ctx.key_id || ctx.key_team_id !== ctx.team_id) {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
        activity_type: "LOGIN_FAILED",
        round_number: ctx.active_round_number,
        status: "failed",
        details: {
          reason: !ctx.key_id ? "invalid_event_key" : "key_belongs_to_another_team",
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

    if (!ctx.key_active) {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
        activity_type: "LOGIN_FAILED",
        round_number: ctx.key_round_number,
        status: "failed",
        details: { reason: "event_key_deactivated", key_id: ctx.key_id, ip },
      });
      return NextResponse.json(
        { error: "This Event Key has been deactivated by an Administrator." },
        { status: 403 }
      );
    }

    if (ctx.key_expires_at && new Date(ctx.key_expires_at).getTime() <= Date.now()) {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
        activity_type: "LOGIN_FAILED",
        round_number: ctx.key_round_number,
        status: "failed",
        details: { reason: "event_key_expired", key_id: ctx.key_id, ip },
      });
      return NextResponse.json(
        { error: "This Event Key has expired. Request a valid key from the Arena Admin." },
        { status: 403 }
      );
    }

    if (ctx.key_round_number !== ctx.active_round_number) {
      await logActivity({
        team_id: ctx.team_id,
        team_code: ctx.team_code,
        team_name: ctx.team_name,
        actor_type: "participant",
        actor_identity: ctx.leader_name || leaderName,
        activity_type: "LOGIN_FAILED",
        round_number: ctx.active_round_number,
        status: "failed",
        details: {
          reason: "wrong_round_event_key",
          key_round: ctx.key_round_number,
          active_round: ctx.active_round_number,
          ip,
        },
      });
      return NextResponse.json(
        {
          error: `Access denied: Your Event Key is for Round ${ctx.key_round_number}, but Round ${ctx.active_round_number} (${ctx.active_round_title}) is currently active. Previous round keys cannot authorize a new round.`,
        },
        { status: 403 }
      );
    }

    // 2. Single-statement atomic CTE write (key usage + team status + round access + activity audit log)
    const auditDetails = JSON.stringify({
      event_key_id: ctx.key_id,
      key_prefix: maskEventKey(ctx.key_code || eventKeyInput),
      room_number: ctx.room_number,
      ip,
    });

    await dbExecute(
      `WITH
         ek_up AS (
           UPDATE event_keys
           SET usage_count = usage_count + 1,
               last_used_at = NOW(),
               last_used_by = $2,
               updated_at = NOW()
           WHERE id = $1
         ),
         t_up AS (
           UPDATE teams
           SET current_round_number = $4,
               last_login_at = NOW(),
               updated_at = NOW()
           WHERE id = $3
         ),
         tra_up AS (
           INSERT INTO team_round_access (team_id, round_number, event_key_id, entered_at, status)
           VALUES ($3, $4, $1, NOW(), 'entered')
           ON CONFLICT (team_id, round_number)
           DO UPDATE SET event_key_id = EXCLUDED.event_key_id, entered_at = NOW()
         )
       INSERT INTO activity_logs (
         team_id, team_code, team_name, actor_type, actor_identity,
         activity_type, round_number, status, details
       ) VALUES ($3, $5, $6, 'participant', $2, 'LOGIN_SUCCESS', $4, 'success', $7::jsonb)`,
      [
        ctx.key_id,
        ctx.leader_name || leaderName,
        ctx.team_id,
        ctx.active_round_number,
        ctx.team_code,
        ctx.team_name,
        auditDetails,
      ]
    );

    const token = await signParticipantToken({
      sub: ctx.team_id,
      team_code: ctx.team_code || "",
      team_name: ctx.team_name || teamName,
      leader_name: ctx.leader_name || leaderName,
      authorized_round: ctx.active_round_number,
      event_key_id: ctx.key_id,
    });

    const res = NextResponse.json({
      team: {
        id: ctx.team_id,
        team_code: ctx.team_code,
        registration_number: ctx.registration_number,
        team_name: ctx.team_name,
        leader_name: ctx.leader_name,
        room_id: ctx.room_id,
        room_number: ctx.room_number,
        room_name: ctx.room_name,
        authorized_round: ctx.active_round_number,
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
  const team = await getAuthenticatedParticipant({ allowUnverifiedRoom: true });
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
