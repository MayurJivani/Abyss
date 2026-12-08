// Every sound is synthesised in Web Audio at runtime: no samples, nothing to license.
import { getPrefs, usePrefs } from './prefs';

let ctx: AudioContext | null = null;
let ambience: { stop(): void } | null = null;

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number, brown = false) {
  const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
  }
  return b;
}

const gainFx = () => (getPrefs().mute ? 0 : getPrefs().fx);

/** A shaped noise burst: surf, thunder, a card slide, a rope creak. */
function burst(o: { dur: number; freq: number; q?: number; type?: BiquadFilterType; gain?: number; at?: number; attack?: number; brown?: boolean; sweep?: number }) {
  const v = gainFx() * (o.gain ?? 0.4);
  if (!v) return;
  const c = audio(), t = c.currentTime + (o.at ?? 0);
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c, o.dur + 0.1, o.brown);
  const f = c.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.freq, t); f.Q.value = o.q ?? 1;
  if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t); src.stop(t + o.dur + 0.1);
}

function tone(freq: number, o: { dur: number; at?: number; type?: OscillatorType; gain?: number; glide?: number }) {
  const v = gainFx() * (o.gain ?? 0.15);
  if (!v) return;
  const c = audio(), t = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(freq, t);
  if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + o.dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(c.destination); osc.start(t); osc.stop(t + o.dur + 0.05);
}

const creak = (at = 0) => { tone(90 + Math.random() * 40, { dur: 0.5, at, type: 'sawtooth', gain: 0.03, glide: 70 }); burst({ dur: 0.45, freq: 700, q: 8, at, gain: 0.08 }); };

export const sfx = {
  tap: () => burst({ dur: 0.05, freq: 2500, q: 2, gain: 0.12 }),
  card: () => burst({ dur: 0.22, freq: 3000, q: 0.7, gain: 0.25, sweep: 900 }),
  reveal: () => { burst({ dur: 0.3, freq: 2400, gain: 0.25, sweep: 600 }); tone(196, { dur: 0.9, at: 0.15, type: 'triangle', gain: 0.12 }); },
  gun: () => { burst({ dur: 0.06, freq: 1800, q: 6, gain: 0.35 }); burst({ dur: 0.08, freq: 900, q: 6, at: 0.09, gain: 0.3 }); },
  tick: () => tone(880, { dur: 0.08, type: 'square', gain: 0.05 }),
  drum: () => { tone(70, { dur: 0.35, gain: 0.5, glide: 45 }); burst({ dur: 0.12, freq: 200, gain: 0.2, type: 'lowpass' }); },
  mutiny: () => { burst({ dur: 1.4, freq: 160, type: 'lowpass', gain: 0.8, brown: true, attack: 0.02 }); [0, 0.12, 0.3].forEach(at => burst({ dur: 0.15, freq: 1200, q: 3, at, gain: 0.5 })); },
  calm: () => { tone(330, { dur: 0.6, type: 'triangle', gain: 0.1 }); tone(392, { dur: 0.8, at: 0.12, type: 'triangle', gain: 0.1 }); },
  sail: () => { burst({ dur: 1.6, freq: 500, q: 0.5, gain: 0.35, attack: 0.5, sweep: 250 }); creak(0.3); },
  thunder: () => burst({ dur: 3, freq: 120, type: 'lowpass', gain: 0.9, brown: true, attack: 0.05, sweep: 50 }),
  kraken: () => { tone(55, { dur: 3, type: 'sawtooth', gain: 0.12, glide: 38 }); tone(58, { dur: 3, type: 'sawtooth', gain: 0.1, glide: 40 }); burst({ dur: 2.5, freq: 90, type: 'lowpass', gain: 0.7, brown: true, attack: 0.6 }); },
  splash: () => { burst({ dur: 0.9, freq: 1200, q: 0.6, gain: 0.5, attack: 0.02, sweep: 300 }); burst({ dur: 1.4, freq: 400, gain: 0.25, at: 0.2, brown: true, type: 'lowpass' }); },
  ritual: () => [0, 0.5, 1].forEach((at, i) => tone([147, 139, 131][i], { dur: 1.2, at, type: 'triangle', gain: 0.1 })),
  victory: () => [262, 330, 392, 523].forEach((f, i) => tone(f, { dur: 0.9, at: i * 0.18, type: 'triangle', gain: 0.12 })),
  defeat: () => [220, 208, 196, 147].forEach((f, i) => tone(f, { dur: 1, at: i * 0.25, type: 'triangle', gain: 0.1 })),
};

/** Sea, wind, creaking timbers and the odd far-off roll of thunder, for the shared screen. */
export function startAmbience() {
  if (ambience || getPrefs().mute || !getPrefs().ambient) return;
  const c = audio();
  const master = c.createGain(); master.gain.value = 0.0001; master.connect(c.destination);
  master.gain.exponentialRampToValueAtTime(0.5 * Math.max(0.2, getPrefs().fx), c.currentTime + 3);
  const loop = (brown: boolean, freq: number, type: BiquadFilterType, vol: number, lfo: number) => {
    const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 6, brown); src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol;
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = lfo; lg.gain.value = vol * 0.8;
    l.connect(lg).connect(g.gain); l.start();
    src.connect(f).connect(g).connect(master); src.start();
    return () => { src.stop(); l.stop(); };
  };
  const stops = [loop(true, 400, 'lowpass', 0.6, 0.11), loop(false, 900, 'bandpass', 0.05, 0.07)];
  const extra = setInterval(() => { if (Math.random() < 0.35) creak(); if (Math.random() < 0.05) sfx.thunder(); }, 6000);
  ambience = { stop: () => { stops.forEach(s => s()); clearInterval(extra); master.disconnect(); ambience = null; } };
}
export const stopAmbience = () => ambience?.stop();
export const useSoundPrefs = usePrefs;
