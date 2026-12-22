"use client";

import { useEffect, useState } from "react";
import {
  Play,
  Lock,
  CheckCircle2,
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
import { ThemeToggle } from "@/components/ThemeToggle";
import { ArenaSculptureFallback } from "@/components/three/ArenaSculptureFallback";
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
  // Local mirror enables instant (<150ms) state patching on answers/hints while syncing silently
  const [localGames, setLocalGames] = useState<CodingGameRoundBundle[]>(codingGames);
  const [activeGameNum, setActiveGameNum] = useState<number | null>(null);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => isSoundMuted());

  useEffect(() => {
    setLocalGames(codingGames);
  }, [codingGames]);

  const totalScore = localGames.reduce((s, g) => s + g.state.score_points, 0);
  const totalMax = localGames.reduce(
    (s, g) => s + g.questions.reduce((qs, q) => qs + q.points, 0),
    0
  );
  const totalSolved = localGames.reduce(
    (s, g) => s + g.questions.filter((q) => q.is_solved).length,
    0
  );
  const totalQuestions = localGames.reduce(
    (s, g) => s + g.questions.length,
    0
  );
  const allConcluded =
    Boolean(escapeCompletedAt) ||
    (localGames.length === 3 &&
      localGames.every(
        (g) =>
          g.state.status === "completed" ||
          g.state.status === "timed_out" ||
          g.state.status === "out_of_credits"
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
      if (Array.isArray(json.rounds)) {
        setLocalGames(json.rounds);
      }
      setActiveGameNum(roundNumber);
      onProgressUpdated();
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

      // Immediately patch question attempts/available points & deadline (+5s on Bomb Defuse solve)
      const applyServerPatch = () => {
        const shouldAdvance = Boolean(json.correct || json.question_closed);
        setLocalGames((prev) =>
          prev.map((bundle) => {
            if (bundle.config.round_number === roundNumber) {
              return {
                ...bundle,
                state: {
                  ...bundle.state,
                  score_points: json.score_points ?? bundle.state.score_points,
                  board_tile: json.board_tile ?? bundle.state.board_tile,
                  current_question_order: shouldAdvance
                    ? json.next_question_order ?? bundle.state.current_question_order
                    : bundle.state.current_question_order,
                  status: json.round_timed_out
                    ? "timed_out"
                    : json.round_completed
                    ? "completed"
                    : "in_progress",
                  deadline_at:
                    json.deadline_at !== undefined
                      ? json.deadline_at
                      : bundle.state.deadline_at,
                  bonus_seconds:
                    bundle.state.bonus_seconds +
                    Number(json.bonus_seconds_added || 0),
                  shared_remaining_seconds:
                    json.shared_remaining_seconds !== undefined
                      ? json.shared_remaining_seconds
                      : bundle.state.shared_remaining_seconds,
                },
                questions: bundle.questions.map((q) =>
                  q.id === questionId
                    ? {
                        ...q,
                        is_solved: json.correct ? true : q.is_solved,
                        question_closed: Boolean(json.question_closed) || q.question_closed,
                        available_points:
                          json.available_points !== undefined
                            ? json.available_points
                            : q.available_points,
                        attempts: q.attempts + 1,
                        points_awarded: json.correct
                          ? json.points_awarded ?? q.points_awarded
                          : q.points_awarded,
                      }
                    : q
                ),
              };
            }
            if (
              (json.round_completed || json.round_timed_out) &&
              bundle.config.round_number === roundNumber + 1 &&
              bundle.state.status === "locked"
            ) {
              return {
                ...bundle,
                state: { ...bundle.state, status: "unlocked" },
              };
            }
            return bundle;
          })
        );
        onProgressUpdated();
      };

      if (json.correct) {
        setTimeout(applyServerPatch, 750);
      } else {
        applyServerPatch();
      }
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
      if (res.ok) {
        setLocalGames((prev) =>
          prev.map((bundle) =>
            bundle.config.round_number === roundNumber
              ? {
                  ...bundle,
                  state: {
                    ...bundle.state,
                    score_points: json.score_points ?? bundle.state.score_points,
                    timeouts_count: bundle.state.timeouts_count + 1,
                    status: json.round_timed_out ? "timed_out" : bundle.state.status,
                    shared_remaining_seconds: 0,
                  },
                }
              : bundle
          )
        );
        onProgressUpdated();
      }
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
      // Patch hint text & available points immediately at 0ms
      setLocalGames((prev) =>
        prev.map((bundle) =>
          bundle.config.round_number === roundNumber
            ? {
                ...bundle,
                state: {
                  ...bundle.state,
                  hint_used_count:
                    bundle.state.hint_used_count + (json.already_used ? 0 : 1),
                },
                questions: bundle.questions.map((q) =>
                  q.id === questionId
                    ? {
                        ...q,
                        hint_used: true,
                        hint_text: json.hint_text || q.hint_text,
                        available_points:
                          json.available_points !== undefined
                            ? json.available_points
                            : q.available_points,
                      }
                    : q
                ),
              }
            : bundle
        )
      );
      onProgressUpdated();
      return json;
    } finally {
      setBusy(false);
    }
  };

  const activeBundle =
    activeGameNum !== null
      ? localGames.find((g) => g.config.round_number === activeGameNum) ?? null
      : null;

  return (
    <div className="space-y-6">
      {/* FULL-SCREEN IMMERSIVE GAME WORLD OVERLAY */}
      {activeBundle && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#1B274A]">
          <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.12),transparent_60%)]" />

          <header className="sticky top-0 z-40 border-b border-white/10 bg-[#121B36] backdrop-blur-xl">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="rounded-full border border-[#F38C2B]/40 bg-[#F38C2B]/15 px-3 py-1 text-xs font-extrabold text-[#E7D7BA]">
                  {activeBundle.config.title}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#1B274A] border border-[#E7D7BA]/25 px-2.5 py-1 text-[11px] font-bold text-slate-300">
                  <Code2 className="h-3.5 w-3.5 text-[#F38C2B]" />
                  {activeBundle.config.language}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-200">
                  <Trophy className="h-4 w-4 text-emerald-300" />
                  <span>
                    Score: {activeBundle.state.score_points} / {activeBundle.state.max_points} pts
                  </span>
                </div>

                <div className="rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] px-3 py-1.5 font-mono-tech text-xs font-bold text-white">
                  Q{" "}
                  {Math.min(
                    activeBundle.state.current_question_order,
                    activeBundle.questions.length
                  )}{" "}
                  / {activeBundle.questions.length}
                </div>

                <ThemeToggle compact />

                <button
                  type="button"
                  onClick={toggleMute}
                  className="rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] p-2 text-slate-200 hover:border-[#F38C2B]/40"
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

          {confirmExitOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl border border-[#F38C2B]/40 bg-[#121B36] p-6 space-y-4 shadow-2xl">
                <h3 className="text-lg font-extrabold text-white">
                  Exit Game World?
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Your solved questions, progress, and earned points are saved in Supabase. You can resume anytime!
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmExitOpen(false)}
                    className="rounded-xl border border-[#E7D7BA]/25 bg-[#1B274A] px-4 py-2 text-xs font-bold text-slate-200"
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

      {allConcluded && (
        <div className="animate-unlock rounded-3xl border-2 border-amber-400/60 bg-gradient-to-r from-purple-950/90 via-amber-950/40 to-emerald-950/80 p-7 text-center space-y-2.5 shadow-2xl">
          <Trophy className="mx-auto h-12 w-12 text-amber-300 animate-bounce" />
          <h2 className="font-mono-tech text-2xl sm:text-3xl font-extrabold tracking-widest text-white">
            ALL THREE CODING GAMES COMPLETED!
          </h2>
          <p className="text-sm text-amber-100">
            Solved {totalSolved} / {totalQuestions} coding challenges for{" "}
            <span className="font-bold text-emerald-300">
              {totalScore} / {totalMax} Round 4 points
            </span>
            !
          </p>
        </div>
      )}

      <div className="animate-page-enter glass-card glass-card-hover relative overflow-hidden rounded-3xl border border-[#F38C2B]/40 p-5 sm:p-6 space-y-4">
        <div className="pointer-events-none absolute -top-20 -right-20 h-48 w-48 rounded-full bg-[#F38C2B]/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F38C2B]/40 bg-[#F38C2B]/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-[#E7D7BA]">
              <Sparkles className="h-3.5 w-3.5" /> Three Immersive Coding Game Rounds (40 Pts Total)
            </span>
            <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
              {round.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Bridge Builder (10 pts) • Snakes & Ladders (10 pts) • Bomb Defuse (20 pts). Pure points scoring — Hints deduct <strong className="text-amber-300">1 pt</strong> per question!
            </p>
          </div>

          <div className="flex items-center gap-3">
            <ArenaSculptureFallback variant="admin_command" className="hidden sm:flex h-20 w-20 shrink-0" />
            <div className="rounded-2xl border border-[#F38C2B]/40 bg-[#121B36] px-4 py-2.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Round 4 Score & Progress
              </p>
              <p className="font-mono-tech text-sm sm:text-base font-extrabold text-[#F38C2B]">
                {totalSolved}/{totalQuestions} Challenges • {totalScore} / 40 pts
              </p>
            </div>
          </div>
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full border border-[#E7D7BA]/25 bg-[#121B36]">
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

      {/* THREE GAME ROUND CARDS */}
      <div className="grid gap-6 lg:grid-cols-3">
        {localGames.map((g) => {
          const { config, state, questions } = g;
          const accent = ROUND_ACCENTS[config.round_number] || ROUND_ACCENTS[1];
          const solvedCount = questions.filter((q) => q.is_solved).length;
          const maxGamePts = questions.reduce((s, q) => s + q.points, 0);
          const isLocked = state.status === "locked" || !config.is_enabled;
          const isDone = state.status === "completed";
          const isTimedOut = state.status === "timed_out" || state.status === "out_of_credits";

          return (
            <div
              key={config.game_key}
              className={`glass-card-hover group overflow-hidden rounded-3xl border bg-[#121B36] flex flex-col shadow-2xl ${
                isLocked ? "border-[#E7D7BA]/25 opacity-60" : accent.border
              }`}
            >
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
                      <Timer className="h-3 w-3" /> {config.question_time_limit_sec}s Shared Timer
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4">
                  <h3 className="text-lg font-extrabold text-white drop-shadow">
                    {config.title}
                  </h3>
                </div>
              </div>

              <div className="flex-1 p-5 flex flex-col justify-between space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  {config.description}
                </p>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#E7D7BA]/25 bg-[#1B274A] p-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400">Pts / Q</p>
                    <p className="font-mono-tech text-xs font-extrabold text-amber-300">
                      {config.round_number === 3 ? "4 pts" : "2 pts"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Progress</p>
                    <p className="font-mono-tech text-xs font-extrabold text-[#F38C2B]">
                      {solvedCount} / {questions.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Score</p>
                    <p className="font-mono-tech text-xs font-extrabold text-emerald-300">
                      {state.score_points} / {maxGamePts}
                    </p>
                  </div>
                </div>

                {isLocked ? (
                  <div className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[#E7D7BA]/25 bg-[#1B274A] px-4 py-3 text-xs font-bold text-slate-400">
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
                    <CheckCircle2 className="h-4 w-4" /> Completed ({state.score_points}/{maxGamePts} pts)
                  </button>
                ) : isTimedOut ? (
                  <button
                    type="button"
                    onClick={() => handleEnterGame(config.round_number)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-3 text-xs font-extrabold text-amber-200"
                  >
                    <ShieldAlert className="h-4 w-4" /> Time Expired ({state.score_points}/{maxGamePts} pts)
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
