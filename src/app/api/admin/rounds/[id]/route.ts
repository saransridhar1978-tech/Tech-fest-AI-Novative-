import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { deleteStoredFile } from "@/lib/storage";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const round = await dbQueryOne<{ id: string; round_number: number }>(
      `SELECT id, round_number FROM rounds WHERE id = $1`,
      [id]
    );
    if (!round) {
      return NextResponse.json({ error: "Round not found" }, { status: 404 });
    }

    if (body.is_active === true) {
      await dbExecute(`UPDATE rounds SET is_active = FALSE WHERE id <> $1`, [id]);
      await dbExecute(
        `UPDATE event_settings SET current_active_round = $1, updated_at = NOW() WHERE id = 1`,
        [round.round_number]
      );
    }

    const nextType =
      body.round_type &&
      [
        "submission_image",
        "submission_video",
        "escape_room",
        "innovation_pitch",
      ].includes(
        String(body.round_type)
      )
        ? String(body.round_type)
        : null;

    await dbExecute(
      `UPDATE rounds
       SET title = COALESCE($2, title),
           subtitle = COALESCE($3, subtitle),
           theme = COALESCE($4, theme),
           topic = COALESCE($5, topic),
           description = COALESCE($6, description),
           is_enabled = COALESCE($7, is_enabled),
           is_active = COALESCE($8, is_active),
           submissions_open = COALESCE($9, submissions_open),
           allow_resubmission = COALESCE($10, allow_resubmission),
           duration_seconds = COALESCE($11, duration_seconds),
           max_file_size_mb = COALESCE($12, max_file_size_mb),
           video_duration_limit_sec = COALESCE($13, video_duration_limit_sec),
           max_score = COALESCE($14, max_score),
           round_type = COALESCE($15, round_type),
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        body.title ?? null,
        body.subtitle ?? null,
        body.theme ?? null,
        body.topic ?? null,
        body.description ?? null,
        typeof body.is_enabled === "boolean" ? body.is_enabled : null,
        typeof body.is_active === "boolean" ? body.is_active : null,
        typeof body.submissions_open === "boolean" ? body.submissions_open : null,
        typeof body.allow_resubmission === "boolean"
          ? body.allow_resubmission
          : null,
        typeof body.duration_seconds === "number" ? body.duration_seconds : null,
        typeof body.max_file_size_mb === "number" ? body.max_file_size_mb : null,
        typeof body.video_duration_limit_sec === "number"
          ? body.video_duration_limit_sec
          : null,
        typeof body.max_score === "number" ? body.max_score : null,
        nextType,
      ]
    );

    if (typeof body.duration_seconds === "number") {
      await dbExecute(
        `UPDATE timers
         SET duration_seconds = $2,
             remaining_seconds = CASE WHEN status = 'idle' THEN $2 ELSE remaining_seconds END,
             updated_by = $3,
             updated_at = NOW()
         WHERE round_id = $1`,
        [id, body.duration_seconds, admin.id]
      );
    }

    if (Array.isArray(body.instructions)) {
      await dbExecute(`DELETE FROM round_instructions WHERE round_id = $1`, [id]);
      for (let i = 0; i < body.instructions.length; i++) {
        const inst = body.instructions[i];
        if (!inst?.title && !inst?.content) continue;
        await dbExecute(
          `INSERT INTO round_instructions (round_id, step_order, title, content)
           VALUES ($1, $2, $3, $4)`,
          [
            id,
            i + 1,
            String(inst.title || `Step ${i + 1}`),
            String(inst.content || ""),
          ]
        );
      }
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ROUND_UPDATED",
      round_number: round.round_number,
      status: "success",
      details: {
        is_active: body.is_active ?? undefined,
        is_enabled: body.is_enabled ?? undefined,
        submissions_open: body.submissions_open ?? undefined,
      },
    });

    publishRealtimeEvent("round_updated", {
      round_id: id,
      round_number: round.round_number,
    });
    publishRealtimeEvent("event_settings_updated", {});

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update round error:", error);
    return NextResponse.json(
      { error: "Failed to update round." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const round = await dbQueryOne<{ id: string; round_number: number; title: string }>(
      `SELECT id, round_number, title FROM rounds WHERE id = $1`,
      [id]
    );
    if (!round) {
      return NextResponse.json({ error: "Round not found" }, { status: 404 });
    }

    const subFiles = await dbQuery<{ file_path: string }>(
      `SELECT file_path FROM submissions WHERE round_id = $1`,
      [id]
    );
    for (const sf of subFiles) {
      if (sf.file_path) {
        await deleteStoredFile(sf.file_path).catch(() => {});
      }
    }

    const assetFiles = await dbQuery<{ storage_path: string }>(
      `SELECT storage_path FROM reference_images WHERE round_id = $1`,
      [id]
    );
    for (const af of assetFiles) {
      if (af.storage_path) {
        await deleteStoredFile(af.storage_path).catch(() => {});
      }
    }

    await dbExecute(`DELETE FROM rounds WHERE id = $1`, [id]);
    await recalculateLeaderboard();

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ROUND_DELETED",
      round_number: round.round_number,
      status: "info",
      details: { title: round.title },
    });

    publishRealtimeEvent("round_updated", { round_id: id });
    publishRealtimeEvent("event_settings_updated", {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete round error:", error);
    return NextResponse.json(
      { error: "Failed to delete round." },
      { status: 500 }
    );
  }
}
