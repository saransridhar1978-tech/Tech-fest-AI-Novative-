import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import {
  createSignedUploadTarget,
  isSupabaseStorageEnabled,
} from "@/lib/storage";

const ALLOWED_ASSET_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/svg+xml",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const roundId = String(body.roundId || "");
    const fileName = String(body.fileName || "");
    const mimeType = String(body.mimeType || "").toLowerCase();
    const fileSize = Number(body.fileSize || 0);

    if (!roundId || !fileName) {
      return NextResponse.json(
        { error: "roundId and fileName are required." },
        { status: 400 }
      );
    }

    const round = await dbQueryOne<{ id: string; round_number: number }>(
      `SELECT id, round_number FROM rounds WHERE id = $1`,
      [roundId]
    );
    if (!round) {
      return NextResponse.json({ error: "Round not found" }, { status: 404 });
    }

    if (!ALLOWED_ASSET_MIMES.has(mimeType)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${mimeType}` },
        { status: 400 }
      );
    }

    if (fileSize <= 0 || fileSize > 100 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Reference asset must be under 100 MB." },
        { status: 400 }
      );
    }

    if (!isSupabaseStorageEnabled()) {
      return NextResponse.json({ mode: "direct" });
    }

    const target = await createSignedUploadTarget({
      bucket: "reference-assets",
      subFolder: `round-${round.round_number}`,
      originalName: fileName,
    });

    return NextResponse.json({
      mode: "supabase_signed",
      ...target,
    });
  } catch (error) {
    console.error("Reference asset upload-url error:", error);
    return NextResponse.json(
      { error: "Failed to initialize asset upload." },
      { status: 500 }
    );
  }
}
