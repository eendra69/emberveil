/**
 * Fully synthesized Web Audio sound design (no external assets).
 * Event-driven SFX + a quiet generative ambient score.
 */
export type SfxId =
  | 'dice' | 'diceLand' | 'card' | 'cardPlay' | 'step' | 'hit' | 'miss' | 'heavyHit' | 'heal' | 'coin' | 'loot'
  | 'levelUp' | 'quest' | 'defeat' | 'victory' | 'reveal' | 'bad' | 'click' | 'hover' | 'whoosh' | 'event' | 'turn' | 'power';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private verb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private musicOn = false;
  private musicTimer = 0;
  volume = 0.8;
  musicVolume = 0.45;
  muted = false;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    // reverb impulse
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.verb.buffer = ir;
    const verbGain = ctx.createGain();
    verbGain.gain.value = 0.32;
    this.verb.connect(verbGain).connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  setVolumes(sfx: number, music: number) {
    this.volume = sfx;
    this.musicVolume = music;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : sfx, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.1);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, opts: { slide?: number; verb?: number; attack?: number; bus?: GainNode } = {}) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.slide), t + dur);
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(opts.bus ?? this.sfxBus);
    if (opts.verb) {
      const vg = ctx.createGain();
      vg.gain.value = opts.verb;
      g.connect(vg).connect(this.verb);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, gain: number, when = 0, filter: { type: BiquadFilterType; freq: number; q?: number; sweep?: number } = { type: 'bandpass', freq: 2000 }, verb = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter.type;
    f.frequency.setValueAtTime(filter.freq, t);
    if (filter.sweep) f.frequency.exponentialRampToValueAtTime(filter.freq * filter.sweep, t + dur);
    f.Q.value = filter.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    if (verb) {
      const vg = ctx.createGain();
      vg.gain.value = verb;
      g.connect(vg).connect(this.verb);
    }
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  play(id: SfxId) {
    if (!this.ctx || this.muted) return;
    const r = Math.random;
    switch (id) {
      case 'dice':
        for (let i = 0; i < 9; i++) {
          const w = i * 0.07 + r() * 0.04;
          this.noise(0.05, 0.25 * (1 - i / 11), w, { type: 'bandpass', freq: 1800 + r() * 2200, q: 6 });
          this.tone(600 + r() * 900, 0.04, 'triangle', 0.05, w);
        }
        break;
      case 'diceLand':
        this.noise(0.08, 0.35, 0, { type: 'lowpass', freq: 900 });
        this.tone(140, 0.12, 'sine', 0.25, 0, { slide: 0.6 });
        break;
      case 'card':
        this.noise(0.16, 0.18, 0, { type: 'bandpass', freq: 3500, q: 0.8, sweep: 0.4 });
        break;
      case 'cardPlay':
        this.noise(0.2, 0.2, 0, { type: 'highpass', freq: 1500, sweep: 2 });
        this.tone(520, 0.25, 'triangle', 0.08, 0.03, { slide: 1.5, verb: 0.3 });
        this.tone(780, 0.3, 'sine', 0.06, 0.08, { verb: 0.4 });
        break;
      case 'step':
        this.noise(0.06, 0.12, 0, { type: 'lowpass', freq: 600 });
        this.tone(180 + r() * 40, 0.07, 'sine', 0.12, 0, { slide: 0.7 });
        break;
      case 'hit':
        this.noise(0.18, 0.45, 0, { type: 'bandpass', freq: 1200, q: 1.2, sweep: 0.3 }, 0.2);
        this.tone(160, 0.25, 'sawtooth', 0.18, 0, { slide: 0.4 });
        this.tone(90, 0.35, 'sine', 0.35, 0, { slide: 0.5 });
        break;
      case 'heavyHit':
        this.noise(0.35, 0.6, 0, { type: 'lowpass', freq: 2400, sweep: 0.2 }, 0.4);
        this.tone(70, 0.6, 'sine', 0.5, 0, { slide: 0.5 });
        this.tone(220, 0.3, 'square', 0.1, 0, { slide: 0.3 });
        break;
      case 'miss':
        this.noise(0.28, 0.14, 0, { type: 'bandpass', freq: 900, q: 2, sweep: 3 });
        break;
      case 'heal':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.6, 'sine', 0.07, i * 0.07, { verb: 0.6, attack: 0.02 }));
        break;
      case 'coin':
        this.tone(1568, 0.25, 'square', 0.05, 0, { verb: 0.3 });
        this.tone(2093, 0.4, 'square', 0.05, 0.07, { verb: 0.3 });
        break;
      case 'loot':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.08, i * 0.06, { verb: 0.5 }));
        break;
      case 'levelUp':
        [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.9 - i * 0.08, 'sawtooth', 0.05, i * 0.1, { verb: 0.6, attack: 0.02 }));
        [262, 392].forEach((f) => this.tone(f, 1.6, 'triangle', 0.12, 0.45, { verb: 0.7, attack: 0.05 }));
        this.noise(1.2, 0.1, 0.4, { type: 'highpass', freq: 4000 }, 0.6);
        break;
      case 'quest':
        [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.09, i * 0.09, { verb: 0.7 }));
        this.tone(330, 1.4, 'sine', 0.12, 0.3, { verb: 0.6, attack: 0.04 });
        break;
      case 'defeat':
        [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.8, 'sawtooth', 0.06, i * 0.22, { verb: 0.7, attack: 0.03 }));
        this.tone(65, 2, 'sine', 0.35, 0, { slide: 0.7 });
        break;
      case 'victory':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.7, 'sawtooth', 0.06, i * 0.14, { verb: 0.6 }));
        [131, 196, 262].forEach((f) => this.tone(f, 3, 'triangle', 0.1, 0.9, { verb: 0.8, attack: 0.1 }));
        break;
      case 'reveal':
        this.noise(0.4, 0.12, 0, { type: 'bandpass', freq: 600, sweep: 6, q: 3 }, 0.5);
        this.tone(440, 0.5, 'sine', 0.08, 0.15, { slide: 2, verb: 0.6 });
        break;
      case 'bad':
        this.tone(220, 0.5, 'sawtooth', 0.08, 0, { slide: 0.6, verb: 0.4 });
        this.tone(233, 0.5, 'sawtooth', 0.06, 0, { slide: 0.6 });
        break;
      case 'click':
        this.tone(900, 0.05, 'triangle', 0.08);
        this.noise(0.03, 0.08, 0, { type: 'highpass', freq: 3000 });
        break;
      case 'hover':
        this.tone(1400, 0.03, 'sine', 0.025);
        break;
      case 'whoosh':
        this.noise(0.45, 0.2, 0, { type: 'bandpass', freq: 400, q: 1.5, sweep: 8 }, 0.3);
        break;
      case 'event':
        this.tone(196, 1.2, 'triangle', 0.12, 0, { verb: 0.8, attack: 0.05 });
        this.tone(294, 1.2, 'triangle', 0.08, 0.15, { verb: 0.8, attack: 0.05 });
        this.noise(0.8, 0.08, 0, { type: 'lowpass', freq: 500 }, 0.6);
        break;
      case 'turn':
        this.tone(587, 0.3, 'sine', 0.07, 0, { verb: 0.5 });
        this.tone(880, 0.4, 'sine', 0.06, 0.1, { verb: 0.5 });
        break;
      case 'power':
        this.tone(330, 0.5, 'square', 0.05, 0, { slide: 2.5, verb: 0.5 });
        this.noise(0.3, 0.1, 0, { type: 'highpass', freq: 2500, sweep: 0.5 }, 0.5);
        break;
    }
  }

  /** Soft generative ambient: drone + slow modal chord pads + sparse plucks. */
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    const ctx = this.ctx;
    const droneG = ctx.createGain();
    droneG.gain.value = 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    droneG.connect(lp).connect(this.musicBus);
    for (const f of [55, 82.4, 110.2]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 10;
      o.connect(droneG);
      o.start();
    }
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoG.gain.value = 220;
    lfo.connect(lfoG).connect(lp.frequency);
    lfo.start();
    // D dorian progression
    const chords = [[146.8, 220, 261.6, 329.6], [130.8, 196, 261.6, 311.1], [174.6, 220, 261.6, 349.2], [146.8, 220, 293.7, 349.2]];
    const scale = [293.7, 329.6, 349.2, 392, 440, 493.9, 523.3, 587.3];
    let step = 0;
    const tick = () => {
      if (!this.musicOn || !this.ctx) return;
      const chord = chords[step % chords.length];
      chord.forEach((f, i) => this.tone(f, 7.5, 'triangle', 0.022, i * 0.12, { attack: 2.4, verb: 0.9, bus: this.musicBus }));
      for (let k = 0; k < 3; k++) {
        if (Math.random() < 0.65) {
          const n = scale[Math.floor(Math.random() * scale.length)];
          this.tone(n * (Math.random() < 0.3 ? 2 : 1), 1.8, 'sine', 0.03, 1 + k * 2 + Math.random(), { verb: 1, bus: this.musicBus });
        }
      }
      step++;
      this.musicTimer = window.setTimeout(tick, 7000);
    };
    tick();
  }

  stopMusic() {
    this.musicOn = false;
    clearTimeout(this.musicTimer);
  }
}
