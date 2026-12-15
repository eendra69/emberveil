import { ABILITIES, HEROES, ITEMS, MONSTERS, QUESTS, SPACES } from './content';
import type { ChallengeOption, Choice, Combat, Controller, Engine, MoveDecision } from './engine';
import type { Level, MonsterDef, PlayerState } from './types';

const pHit = (atk: number, def: number) => Math.max(0, Math.min(1, (7 - (def - atk)) / 6));

/** Typical monster stats for a deck level, used for risk estimates. */
const TYPICAL: Record<Level, { atk: number; def: number; dmg: number }> = {
  0: { atk: 1.6, def: 5.5, dmg: 1 },
  1: { atk: 2.8, def: 6.6, dmg: 1.2 },
  2: { atk: 4.4, def: 7.8, dmg: 1.6 },
  3: { atk: 5.6, def: 9.2, dmg: 1.7 },
};

export class AiController implements Controller {
  constructor(private readonly delay: (ms: number) => Promise<void> = async () => {}) {}

  heroPower(g: Engine, p: PlayerState) {
    const base = g.baseStats(p);
    const w = p.weapon ? ITEMS[p.weapon] : null;
    const a = p.armor ? ITEMS[p.armor] : null;
    const last = g.lastingMods(p);
    const add = (k: 'atk' | 'def' | 'dmg') => last.reduce((n, m) => n + ((m[k] as number) ?? 0), 0);
    return { atk: (w?.atk ?? base.atk) + add('atk'), def: (a?.def ?? base.def) + add('def'), dmg: base.dmg + add('dmg'), type: w?.type ?? base.type };
  }

  /** Rough chance to win and expected damage taken vs a foe. */
  assess(g: Engine, p: PlayerState, foe: { atk: number; def: number; dmg: number; type?: string }) {
    const me = this.heroPower(g, p);
    const bonus = Math.min(2, g.energy + (p.hand.length ? 0.5 : 0));
    const win = pHit(me.atk + bonus, foe.def);
    const hurt = pHit(foe.atk, me.def + 0.5) * foe.dmg;
    const hpLeft = g.maxHp(p) - p.damage;
    const deathRisk = hurt >= hpLeft ? pHit(foe.atk, me.def) : 0;
    return { win, hurt, deathRisk };
  }

  foeAt(g: Engine, p: PlayerState, space: string): { atk: number; def: number; dmg: number } | null {
    const s = SPACES[space];
    if (s.city) return null;
    const u = g.undefeated.find((x) => x && x.space === space);
    if (u) return MONSTERS[u.monster];
    if (s.board && g.boardHasReward(p, MONSTERS[s.board])) return MONSTERS[s.board];
    return TYPICAL[s.level];
  }

  scoreSpace(g: Engine, p: PlayerState, space: string): number {
    const s = SPACES[space];
    let score = 0;
    const hpLeft = g.maxHp(p) - p.damage;
    // quest pulls
    for (const qi of p.quests) {
      const r = QUESTS[qi.id].req;
      if ((r.type === 'travel' || r.type === 'collect') && r.space === space) score += 9 * QUESTS[qi.id].valor + 6;
      if ((r.type === 'travel' || r.type === 'collect') && r.space !== space && g.canEnter(p, r.space)) {
        const d = g.distance(space, r.space);
        score += Math.max(0, 4 - d) * 0.9;
      }
      if (r.type === 'slay' && s.board === r.monster) score += 7;
      if (r.type === 'defeat' && !s.city && (r.exact ? s.level === r.level : s.level >= r.level)) score += 2.5;
    }
    // resources
    if (!(g.discoveries[space]?.length)) {
      if ((s.res === 'healSmall' || s.res === 'healLarge') && p.damage > 0) score += 2 + p.damage;
      if (s.res === 'quest' && p.quests.length < 2) score += 5;
      if (s.res === 'scroll' || s.res === 'book') score += 1.2;
      if (s.res === 'market' && g.allItems(p).length) score += 0.6;
    } else score += 1.2;
    // fight value / risk
    const foe = this.foeAt(g, p, space);
    if (foe) {
      const a = this.assess(g, p, foe);
      const levelGain = s.board && MONSTERS[s.board].board?.gainLevel !== undefined && p.level < MONSTERS[s.board].board!.gainLevel! ? 8 : 0;
      const reward = (s.level >= p.level ? 4 : 1.5) + levelGain + (s.board ? 3 : 0);
      score += a.win * reward - a.hurt * 2.2 - a.deathRisk * 9;
      if (hpLeft <= 2) score -= 6;
    } else if (s.city) {
      score += hpLeft <= 2 ? 7 : 0.5;
    }
    // pull toward own-level zone
    if (!s.city && s.level === p.level) score += 1.5;
    if (!s.city && s.level < p.level) score -= 1.5;
    return score;
  }

  async movement(g: Engine, p: PlayerState): Promise<MoveDecision> {
    await this.delay(350);
    // free energy, form and vows first
    for (const card of [...p.hand]) {
      const ab = ABILITIES[card];
      if (ab.timing !== 'move' || !g.canPlay(p, card, 'move')) continue;
      const m = g.cardMods(p, card);
      const useful = (m.energy && ab.cost === 0) || (m.shift && !p.shifted) || (ab.vow && this.vowValue(g, p, card) > this.vowValue(g, p, p.vow)) ||
        (m.attach && !p.attached.some((a) => a.card === card)) || m.fortify || (m.bloom && p.damage === 0) ||
        (m.hex && this.hexTargets(g, p, m.hex.range) > 0) || (m.gainItem && p.bag.length < 3) ||
        (m.purge && g.undefeated.some((u) => u && u.aggro && g.distance(p.space, u.space) <= g.rolledMove)) ||
        (m.recall && p.discard.some((c) => c !== card && ABILITIES[c].cost >= 1) && p.hand.length < 4);
      if (useful) {
        await g.playCard(p, card);
        await this.delay(250);
      }
    }
    // heal / draw cards
    for (const card of [...p.hand]) {
      const ab = ABILITIES[card];
      if (ab.timing !== 'move' || !g.canPlay(p, card, 'move') || ab.vow || m0(g, p, card).evade || m0(g, p, card).shift) continue;
      const m = g.cardMods(p, card);
      if ((m.heal && p.damage >= 2) || (m.healAll && p.damage >= 3) || (m.bloom && p.damage >= 2) || (m.draw && p.hand.length < 4 && g.energy > 1)) {
        await g.playCard(p, card);
        await this.delay(250);
      }
    }
    // health potions when low
    if (g.maxHp(p) - p.damage <= 2) {
      for (const it of p.bag) {
        if (ITEMS[it].potions.includes('health')) {
          await g.usePotion(p, it, 'health');
          break;
        }
      }
    }
    if (p.keeps.includes('eye') && Object.values(g.discoveries).some((d) => d.length) && g.rng() < 0.3) await g.useKeep(p, 'eye');
    const reach = g.reachable(p, g.moveLeft);
    let best = p.space;
    let bestScore = this.scoreSpace(g, p, p.space) - 1;
    for (const [space] of reach) {
      const sc = this.scoreSpace(g, p, space) + g.rng() * 0.6;
      if (sc > bestScore) {
        bestScore = sc;
        best = space;
      }
    }
    // consider a move card if a much better space is just out of reach
    if (best === p.space || bestScore < 4) {
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if (m.move && g.canPlay(p, card, 'move')) {
          await g.playCard(p, card);
          return this.movement(g, p);
        }
      }
    }
    if (p.keeps.includes('rune') && g.maxHp(p) - p.damage <= 1 && !SPACES[p.space].city) {
      return { kind: 'rune', city: 'highmere' };
    }
    // slip past a fight we would probably lose
    const foe = this.foeAt(g, p, best);
    if (foe) {
      const a = this.assess(g, p, foe);
      if (a.deathRisk > 0.25 || (a.win < 0.35 && a.hurt >= 1)) {
        const veil = p.hand.find((c) => m0(g, p, c).evade && g.canPlay(p, c, 'move'));
        if (veil) await g.playCard(p, veil);
      }
    }
    if (best === p.space) return { kind: 'stay' };
    return { kind: 'move', path: reach.get(best)! };
  }

  /** Rivals a hex of this range would reach (rivals in cities are safe). */
  hexTargets(g: Engine, p: PlayerState, range: number) {
    return g.players.filter((o) => o !== p && !SPACES[o.space].city && g.distance(p.space, o.space) <= range).length;
  }

  /** How much a Vow is worth to this hero right now (null = no vow). */
  vowValue(g: Engine, p: PlayerState, card: string | null): number {
    if (!card) return 0;
    const m = g.cardMods(p, card);
    let v = (m.atk ?? 0) * 1.2 + (m.dmg ?? 0) * 1.5;
    if (m.onFace) v += (m.onFace.mods.dmg ?? 0) * 1.5 * (m.onFace.faces.length / 6) + 0.1;
    if (m.healOnWin) v += m.healOnWin * (p.damage > 0 ? 0.9 : 0.5);
    return v;
  }

  async choose<T>(g: Engine, p: PlayerState, prompt: string, options: Choice<T>[]): Promise<T> {
    await this.delay(200);
    // heuristics by prompt
    if (prompt.startsWith('You may hold only 2')) {
      // drop the quest that is hardest to finish
      let worst = options[0];
      let worstScore = Infinity;
      for (const o of options) {
        const q = QUESTS[o.value as unknown as string];
        let sc = q.valor * 3;
        if (q.req.type === 'travel' || q.req.type === 'collect') sc -= g.canEnter(p, q.req.space) ? g.distance(p.space, q.req.space) * 0.5 : 6;
        if (q.req.type === 'slay') sc -= MONSTERS[q.req.monster].level > p.level ? 5 : 1;
        if (q.req.type === 'defeat') sc -= q.req.level > p.level ? 4 : 0;
        if (q.req.type === 'duel') sc -= 3;
        if (sc < worstScore) {
          worstScore = sc;
          worst = o;
        }
      }
      return worst.value;
    }
    if (prompt.startsWith('Battle stance') && g.combat) {
      const me = g.combatSide(p)!;
      const foe = me === g.combat.a ? g.combat.d : g.combat.a;
      const st = g.stanceMods(p)!;
      const ef = g.eff(foe, g.combat);
      const ec = g.eff(me, g.combat);
      const hpLeft = g.maxHp(p) - p.damage;
      const riskFrenzy = pHit(ef.atk, ec.def + (st.def ?? 0)) * (ef.dmg >= hpLeft ? 1 : 0);
      const frenzy = riskFrenzy < 0.3 || pHit(ec.atk, ef.def) < 0.5;
      return options.find((o) => (o.value as unknown as boolean) === frenzy)!.value;
    }
    if (prompt.startsWith('Faith: discard')) {
      const spare = options.filter((o) => o.value && ITEMS[o.value as unknown as string].level <= p.level && !g.canEquip(p, o.value as unknown as string));
      const pick = spare.sort((a, b) => ITEMS[a.value as unknown as string].level - ITEMS[b.value as unknown as string].level)[0];
      return (pick ?? options[0]).value;
    }
    if (prompt.startsWith('Second Wind')) {
      let best = options[0];
      for (const o of options) if (ABILITIES[o.value as unknown as string].cost > ABILITIES[best.value as unknown as string].cost) best = o;
      return best.value;
    }
    if (prompt.startsWith('Lanternlight: heal')) return options[0].value;
    if (prompt.startsWith('Bazaar')) {
      const weak = options.find((o) => o.value && ITEMS[o.value as unknown as string].level < p.level);
      return (weak ?? options[0]).value;
    }
    if (prompt.includes('discard one ability card')) {
      let best = options[0];
      for (const o of options) if (ABILITIES[p.hand[o.value as unknown as number]].cost > ABILITIES[p.hand[best.value as unknown as number]].cost) best = o;
      return best.value;
    }
    if (prompt.startsWith('Take one item') || prompt.startsWith('Wandering Peddler') || prompt.startsWith('Peddler')) {
      let best = options[0];
      let bestLvl = -1;
      for (const o of options) {
        const id = (Array.isArray(o.value) ? o.value[1] : o.value) as string;
        if (ITEMS[id].level > bestLvl) {
          bestLvl = ITEMS[id].level;
          best = o;
        }
      }
      return best.value;
    }
    return options[0].value;
  }

  async chooseSpace(g: Engine, p: PlayerState, prompt: string, spaces: string[]): Promise<string> {
    await this.delay(200);
    if (prompt.startsWith('Misleading Map')) {
      // push the victim somewhere dangerous / away from quests
      const victim = g.active;
      let best = spaces[0];
      let worst = Infinity;
      for (const s of spaces) {
        const sc = this.scoreSpace(g, victim, s);
        if (sc < worst) {
          worst = sc;
          best = s;
        }
      }
      return best;
    }
    if (prompt.startsWith('Place a hidden discovery')) {
      // near rivals' quest targets
      const rivals = g.players.filter((o) => o !== p);
      for (const o of rivals)
        for (const qi of o.quests) {
          const r = QUESTS[qi.id].req;
          if ((r.type === 'travel' || r.type === 'collect') && spaces.includes(r.space)) return r.space;
        }
      return spaces[Math.floor(g.rng() * spaces.length)];
    }
    if (prompt.startsWith('Sidestep')) {
      let best = spaces[0];
      for (const s of spaces) if (this.scoreSpace(g, p, s) > this.scoreSpace(g, p, best)) best = s;
      return best;
    }
    if (prompt.startsWith('Gryphon Roost')) {
      let best = spaces[0];
      let bestScore = -Infinity;
      for (const s of spaces) {
        let sc = s === p.space ? 0 : 0;
        for (const qi of p.quests) {
          const r = QUESTS[qi.id].req;
          if ((r.type === 'travel' || r.type === 'collect') && g.canEnter(p, r.space)) sc -= g.distance(s, r.space);
        }
        if (!SPACES[s].city && SPACES[s].level === p.level) sc += 1;
        if (sc > bestScore) {
          bestScore = sc;
          best = s;
        }
      }
      return best;
    }
    return spaces[0];
  }

  async challenge(g: Engine, p: PlayerState, options: Choice<ChallengeOption>[]): Promise<ChallengeOption> {
    await this.delay(300);
    // duel if strongly favoured or duel quest
    for (const o of options) {
      if (o.value.kind !== 'pvp') continue;
      const rival = g.players[o.value.target];
      const rp = this.heroPower(g, rival);
      const a = this.assess(g, p, { atk: rp.atk, def: rp.def, dmg: rp.dmg });
      const hasDuel = p.quests.some((q) => QUESTS[q.id].req.type === 'duel');
      const rivalHpLeft = g.maxHp(rival) - rival.damage;
      if ((hasDuel && a.win > 0.45) || (a.win > 0.7 && rivalHpLeft <= 2 && rival.bag.length)) return o.value;
    }
    const nonPvp = options.filter((o) => o.value.kind !== 'pvp');
    // prefer the board encounter if it gives reward and we have decent odds; else draw
    const board = nonPvp.find((o) => o.value.kind === 'board');
    const draw = nonPvp.find((o) => o.value.kind === 'draw');
    if (board && draw) {
      const m = MONSTERS[(board.value as { monster: string }).monster];
      const a = this.assess(g, p, m);
      return a.win >= 0.5 && a.deathRisk < 0.4 ? board.value : draw.value;
    }
    return nonPvp[0]?.value ?? options[0].value;
  }

  async combatWindow(g: Engine, p: PlayerState, c: Combat, stage: 'pre' | 'post'): Promise<void> {
    const me = g.combatSide(p)!;
    const foe = me === c.a ? c.d : c.a;
    const play = async (card: string) => {
      await g.playCard(p, card);
      await this.delay(300);
    };
    if (stage === 'pre') {
      // weapon replacement if better than current attack
      const cur = g.eff(me, c);
      for (const card of p.hand) {
        const m = g.cardMods(p, card);
        if (m.replace && m.replace.atk > cur.atk && g.canPlay(p, card, 'combat')) {
          await play(card);
          break;
        }
      }
      // defensive cards when the foe is dangerous
      const ef = g.eff(foe, c);
      const ec = g.eff(me, c);
      const danger = pHit(ef.atk, ec.def) * ef.dmg >= (p ? g.maxHp(p) - p.damage : 9) - 1;
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if (!g.canPlay(p, card, 'combat')) continue;
        if (danger && !m.breakOff && (m.shield || m.def || m.enemyAtk || m.firstStrike || m.retaliate)) await play(card);
      }
      // still facing a likely death with poor odds: break off
      const ef2 = g.eff(foe, c);
      const ec2 = g.eff(me, c);
      const lethal = ef2.dmg - ec2.shield >= g.maxHp(p) - p.damage && pHit(ef2.atk, ec2.def) > 0.35;
      if (lethal && pHit(ec2.atk, ef2.def) < 0.6) {
        const brk = p.hand.find((card) => g.cardMods(p, card).breakOff && g.canPlay(p, card, 'combat'));
        if (brk) await play(brk);
      }
      return;
    }
    // post-roll: try to turn a miss into a hit
    const need = () => g.eff(foe, c).def - (me.face + g.eff(me, c).atk);
    if (need() > 0) {
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if (!g.canPlay(p, card, 'combat')) continue;
        const gain = (m.meleeOnly && g.eff(me, c).type === 'ranged' ? 0 : (m.atk ?? 0)) - (m.enemyDef ?? 0);
        if (gain > 0 && gain >= need()) {
          await play(card);
          break;
        }
      }
      if (need() > 2 && p.keeps.includes('boots')) await g.useKeep(p, 'boots');
    }
    // extra damage if we already hit and the foe is a hero
    if (need() <= 0 && foe.hero) {
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if (m.dmg && g.canPlay(p, card, 'combat')) {
          await play(card);
          break;
        }
      }
    }
    // free banked energy when the hit is already secured
    if (need() <= 0)
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if ((m.energyOnWin || m.drawOnHit) && g.canPlay(p, card, 'combat')) await play(card);
      }
    // spend leftover energy on defense if the foe is likely to hit
    const ef = g.eff(foe, c);
    if (foe.face + ef.atk >= g.eff(me, c).def) {
      for (const card of [...p.hand]) {
        const m = g.cardMods(p, card);
        if ((m.shield || m.def || m.retaliate || m.enemyAtk) && g.canPlay(p, card, 'combat')) {
          await play(card);
          break;
        }
      }
    }
  }

  async maintenance(g: Engine, p: PlayerState): Promise<void> {
    if (p.keeps.includes('gold') && SPACES[p.space].city) await g.useKeep(p, 'gold');
    // equip best usable
    for (const it of [...p.bag]) {
      const d = ITEMS[it];
      if (!g.canEquip(p, it)) continue;
      if (d.kind === 'weapon') {
        const cur = p.weapon ? ITEMS[p.weapon].atk! : HEROES[p.hero].stats[p.level].atk;
        if (d.atk! > cur || (d.atk === cur && d.type === 'ranged')) g.equip(p, it);
      } else if (d.kind === 'armor') {
        const cur = p.armor ? ITEMS[p.armor].def! : HEROES[p.hero].stats[p.level].def;
        if (d.def! > cur) g.equip(p, it);
      }
    }
    await this.delay(150);
  }
}

const m0 = (g: Engine, p: PlayerState, card: string) => g.cardMods(p, card);

export function monsterThreat(m: MonsterDef) {
  return m.atk + m.def + m.dmg * 2;
}
