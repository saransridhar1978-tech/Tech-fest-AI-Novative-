import { NextRequest, NextResponse } from "next/server";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import {
  getAuthenticatedParticipant,
  PARTICIPANT_COOKIE_NAME,
  signParticipantToken,
} from "@/lib/auth";
import { logActivity, maskEventKey } from "@/lib/activity";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const eventKeyInput = String(body.event_key || "").trim().toUpperCase();
    if (!eventKeyInput) {
      return NextResponse.json(
        { error: "Event Key is required to unlock the active round." },
        { status: 400 }
      );
    }

    const activeRound = await dbQueryOne<{
      id: string;
      round_number: number;
      title: string;
      is_enabled: boolean;
    }>(
      `SELECT id, round_number, title, is_enabled
       FROM rounds WHERE is_active = TRUE ORDER BY round_number ASC LIMIT 1`
    );

    if (!activeRound || !activeRound.is_enabled) {
      return NextResponse.json(
        { error: "No active round is currently open." },
        { status: 403 }
      );
    }

    const keyRow = await dbQueryOne<{
      id: string;
      key_code: string;
      team_id: string;
      round_number: number;
      is_active: boolean;
      expires_at: string | null;
    }>(
      `SELECT id, key_code, team_id, round_number, is_active, expires_at
       FROM event_keys WHERE UPPER(TRIM(key_code)) = UPPER($1)`,
      [eventKeyInput]
    );

    if (!keyRow || keyRow.team_id !== team.id) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ROUND_UNLOCK_FAILED",
        round_number: activeRound.round_number,
        status: "failed",
        details: { reason: "invalid_key_or_wrong_team", key_prefix: maskEventKey(eventKeyInput) },
      });
      return NextResponse.json(
        { error: "Invalid Event Key for your team." },
        { status: 401 }
      );
    }

    if (!keyRow.is_active || (keyRow.expires_at && new Date(keyRow.expires_at).getTime() <= Date.now())) {
      return NextResponse.json(
        { error: "This Event Key is inactive or expired." },
        { status: 403 }
      );
    }

    if (keyRow.round_number !== activeRound.round_number) {
      return NextResponse.json(
        {
          error: `This Event Key is for Round ${keyRow.round_number}, but Round ${activeRound.round_number} is currently active.`,
        },
        { status: 403 }
      );
    }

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
        `UPDATE teams SET current_round_number = $2, last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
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
      activity_type: "EVENT_KEY_USED",
      round_number: activeRound.round_number,
      status: "success",
      details: { event_key_id: keyRow.id, key_prefix: maskEventKey(keyRow.key_code) },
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
      ok: true,
      authorized_round: activeRound.round_number,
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
    console.error("Unlock round error:", error);
    return NextResponse.json(
      { error: "Failed to verify Event Key." },
      { status: 500 }
    );
  }
}
