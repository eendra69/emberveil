import { EFFECTS, renderEffect, type SfxId } from './effects';
import { LOOP_PAD, loopSeconds, type Track } from './score';

export type { SfxId, Track };

/**
 * Plays the game's original sound effects and score. Effects are rendered once
 * in the browser from the instruments in this folder; the score uses the same
 * instruments but is rendered ahead of time (tools/render-music.ts).
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private duck!: GainNode;
  private readonly fx = new Map<SfxId, AudioBuffer[]>();
  private readonly files = new Map<Track, Promise<ArrayBuffer>>();
  private readonly tracks = new Map<Track, Promise<AudioBuffer>>();
  private playing: { id: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: Track | null = null;
  private readonly offsets = new Map<Track, number>();
  private startedAt = 0;
  private readonly lastPlay = new Map<SfxId, number>();
  volume = 0.8;
  musicVolume = 0.45;
  muted = false;

  /** Render everything in the background; rendering needs no user gesture. */
  async prepare() {
    this.file('explore').catch(() => {});
    const first: SfxId[] = ['click', 'card', 'dice', 'diceLand', 'step', 'turn'];
    for (const id of [...first, ...(Object.keys(EFFECTS) as SfxId[]).filter((k) => !first.includes(k))]) {
      try {
        this.fx.set(id, await renderEffect(id));
      } catch (err) {
        console.warn(`sound ${id} could not be rendered`, err);
      }
    }
    for (const t of ['battle', 'boss'] as Track[]) this.file(t).catch(() => {});
  }

  private file(id: Track) {
    let p = this.files.get(id);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/${id}.aac`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      });
      this.files.set(id, p);
      p.catch(() => this.files.delete(id));
    }
    return p;
  }

  private track(id: Track) {
    let p = this.tracks.get(id);
    if (!p) {
      const ctx = this.ctx!;
      p = this.file(id).then((data) => ctx.decodeAudioData(data.slice(0)));
      this.tracks.set(id, p);
      p.catch((err) => {
        console.warn(`music ${id} could not be loaded`, err);
        this.tracks.delete(id);
      });
    }
    return p;
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -8;
    limit.ratio.value = 6;
    limit.attack.value = 0.003;
    limit.release.value = 0.18;
    this.master.connect(limit).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.volume;
    this.sfxBus.connect(this.master);
    this.duck = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.duck).connect(this.master);
    if (this.wanted) this.music(this.wanted);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  setVolumes(sfx: number, music: number) {
    this.volume = sfx;
    this.musicVolume = music;
    if (!this.ctx) return;
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.1);
  }

  play(id: SfxId, opts: { pan?: number; gain?: number } = {}) {
    const bufs = this.fx.get(id);
    if (!this.ctx || this.muted || !bufs?.length) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlay.get(id) ?? -1) < 0.045) return;
    this.lastPlay.set(id, now);
    const s = this.ctx.createBufferSource();
    s.buffer = bufs[Math.floor(Math.random() * bufs.length)];
    s.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    const p = this.ctx.createStereoPanner();
    p.pan.value = opts.pan ?? 0;
    s.connect(g).connect(p).connect(this.sfxBus);
    s.start();
  }

  /** Dip the music for a moment so a big blow lands. */
  duckMusic(depth = 0.35, hold = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this.duck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.015);
    g.setTargetAtTime(1, t + hold, 0.3);
  }

  /** Crossfade to a track, or to silence. The map theme resumes where it left off. */
  music(id: Track | null) {
    this.wanted = id;
    if (!this.ctx || this.playing?.id === id) return;
    if (!id) return this.fadeOut(0.8);
    this.track(id).then((buf) => {
      if (this.wanted !== id || this.playing?.id === id || !this.ctx) return;
      const ctx = this.ctx;
      this.fadeOut(id === 'explore' ? 1.1 : 0.3);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = LOOP_PAD / 2;
      src.loopEnd = src.loopStart + loopSeconds(id);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + (id === 'explore' ? 1.6 : 0.12));
      src.connect(gain).connect(this.musicBus);
      const off = id === 'explore' ? this.offsets.get(id) ?? LOOP_PAD : LOOP_PAD;
      src.start(0, off);
      this.startedAt = ctx.currentTime - off;
      this.playing = { id, src, gain };
    }).catch(() => {});
  }

  private fadeOut(sec: number) {
    const p = this.playing;
    if (!p || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.offsets.set(p.id, LOOP_PAD + ((t - this.startedAt - LOOP_PAD) % loopSeconds(p.id)));
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setTargetAtTime(0, t, sec / 3);
    p.src.stop(t + sec * 1.6);
    this.playing = null;
  }

  /** For the test hooks: what is loaded and playing. */
  status() {
    return { state: this.ctx?.state ?? 'locked', effects: this.fx.size, total: Object.keys(EFFECTS).length, music: this.playing?.id ?? null, tracks: [...this.tracks.keys()] };
  }
}
