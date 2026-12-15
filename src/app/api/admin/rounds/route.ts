import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const subtitle = String(body.subtitle || "").trim() || null;
    const theme = String(body.theme || "").trim() || null;
    const topic = String(body.topic || "").trim() || null;
    const description = String(body.description || "").trim() || null;
    const rawType = String(body.round_type || "submission_image");
    const roundType = [
      "submission_image",
      "submission_video",
      "escape_room",
      "innovation_pitch",
    ].includes(rawType)
      ? rawType
      : "submission_image";

    if (!title) {
      return NextResponse.json(
        { error: "Round title is required." },
        { status: 400 }
      );
    }

    const durationSeconds = Math.max(
      60,
      Number(body.duration_seconds ?? 1800) || 1800
    );
    const maxFileSizeMb = Math.max(
      1,
      Number(body.max_file_size_mb ?? (roundType === "submission_video" ? 80 : 25)) || 25
    );
    const videoLimit =
      roundType === "submission_video"
        ? Math.max(5, Number(body.video_duration_limit_sec ?? 90) || 90)
        : null;
    const maxScore = Math.max(1, Number(body.max_score ?? 100) || 100);
    const isEnabled = body.is_enabled !== false;
    const submissionsOpen = body.submissions_open !== false;
    const allowedFormats =
      roundType === "submission_video"
        ? ["mp4", "webm", "mov"]
        : roundType === "innovation_pitch"
        ? ["pdf", "png", "jpg", "jpeg", "webp"]
        : roundType === "submission_image"
        ? ["png", "jpg", "jpeg", "webp"]
        : [];

    const outcome = await dbTransaction(async (tx) => {
      const maxRes = await tx.query<{ max_num: number | null }>(
        `SELECT MAX(round_number)::int AS max_num FROM rounds`
      );
      const requestedNum = Number(body.round_number || 0);
      const roundNumber =
        Number.isInteger(requestedNum) && requestedNum >= 1
          ? requestedNum
          : (maxRes.rows[0]?.max_num ?? 0) + 1;

      const existingNum = await tx.query<{ id: string }>(
        `SELECT id FROM rounds WHERE round_number = $1`,
        [roundNumber]
      );
      if (existingNum.rows[0]) {
        return {
          error: `Round ${roundNumber} already exists. Choose a different round number.`,
          status: 409 as const,
        };
      }

      const slug = `round-${roundNumber}-${crypto.randomBytes(2).toString("hex")}`;
      const inserted = await tx.query<{ id: string; round_number: number; title: string }>(
        `INSERT INTO rounds (
          round_number, slug, round_type, title, subtitle, theme, topic, description,
          is_enabled, is_active, submissions_open, allow_resubmission,
          duration_seconds, max_file_size_mb, allowed_formats, video_duration_limit_sec, max_score
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,FALSE,$10,FALSE,$11,$12,$13::jsonb,$14,$15)
        RETURNING *`,
        [
          roundNumber,
          slug,
          roundType,
          title,
          subtitle,
          theme,
          topic,
          description,
          isEnabled,
          submissionsOpen,
          durationSeconds,
          maxFileSizeMb,
          JSON.stringify(allowedFormats),
          videoLimit,
          maxScore,
        ]
      );

      const created = inserted.rows[0];
      await tx.query(
        `INSERT INTO timers (round_id, status, duration_seconds, remaining_seconds, auto_buzzer)
         VALUES ($1, 'idle', $2, $2, TRUE)
         ON CONFLICT (round_id) DO NOTHING`,
        [created.id, durationSeconds]
      );

      if (Array.isArray(body.instructions)) {
        for (let i = 0; i < body.instructions.length; i++) {
          const inst = body.instructions[i];
          if (!inst?.title && !inst?.content) continue;
          await tx.query(
            `INSERT INTO round_instructions (round_id, step_order, title, content)
             VALUES ($1, $2, $3, $4)`,
            [
              created.id,
              i + 1,
              String(inst.title || `Step ${i + 1}`),
              String(inst.content || ""),
            ]
          );
        }
      }

      return { created, status: 201 as const };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "ROUND_CREATED",
      round_number: outcome.created.round_number,
      status: "success",
      details: { title: outcome.created.title, round_type: roundType },
    });

    publishRealtimeEvent("round_updated", {
      round_id: outcome.created.id,
      round_number: outcome.created.round_number,
    });

    return NextResponse.json({ round: outcome.created }, { status: 201 });
  } catch (error) {
    console.error("Create round error:", error);
    return NextResponse.json(
      { error: "Failed to create competition round." },
      { status: 500 }
    );
  }
}
