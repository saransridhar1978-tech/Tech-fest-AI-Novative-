import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  computeQuestionAvailablePoints,
  isConcludedGameStatus,
  MAX_ATTEMPTS_PER_QUESTION,
  syncCodingGamesToLeaderboard,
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

    if (
      !clientTimeout &&
      (!selectedOption || !["A", "B", "C", "D"].includes(selectedOption))
    ) {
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
        hint_cost: number;
        question_time_limit_sec: number | null;
        is_enabled: boolean;
      }>(
        `SELECT round_number, game_key, hint_cost, question_time_limit_sec, is_enabled
         FROM game_round_configs WHERE round_number = $1`,
        [roundNumber]
      );
      const cfg = cfgRes.rows[0];
      if (!cfg || !cfg.is_enabled) {
        return { error: "Round unavailable.", status: 403 as const };
      }

      const stateRes = await tx.query<{
        score_points: number;
        current_question_order: number;
        board_tile: number;
        status: string;
        deadline_at: string | null;
        bonus_seconds: number;
      }>(
        `SELECT score_points, current_question_order, board_tile,
                status, deadline_at, bonus_seconds
         FROM game_team_round_state
         WHERE team_id = $1 AND round_number = $2
         FOR UPDATE`,
        [team.id, roundNumber]
      );
      const state = stateRes.rows[0];

      if (!state || state.status === "locked") {
        return { error: "Enter the round first.", status: 403 as const };
      }
      if (isConcludedGameStatus(state.status)) {
        return {
          ok: true as const,
          status: 200 as const,
          already_solved: true,
          correct: state.status === "completed",
          round_timed_out: state.status === "timed_out",
          points_awarded: 0,
          score_points: state.score_points,
          shared_remaining_seconds: roundNumber === 3 ? 0 : null,
          round_completed: true,
          message:
            state.status === "timed_out"
              ? "Bomb Defuse time expired! Your earned score has been recorded."
              : "Round already completed!",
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

      const qpRes = await tx.query<{
        hint_used: boolean;
        is_solved: boolean;
        question_closed: boolean;
        attempts: number;
        timeouts: number;
        points_awarded: number;
      }>(
        `SELECT hint_used, is_solved, question_closed, attempts, timeouts, points_awarded
         FROM game_question_progress
         WHERE team_id = $1 AND question_id = $2`,
        [team.id, question.id]
      );
      const qp = qpRes.rows[0];

      if (question.question_order !== state.current_question_order) {
        if (qp?.is_solved || qp?.question_closed) {
          return {
            ok: true as const,
            status: 200 as const,
            already_solved: true,
            correct: Boolean(qp?.is_solved),
            points_awarded: 0,
            score_points: state.score_points,
            message: "Challenge already finished.",
          };
        }
        return {
          error: "Please answer your current active challenge first.",
          status: 400 as const,
        };
      }

      if (qp?.is_solved || qp?.question_closed || (qp?.attempts ?? 0) >= MAX_ATTEMPTS_PER_QUESTION) {
        return {
          ok: true as const,
          status: 200 as const,
          already_solved: true,
          correct: Boolean(qp?.is_solved),
          points_awarded: 0,
          score_points: state.score_points,
          message: "Challenge already finalized.",
        };
      }

      // Check shared server-authoritative 60s countdown ONLY for Bomb Defuse (Round 3)
      const nowMs = Date.now();
      const deadlineMs = state.deadline_at
        ? new Date(state.deadline_at).getTime()
        : null;
      const clockExpired =
        roundNumber === 3 && deadlineMs !== null && nowMs >= deadlineMs;
      const validClientTimeout =
        roundNumber === 3 &&
        clientTimeout &&
        (deadlineMs === null || nowMs >= deadlineMs - 1500);
      const isGameTimeout = clockExpired || validClientTimeout;

      const meta = question.checkpoint_meta || {};

      if (isGameTimeout) {
        await tx.query(
          `INSERT INTO game_question_progress (
             team_id, round_number, question_id, question_order,
             hint_used, is_solved, question_closed, attempts, timeouts, points_awarded
           ) VALUES ($1, $2, $3, $4, $5, FALSE, TRUE, $6, 1, 0)
           ON CONFLICT (team_id, question_id)
           DO UPDATE SET
             question_closed = TRUE,
             timeouts = game_question_progress.timeouts + 1,
             updated_at = NOW()`,
          [
            team.id,
            roundNumber,
            question.id,
            question.question_order,
            Boolean(qp?.hint_used),
            qp?.attempts ?? 0,
          ]
        );

        await tx.query(
          `INSERT INTO game_question_attempts (
             team_id, round_number, question_id, question_order,
             selected_option, is_correct, is_timeout, attempt_number,
             hint_used, credits_deducted, remaining_credits_after, points_awarded
           ) VALUES ($1, $2, $3, $4, $5, FALSE, TRUE, $6, $7, 0, 0, 0)`,
          [
            team.id,
            roundNumber,
            question.id,
            question.question_order,
            selectedOption,
            (qp?.attempts ?? 0) + 1,
            Boolean(qp?.hint_used),
          ]
        );

        await tx.query(
          `UPDATE game_team_round_state
           SET status = 'timed_out',
               timeouts_count = timeouts_count + 1,
               completed_at = COALESCE(completed_at, NOW()),
               updated_at = NOW()
           WHERE team_id = $1 AND round_number = $2`,
          [team.id, roundNumber]
        );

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

        return {
          ok: true as const,
          status: 200 as const,
          correct: false,
          is_timeout: true,
          round_timed_out: true,
          points_awarded: 0,
          score_points: state.score_points,
          shared_remaining_seconds: 0,
          deadline_at: state.deadline_at,
          round_completed: true,
          all_rounds_completed: true,
          checkpoint_meta: meta,
          message:
            "Time's up! The Bomb Defuse countdown hit 00:00. Your earned score has been saved!",
        };
      }

      const prevAttempts = qp?.attempts ?? 0;
      const hintUsed = Boolean(qp?.hint_used);
      const hintCost = Math.max(1, Number(cfg.hint_cost || 1));
      const isCorrect = selectedOption === question.correct_option.toUpperCase();

      const totalQRes = await tx.query<{ max_order: number | null }>(
        `SELECT MAX(question_order)::int AS max_order
         FROM game_questions WHERE round_number = $1 AND is_enabled = TRUE`,
        [roundNumber]
      );
      const maxOrder = totalQRes.rows[0]?.max_order ?? 5;

      const nextOrderRes = await tx.query<{ next_order: number | null }>(
        `SELECT MIN(question_order)::int AS next_order
         FROM game_questions
         WHERE round_number = $1 AND is_enabled = TRUE AND question_order > $2`,
        [roundNumber, question.question_order]
      );
      const nextOrder = nextOrderRes.rows[0]?.next_order ?? null;

      if (isCorrect) {
        const roundCompleted =
          nextOrder === null || question.question_order >= maxOrder;
        const awarded = computeQuestionAvailablePoints(
          roundNumber,
          question.points,
          hintUsed,
          prevAttempts,
          false,
          false,
          0,
          hintCost
        );

        const nextTile =
          roundNumber === 2
            ? Number(meta.pass_tile ?? (roundCompleted ? 30 : state.board_tile))
            : state.board_tile;

        await tx.query(
          `INSERT INTO game_question_progress (
             team_id, round_number, question_id, question_order,
             hint_used, is_solved, question_closed, attempts, points_awarded, solved_at
           ) VALUES ($1, $2, $3, $4, $5, TRUE, FALSE, $6, $7, NOW())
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
            hintUsed,
            prevAttempts + 1,
            awarded,
          ]
        );

        const sumRes = await tx.query<{ total: string }>(
          `SELECT COALESCE(SUM(points_awarded), 0)::text AS total
           FROM game_question_progress
           WHERE team_id = $1 AND round_number = $2`,
          [team.id, roundNumber]
        );
        const nextScore = Math.max(0, Number(sumRes.rows[0]?.total ?? 0));

        await tx.query(
          `INSERT INTO game_question_attempts (
             team_id, round_number, question_id, question_order,
             selected_option, is_correct, is_timeout, attempt_number,
             hint_used, credits_deducted, remaining_credits_after, points_awarded
           ) VALUES ($1, $2, $3, $4, $5, TRUE, FALSE, $6, $7, 0, 0, $8)`,
          [
            team.id,
            roundNumber,
            question.id,
            question.question_order,
            selectedOption,
            prevAttempts + 1,
            hintUsed,
            awarded,
          ]
        );

        // Bomb Defuse adds +5 seconds to the single shared deadline on every correct answer
        const defaultLimitMs = Number(cfg.question_time_limit_sec ?? 60) * 1000;
        const nextDeadlineIso =
          roundNumber === 3
            ? new Date(
                (deadlineMs ?? nowMs + defaultLimitMs) + 5_000
              ).toISOString()
            : null;

        await tx.query(
          `UPDATE game_team_round_state
           SET score_points = $3,
               current_question_order = $4,
               board_tile = $5,
               status = $6,
               deadline_at = CASE WHEN $8::timestamptz IS NOT NULL THEN $8::timestamptz ELSE deadline_at END,
               bonus_seconds = bonus_seconds + CASE WHEN $8::timestamptz IS NOT NULL THEN 5 ELSE 0 END,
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
            nextDeadlineIso,
          ]
        );

        if (roundCompleted && roundNumber < 3) {
          await tx.query(
            `INSERT INTO game_team_round_state (
               team_id, round_number, remaining_credits, score_points,
               current_question_order, board_tile, status
             ) VALUES ($1, $2, 10, 0, 1, 1, 'unlocked')
             ON CONFLICT (team_id, round_number) DO NOTHING`,
            [team.id, roundNumber + 1]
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

        const sharedRem =
          roundNumber === 3 && nextDeadlineIso
            ? Math.max(
                0,
                Math.ceil((new Date(nextDeadlineIso).getTime() - nowMs) / 1000)
              )
            : null;

        return {
          ok: true as const,
          status: 200 as const,
          correct: true,
          is_timeout: false,
          round_timed_out: false,
          question_closed: false,
          points_awarded: awarded,
          available_points: awarded,
          score_points: nextScore,
          next_question_order: nextOrder,
          board_tile: nextTile,
          checkpoint_meta: meta,
          round_completed: roundCompleted,
          all_rounds_completed: allEnded,
          bonus_seconds_added: roundNumber === 3 ? 5 : 0,
          deadline_at: nextDeadlineIso,
          shared_remaining_seconds: sharedRem,
          message: roundCompleted
            ? `Round ${roundNumber} Complete! Earned +${awarded} pt${awarded === 1 ? "" : "s"}!`
            : roundNumber === 3
            ? `Lock Disarmed! +${awarded} pts awarded & +5s added to timer!`
            : `Correct! +${awarded} pt${awarded === 1 ? "" : "s"} awarded!`,
        };
      }

      // Wrong Answer (Credits system removed — deducts directly from question's available points)
      const nextAttempt = prevAttempts + 1;
      const questionClosed = nextAttempt >= MAX_ATTEMPTS_PER_QUESTION;
      const roundCompleted =
        questionClosed && (nextOrder === null || question.question_order >= maxOrder);

      const availableAfter = computeQuestionAvailablePoints(
        roundNumber,
        question.points,
        hintUsed,
        nextAttempt,
        questionClosed,
        false,
        0,
        hintCost
      );

      const failTile =
        roundNumber === 2
          ? questionClosed
            ? Number(meta.checkpoint_tile ?? state.board_tile)
            : Math.max(1, Number(meta.fail_tile ?? Math.max(1, state.board_tile - 3)))
          : state.board_tile;

      await tx.query(
        `INSERT INTO game_question_progress (
           team_id, round_number, question_id, question_order,
           hint_used, is_solved, question_closed, attempts, timeouts, points_awarded
         ) VALUES ($1, $2, $3, $4, $5, FALSE, $6, 1, 0, 0)
         ON CONFLICT (team_id, question_id)
         DO UPDATE SET
           attempts = game_question_progress.attempts + 1,
           question_closed = game_question_progress.question_closed OR EXCLUDED.question_closed,
           updated_at = NOW()`,
        [
          team.id,
          roundNumber,
          question.id,
          question.question_order,
          hintUsed,
          questionClosed,
        ]
      );

      await tx.query(
        `INSERT INTO game_question_attempts (
           team_id, round_number, question_id, question_order,
           selected_option, is_correct, is_timeout, attempt_number,
           hint_used, credits_deducted, remaining_credits_after, points_awarded
         ) VALUES ($1, $2, $3, $4, $5, FALSE, FALSE, $6, $7, 0, 0, 0)`,
        [
          team.id,
          roundNumber,
          question.id,
          question.question_order,
          selectedOption,
          nextAttempt,
          hintUsed,
        ]
      );

      // Notice: NEVER touch deadline_at on wrong answers in Bomb Defuse!
      await tx.query(
        `UPDATE game_team_round_state
         SET wrong_attempts = wrong_attempts + 1,
             current_question_order = CASE
               WHEN $3::boolean THEN $4
               ELSE current_question_order
             END,
             board_tile = $5,
             status = $6,
             completed_at = CASE WHEN $7::boolean THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
             updated_at = NOW()
         WHERE team_id = $1 AND round_number = $2`,
        [
          team.id,
          roundNumber,
          questionClosed,
          roundCompleted ? question.question_order : nextOrder ?? question.question_order,
          failTile,
          roundCompleted ? "completed" : "in_progress",
          roundCompleted,
        ]
      );

      if (roundCompleted && roundNumber < 3) {
        await tx.query(
          `INSERT INTO game_team_round_state (
             team_id, round_number, remaining_credits, score_points,
             current_question_order, board_tile, status
           ) VALUES ($1, $2, 10, 0, 1, 1, 'unlocked')
           ON CONFLICT (team_id, round_number) DO NOTHING`,
          [team.id, roundNumber + 1]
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

      const sharedRem =
        roundNumber === 3 && deadlineMs
          ? Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000))
          : null;

      let feedbackMsg = "";
      if (questionClosed) {
        feedbackMsg =
          roundCompleted
            ? "3 wrong attempts — question closed (0 pts). Round finished!"
            : "3 wrong attempts — remaining points forfeited (0 pts). Advancing to next challenge!";
      } else if (roundNumber === 3) {
        const deductedStep = nextAttempt === 1 ? 1 : 2;
        feedbackMsg = `Incorrect! -${deductedStep} pt${deductedStep > 1 ? "s" : ""} from this question (${availableAfter}/${question.points} pts left, ${MAX_ATTEMPTS_PER_QUESTION - nextAttempt} attempt${MAX_ATTEMPTS_PER_QUESTION - nextAttempt === 1 ? "" : "s"} remaining). Timer keeps running!`;
      } else if (nextAttempt === 1) {
        feedbackMsg = `Incorrect! 0 pt penalty — ${availableAfter}/${question.points} pts still available (2 attempts left).`;
      } else {
        feedbackMsg = `Incorrect! -1 pt penalty — ${availableAfter}/${question.points} pt(s) available (Final attempt!).`;
      }

      return {
        ok: true as const,
        status: 200 as const,
        correct: false,
        is_timeout: false,
        round_timed_out: false,
        question_closed: questionClosed,
        attempts: nextAttempt,
        max_attempts: MAX_ATTEMPTS_PER_QUESTION,
        points_awarded: 0,
        available_points: availableAfter,
        score_points: state.score_points,
        next_question_order: questionClosed ? nextOrder : question.question_order,
        board_tile: failTile,
        checkpoint_meta: meta,
        round_completed: roundCompleted,
        all_rounds_completed: allEnded,
        deadline_at: state.deadline_at,
        shared_remaining_seconds: sharedRem,
        message: feedbackMsg,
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
          ? "GAME_ROUND_TIMEOUT"
          : "GAME_QUESTION_FAILED",
        round_number: 4,
        status: txResult.correct ? "success" : "failed",
        details: {
          coding_round_number: roundNumber,
          question_id: questionId,
          points_awarded: txResult.points_awarded,
          score_points: txResult.score_points,
        },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: team.id });
      publishRealtimeEvent("leaderboard_updated", { team_id: team.id });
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
