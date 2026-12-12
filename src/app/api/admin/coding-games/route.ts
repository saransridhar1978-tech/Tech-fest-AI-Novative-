import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, verifyOwnerReauth } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import { syncCodingGamesToLeaderboard } from "@/lib/coding-games-service";

export async function GET() {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [configs, questions, teamStates, questionProgress, recentAttempts] =
    await Promise.all([
      dbQuery(`SELECT * FROM game_round_configs ORDER BY round_number ASC`),
      dbQuery(
        `SELECT * FROM game_questions ORDER BY round_number ASC, question_order ASC`
      ),
      dbQuery(
        `SELECT g.*, t.team_name, t.team_code
         FROM game_team_round_state g
         JOIN teams t ON t.id = g.team_id
         ORDER BY t.team_code ASC, g.round_number ASC`
      ),
      dbQuery(
        `SELECT qp.*, gq.title AS question_title, gq.language
         FROM game_question_progress qp
         JOIN game_questions gq ON gq.id = qp.question_id
         ORDER BY qp.round_number ASC, qp.question_order ASC`
      ),
      dbQuery(
        `SELECT qa.*, t.team_name, t.team_code, gq.title AS question_title
         FROM game_question_attempts qa
         JOIN teams t ON t.id = qa.team_id
         JOIN game_questions gq ON gq.id = qa.question_id
         ORDER BY qa.created_at DESC
         LIMIT 100`
      ),
    ]);

  return NextResponse.json({
    configs,
    questions,
    team_states: teamStates,
    question_progress: questionProgress,
    recent_attempts: recentAttempts,
  });
}

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();

    // Update credit / penalty / timer settings (Super Admin ONLY for credit & penalty policy!)
    if (body.type === "round_config") {
      const roundNumber = Number(body.round_number || 0);
      if (![1, 2, 3].includes(roundNumber)) {
        return NextResponse.json({ error: "Invalid round_number" }, { status: 400 });
      }

      const touchesCreditsPolicy =
        "starting_credits" in body ||
        "hint_cost" in body ||
        "wrong_penalty" in body ||
        "timeout_penalty" in body ||
        "stop_on_zero_credits" in body;

      if (touchesCreditsPolicy && admin.role !== "super_admin") {
        return NextResponse.json(
          {
            error:
              "Forbidden: Only the Super Admin (Owner) can configure scoring and penalty rules.",
          },
          { status: 403 }
        );
      }

      if (touchesCreditsPolicy) {
        const reauth = await verifyOwnerReauth(
          admin,
          body.owner_password || req.headers.get("x-owner-reauth")
        );
        if (!reauth.ok) {
          return NextResponse.json(
            {
              error:
                reauth.reason === "invalid_password"
                  ? "Incorrect Super Admin reauthentication password."
                  : "Super Admin reauthentication required to update scoring penalty rules.",
              code: "OWNER_REAUTH_REQUIRED",
            },
            { status: reauth.reason === "invalid_password" ? 401 : 428 }
          );
        }
      }

      await dbExecute(
        `UPDATE game_round_configs
         SET title = COALESCE($2, title),
             description = COALESCE($3, description),
             starting_credits = COALESCE($4, starting_credits),
             hint_cost = COALESCE($5, hint_cost),
             wrong_penalty = COALESCE($6, wrong_penalty),
             timeout_penalty = COALESCE($7, timeout_penalty),
             question_time_limit_sec = CASE WHEN $8::boolean THEN $9::integer ELSE question_time_limit_sec END,
             stop_on_zero_credits = COALESCE($10, stop_on_zero_credits),
             is_enabled = COALESCE($11, is_enabled),
             updated_at = NOW()
         WHERE round_number = $1`,
        [
          roundNumber,
          body.title ? String(body.title).trim() : null,
          body.description ? String(body.description).trim() : null,
          body.starting_credits !== undefined
            ? Math.max(1, Number(body.starting_credits))
            : null,
          body.hint_cost !== undefined ? Math.max(0, Number(body.hint_cost)) : null,
          body.wrong_penalty !== undefined
            ? Math.max(0, Number(body.wrong_penalty))
            : null,
          body.timeout_penalty !== undefined
            ? Math.max(0, Number(body.timeout_penalty))
            : null,
          "question_time_limit_sec" in body,
          body.question_time_limit_sec !== null &&
          body.question_time_limit_sec !== undefined
            ? Math.max(10, Number(body.question_time_limit_sec))
            : null,
          typeof body.stop_on_zero_credits === "boolean"
            ? body.stop_on_zero_credits
            : null,
          typeof body.is_enabled === "boolean" ? body.is_enabled : null,
        ]
      );

      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "GAME_ROUND_CONFIG_UPDATED",
        round_number: 4,
        status: "success",
        details: { coding_round_number: roundNumber },
      });
      publishRealtimeEvent("round_updated", { coding_round_number: roundNumber });
      return NextResponse.json({ ok: true });
    }

    // Update or edit a question
    if (body.type === "question") {
      const qId = String(body.id || "");
      if (!qId) {
        return NextResponse.json({ error: "Question id required" }, { status: 400 });
      }
      const correct = body.correct_option
        ? String(body.correct_option).toUpperCase()
        : null;
      if (correct && !["A", "B", "C", "D"].includes(correct)) {
        return NextResponse.json(
          { error: "correct_option must be A, B, C, or D" },
          { status: 400 }
        );
      }
      await dbExecute(
        `UPDATE game_questions
         SET title = COALESCE($2, title),
             prompt = COALESCE($3, prompt),
             code_snippet = COALESCE($4, code_snippet),
             options = CASE WHEN $5::boolean THEN $6::jsonb ELSE options END,
             correct_option = COALESCE($7, correct_option),
             hint_text = COALESCE($8, hint_text),
             points = COALESCE($9, points),
             difficulty = COALESCE($10, difficulty),
             is_enabled = COALESCE($11, is_enabled),
             updated_at = NOW()
         WHERE id = $1`,
        [
          qId,
          body.title ? String(body.title).trim() : null,
          body.prompt ? String(body.prompt).trim() : null,
          body.code_snippet !== undefined ? String(body.code_snippet) : null,
          Array.isArray(body.options),
          JSON.stringify(Array.isArray(body.options) ? body.options : []),
          correct,
          body.hint_text ? String(body.hint_text).trim() : null,
          body.points !== undefined ? Math.max(1, Number(body.points)) : null,
          ["easy", "tricky"].includes(String(body.difficulty || ""))
            ? String(body.difficulty)
            : null,
          typeof body.is_enabled === "boolean" ? body.is_enabled : null,
        ]
      );
      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "GAME_QUESTION_UPDATED",
        round_number: 4,
        status: "success",
        details: { question_id: qId },
      });
      publishRealtimeEvent("escape_progress_updated", {});
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown update type" }, { status: 400 });
  } catch (error) {
    console.error("Admin coding games PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update game settings." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "create_question") {
      if (admin.role === "evaluator") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const roundNumber = Number(body.round_number || 1);
      const language =
        body.language === "java" || body.language === "python"
          ? body.language
          : roundNumber === 2
          ? "java"
          : "python";
      const title = String(body.title || "").trim();
      const prompt = String(body.prompt || "").trim();
      const codeSnippet = String(body.code_snippet || "");
      const options = Array.isArray(body.options) ? body.options : [];
      const correctOption = String(body.correct_option || "A").toUpperCase();
      const hintText = String(body.hint_text || "").trim();
      const points = Math.max(1, Number(body.points ?? (roundNumber === 3 ? 4 : 2)));
      const difficulty = body.difficulty === "tricky" ? "tricky" : "easy";

      if (!title || !prompt || !codeSnippet || options.length !== 4 || !hintText) {
        return NextResponse.json(
          { error: "Title, prompt, code snippet, 4 options, and hint are required." },
          { status: 400 }
        );
      }

      const maxRes = await dbQueryOne<{ max_o: number | null }>(
        `SELECT MAX(question_order)::int AS max_o FROM game_questions WHERE round_number = $1`,
        [roundNumber]
      );
      const nextOrder = (maxRes?.max_o ?? 0) + 1;
      if (nextOrder > 10) {
        return NextResponse.json(
          { error: "Maximum 10 questions per coding game round." },
          { status: 400 }
        );
      }

      const inserted = await dbQueryOne(
        `INSERT INTO game_questions (
           round_number, question_order, language, difficulty, title,
           prompt, code_snippet, options, correct_option, hint_text, points
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
         RETURNING *`,
        [
          roundNumber,
          nextOrder,
          language,
          difficulty,
          title,
          prompt,
          codeSnippet,
          JSON.stringify(options),
          correctOption,
          hintText,
          points,
        ]
      );
      publishRealtimeEvent("escape_progress_updated", {});
      return NextResponse.json({ question: inserted }, { status: 201 });
    }

    const teamId = String(body.teamId || "");
    const roundNumber = Number(body.roundNumber || 1);
    if (!teamId || ![1, 2, 3].includes(roundNumber)) {
      return NextResponse.json(
        { error: "teamId and roundNumber (1-3) are required." },
        { status: 400 }
      );
    }

    if (action === "unlock_round") {
      const cfg = await dbQueryOne<{ starting_credits: number }>(
        `SELECT starting_credits FROM game_round_configs WHERE round_number = $1`,
        [roundNumber]
      );
      await dbExecute(
        `INSERT INTO game_team_round_state (
           team_id, round_number, remaining_credits, score_points,
           current_question_order, board_tile, status
         ) VALUES ($1, $2, $3, 0, 1, 1, 'unlocked')
         ON CONFLICT (team_id, round_number)
         DO UPDATE SET
           status = CASE
             WHEN game_team_round_state.status = 'locked' THEN 'unlocked'
             ELSE game_team_round_state.status
           END,
           updated_at = NOW()`,
        [teamId, roundNumber, cfg?.starting_credits ?? 10]
      );
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_team_all" || action === "reset_team_round") {
      if (action === "reset_team_all") {
        await dbExecute(`DELETE FROM game_question_attempts WHERE team_id = $1`, [teamId]);
        await dbExecute(`DELETE FROM game_question_progress WHERE team_id = $1`, [teamId]);
        await dbExecute(`DELETE FROM game_team_round_state WHERE team_id = $1`, [teamId]);
        await dbExecute(
          `UPDATE teams SET escape_started_at = NULL, escape_completed_at = NULL, updated_at = NOW() WHERE id = $1`,
          [teamId]
        );
      } else {
        await dbExecute(
          `DELETE FROM game_question_attempts WHERE team_id = $1 AND round_number = $2`,
          [teamId, roundNumber]
        );
        await dbExecute(
          `DELETE FROM game_question_progress WHERE team_id = $1 AND round_number = $2`,
          [teamId, roundNumber]
        );
        await dbExecute(
          `DELETE FROM game_team_round_state WHERE team_id = $1 AND round_number = $2`,
          [teamId, roundNumber]
        );
      }
      await syncCodingGamesToLeaderboard(teamId);
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "CODING_GAME_PROGRESS_RESET",
        round_number: 4,
        status: "info",
        details: { action, coding_round_number: roundNumber },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin coding games POST error:", error);
    return NextResponse.json(
      { error: "Admin coding game action failed." },
      { status: 500 }
    );
  }
}
