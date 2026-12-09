import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const activityType = String(body.activity_type || "logical_riddle");
    const description = String(body.description || "").trim();
    const prompt = String(body.prompt || "").trim();
    const correctAnswer = String(body.correct_answer || "").trim();
    const hintText = String(body.hint_text || "").trim() || null;
    const hintEnabled = body.hint_enabled !== false;
    const hintPenalty = Number(body.hint_penalty ?? 5);
    const points = Number(body.points ?? 25);
    const timeLimit = Number(body.time_limit_seconds ?? 300);
    const options: string[] = Array.isArray(body.options)
      ? body.options.map((o: unknown) => String(o).trim()).filter(Boolean)
      : [];

    if (!title || !prompt) {
      return NextResponse.json(
        { error: "Stage title and riddle prompt are required." },
        { status: 400 }
      );
    }

    const maxOrderRes = await dbQueryOne<{ max_order: number | null }>(
      `SELECT MAX(stage_order)::int AS max_order FROM riddle_stages`
    );
    const stageOrder =
      typeof body.stage_order === "number"
        ? body.stage_order
        : (maxOrderRes?.max_order ?? 0) + 1;

    const requiresApproval =
      activityType === "physical_activity" || activityType === "comedy_challenge";

    const stage = await dbQueryOne<{ id: string }>(
      `INSERT INTO riddle_stages (
        stage_order, title, activity_type, description, points,
        time_limit_seconds, is_locked_by_admin, is_enabled, requires_admin_approval
      ) VALUES ($1,$2,$3,$4,$5,$6,FALSE,TRUE,$7)
      RETURNING *`,
      [
        stageOrder,
        title,
        activityType,
        description || title,
        points,
        timeLimit,
        requiresApproval,
      ]
    );

    if (!stage) {
      return NextResponse.json(
        { error: "Failed to create stage" },
        { status: 500 }
      );
    }

    await dbExecute(
      `INSERT INTO riddles (stage_id, prompt, options, correct_answer, hint_text, hint_enabled, hint_penalty)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)`,
      [
        stage.id,
        prompt,
        JSON.stringify(options),
        requiresApproval ? "ADMIN_APPROVED" : correctAnswer,
        hintText,
        hintEnabled,
        hintPenalty,
      ]
    );

    // Seed team_progress row for existing teams
    const teams = await dbQuery<{ id: string }>(`SELECT id FROM teams`);
    for (const t of teams) {
      await dbExecute(
        `INSERT INTO team_progress (team_id, stage_id, status)
         VALUES ($1, $2, $3)
         ON CONFLICT (team_id, stage_id) DO NOTHING`,
        [t.id, stage.id, stageOrder === 1 ? "unlocked" : "locked"]
      );
    }

    publishRealtimeEvent("escape_progress_updated", {});
    return NextResponse.json({ stage }, { status: 201 });
  } catch (error) {
    console.error("Create escape stage error:", error);
    return NextResponse.json(
      { error: "Failed to create escape stage." },
      { status: 500 }
    );
  }
}
