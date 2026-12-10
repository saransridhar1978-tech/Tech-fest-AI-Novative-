import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";
import type { EscapeGameConfig } from "@/lib/types";

function normalizeAnswer(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function validateRouteFinderPath(
  path: unknown,
  cfg: EscapeGameConfig
): { ok: boolean; reason?: string } {
  const rows = Number(cfg.rows ?? 5);
  const cols = Number(cfg.cols ?? 5);
  const start = cfg.start ?? [0, 0];
  const door = cfg.door ?? [rows - 1, cols - 1];
  const blockedSet = new Set(
    (cfg.blocked || []).map(([r, c]) => `${r},${c}`)
  );

  if (!Array.isArray(path) || path.length < 2) {
    return {
      ok: false,
      reason: "Move step-by-step from START to the Destination Door before unlocking!",
    };
  }

  for (let i = 0; i < path.length; i++) {
    const cell = path[i];
    if (
      !Array.isArray(cell) ||
      cell.length !== 2 ||
      typeof cell[0] !== "number" ||
      typeof cell[1] !== "number"
    ) {
      return { ok: false, reason: "Invalid coordinate in route path." };
    }
    const [r, c] = cell;
    if (r < 0 || r >= rows || c < 0 || c >= cols) {
      return { ok: false, reason: "Route stepped outside grid boundaries." };
    }
    if (blockedSet.has(`${r},${c}`)) {
      return {
        ok: false,
        reason: `Obstacle hit at [${r}, ${c}]! Avoid red firewall blocks.`,
      };
    }
    if (i > 0) {
      const [pr, pc] = path[i - 1] as [number, number];
      if (Math.abs(r - pr) + Math.abs(c - pc) !== 1) {
        return {
          ok: false,
          reason: "Invalid jump detected — move only to adjacent horizontal/vertical blocks.",
        };
      }
    }
  }

  const first = path[0] as [number, number];
  const last = path[path.length - 1] as [number, number];
  if (first[0] !== start[0] || first[1] !== start[1]) {
    return { ok: false, reason: "Route must begin at the START block." };
  }
  if (last[0] !== door[0] || last[1] !== door[1]) {
    return {
      ok: false,
      reason: `Reach the Destination Door at [${door[0]}, ${door[1]}] to unlock this level!`,
    };
  }
  return { ok: true };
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
    }>(
      `SELECT id, is_enabled, is_active, max_score
       FROM rounds
       WHERE (round_type = 'escape_room' OR round_number = 4)
       ORDER BY round_number DESC LIMIT 1`
    );

    if (!round4 || !round4.is_enabled) {
      return NextResponse.json(
        { error: "Round 4 interactive game is currently disabled." },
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
      game_config: EscapeGameConfig | null;
      correct_answer: string;
      hint_text: string | null;
      hint_enabled: boolean;
      hint_penalty: number;
      explanation: string | null;
    }>(
      `SELECT rs.id, rs.stage_order, rs.title, rs.activity_type, rs.points,
              rs.is_locked_by_admin, rs.requires_admin_approval, rs.game_config,
              rd.correct_answer, rd.hint_text, rd.hint_enabled, rd.hint_penalty, rd.explanation
       FROM riddle_stages rs
       JOIN riddles rd ON rd.stage_id = rs.id
       WHERE rs.is_enabled = TRUE
       ORDER BY rs.stage_order ASC`
    );

    if (stages.length === 0) {
      return NextResponse.json(
        { error: "No Round 4 levels configured." },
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
      return NextResponse.json({ error: "Level not found." }, { status: 404 });
    }
    const stage = stages[stageIdx];

    if (stage.is_locked_by_admin) {
      return NextResponse.json(
        { error: "This level is currently locked by an Administrator." },
        { status: 403 }
      );
    }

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
        { error: "This level is still locked! Complete the previous level first." },
        { status: 403 }
      );
    }

    if (progress.status === "completed") {
      return NextResponse.json({
        correct: true,
        already_completed: true,
        message: "This level is already completed!",
      });
    }

    if (action === "hint") {
      if (!stage.hint_enabled || !stage.hint_text) {
        return NextResponse.json(
          { error: "Hints are disabled for this level." },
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
        message: "Verification requested! An Administrator will approve and unlock the next level.",
      });
    }

    const answer = String(body.answer || "").trim();
    const cfg = (stage.game_config || {}) as EscapeGameConfig;

    // Interactive Route Finder path verification
    if (stage.activity_type === "route_finder" && cfg.start && cfg.door) {
      const pathCheck = validateRouteFinderPath(body.path, cfg);
      if (!pathCheck.ok) {
        await dbExecute(
          `UPDATE team_progress
           SET attempts = attempts + 1, submitted_answer = $2, updated_at = NOW()
           WHERE id = $1`,
          [progress.id, `ROUTE_FAIL:${answer || "no-answer"}`]
        );
        return NextResponse.json({
          correct: false,
          attempts: progress.attempts + 1,
          message: pathCheck.reason,
        });
      }
    }

    // Interactive Treasure Hunter coordinate verification
    let revealedTreasurePos: [number, number] | null = null;
    if (
      stage.activity_type === "treasure_hunter" &&
      Array.isArray(cfg.treasure_pos) &&
      cfg.treasure_pos.length === 2
    ) {
      const [tr, tc] = cfg.treasure_pos;
      const sel = body.selectedTile;
      if (
        !Array.isArray(sel) ||
        sel.length !== 2 ||
        Number(sel[0]) !== tr ||
        Number(sel[1]) !== tc
      ) {
        await dbExecute(
          `UPDATE team_progress
           SET attempts = attempts + 1, submitted_answer = $2, updated_at = NOW()
           WHERE id = $1`,
          [progress.id, `TILE:${JSON.stringify(sel)}|${answer}`]
        );
        return NextResponse.json({
          correct: false,
          attempts: progress.attempts + 1,
          message:
            "Empty tile! No Quantum Treasure Chest buried here — explore map landmarks for coordinate clues.",
        });
      }
      revealedTreasurePos = [tr, tc];
    }

    const acceptedVariants = stage.correct_answer
      .split("|")
      .map((v) => normalizeAnswer(v))
      .filter(Boolean);

    if (acceptedVariants.length > 0) {
      if (!answer) {
        return NextResponse.json(
          { error: "Please enter the door/chest riddle answer." },
          { status: 400 }
        );
      }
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
        return NextResponse.json({
          correct: false,
          attempts: progress.attempts + 1,
          message:
            stage.activity_type === "treasure_hunter"
              ? "Chest located, but that passphrase is wrong! Check the treasure riddle."
              : stage.activity_type === "route_finder"
              ? "Route reached the Door! Solve the lock code to swing the door open."
              : "Incorrect answer! Check the clues carefully or request a hint.",
        });
      }
    }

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
      [progress.id, answer || "PATH_VERIFIED", earned]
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
      activity_type: missionCompleted
        ? "ESCAPE_MISSION_COMPLETED"
        : "ESCAPE_STAGE_SOLVED",
      round_number: 4,
      status: "success",
      details: {
        stage_order: stage.stage_order,
        stage_title: stage.title,
        points_earned: earned,
        revealed_clue: stage.explanation ?? null,
      },
    });

    const totalPts = await dbQueryOne<{ total: string }>(
      `SELECT COALESCE(SUM(points_earned), 0)::text AS total
       FROM team_progress WHERE team_id = $1`,
      [team.id]
    );
    await dbExecute(
      `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
       VALUES ($1, $2, $3, $4, 'Round 4 Game Score', TRUE, NOW())
       ON CONFLICT (team_id, round_id)
       DO UPDATE SET points = EXCLUDED.points, updated_at = NOW()`,
      [team.id, round4.id, Number(totalPts?.total ?? 0), round4.max_score || 200]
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
      revealed_treasure_pos: revealedTreasurePos,
      mission_completed: missionCompleted,
      next_stage_id: nextStage?.id ?? null,
      message: missionCompleted
        ? "MISSION COMPLETED! ALL LEVELS CONQUERED!"
        : stage.activity_type === "treasure_hunter"
        ? "TREASURE UNLOCKED! Next game level opened!"
        : stage.activity_type === "route_finder"
        ? "DOOR OPENED! Route verified — next level unlocked!"
        : "Level Cleared! Clue revealed & next level unlocked.",
    });
  } catch (error) {
    console.error("Escape submit error:", error);
    return NextResponse.json(
      { error: "Failed to process Round 4 submission." },
      { status: 500 }
    );
  }
}
