import manifest from './art-manifest.json';
import { HEROES } from '../game/content';

const AVAILABLE = new Set<string>(manifest as string[]);
const JPG = new Set(['board', 'keyart', 'table', 'parchment']);

export function hasArt(name: string): boolean {
  return AVAILABLE.has(name);
}

export function artUrl(name: string): string {
  if (!AVAILABLE.has(name) && name.startsWith('hero_')) return placeholderPortrait(name);
  return `${import.meta.env.BASE_URL}art/${name}.${JPG.has(name) ? 'jpg' : 'webp'}`;
}

/** Portrait for a hero at a level: the highest level-up portrait that exists at or below that level. */
export function heroArtName(hero: string, level = 0, shifted = false): string {
  if (shifted) return `hero_${hero}_form`;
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

// ---------------------------------------------------------------- placeholder portraits
// Heroes whose painted portrait has not been made yet get a heraldic card in their colour, so nothing shows blank.
const placeholders = new Map<string, string>();
function placeholderPortrait(name: string): string {
  const hit = placeholders.get(name);
  if (hit) return hit;
  const m = /^hero_([a-z]+)(?:_(l\d|form))?$/.exec(name);
  const h = m ? HEROES[m[1]] : undefined;
  const color = h?.color ?? '#c9a24a';
  const form = m?.[2] === 'form' ? h?.form?.name ?? '' : '';
  const initials = (h?.name ?? '?').split(' ').map((w) => w[0]).join('').slice(0, 2);
  const esc = (t: string) => t.replace(/[&<>"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 680">
<defs><radialGradient id="g" cx="50%" cy="34%" r="75%"><stop offset="0" stop-color="${color}" stop-opacity=".9"/><stop offset=".55" stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="#0d0906"/></radialGradient>
<pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 14h28" stroke="#000" stroke-opacity=".18" stroke-width="2"/></pattern></defs>
<rect width="600" height="680" fill="#120c08"/><rect width="600" height="680" fill="url(#g)"/><rect width="600" height="680" fill="url(#p)"/>
<g transform="translate(300 250)" fill="none" stroke="#f3e2b0" stroke-opacity=".75">
<circle r="150" stroke-width="6"/><circle r="128" stroke-width="2" stroke-dasharray="6 10"/>
<path d="M0-175L20-150H-20Z M0 175L20 150H-20Z M-175 0L-150 20V-20Z M175 0L150 20V-20Z" fill="#f3e2b0" fill-opacity=".75" stroke="none"/></g>
<text x="300" y="292" text-anchor="middle" font-family="Georgia,serif" font-size="128" font-weight="700" fill="#f8ecc8">${esc(initials)}</text>
${form ? `<text x="300" y="470" text-anchor="middle" font-family="Georgia,serif" font-size="40" font-style="italic" fill="#f8ecc8">${esc(form)}</text>` : ''}
<text x="300" y="${form ? 530 : 490}" text-anchor="middle" font-family="Georgia,serif" font-size="34" letter-spacing="6" fill="#f3e2b0" fill-opacity=".85">${esc((h?.title ?? '').toUpperCase())}</text>
</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  placeholders.set(name, url);
  return url;
}
