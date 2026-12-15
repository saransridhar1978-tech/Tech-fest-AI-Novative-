import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { computeLiveTimer } from "@/lib/realtime";
import {
  createSignedUploadTarget,
  isSupabaseStorageEnabled,
} from "@/lib/storage";
import { assertRoundUnlockedForTeam } from "@/lib/nexus-service";

const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const PITCH_MIMES = new Set(["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mov"]);
const PITCH_EXTS = new Set(["pdf", "png", "jpg", "jpeg", "webp"]);

function getAllowedForRound(roundNumber: number, roundType?: string | null) {
  if (roundType === "submission_video" || (!roundType && roundNumber === 2)) {
    return { mimes: VIDEO_MIMES, exts: VIDEO_EXTS };
  }
  if (roundType === "innovation_pitch" || (!roundType && roundNumber === 5)) {
    return { mimes: PITCH_MIMES, exts: PITCH_EXTS };
  }
  return { mimes: IMAGE_MIMES, exts: IMAGE_EXTS };
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const roundNumber = Number(body.roundNumber || 0);
    const fileName = String(body.fileName || "");
    const mimeType = String(body.mimeType || "").toLowerCase();
    const fileSize = Number(body.fileSize || 0);

    if (!Number.isInteger(roundNumber) || roundNumber < 1 || !fileName) {
      return NextResponse.json(
        { error: "Valid roundNumber and fileName are required." },
        { status: 400 }
      );
    }

    const round = await dbQueryOne<{
      id: string;
      round_number: number;
      round_type: string | null;
      is_enabled: boolean;
      is_active: boolean;
      submissions_open: boolean;
      allow_resubmission: boolean;
      max_file_size_mb: number;
    }>(
      `SELECT id, round_number, round_type, is_enabled, is_active, submissions_open, allow_resubmission, max_file_size_mb
       FROM rounds WHERE round_number = $1`,
      [roundNumber]
    );

    if (!round || !round.is_enabled) {
      return NextResponse.json(
        { error: "This round is currently disabled." },
        { status: 403 }
      );
    }

    const seqGate = await assertRoundUnlockedForTeam(team.id, roundNumber);
    if (!seqGate.unlocked) {
      return NextResponse.json(
        { error: seqGate.reason || "Complete previous chapters first to unlock this round." },
        { status: 403 }
      );
    }

    const timerRow = await dbQueryOne<{
      id: string;
      round_id: string;
      status: "idle" | "running" | "paused" | "ended";
      duration_seconds: number;
      remaining_seconds: number;
      started_at: string | null;
      paused_at: string | null;
      ends_at: string | null;
      buzzer_triggered_at: string | null;
      buzzer_count: number;
      auto_buzzer: boolean;
      buzzer_message: string | null;
      updated_at: string;
    }>(`SELECT * FROM timers WHERE round_id = $1`, [round.id]);

    if (timerRow) {
      const liveTimer = computeLiveTimer(timerRow);
      if (
        timerRow.status === "ended" ||
        (timerRow.status === "running" && liveTimer.computed_remaining_seconds <= 0)
      ) {
        await dbExecute(
          `UPDATE timers SET status = 'ended', remaining_seconds = 0, updated_at = NOW() WHERE id = $1`,
          [timerRow.id]
        );
        await dbExecute(
          `UPDATE rounds SET submissions_open = FALSE, updated_at = NOW() WHERE id = $1`,
          [round.id]
        );
        return NextResponse.json(
          { error: "Time has expired! Submissions are automatically closed." },
          { status: 403 }
        );
      }
    }

    if (!round.submissions_open) {
      return NextResponse.json(
        { error: "Submissions are currently closed by the Arena Admin." },
        { status: 403 }
      );
    }

    const allowed = getAllowedForRound(roundNumber, round.round_type);
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    const validMime = allowed.mimes.has(mimeType);
    const validExt = allowed.exts.has(ext);
    if (!validMime && !validExt) {
      return NextResponse.json(
        {
          error: `Unsupported file format. Allowed formats: ${Array.from(allowed.exts)
            .join(", ")
            .toUpperCase()}`,
        },
        { status: 400 }
      );
    }

    const maxBytes = (round.max_file_size_mb || 25) * 1024 * 1024;
    if (fileSize <= 0 || fileSize > maxBytes) {
      return NextResponse.json(
        { error: `File must be between 1 byte and ${round.max_file_size_mb} MB.` },
        { status: 400 }
      );
    }

    const existing = await dbQueryOne<{
      id: string;
      allow_resubmit_override: boolean;
    }>(
      `SELECT id, allow_resubmit_override FROM submissions
       WHERE team_id = $1 AND round_id = $2 ORDER BY submitted_at DESC LIMIT 1`,
      [team.id, round.id]
    );

    if (
      existing &&
      !round.allow_resubmission &&
      !existing.allow_resubmit_override
    ) {
      return NextResponse.json(
        {
          error:
            "Your team has already submitted for this round. Contact an Admin to enable resubmission.",
        },
        { status: 409 }
      );
    }

    if (!isSupabaseStorageEnabled()) {
      return NextResponse.json({ mode: "direct" });
    }

    const target = await createSignedUploadTarget({
      bucket: "submissions",
      subFolder: `round-${roundNumber}/${team.team_code}`,
      originalName: fileName,
    });

    return NextResponse.json({
      mode: "supabase_signed",
      ...target,
    });
  } catch (error) {
    console.error("Create submission upload URL error:", error);
    return NextResponse.json(
      { error: "Failed to initialize upload target." },
      { status: 500 }
    );
  }
}
