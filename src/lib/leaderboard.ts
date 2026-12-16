import { dbExecute, dbQuery } from "./db";
import { publishRealtimeEvent } from "./realtime";

export async function recalculateLeaderboard(): Promise<void> {
  // Ensure every existing team has a leaderboard row without failing on concurrent team deletes
  try {
    await dbExecute(
      `INSERT INTO leaderboards (team_id)
       SELECT id FROM teams
       ON CONFLICT (team_id) DO NOTHING`
    );
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== "23503") throw err;
  }

  const teams = await dbQuery<{
    id: string;
    escape_started_at: string | null;
    escape_completed_at: string | null;
  }>(`SELECT id, escape_started_at, escape_completed_at FROM teams`);

  const scoreRows = await dbQuery<{
    team_id: string;
    round_number: number;
    points: string;
  }>(
    `SELECT s.team_id, r.round_number, s.points::text AS points
     FROM scores s
     JOIN rounds r ON r.id = s.round_id`
  );

  // Also sum coding game round scores from game_team_round_state (fallback to round4_challenge_progress) if no manual override in scores
  const codingGameRows = await dbQuery<{
    team_id: string;
    points: string;
  }>(
    `SELECT team_id, COALESCE(SUM(score_points), 0)::text AS points
     FROM game_team_round_state
     GROUP BY team_id`
  );

  const round4PointsRows = await dbQuery<{
    team_id: string;
    points: string;
  }>(
    `SELECT team_id, COALESCE(SUM(score_awarded), 0)::text AS points
     FROM round4_challenge_progress
     GROUP BY team_id`
  );

  const blacksiteRows = await dbQuery<{ team_id: string; points: string }>(
    `SELECT team_id, score_points::text AS points FROM nexus_blacksite_progress`
  );

  const orbitR4Rows = await dbQuery<{ team_id: string; points: string }>(
    `SELECT team_id, total_score::text AS points FROM orbit_r4_team_state`
  );

  const escapeMap = new Map<string, number>();
  for (const row of round4PointsRows) {
    if (Number(row.points) > 0) {
      escapeMap.set(row.team_id, Number(row.points));
    }
  }
  for (const row of codingGameRows) {
    if (Number(row.points) > 0) {
      escapeMap.set(row.team_id, Number(row.points));
    }
  }
  for (const row of blacksiteRows) {
    if (Number(row.points) > 0) {
      escapeMap.set(row.team_id, Number(row.points));
    }
  }
  for (const row of orbitR4Rows) {
    if (Number(row.points) > 0) {
      escapeMap.set(row.team_id, Number(row.points));
    }
  }

  const scoreMap = new Map<string, Record<number, number>>();
  for (const row of scoreRows) {
    if (!scoreMap.has(row.team_id)) scoreMap.set(row.team_id, {});
    scoreMap.get(row.team_id)![row.round_number] = Number(row.points);
  }

  const computed: Array<{
    team_id: string;
    r1: number;
    r2: number;
    r3: number;
    r4: number;
    r5: number;
    total: number;
    escapeCompleted: boolean;
    escapeTimeSec: number | null;
  }> = [];

  for (const t of teams) {
    const teamScores = scoreMap.get(t.id) || {};
    const r1 = teamScores[1] ?? 0;
    const r2 = teamScores[2] ?? 0;
    const r3 = teamScores[3] ?? 0;
    const r4 = teamScores[4] ?? escapeMap.get(t.id) ?? 0;
    // Exactly 4 main competition rounds (10 + 20 + 30 + 40 = 100 pts max)
    const r5 = 0;
    const total = r1 + r2 + r3 + r4;

    const escapeCompleted = Boolean(t.escape_completed_at);
    let escapeTimeSec: number | null = null;
    if (t.escape_started_at && t.escape_completed_at) {
      escapeTimeSec = Math.max(
        1,
        Math.round(
          (new Date(t.escape_completed_at).getTime() -
            new Date(t.escape_started_at).getTime()) /
            1000
        )
      );
    }

    computed.push({
      team_id: t.id,
      r1,
      r2,
      r3,
      r4,
      r5,
      total,
      escapeCompleted,
      escapeTimeSec,
    });
  }

  // Sort by total score DESC, then escapeCompleted DESC, then fastest escapeTimeSec ASC
  computed.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (a.escapeCompleted !== b.escapeCompleted) return a.escapeCompleted ? -1 : 1;
    if (a.escapeTimeSec !== null && b.escapeTimeSec !== null) {
      return a.escapeTimeSec - b.escapeTimeSec;
    }
    return 0;
  });

  for (let i = 0; i < computed.length; i++) {
    const c = computed[i];
    await dbExecute(
      `UPDATE leaderboards
       SET round1_score = $2,
           round2_score = $3,
           round3_score = $4,
           round4_score = $5,
           round5_score = $6,
           total_score = $7,
           escape_completed = $8,
           escape_time_seconds = $9,
           rank_position = $10,
           updated_at = NOW()
       WHERE team_id = $1`,
      [
        c.team_id,
        c.r1,
        c.r2,
        c.r3,
        c.r4,
        c.r5,
        c.total,
        c.escapeCompleted,
        c.escapeTimeSec,
        i + 1,
      ]
    );
  }

  publishRealtimeEvent("leaderboard_updated", {});
}
