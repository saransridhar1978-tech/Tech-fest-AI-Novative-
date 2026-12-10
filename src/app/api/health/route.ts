import { NextResponse } from "next/server";
import { dbQueryOne, getSafeDbDiagnostics } from "@/lib/db";
import { isSupabaseStorageEnabled } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  const diag = getSafeDbDiagnostics();
  try {
    const dbCheck = await dbQueryOne<{ ok: number }>("SELECT 1 AS ok");
    return NextResponse.json(
      {
        status: "ok",
        uptime_ok: dbCheck?.ok === 1,
        database: dbCheck?.ok === 1 ? "connected" : "unknown",
        database_mode: diag.mode,
        storage_mode: isSupabaseStorageEnabled() ? "supabase_storage" : "local_storage",
        latency_ms: Date.now() - started,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("Health check failed:", {
      error: error instanceof Error ? error.message : String(error),
      db_diag: diag,
    });
    return NextResponse.json(
      {
        status: "error",
        uptime_ok: false,
        message: error instanceof Error ? error.message : "Health check failed",
        latency_ms: Date.now() - started,
        db_diag: {
          mode: diag.mode,
          host: diag.host,
          port: diag.port,
          database: diag.database,
          has_project_ref_in_user: diag.has_project_ref_in_user,
          pw_length: diag.pw_length,
          pw_wrapped_in_brackets: diag.pw_wrapped_in_brackets,
          parse_error: diag.parse_error,
        },
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  }
}
