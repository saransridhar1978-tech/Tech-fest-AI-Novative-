"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Volume2, VolumeX, X } from "lucide-react";

export function playArenaBuzzerTone(): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const beeps = [
      { start: 0, dur: 0.22, freq: 880 },
      { start: 0.28, dur: 0.22, freq: 880 },
      { start: 0.56, dur: 0.45, freq: 1046.5 },
    ];

    for (const b of beeps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(b.freq, now + b.start);

      gain.gain.setValueAtTime(0.001, now + b.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + b.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.start + b.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + b.start);
      osc.stop(now + b.start + b.dur + 0.02);
    }
    return ctx.state === "running";
  } catch {
    return false;
  }
}

export function BuzzerAlertSystem({
  buzzerSignal,
  buzzerMessage,
}: {
  buzzerSignal: number;
  buzzerMessage: string | null;
}) {
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [visibleBanner, setVisibleBanner] = useState(false);
  const lastSignalRef = useRef<number>(buzzerSignal);

  const trigger = useCallback(() => {
    setVisibleBanner(true);
    if (!muted) {
      const ok = playArenaBuzzerTone();
      if (!ok) {
        setAudioBlocked(true);
      }
    }
  }, [muted]);

  useEffect(() => {
    if (buzzerSignal > 0 && buzzerSignal !== lastSignalRef.current) {
      lastSignalRef.current = buzzerSignal;
      trigger();
    } else {
      lastSignalRef.current = buzzerSignal;
    }
  }, [buzzerSignal, trigger]);

  const unlockAudio = () => {
    setMuted(false);
    const ok = playArenaBuzzerTone();
    setAudioBlocked(!ok);
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (muted || audioBlocked) {
              unlockAudio();
            } else {
              setMuted(true);
            }
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
            audioBlocked
              ? "border-amber-500/60 bg-amber-500/15 text-amber-200 animate-pulse"
              : muted
              ? "border-[#E7D7BA]/30 bg-[#121B36] text-[#E7D7BA]/70"
              : "border-[#F38C2B]/50 bg-[#121B36] text-[#E7D7BA] hover:border-[#F38C2B] hover:bg-[#263663]"
          }`}
          title="Toggle Buzzer Audio"
        >
          {muted ? (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sound Muted</span>
            </>
          ) : audioBlocked ? (
            <>
              <BellRing className="h-3.5 w-3.5" />
              <span>Enable Buzzer Audio</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buzzer Armed</span>
            </>
          )}
        </button>
      </div>

      {visibleBanner && (
        <div className="fixed inset-x-0 top-4 z-50 mx-auto max-w-xl px-4">
          <div className="glass-card animate-bounce rounded-2xl border-2 border-rose-500 bg-rose-950/95 p-4 shadow-2xl shadow-rose-600/40">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white">
                  <BellRing className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-rose-300">
                    ARENA GLOBAL BUZZER
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-white">
                    {buzzerMessage || "Time Alert! Check the active round status."}
                  </p>
                  {audioBlocked && (
                    <button
                      type="button"
                      onClick={unlockAudio}
                      className="mt-1.5 text-xs underline text-amber-300"
                    >
                      Browser blocked audio — tap here to enable sound
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVisibleBanner(false)}
                className="rounded-lg p-1 text-rose-200 hover:bg-rose-800/60"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
