import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";
import { awardTeamSecurityKey } from "@/lib/nexus-service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const sub = await dbQueryOne<{
      id: string;
      team_id: string;
      round_id: string;
      max_score: number;
      round_number: number;
      team_code: string;
      team_name: string;
    }>(
      `SELECT s.id, s.team_id, s.round_id, r.max_score, r.round_number, t.team_code, t.team_name
       FROM submissions s
       JOIN rounds r ON r.id = s.round_id
       JOIN teams t ON t.id = s.team_id
       WHERE s.id = $1`,
      [id]
    );

    if (!sub) {
      return NextResponse.json(
        { error: "Submission not found" },
        { status: 404 }
      );
    }

    const status =
      body.status && ["pending", "accepted", "rejected"].includes(body.status)
        ? body.status
        : null;
    const score =
      typeof body.score === "number"
        ? Math.max(0, Math.min(sub.max_score || 100, body.score))
        : null;

    await dbExecute(
      `UPDATE submissions
       SET status = COALESCE($2, status),
           score = COALESCE($3, score),
           evaluator_comment = CASE WHEN $4::boolean THEN $5 ELSE evaluator_comment END,
           marks_released = COALESCE($6, marks_released),
           allow_resubmit_override = COALESCE($7, allow_resubmit_override),
           evaluated_at = NOW(),
           evaluated_by = $8
       WHERE id = $1`,
      [
        id,
        status,
        score,
        "evaluator_comment" in body,
        body.evaluator_comment ?? null,
        typeof body.marks_released === "boolean" ? body.marks_released : null,
        typeof body.allow_resubmit_override === "boolean"
          ? body.allow_resubmit_override
          : null,
        admin.id,
      ]
    );

    if (score !== null || typeof body.marks_released === "boolean") {
      const latest = await dbQueryOne<{
        score: string;
        marks_released: boolean;
        evaluator_comment: string | null;
      }>(
        `SELECT score::text AS score, marks_released, evaluator_comment FROM submissions WHERE id = $1`,
        [id]
      );
      if (latest) {
        await dbExecute(
          `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, awarded_by, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
           ON CONFLICT (team_id, round_id)
           DO UPDATE SET
             points = EXCLUDED.points,
             remarks = EXCLUDED.remarks,
             is_released = EXCLUDED.is_released,
             awarded_by = EXCLUDED.awarded_by,
             updated_at = NOW()`,
          [
            sub.team_id,
            sub.round_id,
            Number(latest.score),
            sub.max_score || 100,
            latest.evaluator_comment,
            latest.marks_released,
            admin.id,
          ]
        );
      }
      await recalculateLeaderboard();
    }

    if (status === "accepted" && [1, 2, 3, 5].includes(sub.round_number)) {
      await awardTeamSecurityKey(
        sub.team_id,
        sub.round_number as 1 | 2 | 3 | 5,
        `Verified & approved by Admin (${admin.email})`
      );
    } else if (status === "rejected" && [1, 2, 3, 5].includes(sub.round_number)) {
      await dbExecute(
        `DELETE FROM team_security_keys WHERE team_id = $1 AND round_number = $2`,
        [sub.team_id, sub.round_number]
      );
    }

    await logActivity({
      team_id: sub.team_id,
      team_code: sub.team_code,
      team_name: sub.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "SUBMISSION_EVALUATED",
      round_number: sub.round_number,
      status: status || "info",
      details: { score, marks_released: body.marks_released },
    });

    publishRealtimeEvent("submission_updated", {
      submission_id: id,
      team_id: sub.team_id,
      round_id: sub.round_id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Evaluate submission error:", error);
    return NextResponse.json(
      { error: "Failed to evaluate submission." },
      { status: 500 }
    );
  }
}
