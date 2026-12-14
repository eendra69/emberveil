// Per-hero averages (final level, valor, defeats, fight win rate) to find outliers.
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';
const N = Number(process.argv[2] ?? 300);
const st: Record<string, { n: number; lvl: number; valor: number; down: number; fights: number; won: number; dmgTaken: number }> = {};
for (let s = 1; s <= N; s++) {
  const heroes = pickHeroes(s);
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  for (const h of heroes) st[h] ??= { n: 0, lvl: 0, valor: 0, down: 0, fights: 0, won: 0, dmgTaken: 0 };
  g.presenter = { fx: async (e) => {
    if (e.t === 'defeated') st[g.players[e.p].hero].down++;
    if (e.t === 'damage') st[g.players[e.p].hero].dmgTaken += e.amount;
    if (e.t === 'combatEnd' && !e.c.pvp && e.c.a.hero) { const x = st[e.c.a.hero.hero]; x.fights++; if (e.c.result === 'won') x.won++; }
  } };
  await g.setup();
  await g.run(600);
  for (const p of g.players) { const x = st[p.hero]; x.n++; x.lvl += p.level; x.valor += p.valor; }
}
console.table(Object.fromEntries(Object.entries(st).map(([h, x]) => [h, { lvl: (x.lvl / x.n).toFixed(2), valor: (x.valor / x.n).toFixed(1), downs: (x.down / x.n).toFixed(2), fights: (x.fights / x.n).toFixed(1), winRate: (x.won / x.fights).toFixed(2), dmgTaken: (x.dmgTaken / x.n).toFixed(1) }])));
