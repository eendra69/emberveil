import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';

const N = Number(process.argv[2] ?? 200);
const wins: Record<string, number> = {};
const plays: Record<string, number> = {};
let rounds = 0, timeouts = 0, defeats = 0, levels = [0, 0, 0, 0], fights = 0, fightWins = 0, duels = 0;
for (let s = 1; s <= N; s++) {
  const heroes = pickHeroes(s);
  for (const h of heroes) plays[h] = (plays[h] ?? 0) + 1;
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  g.presenter = { fx: async (e) => {
    if (e.t === 'defeated') defeats++;
    if (e.t === 'combatEnd') { if (e.c.pvp) duels++; else { fights++; if (e.c.result === 'won') fightWins++; } }
  } };
  await g.setup();
  await g.run(600);
  if (!g.winners) timeouts++;
  else wins[heroes[g.winners[0]]] = (wins[heroes[g.winners[0]]] ?? 0) + 1;
  rounds += g.round;
  for (const p of g.players) levels[p.level]++;
}
console.log({ N, wins, timeouts, avgRounds: (rounds / N).toFixed(1), defeatsPerGame: (defeats / N).toFixed(1),
  fightWinRate: (fightWins / fights).toFixed(2), fightsPerGame: (fights / N).toFixed(1), duelsPerGame: (duels / N).toFixed(2), finalLevels: levels });
// Win rate per game played (each game seats 4 of the 8 heroes; fair share = 25%).
console.table(Object.fromEntries(Object.keys(plays).sort().map((h) => [h, { plays: plays[h], wins: wins[h] ?? 0, rate: `${(((wins[h] ?? 0) / plays[h]) * 100).toFixed(0)}%` }])));
