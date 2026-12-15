import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, getAuthenticatedParticipant } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import {
  createSignedDownloadUrl,
  isSupabaseStorageEnabled,
  readStoredFile,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

function guessMimeType(filePath: string, fallback?: string): string {
  if (fallback) return fallback;
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  return "application/octet-stream";
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: pathSegments } = await context.params;
    const storagePath = pathSegments.join("/");

    if (!storagePath || storagePath.includes("..")) {
      return NextResponse.json({ error: "Invalid path" }, { status: 400 });
    }

    const admin = await getAuthenticatedAdmin();
    const participant = admin ? null : await getAuthenticatedParticipant();

    if (!admin && !participant) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bucket = pathSegments[0];

    if (bucket === "submissions") {
      const submission = await dbQueryOne<{
        id: string;
        team_id: string;
        mime_type: string;
        file_name: string;
      }>(
        `SELECT id, team_id, mime_type, file_name FROM submissions WHERE file_path = $1`,
        [storagePath]
      );

      if (!submission) {
        return NextResponse.json(
          { error: "Submission file not found" },
          { status: 404 }
        );
      }

      if (!admin && participant && submission.team_id !== participant.id) {
        return NextResponse.json(
          { error: "Forbidden: cannot access another team's submission" },
          { status: 403 }
        );
      }

      const isDownload = req.nextUrl.searchParams.get("download") === "1";

      if (isSupabaseStorageEnabled()) {
        const signedUrl = await createSignedDownloadUrl(
          storagePath,
          isDownload ? submission.file_name : undefined
        );
        if (signedUrl) {
          return NextResponse.redirect(signedUrl, 302);
        }
      }

      const { buffer } = await readStoredFile(storagePath);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": submission.mime_type || guessMimeType(storagePath),
          "Content-Disposition": isDownload
            ? `attachment; filename="${submission.file_name}"`
            : `inline; filename="${submission.file_name}"`,
          "Cache-Control": "private, max-age=60",
        },
      });
    }

    if (bucket === "reference-assets") {
      const asset = await dbQueryOne<{
        id: string;
        mime_type: string;
        is_active: boolean;
        title: string;
      }>(
        `SELECT id, mime_type, is_active, title FROM reference_images WHERE storage_path = $1`,
        [storagePath]
      );

      if (!asset) {
        return NextResponse.json({ error: "Asset not found" }, { status: 404 });
      }

      if (!admin && !asset.is_active) {
        return NextResponse.json(
          { error: "This reference asset is currently inactive" },
          { status: 403 }
        );
      }

      if (isSupabaseStorageEnabled()) {
        const signedUrl = await createSignedDownloadUrl(storagePath);
        if (signedUrl) {
          return NextResponse.redirect(signedUrl, 302);
        }
      }

      const { buffer } = await readStoredFile(storagePath);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": asset.mime_type || guessMimeType(storagePath),
          "Cache-Control": "private, max-age=120",
        },
      });
    }

    return NextResponse.json({ error: "Unsupported bucket" }, { status: 400 });
  } catch (error) {
    console.error("File read error:", error);
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
  }
}
