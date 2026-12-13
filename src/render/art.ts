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
