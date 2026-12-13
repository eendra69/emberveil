import { ABILITIES, ITEMS, MONSTERS, EVENTS, DISCOVERIES, QUESTS } from '../src/game/content';
import manifest from '../src/render/art-manifest.json';
const have = new Set(manifest as string[]);
const mons = Object.values(MONSTERS);
const own = mons.filter((m) => m.art === `mon_${m.id}` && have.has(m.art));
const borrowed = mons.filter((m) => m.art !== `mon_${m.id}` && have.has(m.art!));
const none = mons.filter((m) => !have.has(m.art!));
console.log(JSON.stringify({
  monsters: mons.length, monstersOwnArt: own.length,
  monstersBorrowed: borrowed.map((m) => `${m.name} <- ${m.art}`), monstersNoArt: none.map((m) => m.name),
  abilities: Object.keys(ABILITIES).length, items: Object.keys(ITEMS).length,
  events: Object.keys(EVENTS).length, discoveries: Object.keys(DISCOVERIES).length, quests: Object.keys(QUESTS).length,
}, null, 1));
