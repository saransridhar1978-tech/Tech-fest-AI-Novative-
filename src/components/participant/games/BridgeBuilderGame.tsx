"use client";

import { useEffect, useState } from "react";
import {
  RotateCcw,
  Play,
  Lightbulb,
  CheckCircle2,
  Sparkles,
  Hammer,
} from "lucide-react";
import type { BridgeBlockType, Round4ChallengePublic } from "@/lib/round4-games";
import { playBonkSound, playSnapSound, playStepSound, playSuccessSound } from "@/lib/sound";

interface ChallengeStatusInfo {
  status: "locked" | "unlocked" | "completed";
  attempts: number;
  score_awarded: number;
}

export function BridgeBuilderGame({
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
    failedSlot?: number;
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
  const slotsDef = challenge.bridge?.slots ?? [];
  const palette = challenge.bridge?.palette ?? [];

  const [placed, setPlaced] = useState<(BridgeBlockType | null)[]>(
    slotsDef.map(() => null)
  );
  const [selectedPaletteBlock, setSelectedPaletteBlock] =
    useState<BridgeBlockType | null>(null);
  const [draggingBlock, setDraggingBlock] = useState<BridgeBlockType | null>(null);
  const [snappedSlot, setSnappedSlot] = useState<number | null>(null);
  const [robotStep, setRobotStep] = useState<number>(-1); // -1 = left cliff, 0..N-1 = slots, N = right cliff
  const [robotWobble, setRobotWobble] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    setPlaced(slotsDef.map(() => null));
    setSelectedPaletteBlock(null);
    setRobotStep(-1);
    setRobotWobble(false);
    setShowHint(false);
    setFeedback(null);
  }, [stageNum]); // eslint-disable-line react-hooks/exhaustive-deps

  const prog = progressByChallenge.get(stageNum);
  const isStageCleared = prog?.status === "completed";
  const allCleared = challenges.every(
    (c) => progressByChallenge.get(c.challenge_number)?.status === "completed"
  );

  const placeBlockAt = (slotIdx: number, blockType: BridgeBlockType) => {
    if (busy || isStageCleared) return;
    playSnapSound();
    setPlaced((prev) => {
      const next = [...prev];
      next[slotIdx] = blockType;
      return next;
    });
    setSnappedSlot(slotIdx);
    setFeedback(null);
    setRobotStep(-1);
    setRobotWobble(false);
    setTimeout(() => setSnappedSlot(null), 320);
  };

  const handleTestBridge = async () => {
    if (busy || isStageCleared) return;
    if (placed.some((b) => !b)) {
      playBonkSound();
      setFeedback({
        ok: false,
        text: "Hold on! Drag or tap a block into every empty gap slot before testing! 🧱",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    setRobotWobble(false);
    setRobotStep(0);
    playStepSound(0);

    try {
      const res = await onSubmitChallenge(stageNum, { slots: placed });
      if (!res.ok) {
        const failIdx = typeof res.failedSlot === "number" ? res.failedSlot : 0;
        for (let i = 0; i <= failIdx; i++) {
          setRobotStep(i);
          playStepSound(i);
          await new Promise((r) => setTimeout(r, 260));
        }
        setRobotWobble(true);
        playBonkSound();
        setFeedback({
          ok: false,
          text: res.message || "Bridge wobbled! Swap the weak block and try again.",
        });
        setTimeout(() => {
          setRobotStep(-1);
          setRobotWobble(false);
        }, 700);
        return;
      }

      // Animate character crossing every span cleanly onto the victory cliff!
      for (let i = 0; i <= slotsDef.length; i++) {
        setRobotStep(i);
        playStepSound(i);
        await new Promise((r) => setTimeout(r, 280));
      }

      playSuccessSound();
      setFeedback({
        ok: true,
        text: res.message || "Bridge holds! Astro-Bot crossed safely! 🎉",
      });

      if (res.game_completed && onGameCompleted) {
        setTimeout(() => onGameCompleted(), 900);
      } else if (stageNum < 5) {
        setTimeout(() => setStageNum((s) => Math.min(5, s + 1)), 1200);
      }
    } finally {
      setBusy(false);
    }
  };

  const getBlockInfo = (type: BridgeBlockType | null) =>
    palette.find((p) => p.type === type) || null;

  return (
    <div className="rounded-3xl border border-amber-500/35 bg-gradient-to-br from-slate-950/95 via-amber-950/20 to-slate-950/95 p-5 sm:p-7 space-y-6 shadow-2xl">
      {/* Header & Stage Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              Game 1 • Bridge Builder 🧱
            </span>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
              {challenge.difficulty === "easy" ? "Easy • +10 pts" : "Slightly Tricky • +10 pts"}
            </span>
          </div>
          <h3 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
            Stage {challenge.challenge_number}: {challenge.title}
          </h3>
          <p className="text-xs sm:text-sm text-amber-100/80 mt-0.5">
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
                    ? "border-amber-400 bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30"
                    : done
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : unlocked
                    ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                    : "border-slate-800 bg-slate-950/60 text-slate-600 cursor-not-allowed"
                }`}
              >
                {done ? "✓" : c.challenge_number}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bridge Canyon Viewport */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-b from-sky-950/60 via-slate-950/80 to-orange-950/40 p-4 sm:p-6">
        <div className="flex items-end justify-between gap-2 sm:gap-3 min-h-[190px]">
          {/* Left Cliff */}
          <div className="w-20 sm:w-28 shrink-0 flex flex-col items-center">
            <div
              className={`mb-2 text-3xl sm:text-4xl transition-transform duration-300 ${
                robotStep === -1 ? "scale-100 translate-y-0" : "opacity-0 scale-75"
              }`}
            >
              🤖
            </div>
            <div className="w-full h-24 rounded-t-2xl border-t-4 border-emerald-400 bg-gradient-to-b from-emerald-900/70 to-slate-900 flex flex-col items-center justify-center p-2 text-center">
              <span className="text-[10px] font-bold uppercase text-emerald-300">
                Start Cliff
              </span>
            </div>
          </div>

          {/* Interactive Drag-and-Drop Gap Slots */}
          <div
            className="flex-1 grid gap-2 sm:gap-3 items-end"
            style={{
              gridTemplateColumns: `repeat(${slotsDef.length}, minmax(0, 1fr))`,
            }}
          >
            {slotsDef.map((slot, idx) => {
              const block = placed[idx];
              const info = getBlockInfo(block);
              const botHere = robotStep === idx;
              const isHigh = slot.hazard === "high_cliff";
              return (
                <div key={slot.id} className="flex flex-col items-center gap-2">
                  {/* Animated Crossing Robot */}
                  <div className="h-10 flex items-center justify-center">
                    {botHere && (
                      <span
                        className={`text-3xl sm:text-4xl transition-all duration-300 ${
                          robotWobble
                            ? "animate-ping text-rose-400"
                            : block === "spring"
                            ? "-translate-y-4 scale-125"
                            : "animate-bounce"
                        }`}
                      >
                        {robotWobble ? "💫" : "🤖"}
                      </span>
                    )}
                  </div>

                  {/* Drop Target Block Slot */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropped =
                        (e.dataTransfer.getData("text/plain") as BridgeBlockType) ||
                        draggingBlock;
                      if (dropped) {
                        placeBlockAt(idx, dropped);
                      }
                      setDraggingBlock(null);
                    }}
                    onClick={() => {
                      if (selectedPaletteBlock) {
                        placeBlockAt(idx, selectedPaletteBlock);
                        setSelectedPaletteBlock(null);
                      } else if (block && !isStageCleared && !busy) {
                        playClickRemove();
                        setPlaced((prev) => {
                          const next = [...prev];
                          next[idx] = null;
                          return next;
                        });
                      }
                    }}
                    className={`w-full min-h-[76px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-2 text-center cursor-pointer transition-all ${
                      snappedSlot === idx ? "scale-105 ring-2 ring-amber-400" : ""
                    } ${
                      isStageCleared
                        ? "border-emerald-400/60 bg-emerald-950/40"
                        : block
                        ? "border-solid border-amber-400 bg-amber-500/20 shadow-lg shadow-amber-500/10"
                        : selectedPaletteBlock || draggingBlock
                        ? "border-cyan-400 bg-cyan-500/15 animate-pulse"
                        : "border-slate-600 bg-slate-900/70 hover:border-amber-400/60"
                    } ${isHigh ? "-translate-y-2" : ""}`}
                  >
                    {info ? (
                      <>
                        <span className="text-2xl">{info.emoji}</span>
                        <span className="text-[10px] font-bold text-white leading-tight mt-0.5">
                          {info.label}
                        </span>
                        {!isStageCleared && (
                          <span className="text-[9px] text-amber-200/70">
                            (tap to clear)
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <Hammer className="h-4 w-4 text-slate-400 mb-1" />
                        <span className="text-[10px] font-bold text-slate-300">
                          {slot.label}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Hazard Indicator Underneath */}
                  <div
                    className={`w-full rounded-lg px-2 py-1 text-center text-[10px] font-bold ${
                      slot.hazard === "lava"
                        ? "bg-rose-950/80 border border-rose-500/40 text-rose-300"
                        : slot.hazard === "deep_pit"
                        ? "bg-purple-950/80 border border-purple-500/40 text-purple-300"
                        : slot.hazard === "high_cliff"
                        ? "bg-cyan-950/80 border border-cyan-500/40 text-cyan-300"
                        : "bg-sky-950/70 border border-sky-500/30 text-sky-300"
                    }`}
                  >
                    {slot.badge}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Cliff / Destination */}
          <div className="w-20 sm:w-28 shrink-0 flex flex-col items-center">
            <div className="mb-2 text-3xl sm:text-4xl">
              {robotStep === slotsDef.length || isStageCleared ? "🤖🚩" : "🚩"}
            </div>
            <div
              className={`w-full rounded-t-2xl border-t-4 border-amber-400 bg-gradient-to-b from-amber-900/60 to-slate-900 flex flex-col items-center justify-center p-2 text-center ${
                challenge.bridge?.slots.some((s) => s.hazard === "high_cliff")
                  ? "h-32"
                  : "h-24"
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-amber-200">
                Goal Cliff
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Draggable Building Block Tray */}
      {!isStageCleared && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold text-amber-200">
              Drag a block into a gap slot above (or tap a block, then tap a slot):
            </span>
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {showHint ? "Hide Tip" : "Need a Tip?"}
            </button>
          </div>

          {showHint && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2 text-xs text-amber-100">
              💡 Tip: {challenge.hint}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {palette.map((item) => {
              const selected = selectedPaletteBlock === item.type;
              return (
                <button
                  key={item.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDraggingBlock(item.type);
                    e.dataTransfer.setData("text/plain", item.type);
                  }}
                  onDragEnd={() => setDraggingBlock(null)}
                  onClick={() => {
                    playSnapSound();
                    setSelectedPaletteBlock((cur) =>
                      cur === item.type ? null : item.type
                    );
                  }}
                  className={`rounded-2xl border p-3 text-left transition active:scale-95 cursor-grab active:cursor-grabbing ${
                    selected
                      ? "border-cyan-400 bg-cyan-500/20 ring-2 ring-cyan-400/40"
                      : "border-slate-700 bg-slate-900/90 hover:border-amber-400/60"
                  }`}
                >
                  <div className="text-2xl">{item.emoji}</div>
                  <div className="mt-1 text-xs font-bold text-white">
                    {item.label}
                  </div>
                  <div className="text-[10px] text-slate-400">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Feedback & Actions */}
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        {isStageCleared ? (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Stage {stageNum} Cleared! (+10 pts saved)
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleTestBridge}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-110 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              {busy ? "Testing Bridge..." : "Test Bridge & Cross!"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPlaced(slotsDef.map(() => null));
                setFeedback(null);
                setRobotStep(-1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:border-amber-400/50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Slots
            </button>
          </div>
        )}

        {allCleared && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
            <Sparkles className="h-4 w-4 text-amber-300" /> Game 1 Complete! Robot Rescue Unlocked
          </div>
        )}
      </div>
    </div>
  );
}

function playClickRemove() {
  playStepSound(2);
}
