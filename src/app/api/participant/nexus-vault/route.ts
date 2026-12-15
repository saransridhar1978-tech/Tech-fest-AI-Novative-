import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import {
  attemptVaultMasterUnlock,
  getNexusVaultBundle,
  getTeamSecurityKeysPublic,
  verifyVaultKeySequence,
} from "@/lib/nexus-service";
import type { SecurityKeySlug } from "@/lib/types";

export async function GET() {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [vault, security_keys] = await Promise.all([
    getNexusVaultBundle(team.id),
    getTeamSecurityKeysPublic(team.id),
  ]);
  return NextResponse.json({ vault, security_keys });
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "verify_sequence") {
      const seq = Array.isArray(body.sequence)
        ? (body.sequence.map(String) as SecurityKeySlug[])
        : [];
      const res = await verifyVaultKeySequence(team.id, seq);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      const security_keys = await getTeamSecurityKeysPublic(team.id);
      return NextResponse.json({ ...res, security_keys });
    }

    if (action === "unlock_vault") {
      const password = String(body.password || "");
      const res = await attemptVaultMasterUnlock(team.id, password);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      const security_keys = await getTeamSecurityKeysPublic(team.id);
      return NextResponse.json({ ...res, security_keys });
    }

    return NextResponse.json({ error: "Invalid vault action." }, { status: 400 });
  } catch (error) {
    console.error("Nexus Vault API error:", error);
    return NextResponse.json(
      { error: "Failed to access ORBIT AI Final Vault." },
      { status: 500 }
    );
  }
}
