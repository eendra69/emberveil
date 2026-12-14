// Tally starting cities per seat to confirm the deal is random and spread out.
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';
const N = Number(process.argv[2] ?? 400);
const tally: Record<string, number>[] = [{}, {}, {}, {}];
let clash = 0;
for (let s = 1; s <= N; s++) {
  const heroes = pickHeroes(s);
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  g.presenter = { fx: async () => {} };
  await g.setup();
  g.players.forEach((p, i) => (tally[i][p.space] = (tally[i][p.space] ?? 0) + 1));
  if (new Set(g.players.slice(0, 3).map((p) => p.space)).size < 3) clash++;
}
console.table(tally.map((t, i) => ({ seat: i, ...t })));
console.log({ firstThreeSharedACity: clash });
