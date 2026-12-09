import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQueryOne } from "@/lib/db";
import { deleteStoredFile } from "@/lib/storage";
import { publishRealtimeEvent } from "@/lib/realtime";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();

  const existing = await dbQueryOne<{ id: string; round_id: string }>(
    `SELECT id, round_id FROM reference_images WHERE id = $1`,
    [id]
  );
  if (!existing) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  if (body.makeExclusiveActive === true) {
    await dbExecute(
      `UPDATE reference_images SET is_active = FALSE WHERE round_id = $1`,
      [existing.round_id]
    );
    await dbExecute(
      `UPDATE reference_images SET is_active = TRUE WHERE id = $1`,
      [id]
    );
  } else if (typeof body.is_active === "boolean") {
    await dbExecute(
      `UPDATE reference_images SET is_active = $2 WHERE id = $1`,
      [id, body.is_active]
    );
  }

  publishRealtimeEvent("round_updated", { round_id: existing.round_id });
  return NextResponse.json({ ok: true });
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
  const existing = await dbQueryOne<{
    id: string;
    round_id: string;
    storage_path: string;
  }>(`SELECT id, round_id, storage_path FROM reference_images WHERE id = $1`, [
    id,
  ]);
  if (!existing) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  await dbExecute(`DELETE FROM reference_images WHERE id = $1`, [id]);
  await deleteStoredFile(existing.storage_path);
  publishRealtimeEvent("round_updated", { round_id: existing.round_id });
  return NextResponse.json({ ok: true });
}
