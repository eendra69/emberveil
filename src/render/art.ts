import manifest from './art-manifest.json';

const AVAILABLE = new Set<string>(manifest as string[]);
const JPG = new Set(['board', 'keyart', 'table', 'parchment']);

export function hasArt(name: string): boolean {
  return AVAILABLE.has(name);
}

export function artUrl(name: string): string {
  return `${import.meta.env.BASE_URL}art/${name}.${JPG.has(name) ? 'jpg' : 'webp'}`;
}

/** Portrait for a hero at a level: the highest level-up portrait that exists at or below that level. */
export function heroArtName(hero: string, level = 0): string {
  for (let l = level; l >= 1; l--) if (AVAILABLE.has(`hero_${hero}_l${l}`)) return `hero_${hero}_l${l}`;
  return `hero_${hero}`;
}

// ---------------------------------------------------------------- preloading
// On a real host each illustration takes up to a few seconds to arrive, longer than a reveal stays on screen.
// Fetch every illustration in the background once the board is up, and let short-lived UI wait briefly for its own.
const loaded = new Map<string, Promise<void>>();
const keep: HTMLImageElement[] = [];

/** Resolves once the image at `url` is decoded (or failed); repeated calls share one request. */
export function loadImage(url: string): Promise<void> {
  const abs = new URL(url, location.href).href;
  let p = loaded.get(abs);
  if (!p) {
    const img = new Image();
    keep.push(img); // hold a reference so the decoded image stays in memory
    p = new Promise<void>((resolve) => {
      img.onload = img.onerror = () => resolve();
    });
    img.decoding = 'async';
    img.src = abs;
    loaded.set(abs, p);
  }
  return p;
}

/** Wait for the first url() in a CSS background value, but never longer than `maxMs`. */
export function waitForCssArt(css: string | undefined, maxMs = 1500): Promise<void> {
  const m = css?.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/);
  if (!m || m[1].startsWith('data:')) return Promise.resolve();
  return Promise.race([loadImage(m[1]), new Promise<void>((r) => setTimeout(r, maxMs))]);
}

/** Fetch every illustration in the manifest, a few at a time, without blocking the caller. */
export function preloadAllArt(concurrency = 6): void {
  const queue = [...AVAILABLE].map(artUrl);
  const next = (): Promise<void> | void => {
    const u = queue.shift();
    if (u) return loadImage(u).then(next);
  };
  for (let i = 0; i < concurrency; i++) void next();
}
