// audio.js — tiny WebAudio synth. One job: every sound the game makes,
// generated at runtime from oscillators and noise — no audio files.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted || !ensureAudio()) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, lowpass) {
  if (muted || !ensureAudio()) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.18, 70); },
  pickup() { tone(660, 0.09, 'sine', 0.2, 990); },
  craft() { tone(392, 0.12, 'triangle', 0.2); setTimeout(() => tone(523, 0.14, 'triangle', 0.2), 90); },
  fail() { tone(160, 0.18, 'sawtooth', 0.12, 110); },
  swing() { noiseBurst(0.12, 0.14, 2400); },
  hit() { noiseBurst(0.12, 0.3, 700); tone(220, 0.1, 'square', 0.12, 90); },
  hurt() { tone(110, 0.25, 'sawtooth', 0.22, 55); noiseBurst(0.15, 0.2, 500); },
  wolfHowl() { tone(320, 0.9, 'sine', 0.1, 520); setTimeout(() => tone(290, 0.8, 'sine', 0.08, 430), 250); },
  eat() { tone(440, 0.07, 'sine', 0.16, 330); setTimeout(() => tone(520, 0.07, 'sine', 0.14, 380), 80); },
  fire() { noiseBurst(0.35, 0.07, 420); },
  dawn() { tone(523, 0.3, 'sine', 0.12); setTimeout(() => tone(659, 0.35, 'sine', 0.12), 160); },
  gameover() { tone(196, 0.5, 'triangle', 0.2, 98); setTimeout(() => tone(147, 0.8, 'triangle', 0.18, 73), 300); },
};
