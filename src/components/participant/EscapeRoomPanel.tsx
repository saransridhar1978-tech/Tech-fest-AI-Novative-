"use client";

import { useState } from "react";
import {
  Play,
  Lock,
  CheckCircle2,
  Coins,
  Trophy,
  Volume2,
  VolumeX,
  LogOut,
  ShieldAlert,
  Sparkles,
  Code2,
  Timer,
} from "lucide-react";
import type { Round } from "@/lib/types";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { isSoundMuted, setSoundMuted } from "@/lib/sound";
import { BridgeBuilderWorld } from "@/components/participant/games/BridgeBuilderWorld";
import { SnakesLaddersWorld } from "@/components/participant/games/SnakesLaddersWorld";
import { BombDefuseWorld } from "@/components/participant/games/BombDefuseWorld";

const ROUND_ARTWORK: Record<number, string> = {
  1: "/games/bridge-valley-bg.jpg",
  2: "/games/snakes-jungle-bg.jpg",
  3: "/games/bomb-lab-bg.jpg",
};

const ROUND_ACCENTS: Record<
  number,
  { border: string; badge: string; button: string }
> = {
  1: {
    border: "border-amber-400/45",
    badge: "bg-amber-500/20 border-amber-400/50 text-amber-200",
    button: "from-amber-400 to-orange-500 text-slate-950",
  },
  2: {
    border: "border-emerald-400/45",
    badge: "bg-emerald-500/20 border-emerald-400/50 text-emerald-200",
    button: "from-emerald-400 to-cyan-500 text-slate-950",
  },
  3: {
    border: "border-rose-400/45",
    badge: "bg-rose-500/20 border-rose-400/50 text-rose-200",
    button: "from-rose-500 via-purple-600 to-indigo-600 text-white",
  },
};

export function EscapeRoomPanel({
  round,
  codingGames,
  escapeCompletedAt,
  onProgressUpdated,
}: {
  round: Round;
  codingGames: CodingGameRoundBundle[];
  escapeCompletedAt: string | null;
  onProgressUpdated: () => void;
}) {
  const [activeGameNum, setActiveGameNum] = useState<number | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => isSoundMuted());

  const totalScore = codingGames.reduce((s, g) => s + g.state.score_points, 0);
  const totalMax = codingGames.reduce(
    (s, g) => s + g.questions.reduce((qs, q) => qs + q.points, 0),
    0
  );
  const totalSolved = codingGames.reduce(
    (s, g) => s + g.questions.filter((q) => q.is_solved).length,
    0
  );
  const totalQuestions = codingGames.reduce(
    (s, g) => s + g.questions.length,
    0
  );
  const allConcluded =
    Boolean(escapeCompletedAt) ||
    (codingGames.length === 3 &&
      codingGames.every(
        (g) =>
          g.state.status === "completed" || g.state.status === "out_of_credits"
      ));

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const handleEnterGame = async (roundNumber: number) => {
    setLobbyError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/participant/coding-games/enter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ round_number: roundNumber }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLobbyError(json.error || "Unable to enter this game round.");
        return;
      }
      onProgressUpdated();
      setActiveGameNum(roundNumber);
    } catch {
      setLobbyError("Network error while launching game environment.");
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async (
    roundNumber: number,
    questionId: string,
    selectedOption: "A" | "B" | "C" | "D"
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/participant/coding-games/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round_number: roundNumber,
          question_id: questionId,
          selected_option: selectedOption,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, message: json.error || "Submission failed." };
      }
      onProgressUpdated();
      return json;
    } finally {
      setBusy(false);
    }
  };

  const submitTimeout = async (roundNumber: number, questionId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/participant/coding-games/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round_number: roundNumber,
          question_id: questionId,
          timeout: true,
        }),
      });
      const json = await res.json();
      onProgressUpdated();
      return res.ok ? json : { ok: false, message: json.error };
    } finally {
      setBusy(false);
    }
  };

  const unlockHint = async (roundNumber: number, questionId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/participant/coding-games/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round_number: roundNumber,
          question_id: questionId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, message: json.error || "Unable to unlock hint." };
      }
      onProgressUpdated();
      return json;
    } finally {
      setBusy(false);
    }
  };

  const activeBundle =
    activeGameNum !== null
      ? codingGames.find((g) => g.config.round_number === activeGameNum) ?? null
      : null;

  return (
    <div className="space-y-6">
      {/* FULL-SCREEN IMMERSIVE GAME WORLD OVERLAY */}
      {activeBundle && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#030712]">
          {/* Atmospheric Radial Glow */}
          <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.12),transparent_60%)]" />

          {/* Dedicated Immersive Game HUD Header */}
          <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/90 backdrop-blur-xl">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-xs font-extrabold text-cyan-200">
                  {activeBundle.config.title}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-300">
                  <Code2 className="h-3.5 w-3.5 text-purple-400" />
                  {activeBundle.config.language}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {/* Credits Display */}
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200">
                  <Coins className="h-4 w-4 text-amber-300" />
                  <span>Credits: {activeBundle.state.remaining_credits}</span>
                </div>

                {/* Score Display */}
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-200">
                  <Trophy className="h-4 w-4 text-emerald-300" />
                  <span>Score: {activeBundle.state.score_points}</span>
                </div>

                {/* Question Number Indicator */}
                <div className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono-tech text-xs font-bold text-white">
                  Q {Math.min(activeBundle.state.current_question_order, activeBundle.questions.length)} /{" "}
                  {activeBundle.questions.length}
                </div>

                <button
                  type="button"
                  onClick={toggleMute}
                  className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:border-cyan-400"
                  title={muted ? "Unmute SFX" : "Mute SFX"}
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-900/70"
                >
                  <LogOut className="h-3.5 w-3.5" /> Exit Game
                </button>
              </div>
            </div>
          </header>

          {/* Active Immersive Game Stage */}
          <main className="relative z-10 px-4 py-6 sm:px-6">
            {activeBundle.config.game_key === "bridge_builder" && (
              <BridgeBuilderWorld
                bundle={activeBundle}
                busy={busy}
                onSubmitAnswer={(qid, opt) => submitAnswer(1, qid, opt)}
                onUseHint={(qid) => unlockHint(1, qid)}
                onCompletedExit={() => {
                  setActiveGameNum(null);
                  onProgressUpdated();
                }}
              />
            )}

            {activeBundle.config.game_key === "snakes_ladders" && (
              <SnakesLaddersWorld
                bundle={activeBundle}
                busy={busy}
                onSubmitAnswer={(qid, opt) => submitAnswer(2, qid, opt)}
                onUseHint={(qid) => unlockHint(2, qid)}
                onCompletedExit={() => {
                  setActiveGameNum(null);
                  onProgressUpdated();
                }}
              />
            )}

            {activeBundle.config.game_key === "bomb_defuse" && (
              <BombDefuseWorld
                bundle={activeBundle}
                busy={busy}
                onSubmitAnswer={(qid, opt) => submitAnswer(3, qid, opt)}
                onTimeout={(qid) => submitTimeout(3, qid)}
                onUseHint={(qid) => unlockHint(3, qid)}
                onCompletedExit={() => {
                  setActiveGameNum(null);
                  onProgressUpdated();
                }}
              />
            )}
          </main>

          {/* Back / Exit Confirmation Modal */}
          {confirmExitOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl border border-purple-500/40 bg-slate-950 p-6 space-y-4 shadow-2xl">
                <h3 className="text-lg font-extrabold text-white">
                  Exit Game World?
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Your solved questions, score, and remaining credits are saved automatically in Supabase. You can resume anytime!
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmExitOpen(false)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200"
                  >
                    Keep Playing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmExitOpen(false);
                      setActiveGameNum(null);
                    }}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Yes, Exit Game
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* GRAND CELEBRATION BANNER */}
      {allConcluded && (
        <div className="animate-unlock rounded-3xl border-2 border-amber-400/60 bg-gradient-to-r from-purple-950/90 via-amber-950/40 to-emerald-950/80 p-7 text-center space-y-2.5 shadow-2xl">
          <Trophy className="mx-auto h-12 w-12 text-amber-300 animate-bounce" />
          <h2 className="font-mono-tech text-2xl sm:text-3xl font-extrabold tracking-widest text-white">
            ALL THREE CODING GAMES COMPLETED!
          </h2>
          <p className="text-sm text-amber-100">
            Solved {totalSolved} / {totalQuestions} coding challenges for a total of{" "}
            <span className="font-bold text-emerald-300">{totalScore} / {totalMax} points</span>!
          </p>
        </div>
      )}

      {/* LOBBY HEADER & SUMMARY */}
      <div className="glass-card rounded-3xl border border-purple-500/35 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200">
              <Sparkles className="h-3.5 w-3.5" /> Three Immersive Coding Game Rounds
            </span>
            <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
              {round.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Each round starts with <strong className="text-amber-300">10 credits</strong>. Wrong answers cost 1 credit, optional Hints cost 3 credits, and every solved code challenge animates the game world!
            </p>
          </div>

          <div className="rounded-2xl border border-cyan-500/35 bg-slate-950/85 px-4 py-2.5 text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Arena Score & Progress
            </p>
            <p className="font-mono-tech text-sm sm:text-base font-extrabold text-cyan-300">
              {totalSolved}/{totalQuestions} Challenges • {totalScore} pts
            </p>
          </div>
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-rose-500 transition-all duration-500"
            style={{
              width: `${
                totalQuestions > 0
                  ? Math.round((totalSolved / totalQuestions) * 100)
                  : 0
              }%`,
            }}
          />
        </div>

        {lobbyError && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
            {lobbyError}
          </div>
        )}
      </div>

      {/* THREE GAME ROUND CARDS WITH ARTWORK PREVIEWS & ENTER GAME BUTTONS */}
      <div className="grid gap-6 lg:grid-cols-3">
        {codingGames.map((g) => {
          const { config, state, questions } = g;
          const accent = ROUND_ACCENTS[config.round_number] || ROUND_ACCENTS[1];
          const solvedCount = questions.filter((q) => q.is_solved).length;
          const isLocked = state.status === "locked" || !config.is_enabled;
          const isDone = state.status === "completed";
          const isOut = state.status === "out_of_credits";

          return (
            <div
              key={config.game_key}
              className={`group overflow-hidden rounded-3xl border bg-slate-950/85 flex flex-col shadow-2xl transition ${
                isLocked ? "border-slate-800 opacity-60" : accent.border
              }`}
            >
              {/* Artwork Preview Banner */}
              <div className="relative h-44 w-full overflow-hidden">
                <img
                  src={ROUND_ARTWORK[config.round_number] || ROUND_ARTWORK[1]}
                  alt={config.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md ${accent.badge}`}
                  >
                    {config.language}
                  </span>
                  {config.question_time_limit_sec && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 bg-rose-950/85 px-2.5 py-0.5 text-[10px] font-bold text-rose-200">
                      <Timer className="h-3 w-3" /> {config.question_time_limit_sec}s / Q
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4">
                  <h3 className="text-lg font-extrabold text-white drop-shadow">
                    {config.title}
                  </h3>
                </div>
              </div>

              {/* Card Details & Credits/Score Telemetry */}
              <div className="flex-1 p-5 flex flex-col justify-between space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  {config.description}
                </p>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400">Credits</p>
                    <p className="font-mono-tech text-xs font-extrabold text-amber-300">
                      {state.remaining_credits} / {config.starting_credits}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Progress</p>
                    <p className="font-mono-tech text-xs font-extrabold text-cyan-300">
                      {solvedCount} / {questions.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Score</p>
                    <p className="font-mono-tech text-xs font-extrabold text-emerald-300">
                      {state.score_points} pts
                    </p>
                  </div>
                </div>

                {isLocked ? (
                  <div className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs font-bold text-slate-400">
                    <Lock className="h-4 w-4" />
                    {!config.is_enabled
                      ? "Disabled by Admin"
                      : `Complete Round ${config.round_number - 1} to Unlock`}
                  </div>
                ) : isDone ? (
                  <button
                    type="button"
                    onClick={() => handleEnterGame(config.round_number)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Completed ({state.score_points} pts)
                  </button>
                ) : isOut ? (
                  <button
                    type="button"
                    onClick={() => handleEnterGame(config.round_number)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-xs font-extrabold text-amber-200"
                  >
                    <ShieldAlert className="h-4 w-4" /> Out of Credits ({state.score_points} pts)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleEnterGame(config.round_number)}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r px-5 py-3 text-sm font-extrabold shadow-xl transition hover:brightness-110 disabled:opacity-50 ${accent.button}`}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {state.status === "in_progress" ? "RESUME GAME" : "ENTER GAME"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
