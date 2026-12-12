"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Lock,
  Unlock,
  Trophy,
  Volume2,
  VolumeX,
  Gamepad2,
  Sparkles,
} from "lucide-react";
import type { Round } from "@/lib/types";
import type { Round4GameKey, Round4GameMeta } from "@/lib/round4-games";
import { isSoundMuted, setSoundMuted } from "@/lib/sound";
import { BridgeBuilderGame } from "@/components/participant/games/BridgeBuilderGame";
import { RobotRescueGame } from "@/components/participant/games/RobotRescueGame";
import { BombDefuseGame } from "@/components/participant/games/BombDefuseGame";
import { FinalBossGame } from "@/components/participant/games/FinalBossGame";

export interface Round4ProgressRecord {
  game_number: number;
  game_key: Round4GameKey;
  challenge_number: number;
  status: "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
  completed_at: string | null;
}

export function EscapeRoomPanel({
  round,
  games,
  progressRows,
  escapeCompletedAt,
  onProgressUpdated,
}: {
  round: Round;
  games: Round4GameMeta[];
  progressRows: Round4ProgressRecord[];
  escapeCompletedAt: string | null;
  onProgressUpdated: () => void;
}) {
  const [muted, setMuted] = useState(() => isSoundMuted());

  // Compute per-game progress maps & unlock state
  const gameStates = useMemo(() => {
    return games.map((g) => {
      const map = new Map<
        number,
        { status: "locked" | "unlocked" | "completed"; attempts: number; score_awarded: number }
      >();
      let completedCount = 0;
      let scoreSum = 0;
      let hasExplicitUnlock = false;

      for (let ch = 1; ch <= 5; ch++) {
        const row = progressRows.find(
          (r) => r.game_number === g.game_number && r.challenge_number === ch
        );
        if (row) {
          if (row.status === "unlocked" || row.status === "completed") {
            hasExplicitUnlock = true;
          }
          if (row.status === "completed") {
            completedCount += 1;
            scoreSum += Number(row.score_awarded || 0);
          }
          map.set(ch, {
            status: row.status,
            attempts: Number(row.attempts || 0),
            score_awarded: Number(row.score_awarded || 0),
          });
        } else {
          const prevDone =
            ch > 1 && map.get(ch - 1)?.status === "completed";
          map.set(ch, {
            status: prevDone ? "unlocked" : "locked",
            attempts: 0,
            score_awarded: 0,
          });
        }
      }

      const prevGameDone =
        g.game_number === 1
          ? true
          : progressRows.filter(
              (r) =>
                r.game_number === g.game_number - 1 && r.status === "completed"
            ).length >= 5;

      const unlocked = g.game_number === 1 || prevGameDone || hasExplicitUnlock;
      if (unlocked && map.get(1)?.status === "locked") {
        map.set(1, { status: "unlocked", attempts: 0, score_awarded: 0 });
      }

      return {
        game: g,
        map,
        completedCount,
        scoreSum,
        unlocked,
        completed: completedCount >= 5,
      };
    });
  }, [games, progressRows]);

  const defaultGameNumber =
    gameStates.find((gs) => gs.unlocked && !gs.completed)?.game.game_number ?? 1;
  const [selectedGameNum, setSelectedGameNum] = useState<number>(defaultGameNumber);

  const activeGameState =
    gameStates.find((gs) => gs.game.game_number === selectedGameNum) ??
    gameStates[0];

  const totalCleared = gameStates.reduce((s, g) => s + g.completedCount, 0);
  const totalChallenges = games.length * 5;
  const totalScore = gameStates.reduce((s, g) => s + g.scoreSum, 0);
  const allGamesDone =
    Boolean(escapeCompletedAt) ||
    (totalChallenges > 0 && totalCleared >= totalChallenges);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const submitChallenge = async (
    gameKey: Round4GameKey,
    challengeNumber: number,
    payload: Record<string, unknown>
  ) => {
    const res = await fetch("/api/participant/round4/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        game_key: gameKey,
        challenge_number: challengeNumber,
        payload,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      return { ok: false, message: json.error || "Submission rejected." };
    }
    if (json.ok) {
      onProgressUpdated();
    }
    return json;
  };

  if (games.length === 0) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-300">
        Round 4 games are loading...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Grand Completion Celebration Banner */}
      {allGamesDone && (
        <div className="animate-unlock rounded-3xl border-2 border-amber-400/60 bg-gradient-to-r from-purple-950/90 via-amber-950/50 to-emerald-950/80 p-8 text-center space-y-3 shadow-2xl">
          <Trophy className="mx-auto h-14 w-14 text-amber-300 animate-bounce" />
          <h2 className="font-mono-tech text-2xl sm:text-4xl font-extrabold tracking-widest text-white">
            MISSION COMPLETED!
          </h2>
          <p className="text-sm sm:text-base text-amber-100 max-w-2xl mx-auto">
            Incredible work! Your team conquered all 4 Round 4 Games and cleared every single challenge ({totalCleared}/{totalChallenges}) for{" "}
            <span className="font-bold text-emerald-300">{totalScore} points</span>!
          </p>
        </div>
      )}

      {/* 4-Game Arcade Header & Progress */}
      <div className="glass-card rounded-3xl border border-purple-500/35 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200">
              <Gamepad2 className="h-3.5 w-3.5" /> Round 4 • 4 Playable AI Games Arcade
            </span>
            <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
              {round.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Complete all 5 stages inside each game to unlock the next challenge! (80% fun & easy, 20% slightly tricky)
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? "Unmute Game Sounds" : "Mute Game Sounds"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4 text-rose-400" /> Muted
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-emerald-400" /> SFX On
                </>
              )}
            </button>

            <div className="rounded-2xl border border-cyan-500/35 bg-slate-950/85 px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Campaign Progress
              </p>
              <p className="font-mono-tech text-sm sm:text-base font-extrabold text-cyan-300">
                {totalCleared} / {totalChallenges} Stages • {totalScore} pts
              </p>
            </div>
          </div>
        </div>

        {/* Overall 20-Challenge Progress Bar */}
        <div className="h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-purple-500 transition-all duration-500"
            style={{
              width: `${Math.round((totalCleared / Math.max(1, totalChallenges)) * 100)}%`,
            }}
          />
        </div>

        {/* 4 Distinct Game Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {gameStates.map((gs) => {
            const isSelected = gs.game.game_number === activeGameState?.game.game_number;
            return (
              <button
                key={gs.game.game_key}
                type="button"
                disabled={!gs.unlocked}
                onClick={() => gs.unlocked && setSelectedGameNum(gs.game.game_number)}
                className={`rounded-2xl border p-4 text-left transition ${
                  !gs.unlocked
                    ? "border-slate-800/80 bg-slate-950/40 opacity-50 cursor-not-allowed"
                    : isSelected
                    ? "border-cyan-400 bg-gradient-to-br from-purple-600/30 to-cyan-500/20 shadow-xl ring-1 ring-cyan-400/50"
                    : gs.completed
                    ? "border-emerald-500/50 bg-emerald-950/25 hover:border-emerald-400"
                    : "border-slate-700 bg-slate-950/75 hover:border-purple-400/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{gs.game.emoji}</span>
                  {gs.completed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Done
                    </span>
                  ) : !gs.unlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                      <Unlock className="h-3 w-3" /> Play
                    </span>
                  )}
                </div>

                <h3 className="mt-2 text-sm font-extrabold text-white">
                  Game {gs.game.game_number}: {gs.game.title}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                  {gs.game.subtitle}
                </p>

                <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono-tech">
                  <span className="text-cyan-300 font-bold">
                    {gs.completedCount}/5 Stages
                  </span>
                  <span className="text-amber-300 font-bold">
                    {gs.scoreSum} / 50 pts
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Render the Distinct Active Playable Game Component */}
      {activeGameState?.game.game_key === "bridge_builder" && (
        <BridgeBuilderGame
          challenges={activeGameState.game.challenges}
          progressByChallenge={activeGameState.map}
          onSubmitChallenge={(ch, payload) =>
            submitChallenge("bridge_builder", ch, payload)
          }
          onGameCompleted={() => setSelectedGameNum(2)}
        />
      )}

      {activeGameState?.game.game_key === "robot_rescue" && (
        <RobotRescueGame
          challenges={activeGameState.game.challenges}
          progressByChallenge={activeGameState.map}
          onSubmitChallenge={(ch, payload) =>
            submitChallenge("robot_rescue", ch, payload)
          }
          onGameCompleted={() => setSelectedGameNum(3)}
        />
      )}

      {activeGameState?.game.game_key === "bomb_defuse" && (
        <BombDefuseGame
          challenges={activeGameState.game.challenges}
          progressByChallenge={activeGameState.map}
          onSubmitChallenge={(ch, payload) =>
            submitChallenge("bomb_defuse", ch, payload)
          }
          onGameCompleted={() => setSelectedGameNum(4)}
        />
      )}

      {activeGameState?.game.game_key === "final_boss" && (
        <FinalBossGame
          challenges={activeGameState.game.challenges}
          progressByChallenge={activeGameState.map}
          onSubmitChallenge={(ch, payload) =>
            submitChallenge("final_boss", ch, payload)
          }
          onAllGamesCompleted={onProgressUpdated}
        />
      )}

      {allGamesDone && (
        <div className="text-center text-xs text-emerald-300 flex items-center justify-center gap-1.5">
          <Sparkles className="h-4 w-4" />
          All scores are permanently saved in Supabase and reflected on the Leaderboard!
        </div>
      )}
    </div>
  );
}
