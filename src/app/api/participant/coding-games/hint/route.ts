import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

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
        remaining_credits: number;
        current_question_order: number;
        status: string;
      }>(
        `SELECT remaining_credits, current_question_order, status
         FROM game_team_round_state
         WHERE team_id = $1 AND round_number = $2
         FOR UPDATE`,
        [team.id, roundNumber]
      );
      const state = stateRes.rows[0];
      if (
        !state ||
        state.status === "locked" ||
        state.status === "completed" ||
        state.status === "out_of_credits"
      ) {
        return {
          error: "Round is not currently active for hints.",
          status: 403 as const,
        };
      }

      const qRes = await tx.query<{
        id: string;
        question_order: number;
        hint_text: string;
      }>(
        `SELECT id, question_order, hint_text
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

      const qpRes = await tx.query<{ hint_used: boolean; is_solved: boolean }>(
        `SELECT hint_used, is_solved FROM game_question_progress
         WHERE team_id = $1 AND question_id = $2`,
        [team.id, q.id]
      );
      const qp = qpRes.rows[0];

      if (qp?.hint_used) {
        return {
          ok: true as const,
          status: 200 as const,
          already_used: true,
          hint_text: q.hint_text,
          credits_deducted: 0,
          remaining_credits: state.remaining_credits,
        };
      }

      const cost = Math.max(0, Number(cfg.hint_cost || 3));
      if (state.remaining_credits < cost) {
        return {
          error: `Insufficient credits! Need ${cost} credits for a hint, but you only have ${state.remaining_credits}.`,
          status: 400 as const,
        };
      }

      const nextCredits = Math.max(0, state.remaining_credits - cost);

      await tx.query(
        `UPDATE game_team_round_state
         SET remaining_credits = $3,
             hint_used_count = hint_used_count + 1,
             updated_at = NOW()
         WHERE team_id = $1 AND round_number = $2`,
        [team.id, roundNumber, nextCredits]
      );

      await tx.query(
        `INSERT INTO game_question_progress (
           team_id, round_number, question_id, question_order,
           hint_used, credits_spent
         ) VALUES ($1, $2, $3, $4, TRUE, $5)
         ON CONFLICT (team_id, question_id)
         DO UPDATE SET
           hint_used = TRUE,
           credits_spent = game_question_progress.credits_spent + EXCLUDED.credits_spent,
           updated_at = NOW()`,
        [team.id, roundNumber, q.id, q.question_order, cost]
      );

      return {
        ok: true as const,
        status: 200 as const,
        already_used: false,
        hint_text: q.hint_text,
        credits_deducted: cost,
        remaining_credits: nextCredits,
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
          credits_deducted: txResult.credits_deducted,
          remaining_credits: txResult.remaining_credits,
        },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: team.id });
    }

    return NextResponse.json({
      ok: true,
      already_used: txResult.already_used,
      hint_text: txResult.hint_text,
      credits_deducted: txResult.credits_deducted,
      remaining_credits: txResult.remaining_credits,
    });
  } catch (error) {
    console.error("Game hint error:", error);
    return NextResponse.json(
      { error: "Unable to unlock hint right now." },
      { status: 500 }
    );
  }
}
