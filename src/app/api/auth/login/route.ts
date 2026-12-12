import { NextRequest, NextResponse } from "next/server";
import { dbExecute, dbQueryOne } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
  verifyPassword,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import {
  checkLoginFailureLock,
  checkRateLimit,
  clearLoginFailures,
  getClientIp,
  recordLoginFailure,
} from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const rlIp = checkRateLimit(`part-login-ip:${ip}`, 300, 60_000);
    const rlPair = checkRateLimit(`part-login:${ip}:${email}`, 25, 60_000);
    if (!rlIp.allowed || !rlPair.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Retry in ${
            rlPair.retryAfterSec || rlIp.retryAfterSec
          }s.`,
        },
        { status: 429 }
      );
    }

    const lockKey = `part-fail:${ip}:${email || "blank"}`;
    const lockState = checkLoginFailureLock(lockKey);
    if (lockState.locked) {
      return NextResponse.json(
        {
          error: `Login temporarily locked due to repeated failed attempts. Retry in ${Math.ceil(
            lockState.retryAfterSec / 60
          )}m.`,
        },
        { status: 429 }
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "Team Email ID and Password are required." },
        { status: 400 }
      );
    }

    // Separate participant role login: check ONLY registered teams (never admin_users)
    const team = await dbQueryOne<{
      id: string;
      team_code: string;
      registration_number: string | null;
      team_name: string;
      leader_name: string;
      leader_email: string;
      password_hash: string | null;
      is_active: boolean;
      registration_status: string;
      current_round_number: number;
    }>(
      `SELECT id, team_code, registration_number, team_name, leader_name, leader_email,
              password_hash, is_active, registration_status, current_round_number
       FROM teams
       WHERE LOWER(TRIM(leader_email)) = $1`,
      [email]
    );

    if (!team || !team.password_hash) {
      recordLoginFailure(lockKey);
      await logActivity({
        actor_type: "participant",
        actor_identity: email,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "email_not_registered_or_no_password", ip },
      });
      return NextResponse.json(
        { error: "Invalid Team Email ID or password." },
        { status: 401 }
      );
    }

    if (!team.is_active || team.registration_status === "suspended") {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_email,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "team_disabled", ip },
      });
      return NextResponse.json(
        { error: "This team account is disabled or suspended by an Administrator." },
        { status: 403 }
      );
    }

    const validPart = await verifyPassword(password, team.password_hash);
    if (!validPart) {
      const failRes = recordLoginFailure(lockKey);
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_email,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "invalid_password", ip, locked: failRes.locked },
      });
      return NextResponse.json(
        { error: "Invalid Team Email ID or password." },
        { status: 401 }
      );
    }

    clearLoginFailures(lockKey);

    await dbExecute(
      `UPDATE teams SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [team.id]
    );

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_email,
      activity_type: "LOGIN_SUCCESS",
      status: "success",
      details: { via: "email_password_direct", ip },
    });

    const token = await signParticipantToken({
      sub: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      leader_name: team.leader_name,
      room_verified: true,
      verified_room_id: null,
      verified_room_number: null,
      authorized_round: Number(team.current_round_number || 1),
      event_key_id: "",
    });

    const res = NextResponse.json({
      ok: true,
      role: "participant",
      redirect: "/portal",
      team: {
        id: team.id,
        team_code: team.team_code,
        registration_number: team.registration_number,
        team_name: team.team_name,
        leader_name: team.leader_name,
        leader_email: team.leader_email,
      },
    });
    res.cookies.delete(ADMIN_COOKIE_NAME);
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
      { error: "Authentication service error." },
      { status: 500 }
    );
  }
}
