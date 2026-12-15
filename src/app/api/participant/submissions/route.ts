import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { computeLiveTimer, publishRealtimeEvent } from "@/lib/realtime";
import { deleteStoredFile, saveUploadedFile } from "@/lib/storage";
import {
  assertRoundUnlockedForTeam,
  awardTeamSecurityKey,
} from "@/lib/nexus-service";

const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
const VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const PITCH_MIMES = new Set(["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mov"]);
const PITCH_EXTS = new Set(["pdf", "png", "jpg", "jpeg", "webp"]);

function getAllowedForRound(roundNumber: number, roundType?: string | null) {
  if (roundType === "submission_video" || (!roundType && roundNumber === 2)) {
    return { mimes: VIDEO_MIMES, exts: VIDEO_EXTS, isVideo: true, isPitch: false };
  }
  if (roundType === "innovation_pitch" || (!roundType && roundNumber === 5)) {
    return { mimes: PITCH_MIMES, exts: PITCH_EXTS, isVideo: false, isPitch: true };
  }
  return { mimes: IMAGE_MIMES, exts: IMAGE_EXTS, isVideo: false, isPitch: false };
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");

    let roundNumber = 0;
    let title = "";
    let promptText = "";
    let explanation = "";
    let file: File | null = null;
    let preuploadedPath = "";
    let preuploadedName = "";
    let preuploadedMime = "";
    let preuploadedSize = 0;

    if (isJson) {
      const body = await req.json();
      roundNumber = Number(body.roundNumber || 0);
      title = String(body.title || "").trim();
      promptText = String(body.promptText || "").trim();
      explanation = String(body.explanation || "").trim();
      preuploadedPath = String(body.storagePath || "").trim();
      preuploadedName = String(body.fileName || "").trim();
      preuploadedMime = String(body.mimeType || "application/octet-stream").trim();
      preuploadedSize = Number(body.fileSize || 0);
    } else {
      const formData = await req.formData();
      roundNumber = Number(formData.get("roundNumber") || 0);
      title = String(formData.get("title") || "").trim();
      promptText = String(formData.get("promptText") || "").trim();
      explanation = String(formData.get("explanation") || "").trim();
      const rawFile = formData.get("file");
      file = rawFile instanceof File ? rawFile : null;
    }

    if (!Number.isInteger(roundNumber) || roundNumber < 1) {
      return NextResponse.json(
        { error: "Invalid submission round." },
        { status: 400 }
      );
    }

    if (!isJson && !file) {
      return NextResponse.json(
        { error: "Please attach a file to submit." },
        { status: 400 }
      );
    }
    if (isJson && (!preuploadedPath || !preuploadedName)) {
      return NextResponse.json(
        { error: "Missing uploaded storagePath or fileName." },
        { status: 400 }
      );
    }
    if (
      isJson &&
      !preuploadedPath.startsWith(`submissions/round-${roundNumber}/${team.team_code}/`)
    ) {
      return NextResponse.json(
        { error: "Invalid submission storage path for this team." },
        { status: 403 }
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
        { error: "This round is currently disabled by the administrator." },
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

    const portalSettings = await dbQueryOne<{ portal_config: { allow_submissions?: boolean } | null }>(
      `SELECT portal_config FROM event_settings WHERE id = 1`
    );
    if (portalSettings?.portal_config?.allow_submissions === false) {
      return NextResponse.json(
        { error: "Participant submissions are currently paused by the administrator." },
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
    if (allowed.isVideo && !title) {
      return NextResponse.json(
        { error: `Please enter a Video Title for Round ${roundNumber}.` },
        { status: 400 }
      );
    }
    if (allowed.isPitch && !title) {
      return NextResponse.json(
        { error: `Please enter an Innovation Pitch Title for Round ${roundNumber}.` },
        { status: 400 }
      );
    }
    if (!promptText) {
      return NextResponse.json(
        {
          error: allowed.isPitch
            ? `Please enter your AI Innovation Architecture & Summary for Round ${roundNumber}.`
            : `Please enter the original AI Prompt used for Round ${roundNumber}.`,
        },
        { status: 400 }
      );
    }

    const fileName = isJson ? preuploadedName : file!.name;
    const fileMime = (isJson ? preuploadedMime : file!.type).toLowerCase();
    const fileSize = isJson ? preuploadedSize : file!.size;

    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    const validMime = allowed.mimes.has(fileMime);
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
        { error: `File exceeds maximum limit of ${round.max_file_size_mb} MB.` },
        { status: 400 }
      );
    }

    const existing = await dbQueryOne<{
      id: string;
      file_path: string;
      allow_resubmit_override: boolean;
    }>(
      `SELECT id, file_path, allow_resubmit_override
       FROM submissions
       WHERE team_id = $1 AND round_id = $2
       ORDER BY submitted_at DESC LIMIT 1`,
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

    const storagePath = isJson
      ? preuploadedPath
      : await saveUploadedFile({
          bucket: "submissions",
          subFolder: `round-${roundNumber}/${team.team_code}`,
          originalName: fileName,
          mimeType: fileMime || "application/octet-stream",
          buffer: Buffer.from(await file!.arrayBuffer()),
        });

    if (existing) {
      await dbExecute(
        `UPDATE submissions
         SET title = $2,
             prompt_text = $3,
             explanation = $4,
             file_path = $5,
             file_name = $6,
             mime_type = $7,
             file_size = $8,
             status = 'pending',
             allow_resubmit_override = FALSE,
             submitted_at = NOW()
         WHERE id = $1`,
        [
          existing.id,
          title || null,
          promptText || null,
          explanation || null,
          storagePath,
          fileName,
          fileMime || "application/octet-stream",
          fileSize,
        ]
      );
      if (existing.file_path !== storagePath) {
        await deleteStoredFile(existing.file_path);
      }
    } else {
      await dbExecute(
        `INSERT INTO submissions
          (team_id, round_id, title, prompt_text, explanation, file_path, file_name, mime_type, file_size, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')`,
        [
          team.id,
          round.id,
          title || null,
          promptText || null,
          explanation || null,
          storagePath,
          fileName,
          fileMime || "application/octet-stream",
          fileSize,
        ]
      );
    }

    await dbExecute(
      `INSERT INTO team_round_access (team_id, round_number, status, entered_at, completed_at)
       VALUES ($1, $2, 'submitted', NOW(), NOW())
       ON CONFLICT (team_id, round_number)
       DO UPDATE SET status = 'submitted', completed_at = COALESCE(team_round_access.completed_at, NOW())`,
      [team.id, roundNumber]
    );

    let awardedKey = null;
    if ([1, 2, 3, 5].includes(roundNumber)) {
      awardedKey = await awardTeamSecurityKey(
        team.id,
        roundNumber as 1 | 2 | 3 | 5,
        `Round ${roundNumber} submission recorded`
      );
    }

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "participant",
      actor_identity: team.leader_name,
      activity_type: existing ? "SUBMISSION_UPDATED" : "SUBMISSION_UPLOADED",
      round_number: roundNumber,
      status: "success",
      details: {
        file_name: fileName,
        file_size: fileSize,
        title: title || null,
        awarded_key: awardedKey?.key_slug || null,
      },
    });

    publishRealtimeEvent("submission_updated", {
      team_id: team.id,
      round_id: round.id,
      round_number: roundNumber,
      awarded_key: awardedKey?.key_slug || null,
    });

    return NextResponse.json({
      ok: true,
      message: awardedKey
        ? `Submission recorded! ${awardedKey.key_name} unlocked for your Guardian Vault!`
        : "Submission uploaded and recorded securely!",
      awarded_key: awardedKey,
    });
  } catch (error) {
    console.error("Participant submission error:", error);
    return NextResponse.json(
      { error: "Failed to upload submission." },
      { status: 500 }
    );
  }
}
