// Win rate by starting city, and per hero, over seeds [from, from+N).
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';
const N = Number(process.argv[2] ?? 600);
const from = Number(process.argv[3] ?? 1);
const city: Record<string, { n: number; w: number }> = {};
const hero: Record<string, { n: number; w: number }> = {};
let timeouts = 0;
for (let s = from; s < from + N; s++) {
  const heroes = pickHeroes(s);
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  g.presenter = { fx: async () => {} };
  await g.setup();
  const start = g.players.map((p) => p.space);
  await g.run(600);
  if (!g.winners) { timeouts++; continue; }
  g.players.forEach((p, i) => {
    const won = g.winners!.includes(i) ? 1 : 0;
    (city[start[i]] ??= { n: 0, w: 0 }).n++; city[start[i]].w += won;
    (hero[p.hero] ??= { n: 0, w: 0 }).n++; hero[p.hero].w += won;
  });
}
const fmt = (t: Record<string, { n: number; w: number }>) => Object.fromEntries(Object.entries(t).sort().map(([k, v]) => [k, { plays: v.n, rate: `${Math.round((100 * v.w) / v.n)}%` }]));
console.table(fmt(city));
console.table(fmt(hero));
console.log({ timeouts });
