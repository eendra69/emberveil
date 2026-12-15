// Card-text audit: scripted fights that check what a card's text promises against what the engine does.
import { Engine } from '../src/game/engine';
import { AiController } from '../src/game/ai';
import { MONSTERS } from '../src/game/content';
import type { PlayerState, Combat } from '../src/game/types';

class Scripted extends AiController {
  constructor(private cards: string[] = []) { super(); }
  async combatWindow(g: Engine, p: PlayerState, _c: Combat, stage: 'pre' | 'post') {
    if (stage !== 'pre') return;
    for (const card of this.cards) {
      if (!p.hand.includes(card)) p.hand.push(card);
      await g.playCard(p, card);
    }
  }
}

function make(heroes: string[], scripts: string[][], faces: number[]) {
  const g = new Engine(1, heroes, null);
  g.controllers = heroes.map((_, i) => new Scripted(scripts[i] ?? []));
  g.presenter = { fx: async () => {} };
  let k = 0;
  g.d6 = () => faces[k++ % faces.length];
  g.turn = 0;
  g.phase = 'challenge';
  g.energy = 9;
  for (const p of g.players) { p.space = 'fenwick'; p.hand = []; p.weapon = null; p.armor = null; p.bag = []; }
  return g;
}

const results: { card: string; text: string; expected: string; actual: string; ok: boolean }[] = [];
const check = (card: string, text: string, expected: string, actual: string) =>
  results.push({ card, text, expected, actual, ok: expected === actual });

// 1. First strike (Snare Trap / Grasping Vines) for a melee hero against a ranged foe; both rolls hit.
{
  const g = make(['kaelen'], [['n_trap']], [6, 6]);
  const p = g.players[0];
  await g.fight(p, MONSTERS.marsh_wisp, 'deck');
  check('Snare Trap / Grasping Vines', 'Strike first: you resolve before the enemy.',
    'melee hero kills the ranged foe before it shoots: 0 damage', `${p.damage} damage taken`.replace(/^0 damage taken$/, 'melee hero kills the ranged foe before it shoots: 0 damage'));
}
// 2. Stillwater Grace vs Riposte in a duel: does "ignore all combat damage" cover retaliation?
{
  const g = make(['kaelen', 'saelith'], [['h_grace'], ['d_riposte']], [6, 1]);
  const [a, d] = g.players;
  await g.duel(a, d);
  check('Stillwater Grace (vs Riposte)', 'Ignore all combat damage this fight.', '0 damage', `${a.damage} damage`);
}
// 3. Prismatic Barrier vs Riposte: first 2 damage ignored, retaliation included?
{
  const g = make(['kaelen', 'saelith'], [['s_barrier'], ['d_riposte']], [6, 1]);
  const [a, d] = g.players;
  await g.duel(a, d);
  check('Prismatic Barrier (vs Riposte)', 'Ignore the first 2 damage.', '0 damage', `${a.damage} damage`);
}
// 4. Riposte when the blow that hits you also defeats you.
{
  const g = make(['kaelen', 'saelith'], [[], ['d_riposte']], [6, 1]);
  const [a, d] = g.players;
  d.damage = g.maxHp(d) - 1;
  await g.duel(a, d);
  check('Riposte / Retribution / Magma Mantle', 'Whoever hits you takes 2 damage back.', '2 damage back', `${a.damage} damage back`);
}
// 4b. Grasping Vines in Ursine form vs a ranged foe (same rule as Snare Trap).
{
  const g = make(['oriel'], [['o_vines']], [6, 6]);
  const p = g.players[0];
  p.shifted = true;
  await g.fight(p, MONSTERS.marsh_wisp, 'deck');
  check('Grasping Vines (Ursine, vs ranged)', 'Strike first', '0 damage', `${p.damage} damage`);
}
// 5. Two copies of the same card in one turn.
{
  const g = make(['kaelen'], [[]], [6, 6]);
  const p = g.players[0];
  p.hand = ['k_charge', 'k_charge'];
  g.phase = 'movement';
  const first = await g.playCard(p, 'k_charge');
  const second = await g.playCard(p, 'k_charge');
  check('Any card with 2+ copies (e.g. Charge)', 'Rules: each card name once per turn.', 'second copy refused', second && first ? 'second copy playable' : 'second copy refused');
}
// 6. "Defeat 2 Grey encounters" — does a Green kill count?
{
  const g = make(['kaelen'], [[]], [6, 6]);
  const p = g.players[0];
  p.quests = [{ id: 'sq_vermin', progress: 0 }];
  g.onEncounterDefeated(p, MONSTERS.greymaw);
  check('Quest: Vermin Cull / Reedfin Raid', 'Defeat 2 Grey encounters.', 'Green kill does not count', p.quests[0].progress ? 'Green kill counts' : 'Green kill does not count');
}
// 7. Bag passive carried by a lower-level hero.
{
  const g = make(['kaelen'], [[]], [6, 6]);
  const p = g.players[0];
  const c0 = { a: g.heroCombatant(p, 'a'), d: g.monsterCombatant(MONSTERS.bog_rat), pvp: false, space: 'fenwick', source: 'deck', defenderEnergy: 0, ambush: false, log: [], stage: 'pre' } as unknown as Combat;
  const before = g.eff(c0.a, c0).dmg;
  p.bag = ['gold_idol'];
  const after = g.eff(c0.a, c0).dmg;
  check('Golden Idol (Yellow) carried at Grey', '+1 damage in combat (from its level).', '+0 damage', `${after - before >= 0 ? '+' : ''}${after - before} damage`);
}
// 8. Vow after defeat.
{
  const g = make(['aldric'], [[]], [6, 6]);
  const p = g.players[0];
  p.vow = 'a_vwrath';
  await g.defeatHero(p);
  check('Vow of Wrath / Zeal / Radiance', 'VOW: ... until another Vow replaces it or you are defeated.', 'vow lost on defeat', p.vow ? 'vow kept' : 'vow lost on defeat');
}
// 9. Ambush discovery in a duel.
{
  const g = make(['kaelen', 'saelith'], [[], []], [1, 6]);
  const [a, d] = g.players;
  g.ambushThisTurn = true;
  let typeSeen = '';
  const realEff = g.eff.bind(g);
  g.eff = (c, combat) => { const s = realEff(c, combat); if (c === combat.d) typeSeen = s.type; return s; };
  await g.duel(a, d);
  check('Discovery: Ambush (in a duel)', 'If you fight an encounter this turn (not a duel)...', 'foe melee', typeSeen === 'ranged' ? 'foe ranged' : `foe ${typeSeen}`);
}

// Controls: the same cards in the situations the engine does handle.
{
  const g = make(['kaelen'], [['n_trap']], [6, 6]);
  const p = g.players[0];
  await g.fight(p, MONSTERS.thicket_kobold, 'deck');
  check('control: Snare Trap, melee vs melee', 'Strike first', '0 damage', `${p.damage} damage`);
}
{
  const g = make(['kaelen', 'saelith'], [['s_barrier'], []], [1, 6]);
  const [a, d] = g.players;
  await g.duel(a, d);
  check('control: Prismatic Barrier vs a normal hit', 'Ignore the first 2 damage.', '0 damage', `${a.damage} damage`);
}

for (const r of results) console.log(`${r.ok ? 'OK  ' : 'DIFF'} | ${r.card} | expected: ${r.expected} | actual: ${r.actual}`);

if (results.some((r) => !r.ok)) process.exitCode = 1;
