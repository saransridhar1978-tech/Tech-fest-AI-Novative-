import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery, dbQueryOne, dbTransaction } from "@/lib/db";
import { generateUniqueEventKey, logActivity, maskEventKey } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const roundParam = req.nextUrl.searchParams.get("round");
  const teamIdParam = req.nextUrl.searchParams.get("team_id");

  const conditions: string[] = [];
  const params: unknown[] = [];
  if (roundParam && roundParam !== "all") {
    params.push(Number(roundParam));
    conditions.push(`ek.round_number = $${params.length}`);
  }
  if (teamIdParam && teamIdParam !== "all") {
    params.push(teamIdParam);
    conditions.push(`ek.team_id = $${params.length}`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const keys = await dbQuery(
    `SELECT ek.*, t.team_code, t.team_name, t.registration_number,
            r.title AS round_title
     FROM event_keys ek
     JOIN teams t ON t.id = ek.team_id
     JOIN rounds r ON r.id = ek.round_id
     ${where}
     ORDER BY ek.round_number ASC, t.team_code ASC`,
    params
  );

  const keyHistory = await dbQuery(
    `SELECT id, team_id, team_code, team_name, actor_identity, activity_type,
            round_number, status, details, created_at
     FROM activity_logs
     WHERE activity_type IN ('EVENT_KEY_GENERATED', 'EVENT_KEY_UPDATED', 'EVENT_KEY_USED', 'LOGIN_SUCCESS', 'LOGIN_FAILED')
     ORDER BY created_at DESC
     LIMIT 80`
  );

  return NextResponse.json({ event_keys: keys, key_history: keyHistory });
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "generate_single");

    if (action === "generate_bulk_round") {
      const roundNumber = Number(body.round_number || 0);
      const overwrite = Boolean(body.overwrite);
      const expiresAt = body.expires_at ? new Date(String(body.expires_at)).toISOString() : null;

      if (![1, 2, 3, 4].includes(roundNumber)) {
        return NextResponse.json({ error: "Valid round_number (1-4) required." }, { status: 400 });
      }

      const round = await dbQueryOne<{ id: string }>(
        `SELECT id FROM rounds WHERE round_number = $1`,
        [roundNumber]
      );
      if (!round) {
        return NextResponse.json({ error: "Round not found." }, { status: 404 });
      }

      const activeTeams = await dbQuery<{ id: string; team_code: string; team_name: string }>(
        `SELECT id, team_code, team_name FROM teams WHERE is_active = TRUE ORDER BY created_at ASC`
      );

      let generatedCount = 0;
      for (const team of activeTeams) {
        const existing = await dbQueryOne<{ id: string }>(
          `SELECT id FROM event_keys WHERE team_id = $1 AND round_number = $2`,
          [team.id, roundNumber]
        );
        if (existing && !overwrite) continue;

        const keyCode = await generateUniqueEventKey(roundNumber);
        if (existing) {
          await dbExecute(
            `UPDATE event_keys
             SET key_code = $2, is_active = TRUE, expires_at = $3, updated_at = NOW()
             WHERE id = $1`,
            [existing.id, keyCode, expiresAt]
          );
        } else {
          await dbExecute(
            `INSERT INTO event_keys (key_code, team_id, round_id, round_number, is_active, expires_at, created_by)
             VALUES ($1, $2, $3, $4, TRUE, $5, $6)`,
            [keyCode, team.id, round.id, roundNumber, expiresAt, admin.id]
          );
        }
        generatedCount++;
      }

      await logActivity({
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "EVENT_KEY_GENERATED",
        round_number: roundNumber,
        status: "success",
        details: { bulk: true, overwrite, generated_count: generatedCount },
      });

      publishRealtimeEvent("team_updated", { round_number: roundNumber });
      return NextResponse.json({ ok: true, generated_count: generatedCount });
    }

    // Single team + round key creation or manual override
    const teamId = String(body.team_id || "");
    const roundNumber = Number(body.round_number || 0);
    const manualCode = String(body.key_code || "").trim().toUpperCase();
    const isActive = body.is_active !== false;
    const expiresAt = body.expires_at ? new Date(String(body.expires_at)).toISOString() : null;

    if (!teamId || ![1, 2, 3, 4].includes(roundNumber)) {
      return NextResponse.json(
        { error: "team_id and valid round_number (1-4) are required." },
        { status: 400 }
      );
    }

    const team = await dbQueryOne<{ id: string; team_code: string; team_name: string }>(
      `SELECT id, team_code, team_name FROM teams WHERE id = $1`,
      [teamId]
    );
    const round = await dbQueryOne<{ id: string }>(
      `SELECT id FROM rounds WHERE round_number = $1`,
      [roundNumber]
    );
    if (!team || !round) {
      return NextResponse.json({ error: "Team or round not found." }, { status: 404 });
    }

    const keyCode = manualCode || (await generateUniqueEventKey(roundNumber));
    const saved = await dbTransaction(async (tx) => {
      const res = await tx.query<{ id: string; key_code: string }>(
        `INSERT INTO event_keys (key_code, team_id, round_id, round_number, is_active, expires_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (team_id, round_number)
         DO UPDATE SET
           key_code = EXCLUDED.key_code,
           is_active = EXCLUDED.is_active,
           expires_at = EXCLUDED.expires_at,
           updated_at = NOW()
         RETURNING *`,
        [keyCode, team.id, round.id, roundNumber, isActive, expiresAt, admin.id]
      );
      return res.rows[0];
    });

    await logActivity({
      team_id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "EVENT_KEY_GENERATED",
      round_number: roundNumber,
      status: "success",
      details: { key_prefix: maskEventKey(keyCode), manual: Boolean(manualCode) },
    });

    publishRealtimeEvent("team_updated", { team_id: team.id });
    return NextResponse.json({ event_key: saved }, { status: 201 });
  } catch (error) {
    console.error("Create Event Key error:", error);
    return NextResponse.json(
      { error: "Failed to create or assign Event Key (key code may already be in use)." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) {
      return NextResponse.json({ error: "Key id is required." }, { status: 400 });
    }

    const existing = await dbQueryOne<{
      id: string;
      team_id: string;
      round_number: number;
      key_code: string;
      team_code: string;
      team_name: string;
    }>(
      `SELECT ek.id, ek.team_id, ek.round_number, ek.key_code, t.team_code, t.team_name
       FROM event_keys ek JOIN teams t ON t.id = ek.team_id
       WHERE ek.id = $1`,
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Event Key not found." }, { status: 404 });
    }

    let nextKeyCode: string | null = null;
    if (body.regenerate === true) {
      nextKeyCode = await generateUniqueEventKey(existing.round_number);
    } else if (body.key_code) {
      nextKeyCode = String(body.key_code).trim().toUpperCase();
    }

    const hasExpiry = "expires_at" in body;
    const expiresVal = body.expires_at
      ? new Date(String(body.expires_at)).toISOString()
      : null;

    const updated = await dbQueryOne(
      `UPDATE event_keys
       SET key_code = COALESCE($2, key_code),
           is_active = COALESCE($3, is_active),
           expires_at = CASE WHEN $4::boolean THEN $5::timestamptz ELSE expires_at END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        nextKeyCode,
        typeof body.is_active === "boolean" ? body.is_active : null,
        hasExpiry,
        expiresVal,
      ]
    );

    await logActivity({
      team_id: existing.team_id,
      team_code: existing.team_code,
      team_name: existing.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "EVENT_KEY_UPDATED",
      round_number: existing.round_number,
      status: "success",
      details: {
        regenerated: Boolean(body.regenerate),
        is_active: typeof body.is_active === "boolean" ? body.is_active : undefined,
        key_prefix: maskEventKey(nextKeyCode || existing.key_code),
      },
    });

    publishRealtimeEvent("team_updated", { team_id: existing.team_id });
    return NextResponse.json({ event_key: updated });
  } catch (error) {
    console.error("Update Event Key error:", error);
    return NextResponse.json(
      { error: "Failed to update Event Key." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Key id required." }, { status: 400 });
  }
  const existing = await dbQueryOne<{
    team_id: string;
    team_code: string;
    team_name: string;
    round_number: number;
  }>(
    `SELECT ek.team_id, t.team_code, t.team_name, ek.round_number
     FROM event_keys ek JOIN teams t ON t.id = ek.team_id WHERE ek.id = $1`,
    [id]
  );
  await dbExecute(`DELETE FROM event_keys WHERE id = $1`, [id]);
  if (existing) {
    await logActivity({
      team_id: existing.team_id,
      team_code: existing.team_code,
      team_name: existing.team_name,
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "EVENT_KEY_DELETED",
      round_number: existing.round_number,
      status: "info",
    });
  }
  publishRealtimeEvent("team_updated", {});
  return NextResponse.json({ ok: true });
}
