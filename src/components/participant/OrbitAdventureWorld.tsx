"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  CheckCircle2,
  Clock,
  Film,
  KeyRound,
  Lock,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  Unlock,
} from "lucide-react";
import type { OrbitR4StatePublic } from "@/lib/orbit-r4-service";
import {
  OPENING_CLIPS,
  type OrbitCinemaClipId,
} from "@/components/participant/OrbitStoryCinema";

const LazyOrbitStoryCinema = dynamic(
  () =>
    import("@/components/participant/OrbitStoryCinema").then(
      (m) => m.OrbitStoryCinema
    ),
  {
    ssr: false,
    loading: () => (
      <div className="glass-card rounded-3xl border border-[#F38C2B]/40 p-10 text-center text-xs font-mono-tech text-[#E7D7BA]">
        Initializing 2D Cartoon Adventure Cinema...
      </div>
    ),
  }
);

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function OrbitAdventureWorld({
  orbitR4,
  onSync,
}: {
  orbitR4: OrbitR4StatePublic;
  onSync: () => Promise<void> | void;
}) {
  const [openingIdx, setOpeningIdx] = useState(0);
  const [activeClip, setActiveClip] = useState<{
    clipId: OrbitCinemaClipId;
    customDialogue?: string;
    customTitle?: string;
    keyLabel?: string;
    onDone: () => void;
  } | null>(null);
  const [selectedSubround, setSelectedSubround] = useState<number>(
    Math.min(4, Math.max(1, orbitR4.current_subround || 1))
  );
  const [viewMode, setViewMode] = useState<"subround" | "master">(
    orbitR4.master_stage_unlocked ? "master" : "subround"
  );
  const [seenIntros, setSeenIntros] = useState<Record<number, boolean>>({});
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [revealedClues, setRevealedClues] = useState<Record<string, boolean>>({});
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const [qFeedback, setQFeedback] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  // Master Key Assembly Stage
  const [arrangedOrder, setArrangedOrder] = useState<number[]>([]);
  const [masterInput, setMasterInput] = useState("");
  const [masterMsg, setMasterMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [busyMaster, setBusyMaster] = useState(false);
  const [startingMission, setStartingMission] = useState(false);

  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    if (!orbitR4.story_started || orbitR4.master_unlocked || orbitR4.timed_out) {
      return;
    }
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [orbitR4.story_started, orbitR4.master_unlocked, orbitR4.timed_out]);

  const liveRemainingSec = useMemo(() => {
    if (!orbitR4.story_started) return orbitR4.remaining_seconds || 3000;
    if (orbitR4.master_unlocked || orbitR4.timed_out) return 0;
    if (!orbitR4.deadline_at) return orbitR4.remaining_seconds;
    return Math.max(
      0,
      Math.ceil((new Date(orbitR4.deadline_at).getTime() - tickNow) / 1000)
    );
  }, [orbitR4, tickNow]);

  useEffect(() => {
    if (activeClip) return;
    if (orbitR4.master_unlocked || orbitR4.all_active_subrounds_completed) {
      setViewMode("master");
    } else {
      const nextSr = Math.min(4, Math.max(1, orbitR4.current_subround || 1));
      setSelectedSubround(nextSr);
    }
  }, [
    orbitR4.current_subround,
    orbitR4.master_unlocked,
    orbitR4.all_active_subrounds_completed,
    activeClip,
  ]);

  // Queue Sub-Round intro clip automatically once per unlocked sub-round
  useEffect(() => {
    if (
      !orbitR4.story_started ||
      orbitR4.timed_out ||
      orbitR4.master_unlocked ||
      viewMode !== "subround" ||
      activeClip
    ) {
      return;
    }
    const sr = orbitR4.subrounds.find(
      (s) => s.subround_number === selectedSubround
    );
    if (sr && sr.unlocked && !sr.completed && !seenIntros[sr.subround_number]) {
      const clipId = `subround_${sr.subround_number}_intro` as OrbitCinemaClipId;
      setActiveClip({
        clipId,
        customDialogue: sr.intro_dialogue,
        customTitle: `SUB-ROUND ${sr.subround_number} – ${sr.title}`,
        onDone: () => {
          setSeenIntros((p) => ({ ...p, [sr.subround_number]: true }));
          setActiveClip(null);
        },
      });
    }
  }, [
    orbitR4.story_started,
    orbitR4.timed_out,
    orbitR4.master_unlocked,
    orbitR4.subrounds,
    selectedSubround,
    viewMode,
    seenIntros,
    activeClip,
  ]);

  const handleStartMission = async () => {
    setStartingMission(true);
    try {
      const res = await fetch("/api/participant/orbit-r4", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_mission" }),
      });
      if (res.ok) {
        await onSync();
      }
    } finally {
      setStartingMission(false);
    }
  };

  const handleSubmitQuestion = async (
    e: React.FormEvent,
    questionId: string,
    subroundNum: number
  ) => {
    e.preventDefault();
    const ans = (answersMap[questionId] || "").trim();
    if (!ans) return;

    setBusyQuestionId(questionId);
    setQFeedback((prev) => {
      const copy = { ...prev };
      delete copy[questionId];
      return copy;
    });

    try {
      const res = await fetch("/api/participant/orbit-r4", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_question",
          question_id: questionId,
          answer: ans,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQFeedback((p) => ({
          ...p,
          [questionId]: { ok: false, text: data.error || "Unable to verify answer." },
        }));
        return;
      }

      setQFeedback((p) => ({
        ...p,
        [questionId]: { ok: Boolean(data.correct), text: data.message || "" },
      }));

      if (data.correct) {
        setAnswersMap((p) => ({ ...p, [questionId]: "" }));
        await onSync();

        if (data.subround_completed) {
          const transId = `transition_${Math.min(4, subroundNum)}` as OrbitCinemaClipId;
          const srDoneCount = data.state?.completed_subrounds?.length || subroundNum;
          const allDoneNow = Boolean(data.state?.all_active_subrounds_completed);
          setActiveClip({
            clipId: allDoneNow ? "transition_4" : transId,
            keyLabel: data.awarded_key?.key_name || `Key ${srDoneCount}`,
            onDone: () => {
              setActiveClip(null);
              if (allDoneNow) {
                setViewMode("master");
              } else {
                const nextActive = data.state?.subrounds?.find(
                  (s: { is_active: boolean; unlocked: boolean; completed: boolean }) =>
                    s.is_active && s.unlocked && !s.completed
                );
                if (nextActive) {
                  setSelectedSubround(nextActive.subround_number);
                }
              }
            },
          });
        }
      }
    } finally {
      setBusyQuestionId(null);
    }
  };

  const earnedSubrounds = useMemo(
    () => orbitR4.subrounds.filter((s) => s.key_earned),
    [orbitR4.subrounds]
  );

  const toggleArrangeKey = (num: number) => {
    setArrangedOrder((prev) =>
      prev.includes(num) ? prev.filter((x) => x !== num) : [...prev, num]
    );
  };

  const handleSubmitMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterInput.trim()) return;
    setBusyMaster(true);
    setMasterMsg(null);
    try {
      const res = await fetch("/api/participant/orbit-r4", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_master",
          master_answer: masterInput,
          arranged_order: arrangedOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMasterMsg({
          ok: false,
          text: data.error || "Master Key rejected.",
        });
        return;
      }
      setMasterMsg({
        ok: true,
        text: data.message || "ORBIT AI RESTORED!",
      });
      await onSync();
      setActiveClip({
        clipId: "victory_finale",
        onDone: () => setActiveClip(null),
      });
    } finally {
      setBusyMaster(false);
    }
  };

  // ======================================================
  // OPENING STORY CINEMA (CLIPS 1..8 -> START MISSION)
  // ======================================================
  if (!orbitR4.story_started) {
    const clipId = OPENING_CLIPS[openingIdx] || "clip1_city";
    const isFinalIntro = openingIdx >= OPENING_CLIPS.length - 1;

    return (
      <div className="space-y-4">
        {/* Clip Progress Dots 1..8 */}
        <div className="glass-card rounded-2xl border border-[#F38C2B]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <ShieldAlert className="h-4 w-4 text-[#F38C2B]" />
            <span>THE FALL OF ORBIT AI — STORY OPENING</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {OPENING_CLIPS.map((c, idx) => (
              <button
                key={c}
                type="button"
                onClick={() => setOpeningIdx(idx)}
                className={`h-7 px-2.5 rounded-full text-[11px] font-bold transition ${
                  idx === openingIdx
                    ? "bg-gradient-to-r from-[#F38C2B] to-[#F38C2B] text-white"
                    : idx < openingIdx
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                    : "bg-[#1B274A] text-slate-400 border border-[#E7D7BA]/25"
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <LazyOrbitStoryCinema
          clipId={clipId}
          ctaLabel={
            isFinalIntro
              ? startingMission
                ? "Launching Mission..."
                : "START MISSION"
              : `Next Clip (${openingIdx + 2}/8) →`
          }
          onFinished={() => {
            if (isFinalIntro) {
              void handleStartMission();
            } else {
              setOpeningIdx((i) => Math.min(OPENING_CLIPS.length - 1, i + 1));
            }
          }}
        />

        {!isFinalIntro && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleStartMission}
              disabled={startingMission}
              className="rounded-full border border-[#F38C2B]/60 bg-[#1B274A]/90 px-5 py-2 text-xs font-bold text-[#E7D7BA] hover:text-white"
            >
              {startingMission ? "Starting..." : "Skip Story & START MISSION →"}
            </button>
          </div>
        )}
      </div>
    );
  }

  const currentSr = orbitR4.subrounds.find(
    (s) => s.subround_number === selectedSubround
  );

  return (
    <div className="space-y-5">
      {/* Round 4 Top Game HUD */}
      <div className="glass-card rounded-3xl border border-[#F38C2B]/45 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#E7D7BA]">
            ROUND 4 • AI ESCAPE RIDDLE ROOM (ORBIT AI VS NEXUS)
          </p>
          <h2 className="text-lg sm:text-xl font-black text-white">
            Guardians of Innovation — Break the Barriers
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-2xl border border-[#F38C2B]/40 bg-[#121B36]/85 px-4 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#F38C2B] flex items-center gap-1 justify-center">
              <Clock className="h-3 w-3" /> R4 TIMER
            </p>
            <p className="font-mono-tech text-xl font-black text-white leading-none mt-0.5">
              {orbitR4.master_unlocked
                ? "VICTORY"
                : orbitR4.timed_out || liveRemainingSec <= 0
                ? "TIME UP"
                : formatClock(liveRemainingSec)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/30 px-4 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-emerald-300">
              ROUND 4 SCORE
            </p>
            <p className="font-mono-tech text-xl font-black text-white leading-none mt-0.5">
              {orbitR4.total_score}/40
            </p>
          </div>
        </div>
      </div>

      {/* Four Internal Keys + Sub-Round Navigation Rail */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {orbitR4.subrounds.map((sr) => {
          const isCurrent =
            viewMode === "subround" && selectedSubround === sr.subround_number;
          return (
            <button
              key={sr.subround_number}
              type="button"
              disabled={!sr.unlocked}
              onClick={() => {
                setViewMode("subround");
                setSelectedSubround(sr.subround_number);
                setActiveClip(null);
              }}
              className={`rounded-2xl border p-3 text-left transition ${
                isCurrent
                  ? "border-[#F38C2B] bg-[#1B274A]/90 shadow-[0_0_20px_rgba(211,75,190,0.35)]"
                  : sr.completed
                  ? "border-emerald-400/50 bg-emerald-950/25"
                  : sr.unlocked
                  ? "border-[#F38C2B]/50 bg-[#121B36]/80"
                  : "border-[#E7D7BA]/25 bg-[#121B36]/60 opacity-60 cursor-not-allowed"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold uppercase">
                <span className="text-[#E7D7BA]">
                  Sub-Round {sr.subround_number}
                </span>
                {sr.key_earned ? (
                  <KeyRound className="h-3.5 w-3.5 text-emerald-300" />
                ) : sr.unlocked ? (
                  <Unlock className="h-3.5 w-3.5 text-[#F38C2B]" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                )}
              </div>
              <p className="mt-1 truncate text-xs font-bold text-white">
                {sr.title}
              </p>
              <p className="truncate text-[10px] text-slate-400 mt-0.5">
                {sr.is_reserved && !sr.is_active
                  ? "Reserved (Admin)"
                  : sr.key_earned
                  ? `Key: ${sr.key_name}`
                  : `${sr.questions.filter((q) => q.solved).length}/${
                      sr.questions.length || 5
                    } solved`}
              </p>
            </button>
          );
        })}

        {/* Final Master Key Stage Tab (Internal to Round 4!) */}
        <button
          type="button"
          disabled={!orbitR4.master_stage_unlocked}
          onClick={() => {
            setViewMode("master");
            setActiveClip(null);
          }}
          className={`rounded-2xl border p-3 text-left transition ${
            viewMode === "master"
              ? "border-amber-400 bg-amber-950/35 shadow-[0_0_22px_rgba(251,191,36,0.35)]"
              : orbitR4.master_stage_unlocked
              ? "border-amber-400/50 bg-[#121B36]/80"
              : "border-[#E7D7BA]/25 bg-[#121B36]/60 opacity-55 cursor-not-allowed"
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold uppercase">
            <span className="text-amber-300">Final Stage</span>
            {orbitR4.master_unlocked ? (
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
            ) : orbitR4.master_stage_unlocked ? (
              <Unlock className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-slate-500" />
            )}
          </div>
          <p className="mt-1 truncate text-xs font-bold text-white">
            MASTER KEY VAULT
          </p>
          <p className="truncate text-[10px] text-amber-200/80 mt-0.5">
            {orbitR4.master_unlocked
              ? "ORBIT AI Restored"
              : orbitR4.master_stage_unlocked
              ? "Ready for Override"
              : "Locked"}
          </p>
        </button>
      </div>

      {/* Active Story Clip / Transition / Victory Animation */}
      {activeClip && (
        <LazyOrbitStoryCinema
          clipId={activeClip.clipId}
          customDialogue={activeClip.customDialogue}
          customTitle={activeClip.customTitle}
          keyLabel={activeClip.keyLabel}
          ctaLabel={
            activeClip.clipId === "victory_finale"
              ? "View Victory Summary →"
              : activeClip.clipId.startsWith("transition")
              ? "Proceed to Next Challenge →"
              : "Begin Sub-Round Challenge →"
          }
          onFinished={activeClip.onDone}
        />
      )}

      {/* VICTORY COMPLETION BANNER (Exact Part 12 Dialogue) */}
      {orbitR4.master_unlocked && !activeClip && (
        <div className="glass-card rounded-3xl border-2 border-emerald-400/70 bg-gradient-to-br from-emerald-950/60 via-[#121B36] to-amber-950/40 p-7 text-center space-y-3">
          <Trophy className="h-14 w-14 text-amber-300 mx-auto" />
          <div className="space-y-1 font-black tracking-wide text-white text-base sm:text-xl">
            <p className="text-emerald-300">CONGRATULATIONS, GUARDIAN!</p>
            <p>YOU COMPLETED EVERY CHALLENGE!</p>
            <p>YOU COLLECTED ALL FOUR KEYS!</p>
            <p className="text-[#F38C2B]">YOU DEFEATED NEXUS!</p>
            <p className="text-[#F38C2B]">ORBIT AI HAS BEEN RESTORED!</p>
            <p className="text-amber-300 pt-1">
              YOU ARE THE TRUE GUARDIANS OF INNOVATION!
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setActiveClip({
                clipId: "victory_finale",
                onDone: () => setActiveClip(null),
              })
            }
            className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
          >
            <Film className="h-4 w-4" /> Replay Final Victory Clip
          </button>
        </div>
      )}

      {/* SUB-ROUND PUZZLE QUESTIONS UI (No answers/explanations sent!) */}
      {viewMode === "subround" && currentSr && !activeClip && (
        <div className="glass-card rounded-3xl border border-[#F38C2B]/45 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono-tech text-xs font-bold uppercase text-[#F38C2B]">
                SUB-ROUND {currentSr.subround_number} • BARRIER {currentSr.subround_number}
              </p>
              <h3 className="text-xl sm:text-2xl font-black text-white">
                {currentSr.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {currentSr.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveClip({
                  clipId: `subround_${currentSr.subround_number}_intro` as OrbitCinemaClipId,
                  customDialogue: currentSr.intro_dialogue,
                  customTitle: `SUB-ROUND ${currentSr.subround_number} – ${currentSr.title}`,
                  onDone: () => setActiveClip(null),
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F38C2B]/60 bg-[#1B274A] px-3.5 py-1.5 text-xs font-bold text-[#E7D7BA] hover:text-white"
            >
              <Film className="h-3.5 w-3.5" /> Replay Barrier Intro
            </button>
          </div>

          {currentSr.questions.length === 0 ? (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-950/25 p-5 text-xs text-amber-200">
              This configurable barrier is awaiting Admin questions.
            </div>
          ) : (
            <div className="space-y-4">
              {currentSr.questions.map((q) => {
                const fb = qFeedback[q.id];
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                      q.solved
                        ? "border-emerald-400/50 bg-emerald-950/25"
                        : "border-[#1B274A] bg-[#121B36]/85"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#E7D7BA]">
                        Q{q.question_order}. {q.title}
                      </span>
                      {q.solved ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Solved (+{q.points} pts)
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#1B274A] px-2.5 py-0.5 font-mono-tech text-[11px] font-bold text-[#F38C2B]">
                          +{q.points} pts
                        </span>
                      )}
                    </div>

                    <p className="text-sm sm:text-base font-bold text-white whitespace-pre-line">
                      {q.prompt}
                    </p>

                    {q.clue_text && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedClues((p) => ({ ...p, [q.id]: !p[q.id] }))
                          }
                          className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline"
                        >
                          {revealedClues[q.id] ? "Hide Clue" : "Need a Clue?"}
                        </button>
                        {revealedClues[q.id] && (
                          <p className="mt-1.5 rounded-xl border border-amber-400/35 bg-amber-950/25 px-3 py-2 text-xs text-amber-100">
                            {q.clue_text}
                          </p>
                        )}
                      </div>
                    )}

                    {fb && (
                      <div
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                          fb.ok
                            ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                            : "border-rose-500/50 bg-rose-500/15 text-rose-200"
                        }`}
                      >
                        {fb.text}
                      </div>
                    )}

                    {!q.solved && !orbitR4.timed_out && (
                      <form
                        onSubmit={(e) =>
                          handleSubmitQuestion(e, q.id, currentSr.subround_number)
                        }
                        className="flex flex-col sm:flex-row gap-2.5 pt-1"
                      >
                        <input
                          type="text"
                          value={answersMap[q.id] || ""}
                          onChange={(e) =>
                            setAnswersMap((p) => ({
                              ...p,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Type your answer..."
                          className="flex-1 rounded-xl border border-[#F38C2B]/55 bg-[#121B36]/90 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#F38C2B] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={busyQuestionId === q.id || !(answersMap[q.id] || "").trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F38C2B] to-[#F38C2B] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {busyQuestionId === q.id ? "Checking..." : "Submit"}
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FINAL MASTER KEY ASSEMBLY STAGE (Internal to Round 4!) */}
      {viewMode === "master" && orbitR4.master_stage_unlocked && !orbitR4.master_unlocked && !activeClip && (
        <div className="glass-card rounded-3xl border-2 border-amber-400/55 bg-[#121B36]/95 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-tech text-xs font-bold uppercase text-amber-300">
                ROUND 4 FINALE • {orbitR4.master_vault_title}
              </p>
              <h3 className="text-xl sm:text-2xl font-black text-white">
                Combine Collected Keys & Forged Master Key
              </h3>
            </div>
            {arrangedOrder.length > 0 && (
              <button
                type="button"
                onClick={() => setArrangedOrder([])}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E7D7BA]/25 px-3 py-1.5 text-xs text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Key Order
              </button>
            )}
          </div>

          {orbitR4.master_hint && (
            <p className="rounded-xl border border-[#F38C2B]/50 bg-[#121B36]/80 px-4 py-2.5 text-xs text-[#E7D7BA]">
              {orbitR4.master_hint}
            </p>
          )}

          {/* Click Keys to Arrange into Key Slots */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {earnedSubrounds.map((sr) => {
              const slotIdx = arrangedOrder.indexOf(sr.subround_number);
              return (
                <button
                  key={sr.subround_number}
                  type="button"
                  onClick={() => toggleArrangeKey(sr.subround_number)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    slotIdx >= 0
                      ? "border-amber-400 bg-amber-950/30 shadow-[0_0_20px_rgba(251,191,36,0.3)]"
                      : "border-[#F38C2B]/50 bg-[#121B36]/80 hover:border-[#F38C2B]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold">
                    <span className="text-[#E7D7BA]">BARRIER {sr.subround_number}</span>
                    {slotIdx >= 0 && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-slate-950">
                        SLOT {slotIdx + 1}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-black text-white mt-1">{sr.key_name}</p>
                  <p className="text-xs font-mono-tech text-emerald-300 mt-1">
                    Token: {sr.key_token}
                  </p>
                  <p className="mt-2 rounded-lg bg-[#1B274A] px-2.5 py-1 text-center font-mono-tech text-sm font-black text-amber-200">
                    Fragment: {sr.key_fragment}
                  </p>
                </button>
              );
            })}
          </div>

          {masterMsg && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                masterMsg.ok
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-500/50 bg-rose-500/15 text-rose-200"
              }`}
            >
              {masterMsg.text}
            </div>
          )}

          <form onSubmit={handleSubmitMaster} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={masterInput}
              onChange={(e) => setMasterInput(e.target.value.toUpperCase())}
              placeholder="ENTER COMBINED MASTER KEY TO DEFEAT NEXUS"
              className="flex-1 rounded-2xl border border-amber-400/50 bg-[#121B36] px-4 py-3 font-mono-tech text-sm font-bold tracking-widest text-white uppercase focus:border-amber-300 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyMaster || !masterInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F38C2B] via-[#F38C2B] to-amber-500 px-6 py-3 text-sm font-black uppercase tracking-wider text-white disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {busyMaster ? "Overriding NEXUS..." : "Activate Master Key"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
