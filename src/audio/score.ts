import { RATE, Rig, level, reseed } from './instruments';

export type Track = 'explore' | 'battle' | 'boss';

const CHORD: Record<string, number[]> = {
  Dm: [50, 57, 62, 65], C: [48, 55, 60, 64], Bb: [46, 53, 58, 62], F: [53, 57, 60, 65], Gm: [55, 58, 62, 67], A: [45, 52, 57, 61], G: [43, 50, 59, 62], Eb: [51, 55, 58, 63], Am: [45, 52, 57, 60],
};
type Note = [bar: number, beat: number, midi: number, beats: number];

/** The realm theme, played by the flute on the map and by brass in battle. */
const THEME: Note[] = [
  [0, 0, 69, 1.5], [0, 1.5, 67, 0.5], [0, 2, 65, 1], [0, 3, 67, 1], [1, 0, 64, 2.5], [1, 3, 60, 1],
  [2, 0, 62, 1.5], [2, 1.5, 65, 0.5], [2, 2, 70, 1], [2, 3, 69, 1], [3, 0, 69, 3],
  [4, 0, 69, 1.5], [4, 1.5, 70, 0.5], [4, 2, 72, 1], [4, 3, 74, 1], [5, 0, 72, 2], [5, 2, 67, 2],
  [6, 0, 70, 1.5], [6, 1.5, 69, 0.5], [6, 2, 67, 1], [6, 3, 65, 1], [7, 0, 64, 3],
];

interface Piece { bpm: number; bars: string[]; peak: number; write: (r: Rig, beat: number, chords: string[]) => void }

const PIECES: Record<Track, Piece> = {
  explore: {
    bpm: 80, peak: 0.55,
    bars: ['Dm', 'C', 'Bb', 'F', 'Dm', 'C', 'Gm', 'A', 'Dm', 'F', 'C', 'G', 'Bb', 'C', 'Dm', 'Dm'],
    write(r, b, bars) {
      bars.forEach((name, i) => {
        const t = i * 4 * b;
        const c = CHORD[name];
        // rolling harp
        [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, s) => r.pluck(t + s * 0.5 * b + (s % 2) * 0.012, c[k] + (s >= 4 && k > 1 ? 12 : 0), s === 0 ? 0.36 : 0.2, -0.35 + k * 0.12, 0.35, 0.55));
        c.slice(1).forEach((n, k) => r.bowed(t, n, 4 * b, 0.036, { a: 0.9, r: 1.1, cut: 1250, pan: -0.4 + k * 0.4 }));
        r.bowed(t, c[0] - 12, 4 * b, 0.07, { a: 0.5, r: 0.8, cut: 420 });
        if (i % 2 === 0) r.drum(t, 0.13, 66);
        if (i % 4 === 3) r.drum(t + 3 * b, 0.08, 84);
      });
      THEME.forEach(([bar, beat, n, len]) => r.flute(((bar + 8) * 4 + beat) * b, n + 0, len * b * 0.94, 0.085));
      // a lone answer on the lute in the first half
      ([[1, 2, 72], [1, 2.5, 69], [1, 3, 67], [3, 1, 69], [3, 1.5, 72], [3, 2, 77], [5, 2, 76], [5, 2.5, 72], [5, 3, 67], [7, 1, 73], [7, 2, 76], [7, 3, 81]] as const)
        .forEach(([bar, beat, n]) => r.pluck((bar * 4 + beat) * b, n, 0.26, 0.4, 0.6, 0.6));
    },
  },
  battle: {
    bpm: 132, peak: 0.62,
    bars: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A', 'Dm', 'C', 'Bb', 'F', 'Dm', 'C', 'Gm', 'A'],
    write(r, b, bars) {
      bars.forEach((name, i) => {
        const t = i * 4 * b;
        const c = CHORD[name];
        // driving low strings, 3+3+2
        for (let s = 0; s < 8; s++) {
          const acc = s === 0 || s === 3 || s === 6;
          const n = c[0] - 12 + (s === 7 ? 12 : s === 5 ? 7 : 0);
          r.bowed(t + s * 0.5 * b, n, 0.3 * b, acc ? 0.2 : 0.11, { a: 0.012, r: 0.09, cut: acc ? 1500 : 900, pan: -0.15, send: 0.25 });
          r.bowed(t + s * 0.5 * b, c[acc ? 2 : 1], 0.26 * b, acc ? 0.085 : 0.045, { a: 0.012, r: 0.08, cut: 2100, pan: 0.3, send: 0.3 });
        }
        r.drum(t, 0.6, 64);
        r.drum(t + 1.5 * b, 0.42, 72);
        r.drum(t + 3 * b, 0.48, 72);
        r.drum(t + 3.5 * b, i % 2 ? 0.4 : 0.2, 92, 0.3);
        for (let s = 1; s < 8; s += 2) r.hiss(t + s * 0.5 * b, 0.05, 0.05, { type: 'highpass', f: 5200, pan: 0.35, send: 0.1 });
        if (i % 4 === 3) for (let s = 0; s < 6; s++) r.drum(t + (2.5 + s * 0.25) * b, 0.2 + s * 0.05, 96 - s * 5, -0.3 + s * 0.12);
        if (i < 8) [0, 1.5].forEach((o) => c.slice(0, 3).forEach((n, k) => r.brass(t + o * b, n, (o ? 1.8 : 0.5) * b, 0.075, -0.3 + k * 0.3)));
        else c.slice(1).forEach((n, k) => r.bowed(t, n + 12, 4 * b, 0.026, { a: 0.2, r: 0.3, cut: 2600, pan: -0.4 + k * 0.4 }));
      });
      THEME.forEach(([bar, beat, n, len]) => {
        const t = ((bar + 8) * 4 + beat) * b;
        r.brass(t, n - 12, len * b * 0.92, 0.15, 0.1);
        r.brass(t, n - 24, len * b * 0.92, 0.09, -0.1);
      });
    },
  },
  boss: {
    bpm: 144, peak: 0.66,
    bars: ['Dm', 'Dm', 'Eb', 'Dm', 'Bb', 'Bb', 'Eb', 'A', 'Dm', 'Eb', 'Dm', 'C', 'Bb', 'Gm', 'Eb', 'A'],
    write(r, b, bars) {
      bars.forEach((name, i) => {
        const t = i * 4 * b;
        const c = CHORD[name];
        for (let s = 0; s < 16; s++) {
          const acc = s % 4 === 0 || s === 6 || s === 14;
          const n = c[0] - 12 + (s % 8 === 3 ? 1 : s % 8 === 7 ? 12 : 0);
          r.bowed(t + s * 0.25 * b, n, 0.13 * b, acc ? 0.2 : 0.1, { a: 0.008, r: 0.05, cut: acc ? 1700 : 950, pan: s % 2 ? 0.25 : -0.25, send: 0.2 });
        }
        r.drum(t, 0.85, 50);
        r.drum(t + 0.75 * b, 0.45, 66, -0.2);
        r.drum(t + 1.5 * b, 0.55, 66, 0.2);
        r.drum(t + 2 * b, 0.75, 54);
        r.drum(t + 3 * b, 0.5, 74, -0.2);
        r.drum(t + 3.5 * b, 0.5, 74, 0.2);
        r.modal(t + 2 * b, 510, [[1, 0.5, 0.35], [1.48, 0.8, 0.3], [2.56, 0.7, 0.2], [4.16, 0.5, 0.12]], 0.1, 0.35, 0.5);
        c.slice(0, 3).forEach((n, k) => r.choir(t, n + (i >= 8 ? 12 : 0), 3.7 * b, 0.05, -0.5 + k * 0.5));
        r.brass(t, c[0] - 12, 1.4 * b, 0.2, -0.15);
        r.brass(t + 1.5 * b, c[0] - 12, 0.4 * b, 0.17, -0.15);
        r.brass(t + 2 * b, c[1] - 12, 1.7 * b, 0.17, 0.15);
      });
      ([[8, 0, 62, 3], [8, 3, 65, 1], [9, 0, 63, 4], [10, 0, 62, 2], [10, 2, 69, 2], [11, 0, 67, 4], [12, 0, 65, 3], [12, 3, 70, 1], [13, 0, 67, 4], [14, 0, 66 - 3, 2], [14, 2, 67, 2], [15, 0, 69, 3.6]] as Note[])
        .forEach(([bar, beat, n, len]) => r.brass((bar * 4 + beat) * b, n, len * b * 0.95, 0.15, 0));
    },
  },
};

/** Seconds of the loop repeated before and after it in the shipped files. */
export const LOOP_PAD = 0.25;

/** Exact length of a track's loop in seconds. */
export const loopSeconds = (id: Track) => Math.round(((PIECES[id].bars.length * 4 * 60) / PIECES[id].bpm) * RATE) / RATE;

/** Render a track as a seamless loop: the ringing tail is folded back onto the start. */
export async function renderTrack(id: Track): Promise<AudioBuffer> {
  const p = PIECES[id];
  const beat = 60 / p.bpm;
  const len = Math.round(p.bars.length * 4 * beat * RATE);
  const tail = Math.round(3.2 * RATE);
  reseed(4242);
  const ctx = new OfflineAudioContext(2, len + tail, RATE);
  p.write(new Rig(ctx, 2.6, 0.5), beat, p.bars);
  const raw = await ctx.startRendering();
  const loop = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: RATE });
  for (let ch = 0; ch < 2; ch++) {
    const s = raw.getChannelData(ch);
    const d = loop.getChannelData(ch);
    d.set(s.subarray(0, len));
    for (let i = 0; i < tail; i++) d[i] += s[len + i];
  }
  return level(loop, p.peak, 1.5);
}
