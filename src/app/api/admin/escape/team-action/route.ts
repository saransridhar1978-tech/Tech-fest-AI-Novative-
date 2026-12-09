import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

async function syncRound4ScoreForTeam(teamId: string, adminId: string) {
  const round4 = await dbQueryOne<{ id: string; max_score: number }>(
    `SELECT id, max_score FROM rounds WHERE round_number = 4`
  );
  if (!round4) return;

  const pts = await dbQueryOne<{ total: string }>(
    `SELECT COALESCE(SUM(points_earned), 0)::text AS total
     FROM team_progress WHERE team_id = $1`,
    [teamId]
  );
  const totalPts = Number(pts?.total ?? 0);

  await dbExecute(
    `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, awarded_by, updated_at)
     VALUES ($1, $2, $3, $4, 'Escape Room auto-calculated score', TRUE, $5, NOW())
     ON CONFLICT (team_id, round_id)
     DO UPDATE SET points = EXCLUDED.points, updated_at = NOW()`,
    [teamId, round4.id, totalPts, round4.max_score || 150, adminId]
  );
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");
    const teamId = String(body.teamId || "");
    const stageId = body.stageId ? String(body.stageId) : "";

    if (!teamId) {
      return NextResponse.json({ error: "teamId required" }, { status: 400 });
    }

    const stages = await dbQuery<{
      id: string;
      stage_order: number;
      points: number;
      is_enabled: boolean;
    }>(
      `SELECT id, stage_order, points, is_enabled
       FROM riddle_stages WHERE is_enabled = TRUE ORDER BY stage_order ASC`
    );

    if (action === "reset_team") {
      await dbExecute(`DELETE FROM team_progress WHERE team_id = $1`, [teamId]);
      await dbExecute(
        `UPDATE teams SET escape_started_at = NULL, escape_completed_at = NULL, updated_at = NOW() WHERE id = $1`,
        [teamId]
      );
      for (let i = 0; i < stages.length; i++) {
        await dbExecute(
          `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
           VALUES ($1, $2, $3, $4)`,
          [
            teamId,
            stages[i].id,
            i === 0 ? "unlocked" : "locked",
            i === 0 ? new Date().toISOString() : null,
          ]
        );
      }
      await syncRound4ScoreForTeam(teamId, admin.id);
      await recalculateLeaderboard();
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ESCAPE_TEAM_RESET",
        round_number: 4,
        status: "info",
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    if (!stageId) {
      return NextResponse.json({ error: "stageId required" }, { status: 400 });
    }

    const targetStage = stages.find((s) => s.id === stageId);
    if (!targetStage) {
      return NextResponse.json({ error: "Stage not found" }, { status: 404 });
    }

    if (action === "unlock_stage") {
      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
         VALUES ($1, $2, 'unlocked', NOW())
         ON CONFLICT (team_id, stage_id)
         DO UPDATE SET
           status = CASE WHEN team_progress.status = 'completed' THEN 'completed' ELSE 'unlocked' END,
           unlocked_at = COALESCE(team_progress.unlocked_at, NOW()),
           updated_at = NOW()`,
        [teamId, stageId]
      );
      await dbExecute(
        `UPDATE teams SET escape_started_at = COALESCE(escape_started_at, NOW()) WHERE id = $1`,
        [teamId]
      );
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId, stage_id: stageId });
      return NextResponse.json({ ok: true });
    }

    if (action === "approve_stage") {
      const existingProgress = await dbQueryOne<{ hint_used: boolean }>(
        `SELECT hint_used FROM team_progress WHERE team_id = $1 AND stage_id = $2`,
        [teamId, stageId]
      );
      const riddle = await dbQueryOne<{ hint_penalty: number }>(
        `SELECT hint_penalty FROM riddles WHERE stage_id = $1`,
        [stageId]
      );
      const penalty = existingProgress?.hint_used ? (riddle?.hint_penalty ?? 0) : 0;
      const earned = Math.max(0, targetStage.points - penalty);

      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status, points_earned, unlocked_at, completed_at, approved_by, updated_at)
         VALUES ($1, $2, 'completed', $3, NOW(), NOW(), $4, NOW())
         ON CONFLICT (team_id, stage_id)
         DO UPDATE SET
           status = 'completed',
           points_earned = $3,
           completed_at = NOW(),
           approved_by = $4,
           updated_at = NOW()`,
        [teamId, stageId, earned, admin.id]
      );

      // Unlock next stage or complete mission
      const idx = stages.findIndex((s) => s.id === stageId);
      const nextStage = idx >= 0 && idx + 1 < stages.length ? stages[idx + 1] : null;
      if (nextStage) {
        await dbExecute(
          `INSERT INTO team_progress (team_id, stage_id, status, unlocked_at)
           VALUES ($1, $2, 'unlocked', NOW())
           ON CONFLICT (team_id, stage_id)
           DO UPDATE SET
             status = CASE WHEN team_progress.status = 'completed' THEN 'completed' ELSE 'unlocked' END,
             unlocked_at = COALESCE(team_progress.unlocked_at, NOW()),
             updated_at = NOW()`,
          [teamId, nextStage.id]
        );
      } else {
        await dbExecute(
          `UPDATE teams SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW() WHERE id = $1`,
          [teamId]
        );
      }

      await syncRound4ScoreForTeam(teamId, admin.id);
      await recalculateLeaderboard();
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ESCAPE_STAGE_APPROVED",
        round_number: 4,
        status: "approved",
        details: { stage_id: stageId, earned },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId, stage_id: stageId });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin escape team action error:", error);
    return NextResponse.json(
      { error: "Failed to execute escape room action." },
      { status: 500 }
    );
  }
}
