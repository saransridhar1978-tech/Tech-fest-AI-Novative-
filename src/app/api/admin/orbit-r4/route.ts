import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { dbExecute } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { publishRealtimeEvent } from "@/lib/realtime";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { getOrbitR4AdminBundle } from "@/lib/orbit-r4-service";

export async function GET() {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin", "evaluator"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const bundle = await getOrbitR4AdminBundle();
  return NextResponse.json(bundle);
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin(["super_admin", "admin"]);
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "save_subround") {
      const num = Number(body.subround_number || 0);
      if (![1, 2, 3, 4].includes(num)) {
        return NextResponse.json({ error: "Invalid subround_number" }, { status: 400 });
      }
      await dbExecute(
        `UPDATE orbit_r4_subrounds
         SET title = COALESCE($2, title),
             description = COALESCE($3, description),
             intro_dialogue = COALESCE($4, intro_dialogue),
             key_name = COALESCE($5, key_name),
             key_symbol = COALESCE($6, key_symbol),
             key_color = COALESCE($7, key_color),
             key_fragment = COALESCE($8, key_fragment),
             is_active = COALESCE($9, is_active),
             updated_at = NOW()
         WHERE subround_number = $1`,
        [
          num,
          body.title ? String(body.title).trim() : null,
          body.description !== undefined ? String(body.description) : null,
          body.intro_dialogue !== undefined ? String(body.intro_dialogue) : null,
          body.key_name ? String(body.key_name).trim() : null,
          body.key_symbol ? String(body.key_symbol).trim() : null,
          body.key_color ? String(body.key_color).trim() : null,
          body.key_fragment !== undefined ? String(body.key_fragment).trim() : null,
          typeof body.is_active === "boolean" ? body.is_active : null,
        ]
      );
      publishRealtimeEvent("round_updated", { round_number: 4 });
      return NextResponse.json({ ok: true });
    }

    if (action === "save_question") {
      const id = body.id ? String(body.id) : null;
      const subroundNumber = Number(body.subround_number || 1);
      const questionOrder = Math.max(1, Number(body.question_order || 1));
      const title = String(body.title || "").trim();
      const prompt = String(body.prompt || "").trim();
      const clueText = body.clue_text ? String(body.clue_text).trim() : null;
      const correctAnswer = String(body.correct_answer || "").trim();
      const explanation = String(body.explanation || "").trim();
      const points = Math.max(0, Number(body.points ?? 2));
      const aliases = Array.isArray(body.accepted_aliases)
        ? body.accepted_aliases.map(String)
        : String(body.accepted_aliases || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      if (!title || !prompt || !correctAnswer) {
        return NextResponse.json(
          { error: "Title, prompt, and correct_answer are required." },
          { status: 400 }
        );
      }

      if (id) {
        await dbExecute(
          `UPDATE orbit_r4_questions
           SET subround_number = $2,
               question_order = $3,
               title = $4,
               prompt = $5,
               clue_text = $6,
               correct_answer = $7,
               accepted_aliases = $8::jsonb,
               explanation = $9,
               points = $10,
               is_active = COALESCE($11, is_active),
               updated_at = NOW()
           WHERE id = $1`,
          [
            id,
            subroundNumber,
            questionOrder,
            title,
            prompt,
            clueText,
            correctAnswer,
            JSON.stringify(aliases),
            explanation,
            points,
            typeof body.is_active === "boolean" ? body.is_active : true,
          ]
        );
      } else {
        await dbExecute(
          `INSERT INTO orbit_r4_questions (
             subround_number, question_order, title, prompt, clue_text,
             correct_answer, accepted_aliases, explanation, points, is_active
           ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, TRUE)`,
          [
            subroundNumber,
            questionOrder,
            title,
            prompt,
            clueText,
            correctAnswer,
            JSON.stringify(aliases),
            explanation,
            points,
          ]
        );
      }
      publishRealtimeEvent("round_updated", { round_number: 4 });
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_question") {
      const id = String(body.id || "");
      if (!id) {
        return NextResponse.json({ error: "Question id required" }, { status: 400 });
      }
      await dbExecute(`DELETE FROM orbit_r4_questions WHERE id = $1`, [id]);
      publishRealtimeEvent("round_updated", { round_number: 4 });
      return NextResponse.json({ ok: true });
    }

    if (action === "save_master_config") {
      const newAnswer = String(body.new_master_answer || "").trim();
      const nextHash =
        newAnswer.length >= 2 ? await bcrypt.hash(newAnswer.toUpperCase(), 10) : null;
      await dbExecute(
        `UPDATE orbit_r4_master_config
         SET vault_title = COALESCE($1, vault_title),
             master_hint = COALESCE($2, master_hint),
             master_answer_hash = COALESCE($3, master_answer_hash),
             updated_at = NOW()
         WHERE id = 1`,
        [
          body.vault_title ? String(body.vault_title).trim() : null,
          body.master_hint ? String(body.master_hint).trim() : null,
          nextHash,
        ]
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_team") {
      const teamId = String(body.teamId || "");
      if (!teamId) {
        return NextResponse.json({ error: "teamId required" }, { status: 400 });
      }
      await dbExecute(`DELETE FROM orbit_r4_question_attempts WHERE team_id = $1`, [teamId]);
      await dbExecute(`DELETE FROM orbit_r4_team_state WHERE team_id = $1`, [teamId]);
      await dbExecute(
        `UPDATE teams SET escape_started_at = NULL, escape_completed_at = NULL, updated_at = NOW() WHERE id = $1`,
        [teamId]
      );
      await dbExecute(
        `DELETE FROM scores WHERE team_id = $1 AND round_id = (SELECT id FROM rounds WHERE round_number = 4)`,
        [teamId]
      );
      await recalculateLeaderboard();
      await logActivity({
        team_id: teamId,
        actor_type: "admin",
        actor_identity: admin.email,
        activity_type: "ORBIT_R4_TEAM_RESET",
        round_number: 4,
        status: "info",
      });
      publishRealtimeEvent("escape_progress_updated", { team_id: teamId });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Admin Orbit R4 API error:", error);
    return NextResponse.json(
      { error: "Failed to save Round 4 administration change." },
      { status: 500 }
    );
  }
}
