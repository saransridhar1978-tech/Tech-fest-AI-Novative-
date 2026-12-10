import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

function normalizeAnswer(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "submit_answer");
    const stageId = String(body.stageId || "");

    const round4 = await dbQueryOne<{
      id: string;
      is_enabled: boolean;
      is_active: boolean;
      max_score: number;
    }>(`SELECT id, is_enabled, is_active, max_score FROM rounds WHERE round_number = 4`);

    if (!round4 || !round4.is_enabled) {
      return NextResponse.json(
        { error: "Round 4 (Escape Room) is currently disabled." },
        { status: 403 }
      );
    }
    if (
      team.authorized_round !== 4 ||
      (!round4.is_active && !team.room_verified)
    ) {
      return NextResponse.json(
        { error: "Enter a valid Round 4 Room ID or Event Key to access THE LAST HUMAN PROTOCOL." },
        { status: 403 }
      );
    }

    const stages = await dbQuery<{
      id: string;
      stage_order: number;
      title: string;
      activity_type: string;
      points: number;
      is_locked_by_admin: boolean;
      requires_admin_approval: boolean;
      correct_answer: string;
      hint_text: string | null;
      hint_enabled: boolean;
      hint_penalty: number;
      explanation: string | null;
    }>(
      `SELECT rs.id, rs.stage_order, rs.title, rs.activity_type, rs.points,
              rs.is_locked_by_admin, rs.requires_admin_approval,
              rd.correct_answer, rd.hint_text, rd.hint_enabled, rd.hint_penalty, rd.explanation
       FROM riddle_stages rs
       JOIN riddles rd ON rd.stage_id = rs.id
       WHERE rs.is_enabled = TRUE
       ORDER BY rs.stage_order ASC`
    );

    if (stages.length === 0) {
      return NextResponse.json(
        { error: "No Escape Room stages configured." },
        { status: 400 }
      );
    }

    if (action === "start") {
      await dbExecute(
        `UPDATE teams SET escape_started_at = COALESCE(escape_started_at, NOW()) WHERE id = $1`,
        [team.id]
      );
      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
         VALUES ($1, $2, 'unlocked', NOW())
         ON CONFLICT (team_id, stage_id)
         DO UPDATE SET
           status = CASE WHEN team_progress.status = 'locked' THEN 'unlocked' ELSE team_progress.status END,
           unlocked_at = COALESCE(team_progress.unlocked_at, NOW())`,
        [team.id, stages[0].id]
      );
      publishRealtimeEvent("escape_progress_updated", { team_id: team.id });
      return NextResponse.json({ ok: true });
    }

    const stageIdx = stages.findIndex((s) => s.id === stageId);
    if (stageIdx === -1) {
      return NextResponse.json({ error: "Stage not found." }, { status: 404 });
    }
    const stage = stages[stageIdx];

    if (stage.is_locked_by_admin) {
      return NextResponse.json(
        { error: "This stage is currently locked by an Administrator." },
        { status: 403 }
      );
    }

    // Ensure progress row exists (Stage 0 auto-unlocked on start/first interaction)
    await dbExecute(
      `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (team_id, stage_id) DO NOTHING`,
      [
        team.id,
        stage.id,
        stageIdx === 0 ? "unlocked" : "locked",
        stageIdx === 0 ? new Date().toISOString() : null,
      ]
    );

    const progress = await dbQueryOne<{
      id: string;
      status: string;
      attempts: number;
      hint_used: boolean;
    }>(
      `SELECT id, status, attempts, hint_used
       FROM team_progress WHERE team_id = $1 AND stage_id = $2`,
      [team.id, stage.id]
    );

    if (!progress || progress.status === "locked") {
      return NextResponse.json(
        { error: "This gate is still locked! Complete the previous stage first." },
        { status: 403 }
      );
    }

    if (progress.status === "completed") {
      return NextResponse.json({
        correct: true,
        already_completed: true,
        message: "This gate is already unlocked!",
      });
    }

    if (action === "hint") {
      if (!stage.hint_enabled || !stage.hint_text) {
        return NextResponse.json(
          { error: "Hints are disabled for this stage." },
          { status: 400 }
        );
      }
      await dbExecute(
        `UPDATE team_progress SET hint_used = TRUE, updated_at = NOW() WHERE id = $1`,
        [progress.id]
      );
      return NextResponse.json({
        hint_text: stage.hint_text,
        hint_penalty: stage.hint_penalty,
      });
    }

    // Submit answer or request moderator verification
    await dbExecute(
      `UPDATE teams SET escape_started_at = COALESCE(escape_started_at, NOW()) WHERE id = $1`,
      [team.id]
    );

    if (
      stage.requires_admin_approval ||
      stage.activity_type === "physical_activity" ||
      stage.activity_type === "comedy_challenge"
    ) {
      const note = String(body.answer || "Team ready for verification").trim();
      await dbExecute(
        `UPDATE team_progress
         SET status = 'awaiting_approval',
             attempts = attempts + 1,
             submitted_answer = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [progress.id, note]
      );
      publishRealtimeEvent("escape_progress_updated", {
        team_id: team.id,
        stage_id: stage.id,
        awaiting_approval: true,
      });
      return NextResponse.json({
        awaiting_approval: true,
        message:
          "Verification requested! Your Room Moderator will verify and unlock the next gate.",
      });
    }

    const answer = String(body.answer || "").trim();
    if (!answer) {
      return NextResponse.json(
        { error: "Please enter or select an answer." },
        { status: 400 }
      );
    }

    const acceptedVariants = stage.correct_answer
      .split("|")
      .map((v) => normalizeAnswer(v))
      .filter(Boolean);
    const normalizedUser = normalizeAnswer(answer);
    const isCorrect = acceptedVariants.includes(normalizedUser);

    if (!isCorrect) {
      await dbExecute(
        `UPDATE team_progress
         SET attempts = attempts + 1, submitted_answer = $2, updated_at = NOW()
         WHERE id = $1`,
        [progress.id, answer]
      );
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ESCAPE_STAGE_ATTEMPT",
        round_number: 4,
        status: "failed",
        details: { stage_order: stage.stage_order, stage_title: stage.title },
      });
      publishRealtimeEvent("escape_progress_updated", {
        team_id: team.id,
        stage_id: stage.id,
      });
      return NextResponse.json({
        correct: false,
        attempts: progress.attempts + 1,
        message: "NEXUS Barrier Held: Incorrect key or sequence. Check the clue carefully or request a hint.",
      });
    }

    // Correct answer!
    const penalty = progress.hint_used ? stage.hint_penalty : 0;
    const earned = Math.max(0, stage.points - penalty);

    await dbExecute(
      `UPDATE team_progress
       SET status = 'completed',
           attempts = attempts + 1,
           submitted_answer = $2,
           points_earned = $3,
           completed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [progress.id, answer, earned]
    );

    const nextStage =
      stageIdx + 1 < stages.length ? stages[stageIdx + 1] : null;
    let missionCompleted = false;

    if (nextStage) {
      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
         VALUES ($1, $2, 'unlocked', NOW())
         ON CONFLICT (team_id, stage_id)
         DO UPDATE SET
           status = CASE WHEN team_progress.status = 'completed' THEN 'completed' ELSE 'unlocked' END,
           unlocked_at = COALESCE(team_progress.unlocked_at, NOW()),
           updated_at = NOW()`,
        [team.id, nextStage.id]
      );
    } else {
      missionCompleted = true;
      await dbExecute(
        `UPDATE teams SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW() WHERE id = $1`,
        [team.id]
      );
      await dbExecute(
        `UPDATE team_round_access
         SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
         WHERE team_id = $1 AND round_number = 4`,
        [team.id]
      );
    }

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_name,
      activity_type: missionCompleted ? "ESCAPE_MISSION_COMPLETED" : "ESCAPE_STAGE_SOLVED",
      round_number: 4,
      status: "success",
      details: {
        stage_order: stage.stage_order,
        stage_title: stage.title,
        points_earned: earned,
        revealed_clue: stage.explanation ?? null,
      },
    });

    // Update Round 4 score in scores table & recalculate leaderboard
    const totalPts = await dbQueryOne<{ total: string }>(
      `SELECT COALESCE(SUM(points_earned), 0)::text AS total
       FROM team_progress WHERE team_id = $1`,
      [team.id]
    );
    await dbExecute(
      `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
       VALUES ($1, $2, $3, $4, 'Escape Room progress points', TRUE, NOW())
       ON CONFLICT (team_id, round_id)
       DO UPDATE SET points = EXCLUDED.points, updated_at = NOW()`,
      [team.id, round4.id, Number(totalPts?.total ?? 0), round4.max_score || 150]
    );
    await recalculateLeaderboard();

    publishRealtimeEvent("escape_progress_updated", {
      team_id: team.id,
      stage_id: stage.id,
      mission_completed: missionCompleted,
    });

    return NextResponse.json({
      correct: true,
      points_earned: earned,
      revealed_clue: stage.explanation ?? null,
      mission_completed: missionCompleted,
      next_stage_id: nextStage?.id ?? null,
      message: missionCompleted
        ? "MISSION COMPLETED! HUMAN CONTROL RESTORED!"
        : "Security Layer Breached! Clue revealed for the next stage.",
    });
  } catch (error) {
    console.error("Escape submit error:", error);
    return NextResponse.json(
      { error: "Failed to process Escape Room submission." },
      { status: 500 }
    );
  }
}
