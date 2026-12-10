import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  hashPassword,
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime";

async function generateUniqueTeamCode(): Promise<string> {
  for (let i = 0; i < 15; i++) {
    const num = crypto.randomInt(1000, 9999);
    const code = `AIA-${num}`;
    const existing = await dbQueryOne(
      `SELECT id FROM teams WHERE UPPER(team_code) = UPPER($1)`,
      [code]
    );
    if (!existing) return code;
  }
  return `AIA-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const body = await req.json();

    const teamName = String(body.team_name || "").trim();
    const leaderName = String(body.leader_name || "").trim();
    const email = String(body.email || body.leader_email || "").trim().toLowerCase();
    const phone = String(body.phone || body.leader_phone || "").trim() || null;
    const password = String(body.password || "");
    const confirmPassword = String(body.confirm_password || "");
    const rawMembers = Array.isArray(body.members)
      ? body.members
      : String(body.members || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    const members: string[] = rawMembers
      .map((m: unknown) => String(m).trim())
      .filter(Boolean);

    // High per-IP allowance for simultaneous college registrations + per-email throttle
    const ipLimit = checkRateLimit(`part-reg-ip:${ip}`, 300, 60_000);
    const emailLimit = checkRateLimit(`part-reg-email:${email}`, 10, 60_000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many registration requests. Please wait a moment." },
        { status: 429 }
      );
    }

    if (!teamName || !leaderName || !email || !password || !confirmPassword) {
      return NextResponse.json(
        {
          error:
            "Team Name, Team Leader Name, Team Email, Password, and Confirm Password are required.",
        },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid Team Email address." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }
    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Password and Confirm Password do not match." },
        { status: 400 }
      );
    }

    const [passwordHash, teamCode] = await Promise.all([
      hashPassword(password),
      generateUniqueTeamCode(),
    ]);
    const regNo = `REG-2026-${teamCode.replace(/[^A-Z0-9]/g, "")}`;

    const result = await dbTransaction(async (tx) => {
      const dupCheck = await tx.query<{ id: string; team_name: string; leader_email: string }>(
        `SELECT id, team_name, leader_email
         FROM teams
         WHERE LOWER(TRIM(team_name)) = LOWER($1)
            OR LOWER(TRIM(COALESCE(leader_email, ''))) = $2`,
        [teamName, email]
      );
      if (dupCheck.rows[0]) {
        const isEmailDup =
          (dupCheck.rows[0].leader_email || "").toLowerCase() === email;
        return {
          conflict: isEmailDup
            ? "This email address is already registered. Please click 'Already registered? Log in' to sign in."
            : "This Team Name is already registered. Please log in or choose another name.",
        };
      }

      const inserted = await tx.query<{
        id: string;
        team_code: string;
        registration_number: string;
        team_name: string;
        leader_name: string;
        leader_email: string;
      }>(
        `INSERT INTO teams (
          team_code, registration_number, team_name, leader_name,
          leader_email, leader_phone, password_hash, is_active,
          registration_status, last_login_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, 'registered', NOW())
        RETURNING id, team_code, registration_number, team_name, leader_name, leader_email`,
        [teamCode, regNo, teamName, leaderName, email, phone, passwordHash]
      );
      const tRow = inserted.rows[0];

      await tx.query(
        `INSERT INTO participants (team_id, full_name, email, phone, is_leader)
         VALUES ($1, $2, $3, $4, TRUE)`,
        [tRow.id, leaderName, email, phone]
      );

      for (const mName of members) {
        if (mName.toLowerCase() === leaderName.toLowerCase()) continue;
        await tx.query(
          `INSERT INTO participants (team_id, full_name, is_leader)
           VALUES ($1, $2, FALSE)`,
          [tRow.id, mName]
        );
      }

      const stagesRes = await tx.query<{ id: string }>(
        `SELECT id FROM riddle_stages ORDER BY stage_order ASC`
      );
      for (let i = 0; i < stagesRes.rows.length; i++) {
        await tx.query(
          `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (team_id, stage_id) DO NOTHING`,
          [
            tRow.id,
            stagesRes.rows[i].id,
            i === 0 ? "unlocked" : "locked",
            i === 0 ? new Date().toISOString() : null,
          ]
        );
      }

      await tx.query(
        `INSERT INTO leaderboards (team_id) VALUES ($1) ON CONFLICT (team_id) DO NOTHING`,
        [tRow.id]
      );

      return { team: tRow };
    });

    if ("conflict" in result) {
      await logActivity({
        team_name: teamName,
        actor_type: "participant",
        actor_identity: email,
        activity_type: "REGISTRATION_FAILED",
        status: "failed",
        details: { reason: "duplicate_team_or_email", ip },
      });
      return NextResponse.json({ error: result.conflict }, { status: 409 });
    }

    const { team } = result;

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_email,
      activity_type: "TEAM_REGISTERED",
      status: "success",
      details: {
        registration_number: team.registration_number,
        members_count: members.length + 1,
        ip,
      },
    });

    publishRealtimeEvent("team_updated", { team_id: team.id });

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

    const res = NextResponse.json(
      {
        ok: true,
        message: "Registration successful! Redirecting to Room ID verification...",
        redirect: "/room-entry",
        team,
      },
      { status: 201 }
    );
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
    console.error("Participant register error:", error);
    const code = (error as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "This Team Name or Email Address is already registered. Please log in instead." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to register participant team." },
      { status: 500 }
    );
  }
}
