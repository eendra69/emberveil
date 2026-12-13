import { writeFileSync } from 'node:fs';
import { ABILITIES, ITEMS, MONSTERS, EVENTS, DISCOVERIES, QUESTS, HEROES } from '../src/game/content';
const deckOwner: Record<string, string> = {};
for (const [hid, h] of Object.entries(HEROES)) for (const c of (h as any).deck) deckOwner[c] = (h as any).name;
const out = {
  monsters: Object.values(MONSTERS).filter((m) => m.art !== `mon_${m.id}`).map((m) => ({ id: m.id, name: m.name, level: m.level, detail: `${m.type}, atk ${m.atk}, def ${m.def}, dmg ${m.dmg}`, now: `Meminjam ${m.art}` })),
  abilities: Object.values(ABILITIES).map((a: any) => ({ id: a.id, name: a.name, group: deckOwner[a.id] ?? '', detail: `${a.timing === 'move' ? 'Movement' : 'Combat'}, cost ${a.cost}: ${a.text}`, now: 'Teks saja' })),
  items: Object.values(ITEMS).map((i: any) => ({ id: i.id, name: i.name, level: i.level, group: i.kind, detail: i.kind === 'weapon' ? `${i.type} attack ${i.atk}` : i.kind === 'armor' ? `defense ${i.def}` : (i.power?.text ?? 'potion'), now: 'Ikon kode' })),
  events: Object.values(EVENTS).map((e: any) => ({ id: e.id, name: e.name, group: e.kind, detail: e.text, now: 'Ikon api generik' })),
  discoveries: Object.values(DISCOVERIES).map((d: any) => ({ id: d.id, name: d.name, group: d.keep ? 'Keep' : 'Instan', detail: d.text, now: 'Ikon kode' })),
  quests: Object.values(QUESTS).map((q: any) => ({ id: q.id, name: q.name, group: `${q.valor} valor`, detail: q.text, now: 'Teks saja' })),
};
writeFileSync('artifacts/cards-export.json', JSON.stringify(out, null, 1));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
