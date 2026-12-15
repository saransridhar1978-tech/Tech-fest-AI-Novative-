import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { formatISTDateTime, getISTDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  const str = String(val ?? "");
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const dateParam = sp.get("date")?.trim() || ""; // YYYY-MM-DD in Asia/Kolkata
  const teamId = sp.get("team_id")?.trim() || "";
  const roundParam = sp.get("round")?.trim() || "";
  const activityType = sp.get("activity_type")?.trim() || "";
  const search = sp.get("search")?.trim() || "";
  const format = sp.get("format")?.trim() || "json";

  const page = Math.max(1, Number(sp.get("page") || 1));
  const pageSize = Math.min(200, Math.max(10, Number(sp.get("pageSize") || 50)));

  const conditions: string[] = [];
  const params: unknown[] = [];

  // Hide Super Admin identity & logs from ordinary admins
  if (admin.role !== "super_admin") {
    conditions.push(
      `NOT (
        activity_type LIKE 'SUPER_ADMIN_%'
        OR COALESCE(details->>'role', '') = 'super_admin'
        OR LOWER(actor_identity) IN (
          SELECT LOWER(email) FROM admin_users WHERE role = 'super_admin'
        )
      )`
    );
  }

  if (dateParam) {
    params.push(dateParam);
    conditions.push(
      `TO_CHAR(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') = $${params.length}`
    );
  }
  if (teamId && teamId !== "all") {
    params.push(teamId);
    conditions.push(`team_id = $${params.length}`);
  }
  if (roundParam && roundParam !== "all") {
    params.push(Number(roundParam));
    conditions.push(`round_number = $${params.length}`);
  }
  if (activityType && activityType !== "all") {
    params.push(activityType);
    conditions.push(`activity_type = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(COALESCE(team_name, '') ILIKE $${params.length}
        OR COALESCE(team_code, '') ILIKE $${params.length}
        OR actor_identity ILIKE $${params.length}
        OR activity_type ILIKE $${params.length}
        OR details::text ILIKE $${params.length})`
    );
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  if (format === "csv") {
    const rows = await dbQuery<{
      id: string;
      team_id: string | null;
      team_code: string | null;
      team_name: string | null;
      actor_type: string;
      actor_identity: string;
      activity_type: string;
      round_number: number | null;
      status: string;
      details: Record<string, unknown>;
      created_at: string;
    }>(
      `SELECT * FROM activity_logs ${where} ORDER BY created_at DESC LIMIT 5000`,
      params
    );

    const header = [
      "Date (IST)",
      "Timestamp (IST)",
      "Team Code",
      "Team Name",
      "Actor Type",
      "Actor Identity",
      "Activity Type",
      "Round Number",
      "Status",
      "Details",
    ].join(",");

    const lines = rows.map((r) =>
      [
        csvCell(getISTDateString(r.created_at)),
        csvCell(formatISTDateTime(r.created_at)),
        csvCell(r.team_code || "—"),
        csvCell(r.team_name || "—"),
        csvCell(r.actor_type),
        csvCell(r.actor_identity),
        csvCell(r.activity_type),
        csvCell(r.round_number ?? "—"),
        csvCell(r.status),
        csvCell(JSON.stringify(r.details || {})),
      ].join(",")
    );

    const csvBody = [header, ...lines].join("\r\n");
    const todayIst = getISTDateString();

    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ai-novative-activity-logs-${todayIst}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const totalRow = await dbQueryOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM activity_logs ${where}`,
    params
  );
  const total = Number(totalRow?.count ?? 0);

  const offset = (page - 1) * pageSize;
  const rows = await dbQuery(
    `SELECT * FROM activity_logs
     ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset]
  );

  return NextResponse.json({
    logs: rows,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}
