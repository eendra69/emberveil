// Dump Hadrik & Ysolde (heroes + their ability cards) as JSON for the art-requirements workbook.
import { HEROES, ABILITIES } from '../src/game/content';
const ids = ['hadrik', 'ysolde'];
const heroes = ids.map((id) => ({ id, name: HEROES[id].name, title: HEROES[id].title }));
const abilities = ids.flatMap((h) => [...new Set(HEROES[h].deck)].map((a) => ({ id: a, hero: h, name: ABILITIES[a].name, timing: ABILITIES[a].timing, text: ABILITIES[a].text })));
console.log(JSON.stringify({ heroes, abilities }, null, 1));
