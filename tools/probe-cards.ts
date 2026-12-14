// Counts how often each expansion card is played by the AI (sanity check for new mechanics).
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { pickHeroes } from './pick';
const N = Number(process.argv[2] ?? 200);
const played: Record<string, number> = {};
let vowTurns = 0, shiftedTurns = 0, aldricTurns = 0, orielTurns = 0, avoided = 0;
for (let s = 1; s <= N; s++) {
  const heroes = pickHeroes(s);
  const g = new Engine(s, heroes, null);
  g.controllers = heroes.map(() => new AiController());
  let lastTurn = -1;
  g.presenter = { fx: async (e) => {
    if (e.t === 'cardPlayed') played[e.card] = (played[e.card] ?? 0) + 1;
    if (g.turn !== lastTurn) {
      lastTurn = g.turn;
      const p = g.active;
      if (p.hero === 'aldric') { aldricTurns++; if (p.vow) vowTurns++; }
      if (p.hero === 'oriel') { orielTurns++; if (p.shifted) shiftedTurns++; }
    }
  } };
  const log = g.log.bind(g);
  g.log = async (m: string, k?: never) => { if (m.includes('avoids every foe')) avoided++; return log(m, k); };
  await g.setup();
  await g.run(600);
}
console.log({ vowShare: (vowTurns / aldricTurns).toFixed(2), ursineShare: (shiftedTurns / orielTurns).toFixed(2), avoided });
console.log(Object.entries(played).filter(([k]) => /^[hy]_/.test(k)).sort());
