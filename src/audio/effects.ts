import { RATE, Rig, between, level, reseed } from './instruments';

const METAL: [number, number, number][] = [[1, 0.5, 0.5], [1.48, 0.8, 0.42], [2.09, 1, 0.34], [2.56, 0.7, 0.28], [3.39, 0.75, 0.2], [4.16, 0.5, 0.15], [5.43, 0.45, 0.1], [6.8, 0.3, 0.07]];
const WOOD: [number, number, number][] = [[1, 1, 0.045], [1.72, 0.6, 0.03], [2.9, 0.35, 0.018]];
const BELL: [number, number, number][] = [[1, 1, 1.5], [2, 0.5, 1.0], [2.98, 0.32, 0.7], [4.1, 0.2, 0.4], [5.4, 0.12, 0.25]];

const body = (r: Rig, t: number, g: number) => {
  r.drum(t, g, 70);
  r.hiss(t, 0.16, g * 0.5, { type: 'lowpass', f: 900, to: 180, send: 0.15 });
};
const whoosh = (r: Rig, t: number, dur: number, g: number, f0: number, f1: number) => {
  r.hiss(t, dur, g, { f: f0, to: f1, q: 1.6, a: dur * 0.55, send: 0.2 });
  r.hiss(t, dur * 0.9, g * 0.5, { f: f0 * 2.3, to: f1 * 2.1, q: 2.2, a: dur * 0.6, send: 0.2 });
};
const boom = (r: Rig, t: number, g: number) => {
  const e = r.env(t, 0.004, g, 0.9);
  r.osc('sine', 120, t, 1, 34, 0.45).connect(e);
  r.out(e, 0, 0.4);
  r.hiss(t, 0.75, g * 0.8, { type: 'lowpass', f: 2600, to: 160, send: 0.5 });
  for (let i = 0; i < 9; i++) r.hiss(t + 0.08 + i * between(0.03, 0.07), 0.03, g * between(0.1, 0.3), { f: between(900, 3400), q: 3, pan: between(-0.6, 0.6) });
};
const growl = (r: Rig, t: number, dur: number, g: number, f: number) => {
  // rough pulse through moving vowel formants
  const out = r.env(t, dur * 0.18, g, dur * 0.5, dur * 0.3);
  const am = r.ctx.createGain();
  am.gain.value = 0.6;
  const trem = r.osc('sawtooth', 27, t, dur, 19);
  const td = r.ctx.createGain();
  td.gain.value = 0.5;
  trem.connect(td).connect(am.gain);
  for (const [f0, f1, q, l] of [[420, 260, 4, 1], [980, 620, 5, 0.7], [2300, 1500, 5, 0.3]]) {
    const b = r.filter('bandpass', f0, q);
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const lv = r.ctx.createGain();
    lv.gain.value = l * 2.4;
    for (const m of [1, 1.014, 0.503]) r.osc('sawtooth', f * m, t, dur, f * m * 0.55).connect(b);
    b.connect(lv).connect(am);
  }
  am.connect(out);
  r.out(out, 0, 0.6);
  r.hiss(t, dur, g * 0.35, { f: 700, to: 320, q: 0.7, a: dur * 0.2, send: 0.6 });
};

interface Def { dur: number; peak: number; variants?: number; drive?: number; make: (r: Rig) => void }

export const EFFECTS = {
  // ---- table and interface
  click: { dur: 0.12, peak: 0.22, make: (r) => r.modal(0, 1500, WOOD, 0.8, 0, 0.05) },
  hover: { dur: 0.08, peak: 0.06, make: (r) => r.modal(0, 2100, WOOD, 0.6, 0, 0) },
  step: { dur: 0.25, peak: 0.34, variants: 3, make: (r) => { r.modal(0, between(480, 620), WOOD, 1, 0, 0.12); r.hiss(0, 0.05, 0.4, { type: 'lowpass', f: 700 }); } },
  dice: { dur: 1.1, peak: 0.42, variants: 2, make: (r) => {
    let t = 0;
    for (let i = 0; i < 13; i++) {
      const g = Math.pow(1 - i / 15, 1.1);
      r.modal(t, between(1150, 2300), WOOD, g, between(-0.4, 0.4), 0.12);
      r.hiss(t, 0.02, g * 0.4, { f: between(2500, 4800), q: 2 });
      t += between(0.035, 0.07) * (1 + i * 0.09);
    }
  } },
  diceLand: { dur: 0.4, peak: 0.45, variants: 2, make: (r) => { r.modal(0, 720, WOOD, 1, 0, 0.15); r.modal(0.055, 910, WOOD, 0.5, 0.1, 0.15); r.hiss(0, 0.07, 0.6, { type: 'lowpass', f: 600 }); } },
  card: { dur: 0.25, peak: 0.24, variants: 2, make: (r) => { r.hiss(0, 0.13, 0.7, { f: 2600, to: 5200, q: 0.8, a: 0.05, send: 0.05 }); r.hiss(0.1, 0.03, 0.8, { type: 'highpass', f: 2200, send: 0.05 }); } },
  cardPlay: { dur: 0.9, peak: 0.38, make: (r) => { r.hiss(0, 0.16, 0.6, { f: 1800, to: 5200, a: 0.08 }); r.hiss(0.15, 0.05, 1, { type: 'lowpass', f: 1800 }); r.modal(0.15, 587, BELL, 0.28, -0.1, 0.6); r.modal(0.2, 880, BELL, 0.18, 0.15, 0.6); } },
  whoosh: { dur: 0.6, peak: 0.32, make: (r) => whoosh(r, 0, 0.5, 1, 300, 1900) },
  turn: { dur: 1.6, peak: 0.24, make: (r) => { r.pluck(0, 62, 0.8, -0.2, 0.4, 0.6); r.pluck(0.1, 69, 0.7, 0, 0.4, 0.6); r.pluck(0.2, 74, 0.8, 0.2, 0.4, 0.6); } },
  coin: { dur: 0.9, peak: 0.28, make: (r) => { for (let i = 0; i < 5; i++) r.modal(i * 0.055, between(2300, 3100), METAL, 0.6 - i * 0.08, between(-0.3, 0.3), 0.3); } },
  loot: { dur: 1.9, peak: 0.36, make: (r) => { r.hiss(0, 0.12, 0.7, { type: 'lowpass', f: 1200 }); [62, 69, 74, 78, 81].forEach((n, i) => r.pluck(0.08 + i * 0.07, n, 0.7, -0.3 + i * 0.15, 0.7, 0.6)); r.modal(0.42, 1174, BELL, 0.25, 0, 0.7); } },
  heal: { dur: 1.9, peak: 0.3, make: (r) => { [69, 74, 76, 81].forEach((n, i) => r.modal(i * 0.1, 440 * Math.pow(2, (n - 69) / 12), BELL, 0.4, -0.3 + i * 0.2, 0.9)); r.choir(0, 62, 0.9, 0.12); } },
  reveal: { dur: 1.6, peak: 0.3, make: (r) => { whoosh(r, 0, 0.45, 0.5, 400, 3000); r.modal(0.35, 740, BELL, 0.5, 0, 0.8); r.modal(0.42, 1109, BELL, 0.3, 0.2, 0.8); } },
  power: { dur: 1.2, peak: 0.36, make: (r) => { whoosh(r, 0, 0.4, 0.6, 500, 3600); r.modal(0.28, 660, BELL, 0.4, 0, 0.7); r.modal(0.3, 990, BELL, 0.35, 0.1, 0.7); r.drum(0.28, 0.5, 90); } },
  bad: { dur: 1.4, peak: 0.36, make: (r) => { r.brass(0, 50, 0.8, 0.4); r.brass(0.02, 51, 0.8, 0.35); r.drum(0, 0.8, 60); } },
  event: { dur: 2.6, peak: 0.36, make: (r) => { r.modal(0, 146.8, BELL, 1, 0, 0.9); r.choir(0.1, 50, 1.2, 0.3); r.hiss(0, 1.4, 0.12, { type: 'lowpass', f: 400, a: 0.4, send: 0.8 }); } },
  levelUp: { dur: 3, peak: 0.44, make: (r) => { [50, 57, 62].forEach((n) => r.brass(0, n, 0.28, 0.4)); [53, 60, 65].forEach((n) => r.brass(0.32, n, 0.28, 0.42)); [55, 62, 67, 71].forEach((n) => r.brass(0.64, n, 1.2, 0.42)); r.drum(0, 0.7); r.drum(0.64, 1, 70); r.modal(0.64, 1568, BELL, 0.2, 0, 0.8); } },
  quest: { dur: 2.8, peak: 0.42, make: (r) => { [[0, 62], [0.14, 66], [0.28, 69]].forEach(([t, n]) => r.brass(t, n, 0.13, 0.4)); [62, 66, 69, 74].forEach((n) => r.brass(0.44, n, 1.1, 0.36)); r.drum(0.44, 0.9, 72); [74, 78, 81, 86].forEach((n, i) => r.pluck(0.46 + i * 0.05, n, 0.5, 0.2, 0.7, 0.7)); } },
  victory: { dur: 5, peak: 0.5, make: (r) => {
    const m: [number, number[], number][] = [[0, [50, 57, 62], 0.2], [0.24, [50, 57, 62], 0.2], [0.48, [53, 60, 65], 0.42], [0.96, [55, 62, 67], 0.42], [1.44, [50, 57, 62, 66, 74], 2.4]];
    m.forEach(([t, ns, d]) => { ns.forEach((n) => r.brass(t, n, d, 0.32)); r.drum(t, 0.8, 74); });
    [62, 69, 74].forEach((n) => r.choir(1.44, n, 2.2, 0.16));
    for (let i = 0; i < 12; i++) r.pluck(1.5 + i * 0.07, [74, 78, 81, 86][i % 4], 0.4, between(-0.5, 0.5), 0.7, 0.7);
  } },
  defeat: { dur: 3.6, peak: 0.42, make: (r) => { [[0, 57], [0.42, 53], [0.84, 50]].forEach(([t, n]) => { r.brass(t, n, 0.5, 0.35); r.bowed(t, n - 12, 0.5, 0.3, { a: 0.08, cut: 900 }); }); r.choir(0.84, 50, 1.5, 0.25); r.drum(0.84, 1, 52); r.drum(1.7, 0.6, 48); } },

  // ---- duel
  duelStart: { dur: 2.2, peak: 0.52, make: (r) => { r.drum(0, 1, 62); r.drum(0.16, 0.7, 74); r.drum(0.32, 1.2, 54); r.brass(0.32, 38, 0.9, 0.5); r.brass(0.32, 45, 0.9, 0.4); r.modal(0.32, 420, METAL, 0.25, 0, 0.7); } },
  bossRoar: { dur: 3, peak: 0.62, drive: 1.8, make: (r) => { growl(r, 0.05, 2, 1, 74); r.drum(0, 1, 44); r.hiss(0, 2, 0.25, { type: 'lowpass', f: 160, a: 0.4, send: 0.4 }); } },
  thud: { dur: 0.5, peak: 0.36, variants: 2, make: (r) => { r.modal(0, 260, WOOD, 1, 0, 0.3); body(r, 0, 0.6); } },
  swing: { dur: 0.4, peak: 0.34, variants: 2, make: (r) => { whoosh(r, 0, 0.24, 1, 650, 2700); r.modal(0.02, 2600, METAL.slice(0, 4), 0.05, 0, 0.3); } },
  heavySwing: { dur: 0.6, peak: 0.42, make: (r) => whoosh(r, 0, 0.36, 1, 210, 1150) },
  hit: { dur: 1.1, peak: 0.52, variants: 3, drive: 1.6, make: (r) => { r.modal(0, between(560, 700), METAL, 0.55, 0, 0.35); r.hiss(0, 0.04, 1, { type: 'highpass', f: 2600 }); body(r, 0, 0.75); } },
  heavyHit: { dur: 1.6, peak: 0.66, variants: 2, drive: 2, make: (r) => { r.modal(0, between(300, 360), METAL, 0.45, 0, 0.45); boom(r, 0, 1); r.hiss(0, 0.05, 1, { type: 'highpass', f: 1800 }); } },
  claw: { dur: 0.7, peak: 0.52, variants: 2, drive: 1.6, make: (r) => { for (let i = 0; i < 3; i++) r.hiss(i * 0.035, 0.12, 0.8, { f: 2900 - i * 500, to: 900, q: 1.4, pan: -0.3 + i * 0.3 }); body(r, 0.02, 0.8); } },
  bow: { dur: 0.6, peak: 0.42, make: (r) => { r.pluck(0, 43, 1.1, 0, 0.8, 0.1); r.hiss(0, 0.035, 0.7, { f: 1700, q: 2 }); whoosh(r, 0.01, 0.2, 0.5, 3800, 1500); } },
  arrowHit: { dur: 0.6, peak: 0.5, variants: 2, drive: 1.5, make: (r) => { r.modal(0, 340, WOOD, 1.2, 0, 0.2); body(r, 0, 0.55); r.modal(0.02, 118, [[1, 0.5, 0.28], [1.03, 0.5, 0.28]], 0.35); } },
  charge: { dur: 0.7, peak: 0.26, make: (r) => { const e = r.env(0, 0.42, 0.4, 0.12); r.osc('sawtooth', 110, 0, 0.6, 440).connect(r.filter('lowpass', 1200)).connect(e); r.out(e, 0, 0.5); r.hiss(0, 0.5, 0.5, { f: 600, to: 3400, a: 0.42, send: 0.4 }); } },
  fireCast: { dur: 0.8, peak: 0.42, make: (r) => { r.hiss(0, 0.6, 1, { type: 'lowpass', f: 500, to: 2300, a: 0.12, send: 0.2 }); r.drum(0, 0.6, 85); for (let i = 0; i < 7; i++) r.hiss(0.05 + i * 0.05, 0.02, 0.35, { f: between(1500, 4000), q: 3 }); } },
  fireHit: { dur: 1.9, peak: 0.66, drive: 1.9, make: (r) => boom(r, 0, 1) },
  starCast: { dur: 1.4, peak: 0.4, make: (r) => { [1175, 1568, 2093, 2637].forEach((f, i) => r.modal(i * 0.02, f, BELL, 0.35, -0.4 + i * 0.25, 0.7)); whoosh(r, 0, 0.18, 0.7, 5200, 1400); } },
  starHit: { dur: 1.4, peak: 0.52, drive: 1.4, make: (r) => { body(r, 0, 0.8); [1760, 2349, 3136].forEach((f) => r.modal(0, f, METAL.slice(0, 5), 0.2, 0, 0.7)); r.hiss(0, 0.3, 0.5, { type: 'highpass', f: 3800, send: 0.6 }); } },
  lightCast: { dur: 2, peak: 0.42, make: (r) => { [62, 69, 74, 78].forEach((n) => r.choir(0, n, 0.55, 0.22)); r.modal(0.16, 880, BELL, 0.4, 0, 0.9); whoosh(r, 0, 0.3, 0.4, 4200, 1300); } },
  lightHit: { dur: 1.8, peak: 0.54, drive: 1.5, make: (r) => { body(r, 0, 1); r.modal(0, 440, BELL, 0.5, 0, 0.8); r.modal(0, 660, BELL, 0.3, 0, 0.8); r.hiss(0, 0.4, 0.4, { type: 'highpass', f: 3000, send: 0.7 }); } },
  thorn: { dur: 0.9, peak: 0.46, drive: 1.5, make: (r) => { for (let i = 0; i < 9; i++) { r.modal(i * 0.03, between(190, 420), WOOD, 0.9, between(-0.5, 0.5), 0.2); r.hiss(i * 0.03, 0.05, 0.5, { f: between(700, 1900), q: 1.4 }); } r.hiss(0, 0.35, 0.5, { type: 'lowpass', f: 380 }); } },
  breath: { dur: 1.7, peak: 0.62, drive: 1.8, make: (r) => { r.hiss(0, 1.3, 1, { type: 'lowpass', f: 700, to: 2600, a: 0.16, send: 0.3 }); r.hiss(0, 1.2, 0.6, { type: 'lowpass', f: 180, a: 0.1 }); growl(r, 0, 0.9, 0.4, 88); } },
  boltCast: { dur: 0.7, peak: 0.38, make: (r) => { whoosh(r, 0, 0.3, 1, 2800, 600); const e = r.env(0, 0.01, 0.4, 0.3); r.osc('triangle', 660, 0, 0.35, 150).connect(e); r.out(e, 0, 0.4); } },
  ward: { dur: 1.5, peak: 0.48, make: (r) => { r.modal(0, 392, BELL, 0.8, 0, 0.7); r.modal(0, 588, METAL, 0.4, 0, 0.6); r.drum(0, 0.6, 100); } },
  miss: { dur: 0.5, peak: 0.26, variants: 2, make: (r) => whoosh(r, 0, 0.36, 1, 900, 2600) },
  fall: { dur: 1.1, peak: 0.56, drive: 1.5, make: (r) => { body(r, 0.44, 1); r.modal(0.45, 320, METAL, 0.3, 0, 0.4); r.modal(0.56, 270, METAL, 0.2, 0.1, 0.4); r.modal(0.45, 190, WOOD, 1, 0, 0.3); } },
  burn: { dur: 1.7, peak: 0.42, make: (r) => { r.hiss(0, 1.3, 0.7, { type: 'lowpass', f: 1300, to: 420, a: 0.18, send: 0.4 }); for (let i = 0; i < 24; i++) r.hiss(i * 0.05, 0.02, between(0.2, 0.6), { f: between(1200, 5000), q: 4, pan: between(-0.6, 0.6) }); } },
} satisfies Record<string, Def>;

export type SfxId = keyof typeof EFFECTS;

export async function renderEffect(id: SfxId): Promise<AudioBuffer[]> {
  const def: Def = EFFECTS[id];
  const out: AudioBuffer[] = [];
  for (let v = 0; v < (def.variants ?? 1); v++) {
    reseed(101 + v * 977 + id.length * 31);
    const ctx = new OfflineAudioContext(2, Math.ceil((def.dur + 0.5) * RATE), RATE);
    def.make(new Rig(ctx, 1.4, 0.42));
    const b = level(await ctx.startRendering(), def.peak, def.drive ?? 1);
    // fade the last stretch so a cut reverb never clicks
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < 4000; i++) d[d.length - 1 - i] *= i / 4000;
    }
    out.push(b);
  }
  return out;
}
