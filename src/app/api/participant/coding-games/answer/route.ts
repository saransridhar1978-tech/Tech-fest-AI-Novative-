import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import { syncCodingGamesToLeaderboard } from "@/lib/coding-games-service";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const roundNumber = Number(body.round_number || 0);
    const questionId = String(body.question_id || "");
    const selectedOption = body.selected_option
      ? String(body.selected_option).trim().toUpperCase()
      : null;
    const clientTimeout = Boolean(body.timeout);

    if (![1, 2, 3].includes(roundNumber) || !questionId) {
      return NextResponse.json(
        { error: "round_number and question_id are required." },
        { status: 400 }
      );
    }

    if (!clientTimeout && (!selectedOption || !["A", "B", "C", "D"].includes(selectedOption))) {
      return NextResponse.json(
        { error: "Please select option A, B, C, or D." },
        { status: 400 }
      );
    }

    const txResult = await dbTransaction(async (tx) => {
      await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [team.id]);

      const cfgRes = await tx.query<{
        round_number: number;
        game_key: string;
        wrong_penalty: number;
        timeout_penalty: number;
        question_time_limit_sec: number | null;
        stop_on_zero_credits: boolean;
        is_enabled: boolean;
      }>(
        `SELECT round_number, game_key, wrong_penalty, timeout_penalty,
                question_time_limit_sec, stop_on_zero_credits, is_enabled
         FROM game_round_configs WHERE round_number = $1`,
        [roundNumber]
      );
      const cfg = cfgRes.rows[0];
      if (!cfg || !cfg.is_enabled) {
        return { error: "Round unavailable.", status: 403 as const };
      }

      const stateRes = await tx.query<{
        remaining_credits: number;
        score_points: number;
        current_question_order: number;
        board_tile: number;
        status: string;
        active_question_started_at: string | null;
      }>(
        `SELECT remaining_credits, score_points, current_question_order, board_tile,
                status, active_question_started_at
         FROM game_team_round_state
         WHERE team_id = $1 AND round_number = $2
         FOR UPDATE`,
        [team.id, roundNumber]
      );
      const state = stateRes.rows[0];

      if (!state || state.status === "locked") {
        return { error: "Enter the round first.", status: 403 as const };
      }
      if (state.status === "completed") {
        return {
          ok: true as const,
          status: 200 as const,
          already_solved: true,
          correct: true,
          points_awarded: 0,
          remaining_credits: state.remaining_credits,
          score_points: state.score_points,
          round_completed: true,
          message: "Round already completed!",
        };
      }
      if (
        state.status === "out_of_credits" ||
        (cfg.stop_on_zero_credits && state.remaining_credits <= 0)
      ) {
        return {
          error: "Zero credits remaining for this round. Final score has been recorded.",
          status: 403 as const,
        };
      }

      const qRes = await tx.query<{
        id: string;
        question_order: number;
        correct_option: string;
        points: number;
        checkpoint_meta: Record<string, unknown>;
      }>(
        `SELECT id, question_order, correct_option, points, checkpoint_meta
         FROM game_questions
         WHERE id = $1 AND round_number = $2 AND is_enabled = TRUE`,
        [questionId, roundNumber]
      );
      const question = qRes.rows[0];
      if (!question) {
        return { error: "Question not found.", status: 404 as const };
      }
      if (question.question_order !== state.current_question_order) {
        const qpCheck = await tx.query<{ is_solved: boolean }>(
          `SELECT is_solved FROM game_question_progress WHERE team_id = $1 AND question_id = $2`,
          [team.id, question.id]
        );
        if (qpCheck.rows[0]?.is_solved) {
          return {
            ok: true as const,
            status: 200 as const,
            already_solved: true,
            correct: true,
            points_awarded: 0,
            remaining_credits: state.remaining_credits,
            score_points: state.score_points,
            message: "Already solved! No duplicate reward awarded.",
          };
        }
        return {
          error: "Please answer your current active challenge first.",
          status: 400 as const,
        };
      }

      const qpRes = await tx.query<{
        hint_used: boolean;
        is_solved: boolean;
        attempts: number;
        timeouts: number;
      }>(
        `SELECT hint_used, is_solved, attempts, timeouts
         FROM game_question_progress
         WHERE team_id = $1 AND question_id = $2`,
        [team.id, question.id]
      );
      const qp = qpRes.rows[0];
      if (qp?.is_solved) {
        return {
          ok: true as const,
          status: 200 as const,
          already_solved: true,
          correct: true,
          points_awarded: 0,
          remaining_credits: state.remaining_credits,
          score_points: state.score_points,
          message: "Already solved! No duplicate reward awarded.",
        };
      }

      // Check server-side strict 30s timeout for Round 3 (with 2s network tolerance)
      let isTimeout = clientTimeout;
      if (
        !isTimeout &&
        cfg.question_time_limit_sec &&
        state.active_question_started_at
      ) {
        const elapsedSec =
          (Date.now() - new Date(state.active_question_started_at).getTime()) / 1000;
        if (elapsedSec > cfg.question_time_limit_sec + 2) {
          isTimeout = true;
        }
      }

      const isCorrect =
        !isTimeout && selectedOption === question.correct_option.toUpperCase();
      const attemptNum = (qp?.attempts ?? 0) + 1;

      const totalQRes = await tx.query<{ max_order: number | null; cnt: string }>(
        `SELECT MAX(question_order)::int AS max_order, COUNT(*)::text AS cnt
         FROM game_questions WHERE round_number = $1 AND is_enabled = TRUE`,
        [roundNumber]
      );
      const maxOrder = totalQRes.rows[0]?.max_order ?? 5;

      if (isCorrect) {
        const nextOrderRes = await tx.query<{ next_order: number | null }>(
          `SELECT MIN(question_order)::int AS next_order
           FROM game_questions
           WHERE round_number = $1 AND is_enabled = TRUE AND question_order > $2`,
          [roundNumber, question.question_order]
        );
        const nextOrder = nextOrderRes.rows[0]?.next_order ?? null;
        const roundCompleted = nextOrder === null || question.question_order >= maxOrder;

        const meta = question.checkpoint_meta || {};
        const nextTile =
          roundNumber === 2
            ? Number(meta.pass_tile ?? (roundCompleted ? 30 : state.board_tile))
            : state.board_tile;

        const nextScore = state.score_points + question.points;

        await tx.query(
          `INSERT INTO game_question_progress (
             team_id, round_number, question_id, question_order,
             hint_used, is_solved, attempts, points_awarded, solved_at
           ) VALUES ($1, $2, $3, $4, $5, TRUE, 1, $6, NOW())
           ON CONFLICT (team_id, question_id)
           DO UPDATE SET
             is_solved = TRUE,
             attempts = game_question_progress.attempts + 1,
             points_awarded = CASE
               WHEN game_question_progress.is_solved THEN game_question_progress.points_awarded
               ELSE EXCLUDED.points_awarded
             END,
             solved_at = COALESCE(game_question_progress.solved_at, NOW()),
             updated_at = NOW()`,
          [
            team.id,
            roundNumber,
            question.id,
            question.question_order,
            Boolean(qp?.hint_used),
            question.points,
          ]
        );

        await tx.query(
          `INSERT INTO game_question_attempts (
             team_id, round_number, question_id, question_order,
             selected_option, is_correct, is_timeout, attempt_number,
             hint_used, credits_deducted, remaining_credits_after, points_awarded
           ) VALUES ($1, $2, $3, $4, $5, TRUE, FALSE, $6, $7, 0, $8, $9)`,
          [
            team.id,
            roundNumber,
            question.id,
            question.question_order,
            selectedOption,
            attemptNum,
            Boolean(qp?.hint_used),
            state.remaining_credits,
            question.points,
          ]
        );

        await tx.query(
          `UPDATE game_team_round_state
           SET score_points = $3,
               current_question_order = $4,
               board_tile = $5,
               status = $6,
               active_question_started_at = CASE WHEN $7::boolean THEN NULL ELSE NOW() END,
               completed_at = CASE WHEN $7::boolean THEN NOW() ELSE completed_at END,
               updated_at = NOW()
           WHERE team_id = $1 AND round_number = $2`,
          [
            team.id,
            roundNumber,
            nextScore,
            roundCompleted ? question.question_order : nextOrder,
            nextTile,
            roundCompleted ? "completed" : "in_progress",
            roundCompleted,
          ]
        );

        // Unlock next game round when this round finishes
        if (roundCompleted && roundNumber < 3) {
          const nextRoundCfg = await tx.query<{ starting_credits: number }>(
            `SELECT starting_credits FROM game_round_configs WHERE round_number = $1`,
            [roundNumber + 1]
          );
          const nextCredits = nextRoundCfg.rows[0]?.starting_credits ?? 10;
          await tx.query(
            `INSERT INTO game_team_round_state (
               team_id, round_number, remaining_credits, score_points,
               current_question_order, board_tile, status
             ) VALUES ($1, $2, $3, 0, 1, 1, 'unlocked')
             ON CONFLICT (team_id, round_number) DO NOTHING`,
            [team.id, roundNumber + 1, nextCredits]
          );
        }

        const allEnded = roundCompleted && roundNumber === 3;
        if (allEnded) {
          await tx.query(
            `UPDATE teams
             SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW()
             WHERE id = $1`,
            [team.id]
          );
          await tx.query(
            `UPDATE team_round_access
             SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
             WHERE team_id = $1 AND round_number = 4`,
            [team.id]
          );
        }

        return {
          ok: true as const,
          status: 200 as const,
          correct: true,
          is_timeout: false,
          points_awarded: question.points,
          credits_deducted: 0,
          remaining_credits: state.remaining_credits,
          score_points: nextScore,
          next_question_order: nextOrder,
          board_tile: nextTile,
          checkpoint_meta: meta,
          round_completed: roundCompleted,
          all_rounds_completed: allEnded,
          message: roundCompleted
            ? `Round ${roundNumber} Complete! Earned +${question.points} pts!`
            : `Correct! +${question.points} score points awarded!`,
        };
      }

      // Wrong Answer OR 30s Timeout
      const configuredPenalty = isTimeout
        ? Math.max(0, Number(cfg.timeout_penalty ?? 1))
        : Math.max(0, Number(cfg.wrong_penalty ?? 1));
      const deducted = Math.min(state.remaining_credits, configuredPenalty);
      const nextCredits = Math.max(0, state.remaining_credits - deducted);
      const outOfCredits = nextCredits <= 0 && cfg.stop_on_zero_credits;

      const meta = question.checkpoint_meta || {};
      const failTile =
        roundNumber === 2
          ? Math.max(1, Number(meta.fail_tile ?? Math.max(1, state.board_tile - 3)))
          : state.board_tile;

      await tx.query(
        `INSERT INTO game_question_progress (
           team_id, round_number, question_id, question_order,
           hint_used, is_solved, attempts, timeouts, credits_spent
         ) VALUES ($1, $2, $3, $4, $5, FALSE, 1, $6, $7)
         ON CONFLICT (team_id, question_id)
         DO UPDATE SET
           attempts = game_question_progress.attempts + 1,
           timeouts = game_question_progress.timeouts + EXCLUDED.timeouts,
           credits_spent = game_question_progress.credits_spent + EXCLUDED.credits_spent,
           updated_at = NOW()`,
        [
          team.id,
          roundNumber,
          question.id,
          question.question_order,
          Boolean(qp?.hint_used),
          isTimeout ? 1 : 0,
          deducted,
        ]
      );

      await tx.query(
        `INSERT INTO game_question_attempts (
           team_id, round_number, question_id, question_order,
           selected_option, is_correct, is_timeout, attempt_number,
           hint_used, credits_deducted, remaining_credits_after, points_awarded
         ) VALUES ($1, $2, $3, $4, $5, FALSE, $6, $7, $8, $9, $10, 0)`,
        [
          team.id,
          roundNumber,
          question.id,
          question.question_order,
          selectedOption,
          isTimeout,
          attemptNum,
          Boolean(qp?.hint_used),
          deducted,
          nextCredits,
        ]
      );

      await tx.query(
        `UPDATE game_team_round_state
         SET remaining_credits = $3,
             wrong_attempts = wrong_attempts + $4,
             timeouts_count = timeouts_count + $5,
             board_tile = $6,
             status = $7,
             active_question_started_at = CASE WHEN $8::boolean THEN NULL ELSE NOW() END,
             completed_at = CASE WHEN $8::boolean THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
             updated_at = NOW()
         WHERE team_id = $1 AND round_number = $2`,
        [
          team.id,
          roundNumber,
          nextCredits,
          isTimeout ? 0 : 1,
          isTimeout ? 1 : 0,
          failTile,
          outOfCredits ? "out_of_credits" : "in_progress",
          outOfCredits,
        ]
      );

      if (outOfCredits && roundNumber < 3) {
        const nextRoundCfg = await tx.query<{ starting_credits: number }>(
          `SELECT starting_credits FROM game_round_configs WHERE round_number = $1`,
          [roundNumber + 1]
        );
        const nCred = nextRoundCfg.rows[0]?.starting_credits ?? 10;
        await tx.query(
          `INSERT INTO game_team_round_state (
             team_id, round_number, remaining_credits, score_points,
             current_question_order, board_tile, status
           ) VALUES ($1, $2, $3, 0, 1, 1, 'unlocked')
           ON CONFLICT (team_id, round_number) DO NOTHING`,
          [team.id, roundNumber + 1, nCred]
        );
      }

      if (outOfCredits && roundNumber === 3) {
        await tx.query(
          `UPDATE teams
           SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW()
           WHERE id = $1`,
          [team.id]
        );
      }

      return {
        ok: true as const,
        status: 200 as const,
        correct: false,
        is_timeout: isTimeout,
        points_awarded: 0,
        credits_deducted: deducted,
        remaining_credits: nextCredits,
        score_points: state.score_points,
        board_tile: failTile,
        checkpoint_meta: meta,
        out_of_credits: outOfCredits,
        question_time_limit_sec: cfg.question_time_limit_sec,
        message: outOfCredits
          ? isTimeout
            ? "Time's up & zero credits left! Your final score for this round has been recorded."
            : "Incorrect & zero credits left! Your final score for this round has been recorded."
          : isTimeout
          ? `Time's up! Harmless virtual blast — -${deducted} credit (${nextCredits} remaining). Try again!`
          : `Incorrect answer! -${deducted} credit (${nextCredits} remaining). Try again!`,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json({ error: txResult.error }, { status: txResult.status });
    }

    if (!("already_solved" in txResult)) {
      await syncCodingGamesToLeaderboard(team.id);
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: txResult.correct
          ? txResult.round_completed
            ? "GAME_ROUND_COMPLETED"
            : "GAME_QUESTION_SOLVED"
          : txResult.is_timeout
          ? "GAME_QUESTION_TIMEOUT"
          : "GAME_QUESTION_FAILED",
        round_number: 4,
        status: txResult.correct ? "success" : "failed",
        details: {
          coding_round_number: roundNumber,
          question_id: questionId,
          credits_deducted: txResult.credits_deducted,
          remaining_credits: txResult.remaining_credits,
          points_awarded: txResult.points_awarded,
        },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: team.id });
    }

    return NextResponse.json(txResult);
  } catch (error) {
    console.error("Game answer submit error:", error);
    return NextResponse.json(
      { error: "Failed to process game answer." },
      { status: 500 }
    );
  }
}
