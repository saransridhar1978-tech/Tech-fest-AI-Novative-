import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import {
  assertRoundUnlockedForTeam,
  enterNexusBlacksite,
  getNexusBlacksiteState,
  getTeamSecurityKeysPublic,
  submitNexusBlacksiteAnswer,
} from "@/lib/nexus-service";

export async function GET() {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [blacksite, securityKeys] = await Promise.all([
    getNexusBlacksiteState(team.id),
    getTeamSecurityKeysPublic(team.id),
  ]);
  return NextResponse.json({ blacksite, security_keys: securityKeys });
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const round4 = await dbQueryOne<{ is_enabled: boolean }>(
      `SELECT is_enabled FROM rounds WHERE round_number = 4`
    );
    if (!round4 || !round4.is_enabled) {
      return NextResponse.json(
        { error: "Chapter 4 (NEXUS BLACKSITE) is currently disabled by Administrators." },
        { status: 403 }
      );
    }

    const seqGate = await assertRoundUnlockedForTeam(team.id, 4);
    if (!seqGate.unlocked) {
      return NextResponse.json(
        { error: seqGate.reason || "Complete Chapter 3 first to unlock NEXUS BLACKSITE." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body.action || "submit");

    if (action === "enter") {
      const blacksite = await enterNexusBlacksite(team.id);
      return NextResponse.json({ ok: true, blacksite });
    }

    if (action === "submit" || action === "timeout") {
      const levelNumber = Number(body.level_number || 0);
      const selectedOption = body.selected_option
        ? String(body.selected_option).trim().toUpperCase()
        : null;
      const result = await submitNexusBlacksiteAnswer(
        team.id,
        levelNumber,
        selectedOption,
        action === "timeout" || Boolean(body.timeout)
      );
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      const securityKeys = await getTeamSecurityKeysPublic(team.id);
      return NextResponse.json({ ...result, security_keys: securityKeys });
    }

    return NextResponse.json({ error: "Invalid Blacksite action." }, { status: 400 });
  } catch (error) {
    console.error("Nexus Blacksite API error:", error);
    return NextResponse.json(
      { error: "Failed to process NEXUS BLACKSITE operation." },
      { status: 500 }
    );
  }
}
