// Find stalled games and describe the final state.
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';
const N = Number(process.argv[2] ?? 600), from = Number(process.argv[3] ?? 1);
for (let s = from; s < from + N; s++) {
  const heroes = pickHeroes(s);
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  const tail: string[] = [];
  g.presenter = { fx: async () => {} };
  const log = g.log.bind(g);
  g.log = async (m: string, k?: never) => { tail.push(m); if (tail.length > 30) tail.shift(); return log(m, k); };
  await g.setup();
  await g.run(600);
  if (g.winners) continue;
  console.log('SEED', s, 'round', g.round, g.players.map((p) => `${p.hero} L${p.level} v${p.valor} @${p.space} dmg${p.damage}/${g.maxHp(p)} q${p.quests.length}`).join(' | '));
  console.log(tail.slice(-14).join('\n'));
  break;
}
