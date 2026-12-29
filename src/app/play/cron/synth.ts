// Five drum voices made from oscillators and noise. No samples, nothing
// loaded. Everything runs through one master gain and a gentle compressor.
// The AudioContext is created by `createSynth`, which the UI only calls
// from a user gesture, and resumed again on play.

import type { RowId } from './logic';

type Ctx = AudioContext;

export interface Synth {
  readonly ctx: Ctx;
  now(): number;
  resume(): Promise<void>;
  running(): boolean;
  trigger(voice: RowId, time: number): void;
  close(): void;
}

function makeNoise(ctx: Ctx): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 1);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function createSynth(): Synth | null {
  const Ctor = typeof window !== 'undefined' ? (window.AudioContext ?? window.webkitAudioContext) : undefined;
  if (!Ctor) return null;
  const ctx = new Ctor();

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  comp.connect(ctx.destination);

  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(comp);

  const noise = makeNoise(ctx);

  const noiseSource = (t: number, dur: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.start(t, Math.random() * 0.5, dur + 0.05);
    return src;
  };

  const kick = (t: number) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.3);
  };

  const snare = (t: number) => {
    const src = noiseSource(t, 0.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp).connect(g).connect(master);
    src.stop(t + 0.2);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 190;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og).connect(master);
    osc.start(t);
    osc.stop(t + 0.12);
  };

  const hat = (t: number) => {
    const src = noiseSource(t, 0.05);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp).connect(g).connect(master);
    src.stop(t + 0.06);
  };

  const clap = (t: number) => {
    const src = noiseSource(t, 0.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    bp.Q.value = 1;
    const g = ctx.createGain();
    // three 10 ms bursts 12 ms apart, then a short tail from the last one
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      const b = t + i * 0.012;
      g.gain.setValueAtTime(0.7, b);
      g.gain.linearRampToValueAtTime(i === 2 ? 0.5 : 0.0001, b + 0.01);
    }
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.034 + 0.12);
    src.connect(bp).connect(g).connect(master);
    src.stop(t + 0.2);
  };

  const blip = (t: number) => {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 880;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.06);
  };

  const voices: Record<RowId, (t: number) => void> = { kick, snare, hat, clap, blip };

  return {
    ctx,
    now: () => ctx.currentTime,
    running: () => ctx.state === 'running',
    resume: async () => {
      if (ctx.state !== 'running') {
        try {
          await ctx.resume();
        } catch {
          // the browser said no; play will try again on the next gesture
        }
      }
    },
    trigger: (voice, time) => voices[voice](Math.max(time, ctx.currentTime)),
    close: () => {
      void ctx.close().catch(() => undefined);
    },
  };
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
