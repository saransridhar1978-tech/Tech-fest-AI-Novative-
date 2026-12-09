import { NextResponse } from "next/server";
import { dbQueryOne } from "@/lib/db";
import { isSupabaseStorageEnabled } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dbCheck = await dbQueryOne<{ ok: number }>("SELECT 1 AS ok");
    return NextResponse.json({
      status: "ok",
      database: dbCheck?.ok === 1 ? "connected" : "unknown",
      database_mode: process.env.DATABASE_URL ? "postgresql" : "pglite_local",
      storage_mode: isSupabaseStorageEnabled() ? "supabase_storage" : "local_storage",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}
