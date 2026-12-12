"use client";

import { useEffect, useRef, useState } from "react";
import { Trophy, ShieldAlert, Zap, PlusCircle, Flame } from "lucide-react";
import type { CodingGameRoundBundle } from "@/lib/coding-games-service";
import { CodingQuestionPanel } from "./CodingQuestionPanel";
import {
  playBonkSound,
  playClickSound,
  playExplosionSound,
  playVictoryFanfare,
} from "@/lib/sound";

type BombAnimState = "armed" | "defused_green" | "wrong_spark";

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
}

interface SmokePlume {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  growth: number;
  alpha: number;
  emberTint: number;
}

interface DebrisShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  w: number;
  h: number;
  color: string;
}

function ExplosionCinematicCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    };
    resize();

    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const minDim = Math.min(w, h);

    const sparks: SparkParticle[] = Array.from({ length: 120 }, () => {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.95) * minDim * 0.014;
      return {
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - minDim * 0.002,
        life: 0,
        maxLife: 45 + Math.random() * 65,
        size: (1.5 + Math.random() * 3.5) * dpr,
        hue: 18 + Math.random() * 38,
      };
    });

    const smokes: SmokePlume[] = Array.from({ length: 34 }, (_, idx) => {
      const a = (idx / 34) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (0.08 + Math.random() * 0.35) * minDim * 0.008;
      return {
        x: cx + (Math.random() - 0.5) * minDim * 0.1,
        y: cy + (Math.random() - 0.5) * minDim * 0.1,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - minDim * 0.0018,
        r: (18 + Math.random() * 28) * dpr,
        growth: (0.9 + Math.random() * 1.4) * dpr,
        alpha: 0.72 + Math.random() * 0.2,
        emberTint: Math.random(),
      };
    });

    const shardColors = ["#334155", "#475569", "#0891b2", "#7c3aed", "#f59e0b"];
    const shards: DebrisShard[] = Array.from({ length: 28 }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.2 + Math.random() * 0.8) * minDim * 0.011;
      return {
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - minDim * 0.003,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.25,
        w: (5 + Math.random() * 9) * dpr,
        h: (4 + Math.random() * 6) * dpr,
        color: shardColors[i % shardColors.length],
      };
    });

    let rafId = 0;
    const startMs = performance.now();

    const render = (now: number) => {
      const elapsed = now - startMs;
      const tNorm = Math.min(1, elapsed / 2450);

      ctx.clearRect(0, 0, w, h);

      // Stage 1: Initial blinding radial flash (0..280ms)
      if (elapsed < 340) {
        const flashAlpha = Math.max(0, 1 - elapsed / 340);
        const flashGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.95);
        flashGrad.addColorStop(0, `rgba(255, 255, 245, ${flashAlpha})`);
        flashGrad.addColorStop(0.35, `rgba(254, 215, 102, ${flashAlpha * 0.9})`);
        flashGrad.addColorStop(1, `rgba(239, 68, 68, 0)`);
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // Stage 2: Supersonic expanding shockwave rings
      if (elapsed < 1200) {
        const ringT = elapsed / 1200;
        const radius = minDim * (0.08 + ringT * 0.78);
        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${Math.max(0, (1 - ringT) * 0.85)})`;
        ctx.lineWidth = Math.max(1.5, (1 - ringT) * 14 * dpr);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Stage 3: Volumetric expanding smoke clouds
      for (const sm of smokes) {
        sm.x += sm.vx;
        sm.y += sm.vy;
        sm.vx *= 0.975;
        sm.vy = sm.vy * 0.98 - 0.04 * dpr;
        sm.r += sm.growth;
        const fade = Math.max(0, sm.alpha * (1 - Math.pow(tNorm, 1.35)));
        if (fade <= 0.01) continue;

        const sg = ctx.createRadialGradient(sm.x, sm.y, sm.r * 0.1, sm.x, sm.y, sm.r);
        const coreCol =
          elapsed < 950 && sm.emberTint > 0.45
            ? `rgba(234, 88, 12, ${fade * 0.65})`
            : `rgba(30, 41, 59, ${fade * 0.88})`;
        sg.addColorStop(0, coreCol);
        sg.addColorStop(0.55, `rgba(15, 23, 42, ${fade * 0.72})`);
        sg.addColorStop(1, "rgba(15, 23, 42, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stage 4: Large animated multi-stop plasma fireball core
      if (elapsed < 1650) {
        const fbT = elapsed / 1650;
        const fbRadius =
          minDim * (0.06 + Math.sin(Math.min(1, fbT * 1.4) * (Math.PI / 2)) * 0.36);
        const fbAlpha = Math.max(0, 1 - Math.pow(fbT, 1.45));
        const fb = ctx.createRadialGradient(cx, cy, 0, cx, cy, fbRadius);
        fb.addColorStop(0, `rgba(255, 255, 255, ${fbAlpha})`);
        fb.addColorStop(0.28, `rgba(253, 224, 71, ${fbAlpha * 0.95})`);
        fb.addColorStop(0.58, `rgba(249, 115, 22, ${fbAlpha * 0.88})`);
        fb.addColorStop(0.84, `rgba(220, 38, 38, ${fbAlpha * 0.55})`);
        fb.addColorStop(1, "rgba(127, 29, 29, 0)");
        ctx.fillStyle = fb;
        ctx.beginPath();
        ctx.arc(cx, cy, fbRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stage 5: Harmless geometric fictional console debris shards
      for (const sh of shards) {
        sh.x += sh.vx;
        sh.y += sh.vy;
        sh.vy += 0.14 * dpr;
        sh.vx *= 0.985;
        sh.angle += sh.spin;
        const shardAlpha = Math.max(0, 1 - tNorm);
        if (shardAlpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = shardAlpha;
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.angle);
        ctx.fillStyle = sh.color;
        ctx.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        ctx.restore();
      }

      // Stage 6: Flying sparks & glowing embers with streaked velocity tails
      for (const sp of sparks) {
        sp.life += 1;
        if (sp.life > sp.maxLife) continue;
        const prevX = sp.x;
        const prevY = sp.y;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.09 * dpr;
        sp.vx *= 0.98;
        const alpha = Math.max(0, 1 - sp.life / sp.maxLife);

        ctx.save();
        ctx.strokeStyle = `hsla(${sp.hue}, 100%, 65%, ${alpha})`;
        ctx.lineWidth = sp.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
        ctx.restore();
      }

      if (elapsed < 2450) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Fictional overdrive blast cinematic effect"
      className="pointer-events-none absolute inset-0 z-40 h-full w-full"
    />
  );
}

function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BombDefuseWorld({
  bundle,
  busy,
  onSubmitAnswer,
  onTimeout,
  onUseHint,
  onCompletedExit,
}: {
  bundle: CodingGameRoundBundle;
  busy: boolean;
  onSubmitAnswer: (
    questionId: string,
    selectedOption: "A" | "B" | "C" | "D"
  ) => Promise<{
    ok: boolean;
    correct?: boolean;
    is_timeout?: boolean;
    round_timed_out?: boolean;
    question_closed?: boolean;
    bonus_seconds_added?: number;
    deadline_at?: string | null;
    shared_remaining_seconds?: number | null;
    message?: string;
  }>;
  onTimeout: (questionId: string) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  onUseHint: (questionId: string) => Promise<{ ok: boolean; message?: string }>;
  onCompletedExit: () => void;
}) {
  const { config, state, questions } = bundle;
  const limitSec = config.question_time_limit_sec || 60;
  const activeQuestion =
    questions.find((q) => q.question_order === state.current_question_order) ??
    questions[questions.length - 1];

  const [deadlineMs, setDeadlineMs] = useState<number>(() =>
    state.deadline_at
      ? new Date(state.deadline_at).getTime()
      : Date.now() + (state.shared_remaining_seconds ?? limitSec) * 1000
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(
    state.shared_remaining_seconds ?? limitSec
  );
  const [animState, setAnimState] = useState<BombAnimState>("armed");
  const [bonusToast, setBonusToast] = useState<boolean>(false);
  const [explosionPlaying, setExplosionPlaying] = useState<boolean>(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const timeoutFiredRef = useRef<boolean>(false);
  const inFlightRef = useRef(false);
  const prevSecRef = useRef<number>(secondsLeft);
  const explosionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerCinematicBlast = () => {
    if (explosionTimerRef.current) return;
    playExplosionSound();
    setExplosionPlaying(true);
    explosionTimerRef.current = setTimeout(() => {
      setExplosionPlaying(false);
      explosionTimerRef.current = null;
    }, 2400);
  };

  useEffect(() => {
    return () => {
      if (explosionTimerRef.current) {
        clearTimeout(explosionTimerRef.current);
      }
    };
  }, []);

  // Synchronize authoritative server deadline whenever backend updates (start or +5s bonus)
  useEffect(() => {
    if (state.deadline_at) {
      const parsed = new Date(state.deadline_at).getTime();
      setDeadlineMs(parsed);
      const rem = Math.max(0, Math.ceil((parsed - Date.now()) / 1000));
      setSecondsLeft(rem);
    } else if (state.shared_remaining_seconds !== null) {
      setSecondsLeft(state.shared_remaining_seconds);
    }
  }, [state.deadline_at, state.shared_remaining_seconds]);

  // Clear selection smoothly when advancing to a new question (NEVER resets or pauses timer!)
  useEffect(() => {
    setSelectedOption(null);
  }, [activeQuestion?.id]);

  // Single continuous shared 60s countdown for the ENTIRE Bomb Defuse game
  useEffect(() => {
    if (
      state.status === "completed" ||
      state.status === "timed_out" ||
      state.status === "out_of_credits" ||
      !activeQuestion
    ) {
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(rem);

      if (rem !== prevSecRef.current) {
        prevSecRef.current = rem;
        if (rem > 0 && rem <= 10) {
          playClickSound(880);
        }
      }

      if (rem <= 0 && !timeoutFiredRef.current) {
        timeoutFiredRef.current = true;
        triggerCinematicBlast();
        onTimeout(activeQuestion.id).then((res) => {
          setFeedback({
            ok: false,
            text:
              res.message ||
              "TIME'S UP! Shared 60-second countdown reached 00:00 — earned score saved.",
          });
        });
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [deadlineMs, state.status, activeQuestion, onTimeout]);

  const handleSelectOption = async (opt: "A" | "B" | "C" | "D") => {
    if (
      busy ||
      inFlightRef.current ||
      !activeQuestion ||
      state.status === "completed" ||
      state.status === "timed_out" ||
      explosionPlaying ||
      secondsLeft <= 0
    ) {
      return;
    }
    inFlightRef.current = true;
    setSelectedOption(opt);
    setFeedback(null);

    try {
      const res = await onSubmitAnswer(activeQuestion.id, opt);
      if (!res.ok) {
        playBonkSound();
        setSelectedOption(null);
        setFeedback({ ok: false, text: res.message || "Submission failed." });
        return;
      }

      if (res.deadline_at) {
        setDeadlineMs(new Date(res.deadline_at).getTime());
      }

      if (res.round_timed_out || res.is_timeout) {
        triggerCinematicBlast();
        setFeedback({
          ok: false,
          text: res.message || "Countdown reached 00:00! Game ended cleanly.",
        });
        return;
      }

      if (res.correct) {
        playVictoryFanfare();
        setAnimState("defused_green");
        setBonusToast(true);
        setFeedback({
          ok: true,
          text: res.message || "Circuit unlocked! +5 seconds added!",
        });
        setTimeout(() => {
          setAnimState("armed");
          setBonusToast(false);
        }, 650);
      } else {
        playBonkSound();
        setAnimState("wrong_spark");
        setFeedback({
          ok: false,
          text: res.message || "Incorrect! Timer keeps running — try again!",
        });
        setTimeout(() => {
          setAnimState("armed");
          setSelectedOption(null);
        }, 520);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  // Hold on the dramatic explosion scene while the 2.4s cinematic plays before showing Game Over
  if (
    !explosionPlaying &&
    (state.status === "completed" ||
      state.status === "timed_out" ||
      state.status === "out_of_credits")
  ) {
    const timedOut = state.status === "timed_out";
    const solvedCount = questions.filter((q) => q.is_solved).length;
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-rose-400/50 bg-slate-950/95 p-8 text-center space-y-5 shadow-2xl">
        {!timedOut ? (
          <Trophy className="mx-auto h-16 w-16 text-amber-300 animate-bounce" />
        ) : (
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-rose-500/60 bg-rose-950/70 shadow-[0_0_35px_rgba(244,63,94,0.45)]">
            <ShieldAlert className="h-11 w-11 text-rose-400" />
          </div>
        )}
        <p className="font-mono-tech text-xs font-extrabold uppercase tracking-[0.22em] text-rose-400">
          {timedOut ? "SYSTEM OVERLOAD • COUNTDOWN 00:00" : "ALL 3 ROUNDS CONQUERED"}
        </p>
        <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
          {!timedOut ? "ALL CIRCUITS DEFUSED! ARENA CHAMPION!" : "GAME OVER"}
        </h2>
        <p className="text-sm text-slate-300 max-w-lg mx-auto">
          {timedOut
            ? "The shared 60-second countdown reached zero and overloaded the virtual glitter-core vault. All points you earned before timeout have been safely recorded!"
            : `Solved ${solvedCount}/${questions.length} locks with +${state.bonus_seconds}s bonus time earned!`}
        </p>
        <div className="inline-flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 px-6 py-3">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Bomb Defuse Score
            </span>
            <span className="font-mono-tech text-xl font-black text-emerald-300">
              {state.score_points} / {state.max_points} pts
            </span>
          </div>
          <div className="h-8 w-px bg-slate-800" />
          <div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Locks Disarmed
            </span>
            <span className="font-mono-tech text-xl font-black text-cyan-300">
              {solvedCount} / {questions.length}
            </span>
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={onCompletedExit}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-500 px-6 py-3 text-sm font-extrabold text-white shadow-xl hover:brightness-110"
          >
            Return to Arena Overview & Leaderboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative mx-auto max-w-6xl overflow-hidden rounded-3xl ${
        explosionPlaying ? "arena-screen-quake" : ""
      }`}
    >
      <style>{`
        @keyframes arena-screen-quake {
          0% { transform: translate3d(0, 0, 0) rotate(0deg); }
          8% { transform: translate3d(-10px, 7px, 0) rotate(-1.2deg); }
          16% { transform: translate3d(11px, -8px, 0) rotate(1.1deg); }
          25% { transform: translate3d(-8px, -6px, 0) rotate(-0.8deg); }
          36% { transform: translate3d(7px, 7px, 0) rotate(0.7deg); }
          48% { transform: translate3d(-6px, 4px, 0) rotate(-0.5deg); }
          62% { transform: translate3d(4px, -4px, 0) rotate(0.3deg); }
          78% { transform: translate3d(-2px, 2px, 0) rotate(-0.1deg); }
          100% { transform: translate3d(0, 0, 0) rotate(0deg); }
        }
        .arena-screen-quake {
          animation: arena-screen-quake 1.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* Full Cinematic Environmental Explosion Overlay on 00:00 Failure */}
      {explosionPlaying && (
        <div className="absolute inset-0 z-50 overflow-hidden rounded-3xl bg-rose-950/35 backdrop-blur-[1px]">
          <ExplosionCinematicCanvas />
          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-50 flex justify-center px-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/70 bg-slate-950/85 px-5 py-2 font-mono-tech text-xs sm:text-sm font-black tracking-widest text-amber-300 shadow-2xl">
              <Flame className="h-4 w-4 text-orange-400 animate-pulse" />
              CORE OVERLOAD DETECTED — 00:00
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Left: Futuristic Fictional Core Console & ONE Shared 60s Countdown */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-3xl border-2 border-purple-500/50 p-5 space-y-5 shadow-2xl">
          <img
            src="/games/bomb-lab-bg.jpg"
            alt="Futuristic AI vault game background"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-slate-950/68" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-amber-400/40 bg-slate-950/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
              <span>SHARED 60s TIMER • +5s PER SOLVE</span>
              <span>FICTIONAL PUZZLE</span>
            </div>

            {/* Giant Continuous 60-Second Digital Countdown */}
            <div
              className={`relative rounded-2xl border-2 px-5 py-4 text-center transition-all ${
                explosionPlaying
                  ? "border-orange-500 bg-rose-950/95"
                  : animState === "defused_green"
                  ? "border-emerald-400 bg-emerald-950/80"
                  : animState === "wrong_spark"
                  ? "border-rose-500 bg-rose-950/90"
                  : secondsLeft <= 10
                  ? "border-rose-500 bg-rose-950/85 animate-pulse"
                  : secondsLeft <= 20
                  ? "border-amber-400 bg-amber-950/80"
                  : "border-cyan-400/60 bg-slate-950/90"
              }`}
            >
              {bonusToast && (
                <div className="absolute -top-3 right-3 inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-500 px-3 py-0.5 text-xs font-black text-slate-950 shadow-xl animate-bounce">
                  <PlusCircle className="h-3.5 w-3.5" /> +5s ADDED!
                </div>
              )}
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                SHARED 60-SECOND COUNTDOWN (NO RESET)
              </p>
              <div
                className={`mt-1 font-mono-tech text-5xl sm:text-6xl font-black tracking-widest ${
                  explosionPlaying
                    ? "text-orange-400"
                    : animState === "defused_green"
                    ? "text-emerald-300"
                    : secondsLeft <= 10
                    ? "text-rose-400"
                    : secondsLeft <= 20
                    ? "text-amber-300"
                    : "text-cyan-300"
                }`}
              >
                {formatMMSS(secondsLeft)}
              </div>
              <p className="mt-1 text-[11px] font-semibold text-slate-400">
                Bonus Earned: +{state.bonus_seconds}s • Wrong answers deduct pts without pausing clock
              </p>
            </div>

            {/* Illustrated Fictional Core SVG */}
            <div className="relative flex items-center justify-center py-2">
              {animState === "wrong_spark" && !explosionPlaying && (
                <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-rose-600/35 backdrop-blur-[2px]">
                  <span className="rounded-full bg-rose-600 px-4 py-1 font-mono-tech text-xs font-black text-white shadow-xl">
                    ZAP! WRONG WIRE! TIMER TICKING!
                  </span>
                </div>
              )}

              <svg viewBox="0 0 280 210" className="w-full max-w-[280px] drop-shadow-2xl">
                <rect
                  x="20"
                  y="22"
                  width="240"
                  height="168"
                  rx="26"
                  fill="#0f172a"
                  stroke={animState === "defused_green" ? "#34d399" : "#64748b"}
                  strokeWidth="4"
                />
                <path d="M 45 55 C 90 35, 190 35, 235 55" fill="none" stroke="#22d3ee" strokeWidth="6" strokeLinecap="round" />
                <path d="M 45 85 C 95 105, 185 105, 235 85" fill="none" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" />
                <path d="M 45 140 C 90 120, 190 120, 235 140" fill="none" stroke="#a855f7" strokeWidth="6" strokeLinecap="round" />

                <circle
                  cx="140"
                  cy="106"
                  r="42"
                  fill={animState === "defused_green" ? "#064e3b" : "#1e1b4b"}
                  stroke={animState === "defused_green" ? "#34d399" : secondsLeft <= 15 ? "#f43f5e" : "#38bdf8"}
                  strokeWidth="5"
                />
                <circle
                  cx="140"
                  cy="106"
                  r="24"
                  fill={animState === "defused_green" ? "#10b981" : secondsLeft <= 15 ? "#fb7185" : "#818cf8"}
                  opacity="0.85"
                />

                {questions.map((q, idx) => {
                  const cx = 64 + idx * 38;
                  const fill = q.is_solved
                    ? "#10b981"
                    : q.question_closed
                    ? "#64748b"
                    : q.question_order === state.current_question_order
                    ? animState === "defused_green"
                      ? "#10b981"
                      : "#f43f5e"
                    : "#334155";
                  return (
                    <g key={q.id}>
                      <circle cx={cx} cy="172" r="9" fill={fill} stroke="#94a3b8" strokeWidth="2" />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-300 rounded-xl border border-slate-800 bg-slate-950/85 px-3.5 py-2">
              <span className="flex items-center gap-1.5 font-semibold">
                <Zap className="h-4 w-4 text-cyan-400" />
                {String(activeQuestion?.checkpoint_meta?.circuit_name || "Core Wire")}
              </span>
              <span className="font-mono-tech text-emerald-300 font-bold">
                Locks Cleared: {questions.filter((q) => q.is_solved).length}/{questions.length}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Mixed Python / Java Question */}
        <div className="lg:col-span-7">
          {activeQuestion && (
            <CodingQuestionPanel
              question={activeQuestion}
              hintCost={config.hint_cost}
              busy={busy || animState === "defused_green" || explosionPlaying}
              lockedMessage={
                explosionPlaying
                  ? "Countdown reached 00:00 — final score saving..."
                  : animState === "defused_green"
                  ? "Circuit disarmed! +5s added — advancing to next lock..."
                  : null
              }
              selectedOption={selectedOption}
              lastFeedback={feedback}
              onSelectOption={handleSelectOption}
              onUseHint={() => onUseHint(activeQuestion.id)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
