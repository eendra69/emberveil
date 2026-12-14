import fs from 'node:fs';
import { ABILITIES, HEROES, ITEMS, MONSTERS, EVENTS, QUESTS, DISCOVERIES } from '../src/game/content';
const have = new Set<string>(JSON.parse(fs.readFileSync('src/render/art-manifest.json', 'utf8')));
const groups: Record<string, string[]> = {
  hero: Object.keys(HEROES).flatMap((h) => [`hero_${h}`, `hero_${h}_l1`, `hero_${h}_l2`, `hero_${h}_l3`]),
  abil: Object.keys(ABILITIES).map((x) => `abil_${x}`),
  item: Object.keys(ITEMS).map((x) => `item_${x}`),
  mon: Object.values(MONSTERS).map((m) => m.art),
  evt: Object.keys(EVENTS).map((x) => `evt_${x}`),
  quest: Object.keys(QUESTS).map((x) => `quest_${x}`),
  disc: Object.keys(DISCOVERIES).map((x) => `disc_${x}`),
};
for (const [g, names] of Object.entries(groups)) {
  const miss = names.filter((n) => !have.has(n));
  console.log(`${g}: ${names.length - miss.length}/${names.length}` + (miss.length ? '  MISSING: ' + miss.join(', ') : ''));
}
