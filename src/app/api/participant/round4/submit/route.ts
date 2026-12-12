import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedParticipant } from "@/lib/auth";
import { dbQueryOne, dbTransaction } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { recalculateLeaderboard } from "@/lib/leaderboard";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  ROUND4_GAMES,
  type Round4GameKey,
  validateRound4ChallengeSubmission,
} from "@/lib/round4-games";

export async function POST(req: NextRequest) {
  const team = await getAuthenticatedParticipant();
  if (!team) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const gameKey = String(body.game_key || "") as Round4GameKey;
    const challengeNumber = Number(body.challenge_number || 0);
    const payload =
      body.payload && typeof body.payload === "object"
        ? (body.payload as Record<string, unknown>)
        : {};

    const gameMeta = ROUND4_GAMES.find((g) => g.game_key === gameKey);
    const challengeMeta = gameMeta?.challenges.find(
      (c) => c.challenge_number === challengeNumber
    );
    if (!gameMeta || !challengeMeta) {
      return NextResponse.json(
        { error: "Invalid Round 4 game or challenge." },
        { status: 400 }
      );
    }

    const round4 = await dbQueryOne<{
      id: string;
      is_enabled: boolean;
      max_score: number;
    }>(
      `SELECT id, is_enabled, max_score
       FROM rounds
       WHERE (round_type = 'escape_room' OR round_number = 4)
       ORDER BY round_number DESC LIMIT 1`
    );

    if (!round4 || !round4.is_enabled) {
      return NextResponse.json(
        { error: "Round 4 games are currently disabled by the Administrator." },
        { status: 403 }
      );
    }

    const txResult = await dbTransaction(async (tx) => {
      // Lock team row to serialize concurrent submissions and prevent duplicate points
      await tx.query(`SELECT id FROM teams WHERE id = $1 FOR UPDATE`, [team.id]);

      const rowsRes = await tx.query<{
        game_number: number;
        challenge_number: number;
        status: "unlocked" | "completed";
        attempts: number;
        score_awarded: number;
      }>(
        `SELECT game_number, challenge_number, status, attempts, score_awarded
         FROM round4_challenge_progress
         WHERE team_id = $1`,
        [team.id]
      );
      const rows = rowsRes.rows;

      const existing = rows.find(
        (r) =>
          r.game_number === gameMeta.game_number &&
          r.challenge_number === challengeNumber
      );

      if (existing?.status === "completed") {
        return {
          status: 200 as const,
          body: {
            ok: true,
            already_completed: true,
            points_awarded: 0,
            message: "Challenge already cleared! No duplicate score awarded.",
          },
        };
      }

      // Check previous game completion unless this game was already unlocked
      if (gameMeta.game_number > 1 && !existing) {
        const prevGameDone = rows.filter(
          (r) => r.game_number === gameMeta.game_number - 1 && r.status === "completed"
        ).length;
        if (prevGameDone < 5) {
          return {
            status: 403 as const,
            body: {
              error: `Complete all 5 challenges in Game ${
                gameMeta.game_number - 1
              } before starting ${gameMeta.title}!`,
            },
          };
        }
      }

      // Check previous challenge within the same game
      if (challengeNumber > 1 && !existing) {
        const prevChallengeDone = rows.some(
          (r) =>
            r.game_number === gameMeta.game_number &&
            r.challenge_number === challengeNumber - 1 &&
            r.status === "completed"
        );
        if (!prevChallengeDone) {
          return {
            status: 403 as const,
            body: {
              error: `Solve Stage ${challengeNumber - 1} in ${
                gameMeta.title
              } first!`,
            },
          };
        }
      }

      // Mark round 4 started timestamp on first attempt
      await tx.query(
        `UPDATE teams
         SET escape_started_at = COALESCE(escape_started_at, NOW()), updated_at = NOW()
         WHERE id = $1`,
        [team.id]
      );

      const validation = validateRound4ChallengeSubmission(
        gameKey,
        challengeNumber,
        payload
      );

      if (!validation.ok) {
        await tx.query(
          `INSERT INTO round4_challenge_progress
             (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded, submission_data)
           VALUES ($1, $2, $3, $4, 'unlocked', 1, 0, $5::jsonb)
           ON CONFLICT (team_id, game_number, challenge_number)
           DO UPDATE SET
             attempts = round4_challenge_progress.attempts + 1,
             submission_data = EXCLUDED.submission_data,
             updated_at = NOW()`,
          [
            team.id,
            gameMeta.game_number,
            gameMeta.game_key,
            challengeNumber,
            JSON.stringify(payload),
          ]
        );

        return {
          status: 200 as const,
          failedValidation: true,
          body: {
            ok: false,
            message: validation.message,
            failedSlot: validation.failedSlot,
            robotTrace: validation.robotTrace,
          },
        };
      }

      const pts = challengeMeta.points;
      await tx.query(
        `INSERT INTO round4_challenge_progress
           (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded, submission_data, completed_at)
         VALUES ($1, $2, $3, $4, 'completed', 1, $5, $6::jsonb, NOW())
         ON CONFLICT (team_id, game_number, challenge_number)
         DO UPDATE SET
           status = 'completed',
           attempts = round4_challenge_progress.attempts + 1,
           score_awarded = CASE
             WHEN round4_challenge_progress.status = 'completed' THEN round4_challenge_progress.score_awarded
             ELSE EXCLUDED.score_awarded
           END,
           submission_data = EXCLUDED.submission_data,
           completed_at = COALESCE(round4_challenge_progress.completed_at, NOW()),
           updated_at = NOW()`,
        [
          team.id,
          gameMeta.game_number,
          gameMeta.game_key,
          challengeNumber,
          pts,
          JSON.stringify(payload),
        ]
      );

      // Unlock next challenge or next game
      if (challengeNumber < 5) {
        await tx.query(
          `INSERT INTO round4_challenge_progress
             (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded)
           VALUES ($1, $2, $3, $4, 'unlocked', 0, 0)
           ON CONFLICT (team_id, game_number, challenge_number) DO NOTHING`,
          [team.id, gameMeta.game_number, gameMeta.game_key, challengeNumber + 1]
        );
      } else if (gameMeta.game_number < 4) {
        const nextGame = ROUND4_GAMES.find(
          (g) => g.game_number === gameMeta.game_number + 1
        );
        if (nextGame) {
          await tx.query(
            `INSERT INTO round4_challenge_progress
               (team_id, game_number, game_key, challenge_number, status, attempts, score_awarded)
             VALUES ($1, $2, $3, 1, 'unlocked', 0, 0)
             ON CONFLICT (team_id, game_number, challenge_number) DO NOTHING`,
            [team.id, nextGame.game_number, nextGame.game_key]
          );
        }
      }

      const summaryRes = await tx.query<{
        completed_count: string;
        total_score: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'completed')::text AS completed_count,
           COALESCE(SUM(score_awarded), 0)::text AS total_score
         FROM round4_challenge_progress
         WHERE team_id = $1`,
        [team.id]
      );
      const completedCount = Number(summaryRes.rows[0]?.completed_count ?? 0);
      const totalRound4Score = Number(summaryRes.rows[0]?.total_score ?? 0);
      const allCompleted = completedCount >= 20;

      if (allCompleted) {
        await tx.query(
          `UPDATE teams
           SET escape_completed_at = COALESCE(escape_completed_at, NOW()), updated_at = NOW()
           WHERE id = $1`,
          [team.id]
        );
        await tx.query(
          `UPDATE team_round_access
           SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
           WHERE team_id = $1 AND round_number = 4`,
          [team.id]
        );
      }

      await tx.query(
        `INSERT INTO scores (team_id, round_id, points, max_points, remarks, is_released, updated_at)
         VALUES ($1, $2, $3, $4, 'Round 4 Four Games Score', TRUE, NOW())
         ON CONFLICT (team_id, round_id)
         DO UPDATE SET points = EXCLUDED.points, max_points = EXCLUDED.max_points, updated_at = NOW()`,
        [team.id, round4.id, totalRound4Score, round4.max_score || 200]
      );

      return {
        status: 200 as const,
        failedValidation: false,
        gameCompleted: challengeNumber === 5,
        allCompleted,
        totalRound4Score,
        completedCount,
        body: {
          ok: true,
          points_awarded: pts,
          total_round4_score: totalRound4Score,
          completed_count: completedCount,
          game_completed: challengeNumber === 5,
          all_completed: allCompleted,
          robotTrace: validation.robotTrace,
          message: validation.message,
        },
      };
    });

    if (txResult.status !== 200) {
      return NextResponse.json(txResult.body, { status: txResult.status });
    }

    if (txResult.failedValidation) {
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: "ROUND4_CHALLENGE_FAILED",
        round_number: 4,
        status: "failed",
        details: {
          game: gameMeta.game_key,
          challenge_number: challengeNumber,
        },
      });
      return NextResponse.json(txResult.body);
    }

    if (!("already_completed" in txResult.body)) {
      await recalculateLeaderboard();
      await logActivity({
        team_id: team.id,
        team_code: team.team_code,
        team_name: team.team_name,
        actor_type: "participant",
        actor_identity: team.leader_name,
        activity_type: txResult.allCompleted
          ? "ROUND4_ALL_GAMES_COMPLETED"
          : txResult.gameCompleted
          ? "ROUND4_GAME_COMPLETED"
          : "ROUND4_CHALLENGE_SOLVED",
        round_number: 4,
        status: "success",
        details: {
          game_number: gameMeta.game_number,
          game_key: gameMeta.game_key,
          challenge_number: challengeNumber,
          points_awarded: challengeMeta.points,
          total_round4_score: txResult.totalRound4Score,
          completed_count: txResult.completedCount,
        },
      });
      publishRealtimeEvent("escape_progress_updated", {
        team_id: team.id,
        game_number: gameMeta.game_number,
        challenge_number: challengeNumber,
        all_completed: txResult.allCompleted,
      });
    }

    return NextResponse.json(txResult.body);
  } catch (error) {
    console.error("Round 4 submit error:", error);
    return NextResponse.json(
      { error: "Failed to save Round 4 challenge progress." },
      { status: 500 }
    );
  }
}
