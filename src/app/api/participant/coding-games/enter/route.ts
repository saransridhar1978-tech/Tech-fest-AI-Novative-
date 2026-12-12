import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { getParticipantCodingGamesBundle } from "@/lib/coding-games-service";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const roundNumber = Number(body.round_number || 1);
    if (![1, 2, 3].includes(roundNumber)) {
      return NextResponse.json({ error: "Invalid round_number" }, { status: 400 });
    }

    const round4 = await dbQueryOne<{ is_enabled: boolean }>(
      `SELECT is_enabled FROM rounds WHERE round_number = 4 OR round_type = 'escape_room' ORDER BY round_number DESC LIMIT 1`
    );
    if (!round4 || !round4.is_enabled) {
      return NextResponse.json(
        { error: "Coding Game Arena is currently disabled by Administrators." },
        { status: 403 }
      );
    }

    const result = await dbTransaction(async (tx) => {
      await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [team.id]);

      const cfgRes = await tx.query<{
        round_number: number;
        starting_credits: number;
        question_time_limit_sec: number | null;
        is_enabled: boolean;
      }>(
        `SELECT round_number, starting_credits, question_time_limit_sec, is_enabled
         FROM game_round_configs WHERE round_number = $1`,
        [roundNumber]
      );
      const cfg = cfgRes.rows[0];
      if (!cfg || !cfg.is_enabled) {
        return { error: "This game round is disabled.", status: 403 as const };
      }

      const existingRes = await tx.query<{
        status: string;
        active_question_started_at: string | null;
      }>(
        `SELECT status, active_question_started_at
         FROM game_team_round_state
         WHERE team_id = $1 AND round_number = $2`,
        [team.id, roundNumber]
      );
      const existing = existingRes.rows[0];

      if (!existing && roundNumber > 1) {
        const prevRes = await tx.query<{ status: string }>(
          `SELECT status FROM game_team_round_state
           WHERE team_id = $1 AND round_number = $2`,
          [team.id, roundNumber - 1]
        );
        const prevStatus = prevRes.rows[0]?.status;
        if (prevStatus !== "completed" && prevStatus !== "out_of_credits") {
          return {
            error: `Complete Round ${roundNumber - 1} before entering Round ${roundNumber}!`,
            status: 403 as const,
          };
        }
      }

      if (existing?.status === "locked") {
        return {
          error: `Round ${roundNumber} is locked for your team.`,
          status: 403 as const,
        };
      }

      await tx.query(
        `UPDATE teams SET escape_started_at = COALESCE(escape_started_at, NOW()) WHERE id = $1`,
        [team.id]
      );

      await tx.query(
        `INSERT INTO game_team_round_state (
           team_id, round_number, remaining_credits, score_points,
           current_question_order, board_tile, status,
           started_at, active_question_started_at
         ) VALUES ($1, $2, $3, 0, 1, 1, 'in_progress', NOW(), NOW())
         ON CONFLICT (team_id, round_number)
         DO UPDATE SET
           status = CASE
             WHEN game_team_round_state.status IN ('completed', 'out_of_credits')
               THEN game_team_round_state.status
             ELSE 'in_progress'
           END,
           started_at = COALESCE(game_team_round_state.started_at, NOW()),
           active_question_started_at = CASE
             WHEN game_team_round_state.status IN ('completed', 'out_of_credits')
               THEN game_team_round_state.active_question_started_at
             ELSE COALESCE(game_team_round_state.active_question_started_at, NOW())
           END,
           updated_at = NOW()`,
        [team.id, roundNumber, cfg.starting_credits]
      );

      return { ok: true as const, status: 200 as const };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_name,
      activity_type: "GAME_ROUND_ENTERED",
      round_number: 4,
      status: "info",
      details: { coding_round_number: roundNumber },
    });

    const bundle = await getParticipantCodingGamesBundle(team.id);
    return NextResponse.json({ ok: true, rounds: bundle });
  } catch (error) {
    console.error("Enter coding game error:", error);
    return NextResponse.json(
      { error: "Unable to enter game round." },
      { status: 500 }
    );
  }
}
