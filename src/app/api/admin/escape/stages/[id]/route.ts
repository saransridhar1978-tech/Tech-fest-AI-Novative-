import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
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

    const existing = await dbQueryOne(`SELECT id FROM riddle_stages WHERE id = $1`, [
      id,
    ]);
    if (!existing) {
      return NextResponse.json({ error: "Stage not found" }, { status: 404 });
    }

    const requiresApproval =
      body.activity_type === "physical_activity" ||
      body.activity_type === "comedy_challenge";

    const nextDifficulty =
      body.difficulty &&
      ["easy", "medium", "hard", "expert"].includes(String(body.difficulty))
        ? String(body.difficulty)
        : null;

    const hasGameConfig = Boolean(
      body.game_config && typeof body.game_config === "object"
    );

    await dbExecute(
      `UPDATE riddle_stages
       SET stage_order = COALESCE($2, stage_order),
           title = COALESCE($3, title),
           activity_type = COALESCE($4, activity_type),
           difficulty = COALESCE($5, difficulty),
           description = COALESCE($6, description),
           points = COALESCE($7, points),
           time_limit_seconds = COALESCE($8, time_limit_seconds),
           is_locked_by_admin = COALESCE($9, is_locked_by_admin),
           is_enabled = COALESCE($10, is_enabled),
           requires_admin_approval = COALESCE($11, requires_admin_approval),
           game_config = CASE WHEN $12::boolean THEN $13::jsonb ELSE game_config END,
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        typeof body.stage_order === "number" ? body.stage_order : null,
        body.title ?? null,
        body.activity_type ?? null,
        nextDifficulty,
        body.description ?? null,
        typeof body.points === "number" ? body.points : null,
        typeof body.time_limit_seconds === "number"
          ? body.time_limit_seconds
          : null,
        typeof body.is_locked_by_admin === "boolean"
          ? body.is_locked_by_admin
          : null,
        typeof body.is_enabled === "boolean" ? body.is_enabled : null,
        body.activity_type ? requiresApproval : null,
        hasGameConfig,
        JSON.stringify(hasGameConfig ? body.game_config : {}),
      ]
    );

    await dbExecute(
      `UPDATE riddles
       SET prompt = COALESCE($2, prompt),
           options = CASE WHEN $3::boolean THEN $4::jsonb ELSE options END,
           correct_answer = COALESCE($5, correct_answer),
           hint_text = CASE WHEN $6::boolean THEN $7 ELSE hint_text END,
           hint_enabled = COALESCE($8, hint_enabled),
           hint_penalty = COALESCE($9, hint_penalty),
           explanation = CASE WHEN $10::boolean THEN $11 ELSE explanation END,
           updated_at = NOW()
       WHERE stage_id = $1`,
      [
        id,
        body.prompt ?? null,
        Array.isArray(body.options),
        JSON.stringify(Array.isArray(body.options) ? body.options : []),
        body.correct_answer ?? null,
        "hint_text" in body,
        body.hint_text ?? null,
        typeof body.hint_enabled === "boolean" ? body.hint_enabled : null,
        typeof body.hint_penalty === "number" ? body.hint_penalty : null,
        "explanation" in body,
        body.explanation ?? null,
      ]
    );

    publishRealtimeEvent("escape_progress_updated", { stage_id: id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update escape stage error:", error);
    return NextResponse.json(
      { error: "Failed to update stage." },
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

  const { id } = await context.params;
  await dbExecute(`DELETE FROM riddle_stages WHERE id = $1`, [id]);
  publishRealtimeEvent("escape_progress_updated", { stage_id: id });
  return NextResponse.json({ ok: true });
}
