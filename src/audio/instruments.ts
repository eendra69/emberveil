/** Instruments and render helpers shared by the score and the sound effects. Everything is original and rendered offline. */
export const RATE = 32000;

let seed = 7;
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const between = (a: number, b: number) => a + rand() * (b - a);
export const reseed = (n: number) => { seed = n; };
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

let noiseData: Float32Array | null = null;
function noiseBuffer(ctx: BaseAudioContext) {
  if (!noiseData) {
    noiseData = new Float32Array(RATE * 2);
    for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;
  }
  const b = ctx.createBuffer(1, noiseData.length, RATE);
  b.getChannelData(0).set(noiseData);
  return b;
}

/** One offline rendering: a dry bus and a hall reverb send. */
export class Rig {
  readonly dry: GainNode;
  readonly wet: GainNode;
  private readonly noise: AudioBuffer;
  private readonly strings = new Map<string, AudioBuffer>();

  constructor(readonly ctx: OfflineAudioContext, hall = 2.2, wetLevel = 0.5) {
    this.dry = ctx.createGain();
    this.dry.connect(ctx.destination);
    this.wet = ctx.createGain();
    this.noise = noiseBuffer(ctx);
    const len = Math.floor(RATE * hall);
    const ir = ctx.createBuffer(2, len, RATE);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        // the tail darkens as it decays, like a stone hall
        const damp = 0.75 - 0.6 * k;
        lp += ((Math.random() * 2 - 1) - lp) * damp;
        d[i] = lp * Math.pow(1 - k, 2.6) * (i < 400 ? i / 400 : 1);
      }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const g = ctx.createGain();
    g.gain.value = wetLevel;
    this.wet.connect(verb).connect(g).connect(ctx.destination);
  }

  /** Route a voice to the mix with a pan position and reverb amount. */
  out(node: AudioNode, pan = 0, send = 0.3) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(this.dry);
    if (send > 0) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      p.connect(s).connect(this.wet);
    }
  }

  env(t: number, a: number, peak: number, d: number, hold = 0) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    if (hold) g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    return g;
  }

  osc(type: OscillatorType, f: number, t: number, dur: number, to?: number, glide = dur) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  filter(type: BiquadFilterType, f: number, q = 0.8) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  /** Filtered noise burst, optionally sweeping. */
  hiss(t: number, dur: number, gain: number, o: { type?: BiquadFilterType; f: number; to?: number; q?: number; a?: number; pan?: number; send?: number }) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.filter(o.type ?? 'bandpass', o.f, o.q ?? 0.9);
    f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const e = this.env(t, o.a ?? 0.004, gain, Math.max(0.01, dur - (o.a ?? 0.004)));
    s.connect(f).connect(e);
    this.out(e, o.pan ?? 0, o.send ?? 0.2);
    s.start(t, rand());
    s.stop(t + dur + 0.05);
  }

  /** Struck body: a set of decaying modes. Inharmonic ratios give metal, few short ones give wood. */
  modal(t: number, base: number, modes: [ratio: number, gain: number, decay: number][], gain: number, pan = 0, send = 0.3) {
    for (const [r, g, d] of modes) {
      if (base * r > RATE * 0.45) continue;
      const e = this.env(t, 0.0015, gain * g, d);
      this.osc('sine', base * r * between(0.997, 1.003), t, d + 0.02).connect(e);
      this.out(e, pan, send);
    }
  }

  drum(t: number, gain: number, f = 82, pan = 0) {
    const e = this.env(t, 0.003, gain, 0.7);
    this.osc('sine', f * 1.9, t, 0.75, f * 0.62, 0.16).connect(e);
    this.out(e, pan, 0.35);
    const e2 = this.env(t, 0.002, gain * 0.4, 0.22);
    this.osc('sine', f * 3.1, t, 0.25, f * 1.6, 0.1).connect(e2);
    this.out(e2, pan, 0.3);
    this.hiss(t, 0.09, gain * 0.55, { type: 'lowpass', f: 1500, to: 300, pan, send: 0.3 });
  }

  /** Plucked string (Karplus-Strong), used for harp and lute. */
  pluck(t: number, midi: number, gain: number, pan = 0, bright = 0.5, send = 0.4) {
    const key = `${midi}|${bright}`;
    let b = this.strings.get(key);
    if (!b) {
      const period = RATE / hz(midi);
      const n = Math.floor(period);
      const frac = period - n;
      const len = Math.floor(RATE * Math.min(2.6, 1.1 + 60 / midi));
      b = this.ctx.createBuffer(1, len, RATE);
      const d = b.getChannelData(0);
      const line = new Float32Array(n + 2);
      let lp = 0;
      for (let i = 0; i < line.length; i++) {
        lp += ((rand() * 2 - 1) - lp) * (0.25 + bright * 0.7);
        line[i] = lp;
      }
      let p = 0;
      let last = 0;
      const damp = 0.9965 - Math.max(0, midi - 60) * 0.00012;
      for (let i = 0; i < len; i++) {
        const x0 = line[p];
        const x1 = line[(p + 1) % line.length];
        const y = x0 * (1 - frac) + x1 * frac;
        const v = damp * (0.5 * (y + last) * (1 - bright * 0.3) + y * bright * 0.3);
        last = y;
        line[p] = v;
        p = (p + 1) % line.length;
        d[i] = y * Math.min(1, (len - i) / 2500);
      }
      this.strings.set(key, b);
    }
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const body = this.filter('peaking', 320, 0.9);
    body.gain.value = 4;
    s.connect(body).connect(g);
    this.out(g, pan, send);
    s.start(t);
  }

  /** Bowed section: detuned saws through a soft body filter. */
  bowed(t: number, midi: number, dur: number, gain: number, o: { a?: number; r?: number; cut?: number; pan?: number; send?: number } = {}) {
    const a = o.a ?? 0.5;
    const r = o.r ?? 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.setValueAtTime(gain, t + Math.max(a, dur - 0.02));
    g.gain.linearRampToValueAtTime(0.0001, t + Math.max(a, dur) + r);
    const f = this.filter('lowpass', o.cut ?? 1500, 0.5);
    const hp = this.filter('highpass', 90, 0.5);
    const total = Math.max(a, dur) + r;
    const lfo = this.osc('sine', between(4.6, 5.6), t, total);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(a > 0.1 ? 7 : 0, t + a + 0.3);
    lfo.connect(depth);
    for (const [det, lvl] of [[-9, 0.34], [0, 0.4], [8, 0.34], [15, 0.2]]) {
      const v = this.osc('sawtooth', hz(midi), t, total);
      v.detune.value = det + between(-2, 2);
      depth.connect(v.detune);
      const l = this.ctx.createGain();
      l.gain.value = lvl;
      v.connect(l).connect(f);
    }
    f.connect(hp).connect(g);
    this.out(g, o.pan ?? 0, o.send ?? 0.55);
  }

  /** Low brass: the tone opens up as it swells. */
  brass(t: number, midi: number, dur: number, gain: number, pan = 0, send = 0.45) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.05);
    g.gain.linearRampToValueAtTime(gain * 0.72, t + Math.max(0.1, dur * 0.6));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.16);
    const f = this.filter('lowpass', 300, 0.9);
    const top = Math.min(4200, hz(midi) * 9);
    f.frequency.setValueAtTime(hz(midi) * 1.5, t);
    f.frequency.linearRampToValueAtTime(top, t + 0.09);
    f.frequency.linearRampToValueAtTime(top * 0.45, t + dur);
    for (const det of [-6, 5]) {
      const o = this.osc('sawtooth', hz(midi) * 0.985, t, dur + 0.2, hz(midi), 0.05);
      o.detune.value = det;
      const l = this.ctx.createGain();
      l.gain.value = 0.5;
      o.connect(l).connect(f);
    }
    f.connect(g);
    this.out(g, pan, send);
  }

  /** Breathy wooden flute. */
  flute(t: number, midi: number, dur: number, gain: number, pan = 0.15) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.09);
    g.gain.linearRampToValueAtTime(gain * 0.8, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.18);
    const lfo = this.osc('sine', 5.1, t, dur + 0.2);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(14, t + Math.min(0.7, dur));
    lfo.connect(depth);
    for (const [h, l] of [[1, 1], [2, 0.22], [3, 0.09]]) {
      const o = this.osc('sine', hz(midi) * h, t, dur + 0.2);
      depth.connect(o.detune);
      const v = this.ctx.createGain();
      v.gain.value = l;
      o.connect(v).connect(g);
    }
    this.out(g, pan, 0.7);
    this.hiss(t, dur, gain * 0.16, { f: hz(midi) * 2, q: 4, a: 0.05, pan, send: 0.6 });
  }

  /** Wordless low choir: a pulse through two vowel formants. */
  choir(t: number, midi: number, dur: number, gain: number, pan = 0) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.35);
    g.gain.setValueAtTime(gain, t + Math.max(0.36, dur - 0.1));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    for (const [f, q, l] of [[560, 5, 1], [920, 6, 0.6], [2450, 7, 0.16]]) {
      const b = this.filter('bandpass', f, q);
      const lv = this.ctx.createGain();
      lv.gain.value = l * 2.2;
      for (const det of [-13, -4, 6, 14]) {
        const o = this.osc('sawtooth', hz(midi), t, dur + 0.7);
        o.detune.value = det + between(-3, 3);
        const v = this.ctx.createGain();
        v.gain.value = 0.25;
        o.connect(v).connect(b);
      }
      b.connect(lv).connect(g);
    }
    this.out(g, pan, 0.8);
  }
}

/** Scale a rendered buffer to a peak, with gentle saturation so transients stay full. */
export function level(b: AudioBuffer, peak: number, drive = 1) {
  let max = 0;
  for (let ch = 0; ch < b.numberOfChannels; ch++) for (const v of b.getChannelData(ch)) max = Math.max(max, Math.abs(v));
  if (!max) return b;
  const norm = Math.tanh(drive);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.tanh((d[i] / max) * drive) / norm) * peak;
  }
  return b;
}
