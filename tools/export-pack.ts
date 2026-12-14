// Dumps the expansion-pack content (names, texts, stats) as JSON for the art spec sheet.
import { ABILITIES, DISCOVERIES, HEROES, ITEMS, MONSTERS, QUESTS } from '../src/game/content';
const NEW = ['oriel', 'aldric', 'grimma', 'saelith'];
const prefix: Record<string, string> = { oriel: 'o_', aldric: 'a_', grimma: 'g_', saelith: 'd_' };
const owner = (id: string) => NEW.find((h) => id.startsWith(prefix[h]))!;
const monItems = new Set(Object.values(MONSTERS).filter((m) => m.pack).map((m) => m.item));
const newItems = ['smokeiron_cuirass', 'artificer_lens', 'runebrand_sword', 'emberbelly_staff', 'rimescale_plate', 'firemaw_handcannon',
  'duskwrought_plate', 'idolstone_axe', 'quickblood_vial', 'sawtooth_cleaver', 'hallowed_longstaff'];
console.log(JSON.stringify({
  heroes: NEW.map((h) => ({ id: h, name: HEROES[h].name, title: HEROES[h].title, faction: HEROES[h].faction, color: HEROES[h].color, form: HEROES[h].form?.name ?? null })),
  abilities: Object.values(ABILITIES).filter((a) => /^[oagd]_/.test(a.id)).map((a) => ({ id: a.id, hero: owner(a.id), name: a.name, timing: a.timing, text: a.text })),
  monsters: Object.values(MONSTERS).filter((m) => m.pack).map((m) => ({ id: m.id, pack: m.pack, name: m.name, level: m.level, type: m.type, aggro: !!m.aggro, item: m.item })),
  items: newItems.map((i) => ({ id: i, name: ITEMS[i].name, level: ITEMS[i].level, kind: ITEMS[i].kind, tag: ITEMS[i].tag ?? null, inMonsterLoot: monItems.has(i) })),
  quests: Object.values(QUESTS).filter((q) => q.pack).map((q) => ({ id: q.id, pack: q.pack, name: q.name, tier: q.tier, text: q.text })),
  discoveries: Object.values(DISCOVERIES).filter((d) => d.pack).map((d) => ({ id: d.id, pack: d.pack, name: d.name, text: d.text })),
}, null, 1));
