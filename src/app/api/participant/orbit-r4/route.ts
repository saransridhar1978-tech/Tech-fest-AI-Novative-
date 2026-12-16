import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbQueryOne } from "@/lib/db";
import { assertRoundUnlockedForTeam } from "@/lib/nexus-service";
import {
  getOrbitR4ParticipantState,
  startOrbitR4Mission,
  submitOrbitR4MasterKey,
  submitOrbitR4QuestionAnswer,
} from "@/lib/orbit-r4-service";

export const dynamic = "force-dynamic";

async function checkRound4OpenForTeam(teamId: string) {
  const round4 = await dbQueryOne<{ is_enabled: boolean }>(
    `SELECT is_enabled FROM rounds WHERE round_number = 4`
  );
  if (!round4 || !round4.is_enabled) {
    return {
      ok: false as const,
      status: 403,
      error: "Round 4 (AI Escape Riddle Room) is currently disabled by Administrators.",
    };
  }
  const gate = await assertRoundUnlockedForTeam(teamId, 4);
  if (!gate.unlocked) {
    return {
      ok: false as const,
      status: 403,
      error: gate.reason || "Complete Rounds 1, 2, and 3 first to unlock Round 4.",
    };
  }
  return { ok: true as const };
}

export async function GET() {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const state = await getOrbitR4ParticipantState(team.id);
  return NextResponse.json({ orbit_r4: state });
}

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const access = await checkRound4OpenForTeam(team.id);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await req.json();
    const action = String(body.action || "");

    if (action === "start_mission") {
      const state = await startOrbitR4Mission(team.id);
      return NextResponse.json({ ok: true, orbit_r4: state });
    }

    if (action === "submit_question") {
      const questionId = String(body.question_id || "");
      const answer = String(body.answer || "");
      const res = await submitOrbitR4QuestionAnswer(team.id, questionId, answer);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      return NextResponse.json(res);
    }

    if (action === "submit_master") {
      const answer = String(body.master_answer || "");
      const arrangedOrder = Array.isArray(body.arranged_order)
        ? body.arranged_order.map(Number)
        : undefined;
      const res = await submitOrbitR4MasterKey(team.id, answer, arrangedOrder);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      return NextResponse.json(res);
    }

    return NextResponse.json({ error: "Invalid Round 4 operation." }, { status: 400 });
  } catch (error) {
    console.error("Orbit R4 participant API error:", error);
    return NextResponse.json(
      { error: "Failed to process Round 4 challenge operation." },
      { status: 500 }
    );
  }
}
