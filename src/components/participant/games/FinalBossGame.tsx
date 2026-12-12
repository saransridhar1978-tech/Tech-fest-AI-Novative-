"use client";

import { useEffect, useState } from "react";
import {
  Swords,
  ArrowUp,
  ArrowDown,
  Lightbulb,
  CheckCircle2,
  Trophy,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import type { Round4ChallengePublic } from "@/lib/round4-games";
import {
  playBonkSound,
  playBossHitSound,
  playClickSound,
  playSnapSound,
  playVictoryFanfare,
} from "@/lib/sound";

interface ChallengeStatusInfo {
  status: "locked" | "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
}

export function FinalBossGame({
  challenges,
  progressByChallenge,
  onSubmitChallenge,
  onAllGamesCompleted,
}: {
  challenges: Round4ChallengePublic[];
  progressByChallenge: Map<number, ChallengeStatusInfo>;
  onSubmitChallenge: (
    challengeNumber: number,
    payload: Record<string, unknown>
  ) => Promise<{
    ok: boolean;
    message?: string;
    all_completed?: boolean;
  }>;
  onAllGamesCompleted?: () => void;
}) {
  const firstActive = challenges.find(
    (c) => progressByChallenge.get(c.challenge_number)?.status !== "completed"
  );
  const [stageNum, setStageNum] = useState<number>(
    firstActive?.challenge_number ?? 1
  );
  const challenge = challenges.find((c) => c.challenge_number === stageNum) ?? challenges[0];
  const bossCfg = challenge.boss!;

  const clearedInBoss = challenges.filter(
    (c) => progressByChallenge.get(c.challenge_number)?.status === "completed"
  ).length;
  const bossHp = Math.max(0, 100 - clearedInBoss * 20);
  const bossDefeated = clearedInBoss >= 5;

  // Mini-game interactive states
  const [seqCards, setSeqCards] = useState(bossCfg.sequenceCards ?? []);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [selectedOrbId, setSelectedOrbId] = useState<string | null>(null);
  const [draggingOrbId, setDraggingOrbId] = useState<string | null>(null);
  const [shieldMatches, setShieldMatches] = useState<Record<string, string>>({});
  const [comboQueue, setComboQueue] = useState<string[]>([]);

  const [bossHitAnim, setBossHitAnim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const prog = progressByChallenge.get(stageNum);
  const isStageCleared = prog?.status === "completed";

  useEffect(() => {
    setSeqCards(bossCfg.sequenceCards ?? []);
    setSelectedPatternId(null);
    setSelectedOrbId(null);
    setShieldMatches({});
    setComboQueue([]);
    setShowHint(false);
    setFeedback(null);
  }, [stageNum]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitBossAttack = async (payload: Record<string, unknown>) => {
    if (busy || isStageCleared) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onSubmitChallenge(stageNum, payload);
      if (!res.ok) {
        playBonkSound();
        setFeedback({
          ok: false,
          text: res.message || "Boss blocked your attack! Adjust your move and strike again!",
        });
        return;
      }
      setBossHitAnim(true);
      setTimeout(() => setBossHitAnim(false), 650);
      if (res.all_completed || stageNum === 5) {
        playVictoryFanfare();
      } else {
        playBossHitSound();
      }
      setFeedback({
        ok: true,
        text: res.message || "DIRECT HIT! -20% Boss Energy! 💥",
      });
      if (res.all_completed && onAllGamesCompleted) {
        setTimeout(() => onAllGamesCompleted(), 1000);
      } else if (stageNum < 5) {
        setTimeout(() => setStageNum((s) => Math.min(5, s + 1)), 1200);
      }
    } finally {
      setBusy(false);
    }
  };

  const moveSeqCard = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= seqCards.length) return;
    playClickSound(620);
    setSeqCards((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  return (
    <div className="rounded-3xl border border-purple-500/45 bg-gradient-to-br from-slate-950/95 via-purple-950/30 to-rose-950/20 p-5 sm:p-7 space-y-6 shadow-2xl">
      {/* Animated Final Boss Arena Header */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-5 transition-all ${
          bossHitAnim
            ? "border-amber-400 bg-rose-950/70 scale-[1.01]"
            : bossDefeated
            ? "border-emerald-400 bg-gradient-to-r from-emerald-950/60 via-purple-950/50 to-amber-950/50"
            : "border-rose-500/40 bg-slate-950/85"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 text-4xl sm:text-5xl transition-transform ${
                bossHitAnim
                  ? "border-amber-300 bg-amber-500/30 animate-ping"
                  : bossDefeated
                  ? "border-emerald-400 bg-emerald-500/20 animate-bounce"
                  : "border-purple-400/60 bg-purple-950/60 animate-pulse"
              }`}
            >
              {bossDefeated ? "🏆" : bossHp <= 40 ? "😵" : bossHp <= 80 ? "😠" : "😈"}
            </div>
            <div>
              <span className="rounded-full bg-purple-500/20 border border-purple-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-200">
                Game 4 • Final Boss Battle 🏆
              </span>
              <h3 className="mt-1 text-lg sm:text-xl font-extrabold text-white">
                {bossDefeated
                  ? "MEGA-GLITCH OVERLORD DEFEATED!"
                  : "MEGA-GLITCH OVERLORD v99"}
              </h3>
              <p className="text-xs italic text-amber-200/90 mt-0.5">
                {bossDefeated
                  ? "\"NOOO! MY GLITCHES HAVE BEEN REPAIRED BY YOUR AI SQUAD!!\""
                  : bossCfg.bossDialogue}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-rose-300">BOSS ENERGY BAR</span>
              <span className="font-mono-tech text-white">{bossHp}% HP</span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full border border-slate-700 bg-slate-900">
              <div
                className={`h-full transition-all duration-500 ${
                  bossHp > 50
                    ? "bg-gradient-to-r from-rose-600 to-purple-500"
                    : bossHp > 0
                    ? "bg-gradient-to-r from-amber-500 to-rose-500"
                    : "bg-emerald-400"
                }`}
                style={{ width: `${bossHp}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stage Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-500/20 pb-4">
        <div>
          <h4 className="text-lg sm:text-xl font-extrabold text-white">
            Mini-Battle {challenge.challenge_number}: {challenge.title}
          </h4>
          <p className="text-xs sm:text-sm text-purple-100/80 mt-0.5">
            {challenge.instruction}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {challenges.map((c) => {
            const p = progressByChallenge.get(c.challenge_number);
            const done = p?.status === "completed";
            const unlocked = p?.status === "unlocked" || c.challenge_number === 1;
            return (
              <button
                key={c.challenge_number}
                type="button"
                disabled={!unlocked && !done}
                onClick={() => setStageNum(c.challenge_number)}
                className={`h-9 w-9 rounded-xl font-mono-tech text-xs font-bold border transition ${
                  stageNum === c.challenge_number
                    ? "border-amber-400 bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/30"
                    : done
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : unlocked
                    ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-purple-400/60"
                    : "border-slate-800 bg-slate-950/60 text-slate-600 cursor-not-allowed"
                }`}
              >
                {done ? "✓" : c.challenge_number}
              </button>
            );
          })}
        </div>
      </div>

      {/* MINI-CHALLENGE 1: ARRANGE CODE SEQUENCE */}
      {bossCfg.miniGameType === "sequence_code" && (
        <div className="space-y-4">
          <div className="space-y-2 max-w-lg mx-auto">
            {seqCards.map((card, idx) => (
              <div
                key={card.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-purple-400/40 bg-slate-900/90 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-tech text-xs font-bold text-cyan-300">
                    Step {idx + 1}
                  </span>
                  <span className="text-xl">{card.icon}</span>
                  <span className="text-sm font-bold text-white">
                    {card.label}
                  </span>
                </div>
                {!isStageCleared && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSeqCard(idx, -1)}
                      className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === seqCards.length - 1}
                      onClick={() => moveSeqCard(idx, 1)}
                      className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {!isStageCleared && (
            <div className="text-center">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  submitBossAttack({ order: seqCards.map((c) => c.id) })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg"
              >
                <Swords className="h-4 w-4" /> EXECUTE SEQUENCE STRIKE!
              </button>
            </div>
          )}
        </div>
      )}

      {/* MINI-CHALLENGE 2: PATTERN MATRIX */}
      {bossCfg.miniGameType === "pattern_matrix" && bossCfg.patternGrid && bossCfg.patternOptions && (
        <div className="grid gap-6 md:grid-cols-2 items-center">
          <div className="mx-auto grid grid-cols-3 gap-2.5 w-60">
            {bossCfg.patternGrid.map((cell, idx) => (
              <div
                key={idx}
                className={`h-18 aspect-square rounded-2xl border flex items-center justify-center text-3xl ${
                  cell === "?"
                    ? "border-2 border-dashed border-amber-400 bg-amber-500/15 font-mono-tech font-extrabold text-amber-300 animate-pulse"
                    : "border-purple-500/35 bg-slate-900/90"
                }`}
              >
                {cell}
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-purple-200">
              Select the Missing Symbol Tile:
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {bossCfg.patternOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy || isStageCleared}
                  onClick={() => {
                    playClickSound(650);
                    setSelectedPatternId(opt.id);
                    submitBossAttack({ choiceId: opt.id });
                  }}
                  className={`rounded-2xl border p-4 text-center transition hover:scale-105 ${
                    selectedPatternId === opt.id
                      ? "border-amber-400 bg-amber-500/20"
                      : "border-slate-700 bg-slate-900/90 hover:border-purple-400"
                  }`}
                >
                  <div className="text-3xl">{opt.symbol}</div>
                  <div className="mt-1 text-xs font-bold text-white">
                    {opt.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MINI-CHALLENGE 3: DRAG & DROP / MATCH ELEMENT ORBS TO BOSS SHIELDS */}
      {bossCfg.miniGameType === "element_match" && bossCfg.matchOrbs && bossCfg.matchShields && (
        <div className="space-y-5">
          {/* Draggable / Selectable Power Orbs */}
          {!isStageCleared && (
            <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto">
              {bossCfg.matchOrbs.map((orb) => (
                <button
                  key={orb.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDraggingOrbId(orb.id);
                    e.dataTransfer.setData("text/plain", orb.id);
                  }}
                  onClick={() => {
                    playSnapSound();
                    setSelectedOrbId((cur) => (cur === orb.id ? null : orb.id));
                  }}
                  className={`rounded-2xl border p-3.5 text-center cursor-grab active:cursor-grabbing transition ${
                    orb.color
                  } ${selectedOrbId === orb.id ? "ring-2 ring-white scale-105" : ""}`}
                >
                  <div className="text-3xl">{orb.icon}</div>
                  <div className="mt-1 text-xs font-bold">{orb.label}</div>
                </button>
              ))}
            </div>
          )}

          {/* Boss Sub-Shield Targets */}
          <div className="grid gap-3 sm:grid-cols-3">
            {bossCfg.matchShields.map((sh) => {
              const assignedOrbId = shieldMatches[sh.id];
              const assignedOrb = bossCfg.matchOrbs!.find((o) => o.id === assignedOrbId);
              return (
                <div
                  key={sh.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const orbId = e.dataTransfer.getData("text/plain") || draggingOrbId;
                    if (orbId && !isStageCleared) {
                      playSnapSound();
                      setShieldMatches((prev) => ({ ...prev, [sh.id]: orbId }));
                    }
                    setDraggingOrbId(null);
                  }}
                  onClick={() => {
                    if (selectedOrbId && !isStageCleared) {
                      playSnapSound();
                      setShieldMatches((prev) => ({ ...prev, [sh.id]: selectedOrbId }));
                      setSelectedOrbId(null);
                    }
                  }}
                  className="rounded-2xl border-2 border-dashed border-purple-400/50 bg-slate-900/80 p-4 text-center space-y-2 cursor-pointer hover:border-amber-400"
                >
                  <div className="text-3xl">{sh.icon}</div>
                  <div className="text-xs font-bold text-white">{sh.label}</div>
                  <div className="text-[11px] text-amber-200/80">{sh.clue}</div>
                  <div className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-cyan-200 border border-slate-800">
                    {assignedOrb
                      ? `Paired: ${assignedOrb.icon} ${assignedOrb.label}`
                      : "Drop or tap Orb here"}
                  </div>
                </div>
              );
            })}
          </div>

          {!isStageCleared && (
            <div className="text-center">
              <button
                type="button"
                disabled={busy}
                onClick={() => submitBossAttack({ matches: shieldMatches })}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 px-6 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950"
              >
                <Swords className="h-4 w-4" /> SHATTER ALL 3 SHIELDS!
              </button>
            </div>
          )}
        </div>
      )}

      {/* MINI-CHALLENGE 4: VISUAL RIDDLE CARDS */}
      {bossCfg.miniGameType === "visual_riddle" && bossCfg.riddleCards && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-400/40 bg-amber-950/25 p-4 text-center text-sm sm:text-base font-bold text-amber-100">
            {bossCfg.riddleQuestion}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {bossCfg.riddleCards.map((card) => (
              <button
                key={card.id}
                type="button"
                disabled={busy || isStageCleared}
                onClick={() => submitBossAttack({ choiceId: card.id })}
                className="rounded-2xl border border-purple-500/35 bg-slate-900/90 p-5 text-center transition hover:scale-105 hover:border-amber-400 active:scale-95"
              >
                <div className="text-4xl">{card.icon}</div>
                <div className="mt-2 text-xs font-bold text-white">
                  {card.label}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MINI-CHALLENGE 5: FINAL BOSS HYPER-COMBO */}
      {bossCfg.miniGameType === "hyper_combo" && bossCfg.comboPads && (
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-400/40 bg-rose-950/35 p-3 text-center text-xs sm:text-sm font-bold text-rose-100">
            ⚡ {bossCfg.comboClue}
          </div>

          <div className="flex items-center justify-center gap-3">
            {[0, 1, 2].map((slotIdx) => {
              const id = comboQueue[slotIdx];
              const pad = bossCfg.comboPads!.find((p) => p.id === id);
              return (
                <div
                  key={slotIdx}
                  className={`h-16 w-24 rounded-2xl border-2 flex flex-col items-center justify-center ${
                    pad
                      ? "border-amber-400 bg-amber-500/20"
                      : "border-dashed border-slate-600 bg-slate-900/70"
                  }`}
                >
                  <span className="text-2xl">{pad ? pad.icon : "?"}</span>
                  <span className="text-[10px] font-bold text-white">
                    {pad ? pad.label : `Hit ${slotIdx + 1}`}
                  </span>
                </div>
              );
            })}
          </div>

          {!isStageCleared && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-xl mx-auto">
                {bossCfg.comboPads.map((pad) => (
                  <button
                    key={pad.id}
                    type="button"
                    disabled={busy || comboQueue.length >= 3}
                    onClick={() => {
                      playSnapSound();
                      setComboQueue((prev) => [...prev, pad.id]);
                    }}
                    className={`rounded-2xl border p-3.5 text-center transition hover:scale-105 disabled:opacity-40 ${pad.colorClass}`}
                  >
                    <div className="text-3xl">{pad.icon}</div>
                    <div className="mt-1 text-xs font-bold">{pad.label}</div>
                  </button>
                ))}
              </div>

              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  disabled={busy || comboQueue.length < 3}
                  onClick={() => submitBossAttack({ comboOrder: comboQueue })}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-6 py-3 text-xs sm:text-sm font-extrabold text-slate-950 shadow-xl disabled:opacity-40"
                >
                  <Trophy className="h-4 w-4" /> UNLEASH VICTORY STRIKE!
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setComboQueue([])}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Combo
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tip & Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowHint((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-purple-500/35 bg-purple-500/10 px-3 py-1.5 text-xs font-semibold text-purple-200"
        >
          <Lightbulb className="h-3.5 w-3.5" />
          {showHint ? "Hide Tip" : "Boss Weakness Tip"}
        </button>
      </div>

      {showHint && (
        <div className="rounded-xl border border-purple-400/35 bg-purple-950/35 px-3.5 py-2 text-xs text-purple-100">
          💡 {challenge.hint}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl border p-3.5 text-xs sm:text-sm font-semibold ${
            feedback.ok
              ? "border-emerald-500/50 bg-emerald-950/50 text-emerald-200"
              : "border-rose-500/50 bg-rose-950/50 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {isStageCleared && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Mini-Battle {stageNum} Won! (-20% Boss HP, +10 pts)
          </div>
          {bossDefeated && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-400/50 px-4 py-1.5 text-xs font-extrabold text-amber-200 animate-bounce">
              <Sparkles className="h-4 w-4 text-amber-300" /> MISSION COMPLETED! ALL 4 GAMES BEATEN!
            </div>
          )}
        </div>
      )}
    </div>
  );
}
