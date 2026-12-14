// Pacing report: how long games last and how winners cross the line.
// Usage: npx tsx tools/sim-pace.ts 300
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';

const N = Number(process.argv[2] ?? 300);
const roundsList: number[] = [];
const wins: Record<string, number> = {};
const plays: Record<string, number> = {};
let timeouts = 0, wyrmWins = 0, bigJumps = 0, runnerUpGap = 0;
for (let s = 1; s <= N; s++) {
  const heroes = pickHeroes(s);
  for (const h of heroes) plays[h] = (plays[h] ?? 0) + 1;
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  // Valor held by each player when their turn began, to measure the final-turn jump.
  const atTurnStart = heroes.map(() => 0);
  let lastTurn = -1;
  g.presenter = { fx: async () => {
    if (g.turn !== lastTurn) { lastTurn = g.turn; g.players.forEach((p, i) => (atTurnStart[i] = p.valor)); }
  } };
  await g.setup();
  await g.run(600);
  if (!g.winners) { timeouts++; continue; }
  const w = g.players[g.winners[0]];
  wins[w.hero] = (wins[w.hero] ?? 0) + 1;
  roundsList.push(g.round);
  if (w.trophies.includes('vaelthrax')) wyrmWins++;
  if (w.valor - atTurnStart[w.idx] >= 4) bigJumps++;
  const others = g.players.filter((p) => p !== w).map((p) => p.valor);
  runnerUpGap += w.valor - Math.max(...others);
}
roundsList.sort((a, b) => a - b);
const pct = (q: number) => roundsList[Math.floor(q * (roundsList.length - 1))];
const done = roundsList.length;
console.log({
  N, timeouts, wins,
  rounds: { p10: pct(0.1), median: pct(0.5), p90: pct(0.9), mean: (roundsList.reduce((a, b) => a + b, 0) / done).toFixed(1) },
  winnerHasWyrmTrophy: (wyrmWins / done).toFixed(2),
  winsByJumpOf4Plus: (bigJumps / done).toFixed(2),
  avgLeadOverRunnerUp: (runnerUpGap / done).toFixed(1),
});
