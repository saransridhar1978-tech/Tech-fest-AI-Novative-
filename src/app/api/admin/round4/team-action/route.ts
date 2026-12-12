import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";
import { ROUND4_GAMES } from "@/lib/round4-games";

async function syncTeamRound4Score(teamId: string, adminId: string) {
  const round4 = await dbQueryOne<{ id: string; max_score: number }>(
    `SELECT id, max_score FROM rounds WHERE round_number = 4 OR round_type = 'escape_room' ORDER BY round_number DESC LIMIT 1`
  );
  if (!round4) return;

  const pts = await dbQueryOne<{ total: string }>(
    `SELECT COALESCE(SUM(score_awarded), 0)::text AS total
     FROM round4_challenge_progress WHERE team_id = $1`,
    [teamId]
  );
  const totalPts = Number(pts?.total ?? 0);

  await dbExecute(
    `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, awarded_by, updated_at)
     VALUES ($1, $2, $3, $4, 'Round 4 Four Games Score', TRUE, $5, NOW())
     ON CONFLICT (team_id, round_id)
     DO UPDATE SET points = EXCLUDED.points, max_points = EXCLUDED.max_points, updated_at = NOW()`,
    [teamId, round4.id, totalPts, round4.max_score || 200, adminId]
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
    const gameNumber = Number(body.gameNumber || 1);
    const challengeNumber = Number(body.challengeNumber || 1);

    if (!teamId) {
      return NextResponse.json({ error: "teamId required" }, { status: 400 });
    }

    if (action === "reset_team") {
      await dbExecute(`DELETE FROM round4_challenge_progress WHERE team_id = $1`, [teamId]);
      await dbExecute(
        `UPDATE teams SET escape_started_at = NULL, escape_completed_at = NULL, updated_at = NOW() WHERE id = $1`,
        [teamId]
      );
      await syncTeamRound4Score(teamId, admin.id);
      await recalculateLeaderboard();
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ROUND4_TEAM_RESET",
        round_number: 4,
        status: "info",
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    const gameMeta = ROUND4_GAMES.find((g) => g.game_number === gameNumber);
    if (!gameMeta) {
      return NextResponse.json({ error: "Invalid gameNumber" }, { status: 400 });
    }

    if (action === "unlock_game") {
      await dbExecute(
        `INSERT INTO round4_challenge_progress
           (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded)
         VALUES ($1, $2, $3, 1, 'unlocked', 0, 0)
         ON CONFLICT (team_id, game_number, challenge_number) DO NOTHING`,
        [teamId, gameMeta.game_number, gameMeta.game_key]
      );
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ROUND4_GAME_UNLOCKED_BY_ADMIN",
        round_number: 4,
        status: "info",
        details: { game_number: gameMeta.game_number },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    if (action === "complete_challenge") {
      const challengeMeta = gameMeta.challenges.find(
        (c) => c.challenge_number === challengeNumber
      );
      if (!challengeMeta) {
        return NextResponse.json({ error: "Invalid challengeNumber" }, { status: 400 });
      }
      await dbExecute(
        `INSERT INTO round4_challenge_progress
           (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded, completed_at)
         VALUES ($1, $2, $3, $4, 'completed', 1, $5, NOW())
         ON CONFLICT (team_id, game_number, challenge_number)
         DO UPDATE SET
           status = 'completed',
           score_awarded = GREATEST(round4_challenge_progress.score_awarded, EXCLUDED.score_awarded),
           completed_at = COALESCE(round4_challenge_progress.completed_at, NOW()),
           updated_at = NOW()`,
        [teamId, gameMeta.game_number, gameMeta.game_key, challengeNumber, challengeMeta.points]
      );

      const totalRow = await dbQueryOne<{ cnt: string }>(
        `SELECT COUNT(*) FILTER (WHERE status = 'completed')::text AS cnt
         FROM round4_challenge_progress WHERE team_id = $1`,
        [teamId]
      );
      if (Number(totalRow?.cnt ?? 0) >= 20) {
        await dbExecute(
          `UPDATE teams SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW() WHERE id = $1`,
          [teamId]
        );
      }

      await syncTeamRound4Score(teamId, admin.id);
      await recalculateLeaderboard();
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ROUND4_CHALLENGE_APPROVED_BY_ADMIN",
        round_number: 4,
        status: "success",
        details: { game_number: gameNumber, challenge_number: challengeNumber },
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin Round 4 team-action error:", error);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
