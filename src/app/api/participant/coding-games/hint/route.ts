import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  computeQuestionAvailablePoints,
  isConcludedGameStatus,
  MAX_ATTEMPTS_PER_QUESTION,
} from "@/lib/coding-games-service";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const roundNumber = Number(body.round_number || 0);
    const questionId = String(body.question_id || "");

    if (![1, 2, 3].includes(roundNumber) || !questionId) {
      return NextResponse.json(
        { error: "round_number and question_id are required." },
        { status: 400 }
      );
    }

    const txResult = await dbTransaction(async (tx) => {
      await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [team.id]);

      const cfgRes = await tx.query<{
        hint_cost: number;
        is_enabled: boolean;
      }>(
        `SELECT hint_cost, is_enabled FROM game_round_configs WHERE round_number = $1`,
        [roundNumber]
      );
      const cfg = cfgRes.rows[0];
      if (!cfg || !cfg.is_enabled) {
        return { error: "Round unavailable.", status: 403 as const };
      }

      const stateRes = await tx.query<{
        current_question_order: number;
        status: string;
        deadline_at: string | null;
      }>(
        `SELECT current_question_order, status, deadline_at
         FROM game_team_round_state
         WHERE team_id = $1 AND round_number = $2
         FOR UPDATE`,
        [team.id, roundNumber]
      );
      const state = stateRes.rows[0];
      if (!state || state.status === "locked" || isConcludedGameStatus(state.status)) {
        return {
          error: "Round is not currently active for hints.",
          status: 403 as const,
        };
      }

      if (
        roundNumber === 3 &&
        state.deadline_at &&
        new Date(state.deadline_at).getTime() <= Date.now()
      ) {
        return {
          error: "Bomb Defuse countdown has reached 00:00.",
          status: 403 as const,
        };
      }

      const qRes = await tx.query<{
        id: string;
        question_order: number;
        points: number;
        hint_text: string;
      }>(
        `SELECT id, question_order, points, hint_text
         FROM game_questions
         WHERE id = $1 AND round_number = $2 AND is_enabled = TRUE`,
        [questionId, roundNumber]
      );
      const q = qRes.rows[0];
      if (!q || q.question_order !== state.current_question_order) {
        return {
          error: "Hints can only be unlocked for your current active question.",
          status: 400 as const,
        };
      }

      const qpRes = await tx.query<{
        hint_used: boolean;
        is_solved: boolean;
        question_closed: boolean;
        attempts: number;
        points_awarded: number;
      }>(
        `SELECT hint_used, is_solved, question_closed, attempts, points_awarded
         FROM game_question_progress
         WHERE team_id = $1 AND question_id = $2`,
        [team.id, q.id]
      );
      const qp = qpRes.rows[0];
      const attempts = qp?.attempts ?? 0;

      if (qp?.is_solved || qp?.question_closed || attempts >= MAX_ATTEMPTS_PER_QUESTION) {
        return {
          error: "Question is already finished.",
          status: 400 as const,
        };
      }

      const hintCost = Math.max(1, Number(cfg.hint_cost || 1));

      if (qp?.hint_used) {
        return {
          ok: true as const,
          status: 200 as const,
          already_used: true,
          hint_text: q.hint_text,
          points_deducted: 0,
          available_points: computeQuestionAvailablePoints(
            roundNumber,
            q.points,
            true,
            attempts,
            false,
            false,
            0,
            hintCost
          ),
        };
      }

      await tx.query(
        `UPDATE game_team_round_state
         SET hint_used_count = hint_used_count + 1,
             updated_at = NOW()
         WHERE team_id = $1 AND round_number = $2`,
        [team.id, roundNumber]
      );

      await tx.query(
        `INSERT INTO game_question_progress (
           team_id, round_number, question_id, question_order, hint_used
         ) VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (team_id, question_id)
         DO UPDATE SET
           hint_used = TRUE,
           updated_at = NOW()`,
        [team.id, roundNumber, q.id, q.question_order]
      );

      const availablePoints = computeQuestionAvailablePoints(
        roundNumber,
        q.points,
        true,
        attempts,
        false,
        false,
        0,
        hintCost
      );

      return {
        ok: true as const,
        status: 200 as const,
        already_used: false,
        hint_text: q.hint_text,
        points_deducted: hintCost,
        available_points: availablePoints,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json({ error: txResult.error }, { status: txResult.status });
    }

    if (!txResult.already_used) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "GAME_HINT_USED",
        round_number: 4,
        status: "info",
        details: {
          coding_round_number: roundNumber,
          question_id: questionId,
          points_deducted: txResult.points_deducted,
          available_points: txResult.available_points,
        },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: team.id });
    }

    return NextResponse.json({
      ok: true,
      already_used: txResult.already_used,
      hint_text: txResult.hint_text,
      points_deducted: txResult.points_deducted,
      available_points: txResult.available_points,
    });
  } catch (error) {
    console.error("Game hint error:", error);
    return NextResponse.json(
      { error: "Unable to unlock hint right now." },
      { status: 500 }
    );
  }
}
