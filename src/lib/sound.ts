// Lightweight synthesized Web Audio API sound effects (graceful no-op if audio blocked or muted)

let soundMuted = false;

export function isSoundMuted(): boolean {
  return soundMuted;
}

export function setSoundMuted(muted: boolean): void {
  soundMuted = muted;
}

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined" || soundMuted) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  try {
    const win = window as unknown as { __aiArenaSfxCtx?: AudioContext };
    if (!win.__aiArenaSfxCtx || win.__aiArenaSfxCtx.state === "closed") {
      win.__aiArenaSfxCtx = new Ctx();
    }
    if (win.__aiArenaSfxCtx.state === "suspended") {
      win.__aiArenaSfxCtx.resume().catch(() => {});
    }
    return win.__aiArenaSfxCtx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08,
  delaySec = 0
) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore blocked audio contexts cleanly
  }
}

export function playSnapSound() {
  tone(520, 0.07, "triangle", 0.09);
  tone(780, 0.06, "sine", 0.05, 0.04);
}

export function playStepSound(stepIndex = 0) {
  tone(380 + (stepIndex % 5) * 45, 0.08, "sine", 0.06);
}

export function playBonkSound() {
  tone(190, 0.16, "sawtooth", 0.07);
  tone(130, 0.18, "sawtooth", 0.06, 0.09);
}

export function playClickSound(pitch = 620) {
  tone(pitch, 0.06, "sine", 0.07);
}

export function playSuccessSound() {
  tone(523.25, 0.12, "triangle", 0.08, 0);
  tone(659.25, 0.12, "triangle", 0.08, 0.09);
  tone(783.99, 0.22, "triangle", 0.09, 0.18);
}

export function playBossHitSound() {
  tone(220, 0.12, "square", 0.08, 0);
  tone(440, 0.14, "sawtooth", 0.07, 0.06);
  tone(880, 0.18, "triangle", 0.07, 0.13);
}

export function playVictoryFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    tone(f, 0.28, "triangle", 0.09, idx * 0.11);
  });
}

export function playExplosionSound() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Deep sub-bass impact drop (135Hz -> 28Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(135, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.85);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(0.28, now + 0.03);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 1.3);

    // Filtered low-pass shockwave noise burst
    const bufferSize = Math.floor(ctx.sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.36));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 1.2);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.4);
  } catch {
    // Graceful no-op
  }
}
