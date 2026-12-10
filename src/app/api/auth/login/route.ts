import { NextRequest, NextResponse } from "next/server";
import { dbExecute, dbQueryOne } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  PARTICIPANT_COOKIE_NAME,
  signAdminToken,
  signParticipantToken,
  verifyPassword,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { AdminRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const rlIp = checkRateLimit(`unified-login-ip:${ip}`, 300, 60_000);
    const rlPair = checkRateLimit(`unified-login:${ip}:${email}`, 25, 60_000);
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

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email address and password are required." },
        { status: 400 }
      );
    }

    // 1. Check Administrator account
    const admin = await dbQueryOne<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: AdminRole;
      assigned_room_id: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, name, password_hash, role, assigned_room_id, is_active
       FROM admin_users WHERE LOWER(TRIM(email)) = $1`,
      [email]
    );

    if (admin) {
      if (!admin.is_active) {
        await logActivity({
          actor_type: "admin",
          actor_identity: email,
          activity_type: "ADMIN_LOGIN_FAILED",
          status: "failed",
          details: { reason: "inactive_account", ip },
        });
        return NextResponse.json(
          { error: "This administrator account is currently inactive." },
          { status: 403 }
        );
      }

      const valid = await verifyPassword(password, admin.password_hash);
      if (!valid) {
        await logActivity({
          actor_type: "admin",
          actor_identity: email,
          activity_type: "ADMIN_LOGIN_FAILED",
          status: "failed",
          details: { reason: "invalid_password", ip },
        });
        return NextResponse.json(
          { error: "Invalid email address or password." },
          { status: 401 }
        );
      }

      const token = await signAdminToken({
        sub: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      });

      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ADMIN_LOGIN_SUCCESS",
        status: "success",
        details: { role: admin.role, ip },
      });

      const res = NextResponse.json({
        ok: true,
        role: "admin",
        redirect: "/admin",
        admin: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
        },
      });
      res.cookies.delete(PARTICIPANT_COOKIE_NAME);
      res.cookies.set(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
      return res;
    }

    // 2. Check Registered Participant Team account (by team leader_email)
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
      await logActivity({
        actor_type: "participant",
        actor_identity: email,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "email_not_registered_or_no_password", ip },
      });
      return NextResponse.json(
        { error: "Invalid email address or password." },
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
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_email,
        activity_type: "LOGIN_FAILED",
        status: "failed",
        details: { reason: "invalid_password", ip },
      });
      return NextResponse.json(
        { error: "Invalid email address or password." },
        { status: 401 }
      );
    }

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
      details: { via: "email_password", ip },
    });

    const token = await signParticipantToken({
      sub: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      leader_name: team.leader_name,
      room_verified: false,
      verified_room_id: null,
      verified_room_number: null,
      authorized_round: 0,
      event_key_id: "",
    });

    const res = NextResponse.json({
      ok: true,
      role: "participant",
      redirect: "/room-entry",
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
    console.error("Unified login error:", error);
    return NextResponse.json(
      { error: "Authentication service error." },
      { status: 500 }
    );
  }
}
