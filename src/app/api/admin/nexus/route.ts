import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute, dbQuery } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  awardTeamSecurityKey,
  ensureNexusVaultConfig,
} from "@/lib/nexus-service";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import type { SecurityKeySlug } from "@/lib/types";

const VALID_SLUGS = new Set<SecurityKeySlug>([
  "creativity_key",
  "vision_key",
  "intelligence_key",
  "cipher_key",
  "mastermind_key",
]);

export async function GET() {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [cfg, teamKeys, blacksiteRows, vaultUnlocks] = await Promise.all([
    ensureNexusVaultConfig(),
    dbQuery(
      `SELECT tsk.id, tsk.team_id, tsk.round_number, tsk.key_slug, tsk.key_name,
              tsk.key_token, tsk.awarded_reason, tsk.awarded_at, tsk.revoked,
              t.team_name, t.team_code
       FROM team_security_keys tsk
       JOIN teams t ON t.id = tsk.team_id
       ORDER BY t.team_code ASC, tsk.round_number ASC`
    ),
    dbQuery(
      `SELECT nbp.*, t.team_name, t.team_code
       FROM nexus_blacksite_progress nbp
       JOIN teams t ON t.id = nbp.team_id
       ORDER BY t.team_code ASC`
    ),
    dbQuery(
      `SELECT nvu.*, t.team_name, t.team_code
       FROM nexus_vault_unlocks nvu
       JOIN teams t ON t.id = nvu.team_id
       ORDER BY nvu.unlocked_at DESC NULLS LAST, t.team_code ASC`
    ),
  ]);

  return NextResponse.json({
    vault_config: {
      vault_title: cfg.vault_title,
      master_password_hint: cfg.master_password_hint,
      key_sequence: cfg.key_sequence,
      key_clues: cfg.key_clues,
      is_finale_enabled: cfg.is_finale_enabled,
    },
    team_keys: teamKeys,
    blacksite_progress: blacksiteRows,
    vault_unlocks: vaultUnlocks,
  });
}

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const cfg = await ensureNexusVaultConfig();

    const nextSeq = Array.isArray(body.key_sequence)
      ? (body.key_sequence.map(String) as SecurityKeySlug[])
      : cfg.key_sequence;

    if (
      nextSeq.length !== 5 ||
      !nextSeq.every((s) => VALID_SLUGS.has(s)) ||
      new Set(nextSeq).size !== 5
    ) {
      return NextResponse.json(
        { error: "key_sequence must include all 5 unique security key slugs." },
        { status: 400 }
      );
    }

    const nextClues =
      body.key_clues && typeof body.key_clues === "object"
        ? body.key_clues
        : cfg.key_clues;

    const newPwd = String(body.new_master_password || "").trim();
    const nextHash =
      newPwd.length >= 2 ? await bcrypt.hash(newPwd.toUpperCase(), 10) : cfg.master_password_hash;

    await dbExecute(
      `UPDATE nexus_vault_config
       SET vault_title = COALESCE($1, vault_title),
           master_password_hash = $2,
           master_password_hint = COALESCE($3, master_password_hint),
           key_sequence = $4::jsonb,
           key_clues = $5::jsonb,
           is_finale_enabled = COALESCE($6, is_finale_enabled),
           updated_at = NOW()
       WHERE id = 1`,
      [
        body.vault_title ? String(body.vault_title).trim() : null,
        nextHash,
        body.master_password_hint ? String(body.master_password_hint).trim() : null,
        JSON.stringify(nextSeq),
        JSON.stringify(nextClues),
        typeof body.is_finale_enabled === "boolean" ? body.is_finale_enabled : null,
      ]
    );

    await logActivity({
      actor_type: "admin",
      actor_identity: admin.email,
      activity_type: "NEXUS_VAULT_CONFIG_UPDATED",
      round_number: 5,
      status: "success",
      details: { password_changed: newPwd.length >= 2 },
    });
    publishRealtimeEvent("event_settings_updated", {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin Nexus PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update Nexus Vault configuration." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");
    const teamId = String(body.teamId || "");
    if (!teamId) {
      return NextResponse.json({ error: "teamId is required" }, { status: 400 });
    }

    if (action === "award_key") {
      const rn = Number(body.roundNumber || 0);
      if (![1, 2, 3, 4, 5].includes(rn)) {
        return NextResponse.json({ error: "Invalid roundNumber" }, { status: 400 });
      }
      const key = await awardTeamSecurityKey(
        teamId,
        rn as 1 | 2 | 3 | 4 | 5,
        `Awarded by Admin (${admin.email})`
      );
      return NextResponse.json({ ok: true, key });
    }

    if (action === "revoke_key") {
      const rn = Number(body.roundNumber || 0);
      await dbExecute(
        `UPDATE team_security_keys SET revoked = TRUE WHERE team_id = $1 AND round_number = $2`,
        [teamId, rn]
      );
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_blacksite") {
      await dbExecute(`DELETE FROM nexus_blacksite_attempts WHERE team_id = $1`, [teamId]);
      await dbExecute(`DELETE FROM nexus_blacksite_progress WHERE team_id = $1`, [teamId]);
      await dbExecute(
        `UPDATE teams SET escape_started_at = NULL, escape_completed_at = NULL, updated_at = NOW() WHERE id = $1`,
        [teamId]
      );
      await dbExecute(
        `UPDATE team_security_keys SET revoked = TRUE WHERE team_id = $1 AND round_number = 4`,
        [teamId]
      );
      await recalculateLeaderboard();
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_vault") {
      await dbExecute(`DELETE FROM nexus_vault_unlocks WHERE team_id = $1`, [teamId]);
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (error) {
    console.error("Admin Nexus POST error:", error);
    return NextResponse.json(
      { error: "Failed to run Admin Nexus action." },
      { status: 500 }
    );
  }
}
