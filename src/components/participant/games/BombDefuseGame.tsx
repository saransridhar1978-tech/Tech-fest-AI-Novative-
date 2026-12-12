"use client";

import { useEffect, useState } from "react";
import {
  Scissors,
  Lightbulb,
  CheckCircle2,
  Sparkles,
  Zap,
  RotateCcw,
  Eye,
} from "lucide-react";
import type { Round4ChallengePublic } from "@/lib/round4-games";
import { playBonkSound, playClickSound, playSnapSound, playSuccessSound } from "@/lib/sound";

interface ChallengeStatusInfo {
  status: "locked" | "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
}

export function BombDefuseGame({
  challenges,
  progressByChallenge,
  onSubmitChallenge,
  onGameCompleted,
}: {
  challenges: Round4ChallengePublic[];
  progressByChallenge: Map<number, ChallengeStatusInfo>;
  onSubmitChallenge: (
    challengeNumber: number,
    payload: Record<string, unknown>
  ) => Promise<{
    ok: boolean;
    message?: string;
    game_completed?: boolean;
  }>;
  onGameCompleted?: () => void;
}) {
  const firstActive = challenges.find(
    (c) => progressByChallenge.get(c.challenge_number)?.status !== "completed"
  );
  const [stageNum, setStageNum] = useState<number>(
    firstActive?.challenge_number ?? 1
  );
  const challenge = challenges.find((c) => c.challenge_number === stageNum) ?? challenges[0];
  const bCfg = challenge.bomb!;

  // Harmless cartoon visual timer (resets playfully on 0 with glitter puff)
  const [gadgetSec, setGadgetSec] = useState(bCfg.timerSeconds || 90);
  const [snippedWires, setSnippedWires] = useState<string[]>([]);
  const [seqSelections, setSeqSelections] = useState<number[]>([]);
  const [simonInput, setSimonInput] = useState<string[]>([]);
  const [litPad, setLitPad] = useState<string | null>(null);
  const [isPlayingSimon, setIsPlayingSimon] = useState(false);
  const [switches, setSwitches] = useState<Record<string, boolean>>({
    blue: false,
    green: false,
    gold: false,
    purple: false,
  });
  const [dials, setDials] = useState<number[]>([0, 0, 0]);

  const [busy, setBusy] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const prog = progressByChallenge.get(stageNum);
  const isStageCleared = prog?.status === "completed";
  const allCleared = challenges.every(
    (c) => progressByChallenge.get(c.challenge_number)?.status === "completed"
  );

  useEffect(() => {
    setGadgetSec(bCfg.timerSeconds || 90);
    setSnippedWires([]);
    setSeqSelections([]);
    setSimonInput([]);
    setLitPad(null);
    setSwitches({ blue: false, green: false, gold: false, purple: false });
    setDials([0, 0, 0]);
    setShowHint(false);
    setFeedback(null);
  }, [stageNum, bCfg.timerSeconds]);

  useEffect(() => {
    if (isStageCleared) return;
    const t = setInterval(() => {
      setGadgetSec((prev) => {
        if (prev <= 1) {
          setFeedback({
            ok: false,
            text: "POOF! Harmless purple glitter puff! Gadget timer auto-reset — keep defusing! ✨",
          });
          return bCfg.timerSeconds || 90;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isStageCleared, stageNum, bCfg.timerSeconds]);

  const submitPayload = async (payload: Record<string, unknown>) => {
    if (busy || isStageCleared) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onSubmitChallenge(stageNum, payload);
      if (!res.ok) {
        playBonkSound();
        setFeedback({
          ok: false,
          text: res.message || "Glitter core beeped! Check the visual clues and try again.",
        });
        return;
      }
      playSuccessSound();
      setFeedback({
        ok: true,
        text: res.message || "Module safely disarmed! 🎉",
      });
      if (res.game_completed && onGameCompleted) {
        setTimeout(() => onGameCompleted(), 950);
      } else if (stageNum < 5) {
        setTimeout(() => setStageNum((s) => Math.min(5, s + 1)), 1200);
      }
    } finally {
      setBusy(false);
    }
  };

  const playSimonSequence = async () => {
    if (isPlayingSimon || !bCfg.simon) return;
    setIsPlayingSimon(true);
    setSimonInput([]);
    setFeedback(null);
    const pitches: Record<string, number> = {
      red: 440,
      cyan: 554.37,
      emerald: 659.25,
      amber: 880,
    };
    try {
      for (const padId of bCfg.simon.flashSequence) {
        setLitPad(padId);
        playClickSound(pitches[padId] || 520);
        await new Promise((r) => setTimeout(r, 420));
        setLitPad(null);
        await new Promise((r) => setTimeout(r, 180));
      }
    } finally {
      setIsPlayingSimon(false);
    }
  };

  return (
    <div className="rounded-3xl border border-rose-500/40 bg-gradient-to-br from-slate-950/95 via-rose-950/20 to-amber-950/15 p-5 sm:p-7 space-y-6 shadow-2xl">
      {/* Header & Stage Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/20 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-rose-500/20 border border-rose-400/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-200">
              Game 3 • Bomb Defuse 💣 (Harmless Confetti Core)
            </span>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
              {challenge.difficulty === "easy" ? "Easy • +10 pts" : "Slightly Tricky • +10 pts"}
            </span>
          </div>
          <h3 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
            Module {challenge.challenge_number}: {challenge.title}
          </h3>
          <p className="text-xs sm:text-sm text-rose-100/80 mt-0.5">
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
                    ? "border-rose-400 bg-rose-500 text-white shadow-lg shadow-rose-500/30"
                    : done
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : unlocked
                    ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-400/60"
                    : "border-slate-800 bg-slate-950/60 text-slate-600 cursor-not-allowed"
                }`}
              >
                {done ? "✓" : c.challenge_number}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cartoon Sci-Fi Device Housing */}
      <div className="relative rounded-3xl border-4 border-slate-700/80 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 p-4 sm:p-6 shadow-inner space-y-5">
        {/* Gadget Top LED Bezel */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-black/60 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl animate-bounce">
              {isStageCleared ? "🎉" : "💣"}
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                ACME GLITTER-CORE v3000 • 100% HARMLESS TOY PUZZLE
              </p>
              <p className="text-xs text-slate-300">
                Status:{" "}
                <span className={isStageCleared ? "text-emerald-400 font-bold" : "text-rose-300 font-bold"}>
                  {isStageCleared ? "SAFELY DISARMED!" : "PUZZLE LOCKED"}
                </span>
              </p>
            </div>
          </div>

          <div
            className={`rounded-xl border px-3.5 py-1.5 font-mono-tech text-lg font-extrabold tracking-widest ${
              isStageCleared
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                : gadgetSec <= 15
                ? "border-rose-500 bg-rose-950/80 text-rose-300 animate-pulse"
                : "border-amber-500/40 bg-amber-950/40 text-amber-300"
            }`}
          >
            {isStageCleared
              ? "00:00 OK"
              : `${String(Math.floor(gadgetSec / 60)).padStart(2, "0")}:${String(
                  gadgetSec % 60
                ).padStart(2, "0")}`}
          </div>
        </div>

        {/* PUZZLE 1: CARTOON WIRES */}
        {bCfg.puzzleType === "wires" && bCfg.wires && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs sm:text-sm font-semibold text-amber-100">
              🏷️ {bCfg.wireRule}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {bCfg.wires.map((w) => {
                const snipped = snippedWires.includes(w.color);
                const snipOrder = snippedWires.indexOf(w.color) + 1;
                return (
                  <button
                    key={w.color}
                    type="button"
                    disabled={busy || isStageCleared || snipped}
                    onClick={() => {
                      playSnapSound();
                      setSnippedWires((prev) => [...prev, w.color]);
                    }}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                      snipped
                        ? "border-slate-700 bg-slate-900/50 opacity-75"
                        : "border-slate-700 bg-slate-900 hover:border-white/50 active:scale-95"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-4 w-12 rounded-full transition-all"
                        style={{
                          backgroundColor: w.hex,
                          opacity: snipped ? 0.35 : 1,
                          boxShadow: snipped ? "none" : `0 0 12px ${w.hex}`,
                        }}
                      />
                      <span className="text-sm font-bold text-white">
                        {w.label}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200">
                      <Scissors className="h-3.5 w-3.5" />
                      {snipped ? `Snipped #${snipOrder}` : "Snip"}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isStageCleared && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || snippedWires.length === 0}
                  onClick={() => submitPayload({ wireOrder: snippedWires })}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg disabled:opacity-40"
                >
                  <Zap className="h-4 w-4" /> Verify Wire Snips!
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSnippedWires([]);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reconnect Wires
                </button>
              </div>
            )}
          </div>
        )}

        {/* PUZZLE 2: NUMBER SEQUENCE KEYPAD */}
        {bCfg.puzzleType === "sequence" && bCfg.sequence && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl border border-cyan-500/30 bg-slate-950/90 p-5">
              {(() => {
                let blankCounter = -1;
                return bCfg.sequence!.display.map((num, idx) => {
                  if (num !== null) {
                    return (
                      <div
                        key={idx}
                        className="h-14 w-14 rounded-xl border border-cyan-500/40 bg-cyan-950/40 flex items-center justify-center font-mono-tech text-xl font-extrabold text-cyan-200"
                      >
                        {num}
                      </div>
                    );
                  }
                  blankCounter += 1;
                  const chosen = seqSelections[blankCounter];
                  return (
                    <div
                      key={idx}
                      className={`h-14 w-14 rounded-xl border-2 flex items-center justify-center font-mono-tech text-xl font-extrabold ${
                        chosen !== undefined
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-dashed border-rose-400 bg-rose-950/30 text-rose-300 animate-pulse"
                      }`}
                    >
                      {chosen !== undefined ? chosen : "?"}
                    </div>
                  );
                });
              })()}
            </div>

            {!isStageCleared && (
              <>
                <p className="text-xs font-semibold text-slate-300 text-center">
                  Tap the missing numbers in order on the glitter keypad:
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 max-w-lg mx-auto">
                  {bCfg.sequence.choices.map((val) => (
                    <button
                      key={val}
                      type="button"
                      disabled={busy || seqSelections.length >= bCfg.sequence!.slotsCount}
                      onClick={() => {
                        playClickSound(600 + val * 4);
                        setSeqSelections((prev) => [...prev, val]);
                      }}
                      className="rounded-xl border border-slate-700 bg-slate-800/90 py-3 font-mono-tech text-lg font-extrabold text-white hover:border-amber-400 active:scale-95 disabled:opacity-40"
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    disabled={busy || seqSelections.length < bCfg.sequence.slotsCount}
                    onClick={() => submitPayload({ selections: seqSelections })}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white disabled:opacity-40"
                  >
                    <Zap className="h-4 w-4" /> Enter Code!
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSeqSelections([]);
                      setFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Clear
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* PUZZLE 3: FLASH LIGHT PATTERN (SIMON) */}
        {bCfg.puzzleType === "simon" && bCfg.simon && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isPlayingSimon || isStageCleared}
                onClick={playSimonSequence}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-lg disabled:opacity-50"
              >
                <Eye className="h-4 w-4" />
                {isPlayingSimon ? "Watching Lights..." : "PLAY FLASHES ✨"}
              </button>
              <span className="text-xs font-mono-tech text-slate-300">
                Your Taps: {simonInput.length} / {bCfg.simon.flashSequence.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
              {bCfg.simon.pads.map((pad) => {
                const isLit = litPad === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    disabled={isPlayingSimon || busy || isStageCleared}
                    onClick={() => {
                      const next = [...simonInput, pad.id];
                      setLitPad(pad.id);
                      playClickSound(620);
                      setTimeout(() => setLitPad(null), 180);
                      setSimonInput(next);
                      if (next.length === bCfg.simon!.flashSequence.length) {
                        submitPayload({ pattern: next });
                      }
                    }}
                    className={`h-24 rounded-2xl bg-gradient-to-br ${pad.colorClass} border-2 font-bold text-white shadow-lg transition-all ${
                      isLit
                        ? "border-white scale-105 brightness-150 ring-4 ring-white/60"
                        : "border-white/20 opacity-85 hover:opacity-100 active:scale-95"
                    }`}
                  >
                    {pad.label}
                  </button>
                );
              })}
            </div>

            {!isStageCleared && simonInput.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSimonInput([])}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Pattern Taps
                </button>
              </div>
            )}
          </div>
        )}

        {/* PUZZLE 4: LOGIC TOGGLE SWITCHES */}
        {bCfg.puzzleType === "switches" && bCfg.switches && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {bCfg.switches.rules.map((r, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-400/35 bg-amber-950/25 p-2.5 text-xs text-amber-100"
                >
                  ⚡ {r}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {bCfg.switches.labels.map((sw) => {
                const isOn = Boolean(switches[sw.id]);
                return (
                  <button
                    key={sw.id}
                    type="button"
                    disabled={busy || isStageCleared}
                    onClick={() => {
                      playSnapSound();
                      setSwitches((prev) => ({ ...prev, [sw.id]: !isOn }));
                    }}
                    className={`rounded-2xl border p-4 flex flex-col items-center gap-2 transition ${
                      isOn
                        ? "border-emerald-400 bg-emerald-950/40"
                        : "border-slate-700 bg-slate-900/90"
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full ${sw.color} ${isOn ? "ring-4 ring-white/30" : "opacity-50"}`} />
                    <span className="text-xs font-bold text-white">{sw.name}</span>
                    <span
                      className={`rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase ${
                        isOn ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {isOn ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isStageCleared && (
              <button
                type="button"
                disabled={busy}
                onClick={() => submitPayload({ switches })}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white"
              >
                <Zap className="h-4 w-4" /> DEFUSE GLITTER CORE!
              </button>
            )}
          </div>
        )}

        {/* PUZZLE 5: VISUAL SYMBOL DECODER DIALS */}
        {bCfg.puzzleType === "decoder" && bCfg.decoder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {bCfg.decoder.legend.map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-purple-400/35 bg-purple-950/25 p-3 text-center"
                >
                  <div className="text-2xl">{item.icon}</div>
                  <div className="font-mono-tech text-sm font-extrabold text-amber-300">
                    = {item.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {bCfg.decoder.clocks.map((clk, idx) => (
                <div
                  key={clk.label}
                  className="rounded-2xl border border-slate-700 bg-slate-900/90 p-4 text-center space-y-2"
                >
                  <p className="text-[11px] font-bold uppercase text-slate-400">
                    {clk.label}
                  </p>
                  <p className="text-lg font-bold text-cyan-200">{clk.formula}</p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={busy || isStageCleared}
                      onClick={() => {
                        playClickSound(420);
                        setDials((prev) =>
                          prev.map((v, i) => (i === idx ? (v + 9) % 10 : v))
                        );
                      }}
                      className="h-9 w-9 rounded-lg border border-slate-700 bg-slate-800 text-lg font-bold text-white hover:border-amber-400"
                    >
                      -
                    </button>
                    <span className="font-mono-tech text-2xl font-extrabold text-amber-300 w-8">
                      {dials[idx]}
                    </span>
                    <button
                      type="button"
                      disabled={busy || isStageCleared}
                      onClick={() => {
                        playClickSound(660);
                        setDials((prev) =>
                          prev.map((v, i) => (i === idx ? (v + 1) % 10 : v))
                        );
                      }}
                      className="h-9 w-9 rounded-lg border border-slate-700 bg-slate-800 text-lg font-bold text-white hover:border-amber-400"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {!isStageCleared && (
              <button
                type="button"
                disabled={busy}
                onClick={() => submitPayload({ code: dials })}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white"
              >
                <Zap className="h-4 w-4" /> LOCK IN & DEFUSE!
              </button>
            )}
          </div>
        )}
      </div>

      {/* Hint & Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowHint((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200"
        >
          <Lightbulb className="h-3.5 w-3.5" />
          {showHint ? "Hide Clue" : "Gadget Tip"}
        </button>
      </div>

      {showHint && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2 text-xs text-amber-100">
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
            Module {stageNum} Disarmed! (+10 pts saved)
          </div>
          {allCleared && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
              <Sparkles className="h-4 w-4 text-amber-300" /> Game 3 Complete! Final Boss Unlocked 🏆
            </div>
          )}
        </div>
      )}
    </div>
  );
}
