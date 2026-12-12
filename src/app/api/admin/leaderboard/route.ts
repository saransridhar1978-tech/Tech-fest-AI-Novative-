import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();

    if (
      typeof body.results_published === "boolean" ||
      typeof body.winners_announced === "boolean" ||
      "announcement_message" in body
    ) {
      await dbExecute(
        `UPDATE event_settings
         SET results_published = COALESCE($1, results_published),
             winners_announced = COALESCE($2, winners_announced),
             announcement_message = CASE WHEN $3::boolean THEN $4 ELSE announcement_message END,
             updated_at = NOW()
         WHERE id = 1`,
        [
          typeof body.results_published === "boolean"
            ? body.results_published
            : null,
          typeof body.winners_announced === "boolean"
            ? body.winners_announced
            : null,
          "announcement_message" in body,
          body.announcement_message ?? null,
        ]
      );
      publishRealtimeEvent("event_settings_updated", {});
      publishRealtimeEvent("leaderboard_updated", {});
    }

    // Update a specific team's score for a specific round
    if (body.team_id && typeof body.round_number === "number" && typeof body.points === "number") {
      const round = await dbQueryOne<{ id: string; max_score: number }>(
        `SELECT id, max_score FROM rounds WHERE round_number = $1`,
        [body.round_number]
      );
      if (round) {
        await dbExecute(
          `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, awarded_by, updated_at)
           VALUES ($1, $2, $3, $4, $5, TRUE, $6, NOW())
           ON CONFLICT (team_id, round_id)
           DO UPDATE SET points = EXCLUDED.points, remarks = COALESCE(EXCLUDED.remarks, scores.remarks), is_released = TRUE, awarded_by = EXCLUDED.awarded_by, updated_at = NOW()`,
          [
            body.team_id,
            round.id,
            Math.max(0, Math.min(round.max_score || 100, body.points)),
            round.max_score || 40,
            body.remarks ?? "Updated via Admin Leaderboard",
            admin.id,
          ]
        );
        await recalculateLeaderboard();
      }
      const tRow = await dbQueryOne<{ team_code: string; team_name: string }>(
        `SELECT team_code, team_name FROM teams WHERE id = $1`,
        [body.team_id]
      );
      await logActivity({
        team_id: body.team_id,
        team_code: tRow?.team_code ?? null,
        team_name: tRow?.team_name ?? null,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "SCORE_UPDATED",
        round_number: body.round_number,
        status: "success",
        details: { points: body.points },
      });
    }

    // Mark winner / winner title
    if (body.winner_team_id) {
      await dbExecute(
        `UPDATE leaderboards
         SET is_winner = COALESCE($2, is_winner),
             winner_title = CASE WHEN $3::boolean THEN $4 ELSE winner_title END,
             updated_at = NOW()
         WHERE team_id = $1`,
        [
          body.winner_team_id,
          typeof body.is_winner === "boolean" ? body.is_winner : null,
          "winner_title" in body,
          body.winner_title ?? null,
        ]
      );
      publishRealtimeEvent("leaderboard_updated", {});
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin leaderboard PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update leaderboard." },
      { status: 500 }
    );
  }
}
