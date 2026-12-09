import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { saveUploadedFile } from "@/lib/storage";
import { publishRealtimeEvent } from "@/lib/realtime";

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
    const contentType = req.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");

    let roundId = "";
    let title = "Reference Asset";
    let caption = "";
    let assetType = "image";
    let replaceActive = false;
    let storagePath = "";
    let mimeType = "";
    let fileSize = 0;

    if (isJson) {
      const body = await req.json();
      roundId = String(body.roundId || "");
      title = String(body.title || "Reference Asset").trim();
      caption = String(body.caption || "").trim();
      assetType = String(body.assetType || "image");
      replaceActive = body.replaceActive === true;
      storagePath = String(body.storagePath || "").trim();
      mimeType = String(body.mimeType || "").toLowerCase();
      fileSize = Number(body.fileSize || 0);
    } else {
      const formData = await req.formData();
      roundId = String(formData.get("roundId") || "");
      title = String(formData.get("title") || "Reference Asset").trim();
      caption = String(formData.get("caption") || "").trim();
      assetType = String(formData.get("assetType") || "image");
      replaceActive = formData.get("replaceActive") === "true";
      const file = formData.get("file");

      if (!roundId || !(file instanceof File)) {
        return NextResponse.json(
          { error: "roundId and file are required." },
          { status: 400 }
        );
      }

      mimeType = file.type.toLowerCase();
      fileSize = file.size;

      if (!ALLOWED_ASSET_MIMES.has(mimeType)) {
        return NextResponse.json(
          { error: `Unsupported file type: ${file.type}` },
          { status: 400 }
        );
      }
      if (fileSize > 100 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Reference asset must be under 100 MB." },
          { status: 400 }
        );
      }

      const roundForPath = await dbQueryOne<{ id: string; round_number: number }>(
        `SELECT id, round_number FROM rounds WHERE id = $1`,
        [roundId]
      );
      if (!roundForPath) {
        return NextResponse.json({ error: "Round not found" }, { status: 404 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      storagePath = await saveUploadedFile({
        bucket: "reference-assets",
        subFolder: `round-${roundForPath.round_number}`,
        originalName: file.name,
        mimeType: file.type,
        buffer,
      });
    }

    const round = await dbQueryOne<{ id: string; round_number: number }>(
      `SELECT id, round_number FROM rounds WHERE id = $1`,
      [roundId]
    );
    if (!round) {
      return NextResponse.json({ error: "Round not found" }, { status: 404 });
    }

    if (
      isJson &&
      (!storagePath.startsWith(`reference-assets/round-${round.round_number}/`) ||
        !ALLOWED_ASSET_MIMES.has(mimeType))
    ) {
      return NextResponse.json(
        { error: "Invalid reference asset metadata." },
        { status: 400 }
      );
    }

    if (replaceActive) {
      await dbExecute(
        `UPDATE reference_images SET is_active = FALSE WHERE round_id = $1`,
        [roundId]
      );
    }

    const inserted = await dbQueryOne(
      `INSERT INTO reference_images
        (round_id, title, caption, asset_type, storage_path, mime_type, file_size, is_active, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)
       RETURNING *`,
      [
        roundId,
        title,
        caption || null,
        ["image", "video", "example_meme"].includes(assetType)
          ? assetType
          : "image",
        storagePath,
        mimeType,
        fileSize,
        admin.id,
      ]
    );

    publishRealtimeEvent("round_updated", {
      round_id: roundId,
      round_number: round.round_number,
    });

    return NextResponse.json({ asset: inserted }, { status: 201 });
  } catch (error) {
    console.error("Reference asset upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload reference asset." },
      { status: 500 }
    );
  }
}
