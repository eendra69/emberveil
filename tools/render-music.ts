/**
 * Renders the score in src/audio/score.ts to public/audio/*.aac with the installed Edge.
 * Run after changing the music:  npm run dev   then   npx tsx tools/render-music.ts
 * Each file carries PAD seconds of the loop before and after it, so the player can loop
 * inside the file and no encoder delay is ever heard.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'msedge' });
mkdirSync('public/audio', { recursive: true });
const only = process.argv.slice(2);
// one page per track, rendered side by side
await Promise.all(['explore', 'battle', 'boss'].filter((t) => !only.length || only.includes(t)).map(async (id) => {
  const page = await browser.newPage();
  await page.addInitScript('globalThis.__name = (f) => f'); // helper that tsx leaves in serialized functions
  // a bare same-origin page: the game itself must not compete for the processor
  await page.goto('http://localhost:5188/art/table.jpg');
  const b64 = await page.evaluate(async (track) => {
    const url = '/src/audio/score.ts';
    const { renderTrack, LOOP_PAD } = await import(/* @vite-ignore */ url);
    const loop: AudioBuffer = await renderTrack(track);
    // pad with the loop's own ends, then resample to a rate the encoder accepts
    const pad = Math.round(LOOP_PAD * loop.sampleRate);
    const padded = new AudioBuffer({ length: loop.length + pad * 2, numberOfChannels: 2, sampleRate: loop.sampleRate });
    for (let c = 0; c < 2; c++) {
      const s = loop.getChannelData(c);
      const d = padded.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = s[(i - pad + loop.length) % loop.length];
    }
    const rate = 44100;
    const off = new OfflineAudioContext(2, Math.ceil(padded.duration * rate), rate);
    const src = off.createBufferSource();
    src.buffer = padded;
    src.connect(off.destination);
    src.start();
    const out = await off.startRendering();
    const n = out.length;
    const ch = [out.getChannelData(0), out.getChannelData(1)];
    const parts: Uint8Array[] = [];
    const freqIdx = [96000, 88200, 64000, 48000, 44100, 32000].indexOf(rate);
    const enc = new AudioEncoder({
      error: (e) => { throw e; },
      output: (c) => {
        const raw = new Uint8Array(c.byteLength + 7);
        c.copyTo(raw.subarray(7));
        const len = raw.length;
        raw.set([0xff, 0xf1, (1 << 6) | (freqIdx << 2), (2 << 6) | (len >> 11), (len >> 3) & 0xff, ((len & 7) << 5) | 0x1f, 0xfc]);
        parts.push(raw);
      },
    });
    enc.configure({ codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: 2, bitrate: 128000, aac: { format: 'aac' } } as AudioEncoderConfig);
    for (let i = 0; i < n; i += 1024) {
      const f = Math.min(1024, n - i);
      const data = new Float32Array(f * 2);
      data.set(ch[0].subarray(i, i + f), 0);
      data.set(ch[1].subarray(i, i + f), f);
      const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: f, numberOfChannels: 2, timestamp: Math.round((i / rate) * 1e6), data });
      enc.encode(a);
      a.close();
    }
    await enc.flush();
    const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    let s = '';
    for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192));
    return btoa(s);
  }, id);
  const buf = Buffer.from(b64, 'base64');
  writeFileSync(`public/audio/${id}.aac`, buf);
  console.log(id, Math.round(buf.length / 1024), 'KB');
}));
await browser.close();
