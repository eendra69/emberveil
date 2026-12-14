import { HERO_IDS } from '../src/game/content';

/** Seeded pick of `n` heroes out of the full roster, so every hero meets every other over many games. */
export function pickHeroes(seed: number, n = 4): string[] {
  const ids = [...HERO_IDS];
  let r = (seed * 2654435761) >>> 0 || 1;
  for (let i = ids.length - 1; i > 0; i--) {
    r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
    const j = r % (i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n);
}
