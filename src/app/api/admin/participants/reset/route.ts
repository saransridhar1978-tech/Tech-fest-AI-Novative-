import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, verifyOwnerReauth } from "@/lib/auth";
import { dbQuery, dbTransaction, type QueryResultRow } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import { deleteStoredFile } from "@/lib/storage";
import {
  clearAllParticipantData,
  getParticipantCleanupCounts,
} from "@/lib/participant-reset";

const REQUIRED_CONFIRMATION_PHRASE = "CLEAR PARTICIPANTS";
let resetInProgress = false;

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json(
      { error: "Forbidden: Super Admin (Owner) access required." },
      { status: 403 }
    );
  }

  try {
    const stats = await getParticipantCleanupCounts({
      query: async <T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]) => {
        const rows = await dbQuery<T>(sql, params);
        return { rows, rowCount: rows.length };
      },
    });
    const totalAffectedRows = Object.values(stats.cleanup).reduce(
      (sum, n) => sum + n,
      0
    );

    return NextResponse.json({
      cleanup: stats.cleanup,
      preserved: stats.preserved,
      submission_files_count: stats.submission_storage_paths.length,
      total_affected_rows: totalAffectedRows,
      confirmation_phrase: REQUIRED_CONFIRMATION_PHRASE,
    });
  } catch (error) {
    console.error("Participant reset preview error:", error);
    return NextResponse.json(
      { error: "Failed to load participant cleanup counts." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin"]);
  if (!admin) {
    return NextResponse.json(
      { error: "Forbidden: Only the Super Admin (Owner) can clear participant data." },
      { status: 403 }
    );
  }

  if (resetInProgress) {
    return NextResponse.json(
      { error: "A participant data reset is already in progress." },
      { status: 409 }
    );
  }

  try {
    const body = await req.json();
    const confirmation = String(body.confirmation || "").trim();
    if (confirmation !== REQUIRED_CONFIRMATION_PHRASE) {
      return NextResponse.json(
        {
          error: `Type exactly "${REQUIRED_CONFIRMATION_PHRASE}" to confirm clearing participant data.`,
        },
        { status: 400 }
      );
    }

    const reauth = await verifyOwnerReauth(
      admin,
      body.owner_password || req.headers.get("x-owner-reauth")
    );
    if (!reauth.ok) {
      return NextResponse.json(
        {
          error:
            reauth.reason === "invalid_password"
              ? "Incorrect Super Admin reauthentication password."
              : "Super Admin reauthentication is required before clearing participant data.",
          code: "OWNER_REAUTH_REQUIRED",
        },
        { status: reauth.reason === "invalid_password" ? 401 : 428 }
      );
    }

    resetInProgress = true;
    const preStats = await getParticipantCleanupCounts({
      query: async <T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]) => {
        const rows = await dbQuery<T>(sql, params);
        return { rows, rowCount: rows.length };
      },
    });

    const deleted = await dbTransaction(async (tx) => {
      return clearAllParticipantData(tx);
    });

    let filesRemoved = 0;
    let filesFailed = 0;
    for (const filePath of preStats.submission_storage_paths) {
      try {
        await deleteStoredFile(filePath);
        filesRemoved += 1;
      } catch {
        filesFailed += 1;
      }
    }

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "PARTICIPANT_DATA_CLEARED",
      status: "success",
      details: {
        deleted,
        files_removed: filesRemoved,
        files_failed: filesFailed,
      },
    });

    publishRealtimeEvent("team_updated", { reset: true });
    publishRealtimeEvent("leaderboard_updated", { reset: true });
    publishRealtimeEvent("submission_updated", { reset: true });

    const totalDeleted = Object.values(deleted).reduce((s, n) => s + n, 0);

    return NextResponse.json({
      ok: true,
      deleted,
      total_deleted: totalDeleted,
      files_removed: filesRemoved,
      files_failed: filesFailed,
      message: `Cleared ${totalDeleted} participant record(s) and ${filesRemoved} uploaded file(s). Admin accounts, questions, rounds, reference assets, and settings were preserved.`,
    });
  } catch (error) {
    console.error("Participant reset execution error:", error);
    return NextResponse.json(
      { error: "Failed to clear participant data." },
      { status: 500 }
    );
  } finally {
    resetInProgress = false;
  }
}
