import {
  ABILITIES,
  CHALLENGE_DECKS,
  CITIES,
  DISCOVERIES,
  DISCOVERY_POOL,
  ELITE_QUESTS,
  EVENTS,
  HAND_LIMIT,
  HEROES,
  ITEMS,
  MONSTERS,
  MOVE_DIE,
  QUESTS,
  RENOWN_PER_LEVEL,
  SPACES,
  SPACE_IDS,
  START_QUESTS,
  UNDEFEATED_SLOTS,
  WIN_VALOR,
} from './content';
import type {
  AtkType,
  ChallengeCard,
  ItemDef,
  Level,
  Mods,
  MonsterDef,
  Phase,
  PlayerState,
  Potion,
  QuestInst,
  Stats,
  Undefeated,
} from './types';
import { LEVEL_NAMES } from './types';
import { createSeededRandom } from '../utils/random';

// ------------------------------------------------------------------ Types shared with UI / AI
export interface Combatant {
  side: 'a' | 'd';
  name: string;
  art: string;
  hero?: PlayerState;
  monster?: MonsterDef;
  mods: Mods[];
  face: number;
  powerText: string | null;
  powerFired: boolean;
  hits: number; // damage dealt to this combatant in this combat
  /** Damage this combatant dealt in this combat. */
  dealt: number;
  defeated: boolean;
}

export interface Combat {
  a: Combatant;
  d: Combatant;
  pvp: boolean;
  space: string;
  source: 'deck' | 'undefeated' | 'board' | 'location' | 'pvp';
  undefSlot?: number;
  defenderEnergy: number;
  ambush: boolean;
  log: string[];
  stage: 'pre' | 'rolled' | 'resolved';
  result?: 'won' | 'lost' | 'draw' | 'both';
  /** Ended early by a Break Off card. */
  brokeOff?: boolean;
}

export interface EffStats extends Stats {
  shield: number;
  firstStrike: boolean;
  cancelPower: boolean;
}

export type FxEvent =
  | { t: 'turnStart'; p: number }
  | { t: 'phase'; phase: Phase }
  | { t: 'moveRoll'; p: number; face: number; move: number; energy: number }
  | { t: 'move'; p: number; path: string[] }
  | { t: 'teleport'; p: number; to: string; kind: 'flight' | 'rune' | 'respawn' | 'map' }
  | { t: 'discoveryReveal'; p: number; space: string; disc: string }
  | { t: 'discoveryPlaced'; space: string }
  | { t: 'discoveryRemoved'; space: string }
  | { t: 'resource'; p: number; space: string }
  | { t: 'heal'; p: number; amount: number }
  | { t: 'damage'; p: number; amount: number }
  | { t: 'draw'; p: number; n: number }
  | { t: 'cardPlayed'; p: number; card: string }
  | { t: 'formChanged'; p: number }
  | { t: 'potion'; p: number; item: string; potion: Potion }
  | { t: 'event'; p: number; event: string }
  | { t: 'combatStart'; c: Combat }
  | { t: 'combatRoll'; c: Combat }
  | { t: 'combatPower'; c: Combat; side: 'a' | 'd'; text: string; /** Damage thrown back at the attacker. */ retaliate?: number }
  | { t: 'combatStrike'; c: Combat; side: 'a' | 'd'; hit: boolean; dmg: number; total: number; vs: number; step: AtkType }
  | { t: 'combatEnd'; c: Combat }
  | { t: 'itemGained'; p: number; item: string }
  | { t: 'levelUp'; p: number; level: Level }
  | { t: 'questDrawn'; p: number; quest: string }
  | { t: 'questDone'; p: number; quest: string }
  | { t: 'trophy'; p: number; monster: string; valor: number }
  | { t: 'defeated'; p: number }
  | { t: 'undefeated'; u: Undefeated }
  | { t: 'undefeatedRemoved'; slot: number }
  | { t: 'globalEvent'; event: string | null }
  | { t: 'locationEvent'; space: string; event: string | null }
  | { t: 'win'; winners: number[] }
  | { t: 'log'; text: string; kind?: 'good' | 'bad' | 'info' | 'epic' };

export interface Choice<T> {
  label: string;
  value: T;
  detail?: string;
}

export type MoveDecision = { kind: 'move'; path: string[] } | { kind: 'stay' } | { kind: 'rune'; city: string };

export interface Controller {
  movement(g: Engine, p: PlayerState): Promise<MoveDecision>;
  choose<T>(g: Engine, p: PlayerState, prompt: string, options: Choice<T>[]): Promise<T>;
  chooseSpace(g: Engine, p: PlayerState, prompt: string, spaces: string[]): Promise<string>;
  combatWindow(g: Engine, p: PlayerState, c: Combat, stage: 'pre' | 'post'): Promise<void>;
  challenge(g: Engine, p: PlayerState, options: Choice<ChallengeOption>[]): Promise<ChallengeOption>;
  maintenance(g: Engine, p: PlayerState): Promise<void>;
}

export type ChallengeOption =
  | { kind: 'draw' }
  | { kind: 'undefeated'; slot: number }
  | { kind: 'board'; monster: string }
  | { kind: 'location' }
  | { kind: 'pvp'; target: number };

export interface Presenter {
  fx(e: FxEvent): Promise<void>;
}

const sleepless: Presenter = { fx: async () => {} };

// ------------------------------------------------------------------ Engine
export class Engine {
  rng: () => number;
  players: PlayerState[] = [];
  controllers: Controller[] = [];
  presenter: Presenter = sleepless;
  turn = 0;
  round = 1;
  phase: Phase = 'movement';
  energy = 0;
  moveLeft = 0;
  moveFace = 0;
  discoveries: Record<string, string[]> = {};
  discPile: string[] = [];
  globalEvent: string | null = null;
  locationEvents: Record<string, string> = {};
  undefeated: (Undefeated | null)[] = Array(UNDEFEATED_SLOTS).fill(null);
  decks: ChallengeCard[][] = [];
  questDeck: string[] = [];
  questDiscard: string[] = [];
  collectTokens: { space: string; p: number; quest: string }[] = [];
  combat: Combat | null = null;
  ambushThisTurn = false;
  evadeThisTurn = false;
  winners: number[] | null = null;
  stopped = false;
  turnsTaken = 0;

  /** Heroes in this game; expansion content of other heroes stays in the box. */
  inPlay: Set<string>;
  inGame = (pack?: string) => !pack || this.inPlay.has(pack);

  constructor(seed: number, heroes: string[], humanIdx: number | null) {
    this.rng = createSeededRandom(seed);
    this.inPlay = new Set(heroes);
    this.decks = CHALLENGE_DECKS.map((d) => this.shuffle(d.filter((c) => c.kind !== 'enc' || this.inGame(MONSTERS[c.id].pack))));
    this.discPile = this.shuffle(DISCOVERY_POOL.filter((d) => this.inGame(DISCOVERIES[d].pack)));
    this.questDeck = this.shuffle(ELITE_QUESTS.filter((q) => this.inGame(QUESTS[q].pack)));
    heroes.forEach((hero, idx) => {
      const p: PlayerState = {
        idx, hero, human: idx === humanIdx, space: 'highmere', level: 0, damage: 0,
        hand: [], deck: this.shuffle([...HEROES[hero].deck]), discard: [], weapon: null, armor: null, bag: [],
        quests: [], completed: [], valor: 0, renown: 0, keeps: [], blight: false, trophies: [], playedThisTurn: [],
        vow: null, shifted: false, bonusEnergy: 0, bonusHp: 0, attached: [], lantern: false, frenzy: false,
      };
      this.players.push(p);
    });
  }

  // ---------------------------------------------------------------- helpers
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  d6(): number {
    return 1 + Math.floor(this.rng() * 6);
  }
  get active(): PlayerState {
    return this.players[this.turn];
  }
  ctrl(p: PlayerState): Controller {
    return this.controllers[p.idx];
  }
  async fx(e: FxEvent) {
    await this.presenter.fx(e);
  }
  log(text: string, kind: 'good' | 'bad' | 'info' | 'epic' = 'info') {
    return this.fx({ t: 'log', text, kind });
  }
  heroName(p: PlayerState) {
    return HEROES[p.hero].name.split(' ')[0];
  }
  baseStats(p: PlayerState): Stats {
    return HEROES[p.hero].stats[p.level];
  }
  maxHp(p: PlayerState) {
    return this.baseStats(p).hp + p.bonusHp - (p.blight ? 1 : 0);
  }
  canEnter(p: PlayerState, space: string) {
    const s = SPACES[space];
    return s.city || s.level <= p.level;
  }
  aggroAt(space: string): Undefeated | undefined {
    return this.undefeated.find((u) => u && u.space === space && u.aggro) ?? undefined;
  }
  playersAt(space: string, except?: number) {
    return this.players.filter((o) => o.space === space && o.idx !== except);
  }

  /** BFS reachable spaces within `steps`, honouring level gates and aggro stops. Returns map space -> path. */
  reachable(p: PlayerState, steps: number): Map<string, string[]> {
    const out = new Map<string, string[]>();
    out.set(p.space, [p.space]);
    if (this.aggroAt(p.space)) return out;
    let frontier = [p.space];
    for (let s = 0; s < steps; s++) {
      const next: string[] = [];
      for (const id of frontier) {
        if (id !== p.space && this.aggroAt(id)) continue;
        for (const nb of SPACES[id].links) {
          if (out.has(nb) || !this.canEnter(p, nb)) continue;
          out.set(nb, [...out.get(id)!, nb]);
          next.push(nb);
        }
      }
      frontier = next;
    }
    return out;
  }

  distance(a: string, b: string): number {
    if (a === b) return 0;
    const seen = new Set([a]);
    let frontier = [a];
    let d = 0;
    while (frontier.length) {
      d++;
      const next: string[] = [];
      for (const id of frontier)
        for (const nb of SPACES[id].links) {
          if (nb === b) return d;
          if (!seen.has(nb)) {
            seen.add(nb);
            next.push(nb);
          }
        }
      frontier = next;
    }
    return 99;
  }

  cardCost(card: string) {
    const c = ABILITIES[card];
    return Math.max(0, c.cost - (this.globalEvent === 'ley_storm' ? 1 : 0));
  }

  cardMods(p: PlayerState, card: string): Mods {
    const c = ABILITIES[card];
    const m: Mods = { ...c.mods };
    if (c.improved && p.level >= c.improved.level) {
      for (const [k, v] of Object.entries(c.improved.mods)) {
        const key = k as keyof Mods;
        const cur = m[key];
        if (typeof v === 'number') (m as Record<string, unknown>)[key] = ((cur as number) ?? 0) + v;
        else if (key === 'replace' && typeof v === 'object') (m as Record<string, unknown>)[key] = v;
        else (m as Record<string, unknown>)[key] = v;
      }
      if (c.mods.replace && c.improved.mods.atk) {
        m.replace = { ...c.mods.replace, atk: c.mods.replace.atk + c.improved.mods.atk };
        m.atk = (m.atk ?? 0) - c.improved.mods.atk;
      }
    }
    if (c.formBonus && p.shifted) for (const [k, v] of Object.entries(c.formBonus)) {
      const key = k as keyof Mods;
      (m as Record<string, unknown>)[key] = typeof v === 'number' ? (((m[key] as number) ?? 0) + v) : v;
    }
    return m;
  }

  /** Lasting effects a hero carries into every combat: alternate form and active Vow. */
  lastingMods(p: PlayerState): Mods[] {
    const out: Mods[] = [];
    const form = HEROES[p.hero].form;
    if (form && p.shifted) out.push(form.mods);
    if (p.vow) out.push(this.cardMods(p, p.vow));
    for (const a of this.activeAttachments(p)) out.push(this.cardMods(p, a.card));
    return out;
  }

  /** Attachments whose item is still equipped in its slot; the rest fall off. */
  activeAttachments(p: PlayerState) {
    p.attached = p.attached.filter((a) => (a.slot === 'weapon' ? p.weapon : p.armor) === a.item);
    return p.attached;
  }

  /** Battle-stance mods for this hero at their level, or null when they have no stance. */
  stanceMods(p: PlayerState): Mods | null {
    const st = HEROES[p.hero].stance;
    if (!st) return null;
    return p.level >= st.improved.level ? st.improved.mods : st.mods;
  }

  energyFor(p: PlayerState): number {
    if (this.combat && this.combat.pvp && this.combat.d.hero === p) return this.combat.defenderEnergy;
    return p === this.active ? this.energy : 0;
  }
  spendEnergy(p: PlayerState, n: number) {
    if (this.combat && this.combat.pvp && this.combat.d.hero === p) this.combat.defenderEnergy -= n;
    else this.energy -= n;
  }

  canPlay(p: PlayerState, card: string, window: 'move' | 'combat'): boolean {
    if (!p.hand.includes(card)) return false;
    const c = ABILITIES[card];
    if (c.timing !== window) return false;
    if (p.playedThisTurn.includes(card)) return false;
    if (window === 'move' && (p !== this.active || this.phase !== 'movement')) return false;
    if (window === 'combat') {
      const side = this.combatSide(p);
      if (!side || this.combat!.stage === 'resolved') return false;
      if (c.mods.replace && this.combat!.stage !== 'pre') return false;
      if (c.mods.breakOff && this.combat!.stage !== 'pre') return false;
    }
    if (c.mods.attach && !(c.mods.attach === 'weapon' ? p.weapon : p.armor)) return false;
    return this.cardCost(card) <= this.energyFor(p);
  }

  combatSide(p: PlayerState): Combatant | null {
    if (!this.combat) return null;
    if (this.combat.a.hero === p) return this.combat.a;
    if (this.combat.d.hero === p) return this.combat.d;
    return null;
  }

  async playCard(p: PlayerState, card: string): Promise<boolean> {
    const window = ABILITIES[card].timing;
    if (!this.canPlay(p, card, window)) return false;
    this.spendEnergy(p, this.cardCost(card));
    p.hand.splice(p.hand.indexOf(card), 1);
    p.discard.push(card);
    p.playedThisTurn.push(card);
    const m = this.cardMods(p, card);
    await this.fx({ t: 'cardPlayed', p: p.idx, card });
    await this.log(`${this.heroName(p)} plays ${ABILITIES[card].name}.`);
    if (window === 'move') {
      if (m.move) this.moveLeft += m.move;
      if (m.heal) await this.heal(p, m.heal);
      if (m.draw) await this.draw(p, m.draw);
      if (m.energy) this.energy += m.energy;
      if (m.evade) {
        this.evadeThisTurn = true;
        await this.log(`${this.heroName(p)} slips into the shadows — no fight this turn.`);
      }
      if (m.shift) {
        p.shifted = !p.shifted;
        const form = HEROES[p.hero].form;
        await this.log(`${this.heroName(p)} ${p.shifted ? `takes ${form?.name ?? 'another form'}` : 'returns to their true form'}.`, 'good');
        await this.fx({ t: 'formChanged', p: p.idx });
      }
      if (m.healAll || m.bloom) await this.restore(p, m);
      if (m.fortify) {
        p.bonusHp += m.fortify;
        await this.log(`${this.heroName(p)} grows sturdier (+${m.fortify} max health until defeated).`, 'good');
      }
      if (m.hex) await this.hex(p, m.hex, ABILITIES[card].name);
      if (m.recall) await this.recall(p, m.recall, card);
      if (m.purge) await this.purge(p);
      if (m.gainItem) await this.gainItemOfLevel(p, p.level);
      if (m.attach) {
        const item = (m.attach === 'weapon' ? p.weapon : p.armor)!;
        p.attached = p.attached.filter((a) => a.card !== card && !(a.slot === m.attach && a.item === item && a.card === card));
        p.attached.push({ card, slot: m.attach, item });
        await this.log(`${this.heroName(p)} binds ${ABILITIES[card].name} to ${ITEMS[item].name}.`, 'good');
        await this.fx({ t: 'formChanged', p: p.idx });
      }
      if (ABILITIES[card].vow) {
        p.vow = card;
        await this.log(`${this.heroName(p)} swears the ${ABILITIES[card].name}.`, 'good');
        await this.fx({ t: 'formChanged', p: p.idx });
      }
    } else {
      this.combatSide(p)!.mods.push(m);
      if (m.heal) await this.heal(p, m.heal);
      if (m.draw) await this.draw(p, m.draw);
    }
    return true;
  }

  allItems(p: PlayerState): string[] {
    return [...(p.weapon ? [p.weapon] : []), ...(p.armor ? [p.armor] : []), ...p.bag];
  }

  canUsePotion(p: PlayerState, potion: Potion): boolean {
    if (potion === 'mana') return !!this.combatSide(p) || (p === this.active && this.phase === 'movement');
    return p === this.active && this.phase === 'movement';
  }

  async usePotion(p: PlayerState, item: string, potion: Potion): Promise<boolean> {
    if (!this.allItems(p).includes(item) || !ITEMS[item].potions.includes(potion) || !this.canUsePotion(p, potion)) return false;
    this.removeItem(p, item);
    await this.fx({ t: 'potion', p: p.idx, item, potion });
    if (potion === 'health') await this.heal(p, 1);
    if (potion === 'swift') this.moveLeft += 1;
    if (potion === 'mana') {
      if (this.combat && this.combat.pvp && this.combat.d.hero === p) this.combat.defenderEnergy += 1;
      else this.energy += 1;
    }
    await this.log(`${this.heroName(p)} drinks ${ITEMS[item].name} as a ${potion} potion.`);
    return true;
  }

  removeItem(p: PlayerState, item: string) {
    if (p.weapon === item) p.weapon = null;
    else if (p.armor === item) p.armor = null;
    else p.bag.splice(p.bag.indexOf(item), 1);
    // the card returns to the top of its challenge deck
    const mon = Object.values(MONSTERS).find((m) => m.item === item && !m.board);
    if (mon) this.decks[mon.level].unshift({ kind: 'enc', id: mon.id });
  }

  canEquip(p: PlayerState, item: string): boolean {
    const d = ITEMS[item];
    if (d.kind === 'bag' || d.level > p.level) return false;
    const h = HEROES[p.hero];
    if (!d.tag) return true;
    return d.kind === 'weapon' ? h.weaponTags.includes(d.tag) : h.armorTags.includes(d.tag);
  }

  equip(p: PlayerState, item: string): boolean {
    if (!p.bag.includes(item) || !this.canEquip(p, item)) return false;
    const d = ITEMS[item];
    p.bag.splice(p.bag.indexOf(item), 1);
    if (d.kind === 'weapon') {
      if (p.weapon) p.bag.push(p.weapon);
      p.weapon = item;
    } else {
      if (p.armor) p.bag.push(p.armor);
      p.armor = item;
    }
    return true;
  }

  unequip(p: PlayerState, slot: 'weapon' | 'armor') {
    const it = p[slot];
    if (it) {
      p.bag.push(it);
      p[slot] = null;
    }
  }

  async heal(p: PlayerState, n: number) {
    const amount = Math.min(n, p.damage);
    if (amount <= 0) return;
    p.damage -= amount;
    await this.fx({ t: 'heal', p: p.idx, amount });
  }

  async draw(p: PlayerState, n: number) {
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      if (p.hand.length >= HAND_LIMIT) break;
      if (!p.deck.length) {
        if (!p.discard.length) break;
        p.deck = this.shuffle(p.discard);
        p.discard = [];
      }
      p.hand.push(p.deck.pop()!);
      drawn++;
    }
    if (drawn) await this.fx({ t: 'draw', p: p.idx, n: drawn });
  }

  async gainItem(p: PlayerState, item: string) {
    p.bag.push(item);
    await this.fx({ t: 'itemGained', p: p.idx, item });
    await this.log(`${this.heroName(p)} gains ${ITEMS[item].name}.`, 'good');
  }

  /** Draw from the bottom of a challenge deck until an item is found. */
  async gainItemOfLevel(p: PlayerState, level: Level) {
    const deck = this.decks[level];
    const skipped: ChallengeCard[] = [];
    let found: string | null = null;
    while (deck.length) {
      const card = deck.pop()!;
      if (card.kind === 'enc' && MONSTERS[card.id].item) {
        found = MONSTERS[card.id].item!;
        break;
      }
      skipped.push(card);
    }
    deck.unshift(...skipped);
    if (found) await this.gainItem(p, found);
  }

  async gainLevel(p: PlayerState, level: Level) {
    if (level <= p.level) return;
    p.level = level;
    p.damage = 0;
    p.renown = 0;
    await this.fx({ t: 'levelUp', p: p.idx, level });
    await this.log(`${this.heroName(p)} reaches ${LEVEL_NAMES[level]} level!`, 'epic');
    await this.draw(p, 3);
  }

  async damage(p: PlayerState, n: number): Promise<boolean> {
    if (n <= 0) return false;
    p.damage += n;
    await this.fx({ t: 'damage', p: p.idx, amount: n });
    return p.damage >= this.maxHp(p);
  }

  async defeatHero(p: PlayerState) {
    await this.fx({ t: 'defeated', p: p.idx });
    await this.log(`${this.heroName(p)} is defeated!`, 'bad');
    let best = CITIES[0];
    let bestD = 99;
    const tied: string[] = [];
    for (const c of CITIES) {
      const d = this.distance(p.space, c);
      if (d < bestD) {
        bestD = d;
        best = c;
        tied.length = 0;
        tied.push(c);
      } else if (d === bestD) tied.push(c);
    }
    if (tied.length > 1) best = await this.ctrl(p).chooseSpace(this, p, 'Choose a city to recover in', tied);
    p.space = best;
    p.damage = 0;
    p.blight = false;
    p.vow = null;
    p.shifted = false;
    p.bonusHp = 0;
    p.frenzy = false;
    await this.fx({ t: 'teleport', p: p.idx, to: best, kind: 'respawn' });
  }

  async addValor(p: PlayerState, n: number) {
    p.valor += n;
    if (p.valor >= WIN_VALOR && !this.winners) {
      this.winners = [p.idx];
      await this.fx({ t: 'win', winners: [p.idx] });
      this.stopped = true;
    }
  }

  // ---------------------------------------------------------------- quests
  async takeQuest(p: PlayerState, id: string) {
    p.quests.push({ id, progress: 0 });
    const q = QUESTS[id];
    if (q.req.type === 'collect') this.collectTokens.push({ space: q.req.space, p: p.idx, quest: id });
    await this.fx({ t: 'questDrawn', p: p.idx, quest: id });
    await this.log(`${this.heroName(p)} takes the quest “${q.name}”.`);
    if (p.quests.length > 2) {
      const drop = await this.ctrl(p).choose(this, p, 'You may hold only 2 active quests. Abandon one:',
        p.quests.map((qi) => ({ label: QUESTS[qi.id].name, value: qi.id, detail: QUESTS[qi.id].text })));
      this.dropQuest(p, drop);
    }
  }

  dropQuest(p: PlayerState, id: string) {
    p.quests = p.quests.filter((q) => q.id !== id);
    this.collectTokens = this.collectTokens.filter((t) => !(t.p === p.idx && t.quest === id));
    if (QUESTS[id].tier === 'elite') this.questDiscard.push(id);
  }

  async drawEliteQuest(p: PlayerState) {
    if (!this.questDeck.length) {
      this.questDeck = this.shuffle(this.questDiscard);
      this.questDiscard = [];
    }
    // skip quests the player already holds
    const idx = this.questDeck.findIndex((q) => !p.quests.some((x) => x.id === q) && !p.completed.includes(q));
    if (idx < 0) return;
    const [id] = this.questDeck.splice(idx, 1);
    await this.takeQuest(p, id);
  }

  questDone(p: PlayerState, qi: QuestInst): boolean {
    const r = QUESTS[qi.id].req;
    switch (r.type) {
      case 'travel':
        return p.space === r.space && this.phase === 'maintenance';
      case 'collect':
        return !!qi.collected;
      case 'defeat':
        return qi.progress >= r.count;
      case 'slay':
      case 'duel':
        return qi.progress >= 1;
    }
  }

  onEncounterDefeated(p: PlayerState, m: MonsterDef) {
    for (const qi of p.quests) {
      const r = QUESTS[qi.id].req;
      if (r.type === 'defeat' && (r.exact ? m.level === r.level : m.level >= r.level)) qi.progress++;
      if (r.type === 'slay' && r.monster === m.id) qi.progress++;
    }
  }

  async checkQuests(p: PlayerState) {
    // collect tokens at current space
    for (const t of [...this.collectTokens]) {
      if (t.p === p.idx && t.space === p.space) {
        const qi = p.quests.find((q) => q.id === t.quest);
        if (qi) qi.collected = true;
        this.collectTokens.splice(this.collectTokens.indexOf(t), 1);
      }
    }
    for (const qi of [...p.quests]) {
      if (this.stopped) return;
      if (!this.questDone(p, qi)) continue;
      const q = QUESTS[qi.id];
      p.quests = p.quests.filter((x) => x !== qi);
      p.completed.push(qi.id);
      await this.fx({ t: 'questDone', p: p.idx, quest: qi.id });
      await this.log(`${this.heroName(p)} completes “${q.name}” (+${q.valor} valor).`, 'epic');
      await this.addValor(p, q.valor);
      if (this.stopped) return;
      if (q.reward?.level !== undefined) await this.gainLevel(p, q.reward.level);
      if (q.reward?.item !== undefined) await this.gainItemOfLevel(p, Math.min(q.reward.item, 3) as Level);
      if (q.reward?.draw) await this.draw(p, q.reward.draw);
      await this.drawEliteQuest(p);
    }
  }

  // ---------------------------------------------------------------- discoveries
  async placeRandomDiscovery(spaceChoice?: string) {
    if (!this.discPile.length) return;
    const disc = this.discPile.pop()!;
    let space = spaceChoice;
    if (!space) {
      const opts = SPACE_IDS.filter((s) => !SPACES[s].city);
      space = opts[Math.floor(this.rng() * opts.length)];
    }
    (this.discoveries[space] ??= []).push(disc);
    await this.fx({ t: 'discoveryPlaced', space });
  }

  discardDiscovery(disc: string) {
    // returned to the box; reshuffled when the pile runs out
    this.boxDisc.push(disc);
    if (!this.discPile.length && this.boxDisc.length) {
      this.discPile = this.shuffle(this.boxDisc);
      this.boxDisc = [];
    }
  }
  boxDisc: string[] = [];

  async useKeep(p: PlayerState, disc: string, arg?: string): Promise<boolean> {
    if (!p.keeps.includes(disc)) return false;
    const inMove = p === this.active && this.phase === 'movement';
    switch (disc) {
      case 'gold':
        if (!SPACES[p.space].city) return false;
        p.keeps.splice(p.keeps.indexOf(disc), 1);
        await this.log(`${this.heroName(p)} spends a Gold Hoard.`);
        await this.gainItemOfLevel(p, p.level);
        break;
      case 'eye': {
        if (!inMove) return false;
        const spaces = Object.keys(this.discoveries).filter((s) => this.discoveries[s].length);
        if (!spaces.length) return false;
        p.keeps.splice(p.keeps.indexOf(disc), 1);
        const s = arg ?? (await this.ctrl(p).chooseSpace(this, p, 'Seer’s Eye: remove a hidden discovery from which space?', spaces));
        const removed = this.discoveries[s].pop()!;
        this.discardDiscovery(removed);
        await this.fx({ t: 'discoveryRemoved', space: s });
        await this.log(`${this.heroName(p)} gazes through the Seer’s Eye and dispels ${DISCOVERIES[removed].name} at ${SPACES[s].name}.`);
        break;
      }
      case 'peddler': {
        if (!inMove) return false;
        const rivals = this.players.filter((o) => o !== p && o.bag.length);
        if (!rivals.length) return false;
        p.keeps.splice(p.keeps.indexOf(disc), 1);
        const opts: Choice<[number, string]>[] = rivals.flatMap((o) =>
          o.bag.map((it) => ({ label: `${ITEMS[it].name}`, value: [o.idx, it] as [number, string], detail: `from ${this.heroName(o)}` })));
        const [oi, item] = await this.ctrl(p).choose(this, p, 'Wandering Peddler: take which item?', opts);
        const o = this.players[oi];
        o.bag.splice(o.bag.indexOf(item), 1);
        const myBag = [...p.bag];
        p.bag.push(item);
        await this.log(`${this.heroName(p)} trades for ${ITEMS[item].name} from ${this.heroName(o)}.`);
        if (myBag.length) {
          const back = await this.ctrl(o).choose(this, o, `Peddler: take an item from ${this.heroName(p)}'s bag`,
            myBag.map((it) => ({ label: ITEMS[it].name, value: it })));
          p.bag.splice(p.bag.indexOf(back), 1);
          o.bag.push(back);
        }
        break;
      }
      case 'boots':
        p.keeps.splice(p.keeps.indexOf(disc), 1);
        if (this.combat && this.combatSide(p) && this.combat.stage === 'rolled') {
          const side = this.combatSide(p)!;
          side.face = this.d6();
          await this.log(`${this.heroName(p)} fires the Gearwing Boots — reroll: ${side.face}.`);
          await this.fx({ t: 'combatRoll', c: this.combat });
        } else if (inMove) {
          this.moveFace = Math.floor(this.rng() * 6);
          const [m, e] = MOVE_DIE[this.moveFace];
          const bonus = this.moveLeft - this.rolledMove;
          this.rolledMove = this.adjustedMove(m);
          this.moveLeft = this.rolledMove + bonus;
          this.energy = this.energy - this.rolledEnergy + e;
          this.rolledEnergy = e;
          await this.fx({ t: 'moveRoll', p: p.idx, face: this.moveFace, move: this.rolledMove, energy: e });
          await this.log(`${this.heroName(p)} rerolls the movement die: ${this.rolledMove} move, ${e} energy.`);
        } else {
          p.keeps.push(disc);
          return false;
        }
        break;
      case 'rune':
        return false; // handled as a movement decision
    }
    this.discardDiscovery(disc);
    return true;
  }
  rolledMove = 0;
  rolledEnergy = 0;

  adjustedMove(m: number) {
    return this.globalEvent === 'ash_fog' ? Math.max(1, m - 1) : m;
  }

  async resolveDiscovery(p: PlayerState, disc: string, fromSpace: string): Promise<void> {
    const d = DISCOVERIES[disc];
    await this.fx({ t: 'discoveryReveal', p: p.idx, space: fromSpace, disc });
    await this.log(`${this.heroName(p)} uncovers ${d.name}. ${d.keep ? '' : d.text}`, d.keep ? 'good' : 'bad');
    if (d.keep) {
      p.keeps.push(disc);
      return;
    }
    switch (disc) {
      case 'ambush':
        this.ambushThisTurn = true;
        break;
      case 'leech':
        for (let i = 0; i < 2 && p.hand.length; i++) {
          const k = Math.floor(this.rng() * p.hand.length);
          p.discard.push(p.hand.splice(k, 1)[0]);
        }
        break;
      case 'blight':
        p.blight = true;
        if (p.damage >= this.maxHp(p)) await this.defeatHero(p);
        break;
      case 'keg':
        if (await this.damage(p, 2)) await this.defeatHero(p);
        break;
      case 'veilrift': {
        const pick = await this.ctrl(p).choose(this, p, 'Veilrift: draw 2 cards or step through the rift?', [
          { label: 'Draw 2 ability cards', value: 'draw' },
          { label: 'Step through to a random space', value: 'rift' },
        ]);
        if (pick === 'draw') await this.draw(p, 2);
        else {
          const opts = SPACE_IDS.filter((s) => s !== p.space && this.canEnter(p, s));
          const to = opts[Math.floor(this.rng() * opts.length)];
          if (to) {
            p.space = to;
            await this.fx({ t: 'teleport', p: p.idx, to, kind: 'rune' });
            await this.log(`${this.heroName(p)} is pulled through the rift to ${SPACES[to].name}.`);
          }
        }
        break;
      }
      case 'map': {
        const right = this.players[(p.idx + this.players.length - 1) % this.players.length];
        const opts = [...this.reachable(p, 2).keys()];
        const to = await this.ctrl(right).chooseSpace(this, right, `Misleading Map: move ${this.heroName(p)} up to 2 spaces`, opts);
        if (to !== p.space) {
          p.space = to;
          await this.fx({ t: 'teleport', p: p.idx, to, kind: 'map' });
        }
        break;
      }
    }
    this.discardDiscovery(disc);
  }

  // ---------------------------------------------------------------- setup
  async setup() {
    // seed the realm with a few discoveries
    for (let i = 0; i < 8; i++) await this.placeRandomDiscovery();
    const starts = this.shuffle(START_QUESTS.filter((q) => this.inGame(QUESTS[q].pack)));
    for (const p of this.players) {
      await this.draw(p, 3);
      await this.takeQuest(p, starts.pop()!);
      await this.takeQuest(p, starts.pop()!);
    }
    // starting cities are dealt at random: the first three heroes each get a different city,
    // a fourth shares one of them (also at random)
    const cityOrder = this.shuffle([...CITIES]);
    for (const p of this.players) {
      p.space = p.idx < cityOrder.length ? cityOrder[p.idx] : cityOrder[Math.floor(this.rng() * cityOrder.length)];
    }
  }

  // ---------------------------------------------------------------- turn
  async run(maxTurns = 400) {
    while (!this.stopped && this.turnsTaken < maxTurns) {
      await this.takeTurn();
      if (this.stopped) break;
      this.turn = (this.turn + 1) % this.players.length;
      if (this.turn === 0) this.round++;
      this.turnsTaken++;
    }
  }

  async takeTurn() {
    const p = this.active;
    p.playedThisTurn = [];
    this.ambushThisTurn = false;
    this.evadeThisTurn = false;
    await this.fx({ t: 'turnStart', p: p.idx });

    // 1. Movement
    this.phase = 'movement';
    await this.fx({ t: 'phase', phase: 'movement' });
    this.moveFace = Math.floor(this.rng() * 6);
    const [m, e] = MOVE_DIE[this.moveFace];
    this.rolledMove = this.adjustedMove(m);
    this.rolledEnergy = e;
    this.moveLeft = this.rolledMove;
    this.energy = e + p.bonusEnergy;
    if (p.bonusEnergy) await this.log(`${this.heroName(p)} draws on stored power (+${p.bonusEnergy} energy).`, 'good');
    p.bonusEnergy = 0;
    await this.fx({ t: 'moveRoll', p: p.idx, face: this.moveFace, move: this.rolledMove, energy: this.energy });
    const decision = await this.ctrl(p).movement(this, p);
    if (this.stopped) return;
    const start = p.space;
    if (decision.kind === 'move' && decision.path.length > 1) {
      const path = this.validatePath(p, decision.path);
      p.space = path[path.length - 1];
      await this.fx({ t: 'move', p: p.idx, path });
    } else if (decision.kind === 'rune' && p.keeps.includes('rune') && SPACES[decision.city].city) {
      p.keeps.splice(p.keeps.indexOf('rune'), 1);
      this.discardDiscovery('rune');
      p.space = decision.city;
      await this.log(`${this.heroName(p)} snaps a Homeward Rune and returns to ${SPACES[decision.city].name}.`);
      await this.fx({ t: 'teleport', p: p.idx, to: decision.city, kind: 'rune' });
    }
    void start;
    if (this.stopped) return;

    // 2. Exploration
    this.phase = 'exploration';
    await this.fx({ t: 'phase', phase: 'exploration' });
    await this.explore(p);
    if (this.stopped) return;

    // 3. Challenge
    this.phase = 'challenge';
    await this.fx({ t: 'phase', phase: 'challenge' });
    if (!SPACES[p.space].city) await this.challengePhase(p);
    if (this.stopped) return;

    // 4. Maintenance
    this.phase = 'maintenance';
    await this.fx({ t: 'phase', phase: 'maintenance' });
    await this.checkQuests(p);
    if (this.stopped) return;
    if (HEROES[p.hero].faith && !p.lantern && p.bag.length) {
      const pick = await this.ctrl(p).choose<string | null>(this, p, 'Faith: discard a bag item to light your lantern?', [
        { label: 'Not now', value: null },
        ...p.bag.map((it) => ({ label: ITEMS[it].name, value: it as string | null, detail: `${LEVEL_NAMES[ITEMS[it].level]} ${ITEMS[it].kind}` })),
      ]);
      if (pick) {
        this.removeItem(p, pick);
        p.lantern = true;
        await this.log(`${this.heroName(p)} gives up ${ITEMS[pick].name} and lights the lantern of Faith.`, 'good');
        await this.fx({ t: 'formChanged', p: p.idx });
      }
    }
    await this.ctrl(p).maintenance(this, p);
    this.energy = 0;
  }

  validatePath(p: PlayerState, path: string[]): string[] {
    const reach = this.reachable(p, this.moveLeft);
    const dest = path[path.length - 1];
    return reach.get(dest) ?? [p.space];
  }

  async explore(p: PlayerState) {
    const here = p.space;
    const discs = this.discoveries[here] ?? [];
    if (discs.length) {
      this.discoveries[here] = [];
      await this.fx({ t: 'discoveryRemoved', space: here });
      for (const d of discs) {
        if (this.stopped) return;
        await this.resolveDiscovery(p, d, here);
      }
      return;
    }
    const res = SPACES[here].res;
    if (!res) return;
    await this.fx({ t: 'resource', p: p.idx, space: here });
    switch (res) {
      case 'scroll':
        await this.draw(p, 1);
        break;
      case 'book':
        await this.draw(p, 2);
        for (const o of this.players) {
          if (o === p) continue;
          await this.draw(o, 1);
          if (o.hand.length) {
            const card = await this.ctrl(o).choose(this, o, `${this.heroName(p)} read a Tome: discard one ability card`,
              o.hand.map((c, i) => ({ label: ABILITIES[c].name, value: i, detail: ABILITIES[c].text })));
            o.discard.push(o.hand.splice(card, 1)[0]);
          }
        }
        break;
      case 'healSmall':
        await this.heal(p, 1 + (this.globalEvent === 'harvest' ? 1 : 0));
        break;
      case 'healLarge':
        p.blight = false;
        await this.heal(p, 2 + (this.globalEvent === 'harvest' ? 1 : 0));
        break;
      case 'discovery': {
        const opts = SPACE_IDS.filter((s) => s !== here && !SPACES[s].city);
        const s = await this.ctrl(p).chooseSpace(this, p, 'Place a hidden discovery on any non-city space', opts);
        await this.placeRandomDiscovery(s);
        break;
      }
      case 'flight': {
        const opts = SPACE_IDS.filter((s) => s !== here && SPACES[s].res === 'flight' && this.canEnter(p, s));
        if (!opts.length) break;
        const s = await this.ctrl(p).chooseSpace(this, p, 'Gryphon Roost: fly to another roost (or stay)', [here, ...opts]);
        if (s !== here) {
          p.space = s;
          await this.fx({ t: 'teleport', p: p.idx, to: s, kind: 'flight' });
          await this.log(`${this.heroName(p)} flies to ${SPACES[s].name}.`);
        }
        break;
      }
      case 'market': {
        const items = this.allItems(p);
        if (!items.length) break;
        const pick = await this.ctrl(p).choose<string | null>(this, p, 'Bazaar: trade an item for a new one of the same level?', [
          { label: 'Keep my gear', value: null },
          ...items.map((it) => ({ label: ITEMS[it].name, value: it as string | null, detail: `${LEVEL_NAMES[ITEMS[it].level]} ${ITEMS[it].kind}` })),
        ]);
        if (pick) {
          const lvl = ITEMS[pick].level;
          this.removeItem(p, pick);
          await this.gainItemOfLevel(p, lvl);
        }
        break;
      }
      case 'quest':
        await this.drawEliteQuest(p);
        break;
    }
  }

  // ---------------------------------------------------------------- challenge
  challengeOptions(p: PlayerState): Choice<ChallengeOption>[] {
    const here = p.space;
    const opts: Choice<ChallengeOption>[] = [];
    const aggro = this.aggroAt(here);
    const undef = this.undefeated.filter((u): u is Undefeated => !!u && u.space === here);
    const boardId = SPACES[here].board;
    const loc = this.locationEvents[here];
    const rivals = this.playersAt(here, p.idx);
    for (const u of undef)
      opts.push({ label: `Fight ${MONSTERS[u.monster].name}`, value: { kind: 'undefeated', slot: u.slot }, detail: u.aggro ? 'Aggro — must be fought' : 'Undefeated encounter' });
    if (aggro) return opts.filter((o) => o.value.kind === 'undefeated' && (o.value as { slot: number }).slot === aggro.slot);
    if (loc) opts.push({ label: `Resolve ${EVENTS[loc].name}`, value: { kind: 'location' }, detail: EVENTS[loc].text });
    if (boardId) {
      const m = MONSTERS[boardId];
      opts.push({ label: `Challenge ${m.name}`, value: { kind: 'board', monster: boardId }, detail: this.boardRewardText(p, m) });
    }
    const mustResolveExisting = undef.length > 0 || !!loc || (boardId && this.boardHasReward(p, MONSTERS[boardId]));
    if (!mustResolveExisting) opts.push({ label: `Draw a ${LEVEL_NAMES[SPACES[here].level]} challenge`, value: { kind: 'draw' } });
    for (const r of rivals) opts.push({ label: `Duel ${this.heroName(r)}`, value: { kind: 'pvp', target: r.idx }, detail: 'Attack a rival hero' });
    return opts;
  }

  boardHasReward(p: PlayerState, m: MonsterDef) {
    const b = m.board!;
    return (b.gainLevel !== undefined && p.level < b.gainLevel) || (!!b.valor && !p.trophies.includes(m.id)) ||
      p.quests.some((q) => { const r = QUESTS[q.id].req; return r.type === 'slay' && r.monster === m.id; });
  }

  boardRewardText(p: PlayerState, m: MonsterDef) {
    const b = m.board!;
    const parts: string[] = [];
    if (b.gainLevel !== undefined && p.level < b.gainLevel) parts.push(`reach ${LEVEL_NAMES[b.gainLevel]}`);
    if (b.valor && !p.trophies.includes(m.id)) parts.push(`+${b.valor} valor trophy`);
    if (m.item) parts.push(ITEMS[m.item].name);
    return parts.length ? `Reward: ${parts.join(', ')}` : 'No reward left for you';
  }

  async challengePhase(p: PlayerState) {
    if (this.evadeThisTurn) {
      await this.log(`${this.heroName(p)} avoids every foe at ${SPACES[p.space].name}.`);
      return;
    }
    const opts = this.challengeOptions(p);
    if (!opts.length) return;
    const pick = opts.length === 1 ? opts[0].value : await this.ctrl(p).challenge(this, p, opts);
    switch (pick.kind) {
      case 'draw':
        await this.drawChallenge(p, SPACES[p.space].level);
        break;
      case 'undefeated': {
        const u = this.undefeated[pick.slot]!;
        await this.fight(p, MONSTERS[u.monster], 'undefeated', pick.slot);
        break;
      }
      case 'board':
        await this.fight(p, MONSTERS[pick.monster], 'board');
        break;
      case 'location': {
        const ev = EVENTS[this.locationEvents[p.space]];
        delete this.locationEvents[p.space];
        await this.fx({ t: 'locationEvent', space: p.space, event: null });
        await this.log(`${this.heroName(p)} confronts ${MONSTERS[ev.location!.monster].name}!`);
        await this.fight(p, MONSTERS[ev.location!.monster], 'location');
        this.decks[ev.level].unshift({ kind: 'event', id: ev.id });
        break;
      }
      case 'pvp':
        await this.duel(p, this.players[pick.target]);
        break;
    }
  }

  async drawChallenge(p: PlayerState, level: Level) {
    const deck = this.decks[level];
    let guard = deck.length;
    while (deck.length && guard-- >= 0 && !this.stopped) {
      const card = deck.pop()!;
      if (card.kind === 'enc') {
        await this.fight(p, MONSTERS[card.id], 'deck');
        return;
      }
      await this.resolveEvent(p, card.id);
    }
  }

  async resolveEvent(p: PlayerState, id: string) {
    const ev = EVENTS[id];
    await this.fx({ t: 'event', p: p.idx, event: id });
    await this.log(`Event: ${ev.name} — ${ev.text}`, 'info');
    switch (ev.kind) {
      case 'global': {
        if (this.globalEvent) this.decks[EVENTS[this.globalEvent].level].unshift({ kind: 'event', id: this.globalEvent });
        this.globalEvent = id;
        await this.fx({ t: 'globalEvent', event: id });
        return;
      }
      case 'location': {
        const s = ev.location!.space;
        const prev = this.locationEvents[s];
        if (prev) this.decks[EVENTS[prev].level].unshift({ kind: 'event', id: prev });
        this.locationEvents[s] = id;
        await this.fx({ t: 'locationEvent', space: s, event: id });
        return;
      }
      case 'special':
        if (id === 'pilgrim') for (const o of this.players) await this.heal(o, 2);
        if (id === 'caravan') await this.gainItemOfLevel(p, ev.level);
        if (id === 'tremor') {
          await this.placeRandomDiscovery();
          await this.placeRandomDiscovery();
        }
        this.decks[ev.level].unshift({ kind: 'event', id });
    }
  }

  // ---------------------------------------------------------------- combat
  heroCombatant(p: PlayerState, side: 'a' | 'd'): Combatant {
    return { side, name: HEROES[p.hero].name, art: `hero_${p.hero}`, hero: p, mods: this.lastingMods(p), face: 0, powerText: null, powerFired: false, hits: 0, dealt: 0, defeated: false };
  }

  monsterCombatant(m: MonsterDef): Combatant {
    return { side: 'd', name: m.name, art: m.art, monster: m, mods: [], face: 0, powerText: null, powerFired: false, hits: 0, dealt: 0, defeated: false };
  }

  /** Effective combat stats including equipment, played cards and fired powers. */
  eff(c: Combatant, combat: Combat): EffStats {
    const other = c.side === 'a' ? combat.d : combat.a;
    const sum = (k: keyof Mods) => c.mods.reduce((s, m) => s + ((m[k] as number) ?? 0), 0);
    const otherSum = (k: keyof Mods) => other.mods.reduce((s, m) => s + ((m[k] as number) ?? 0), 0);
    let s: EffStats;
    if (c.hero) {
      const p = c.hero;
      const base = this.baseStats(p);
      s = { ...base, hp: this.maxHp(p), shield: 0, firstStrike: false, cancelPower: false };
      const w = p.weapon && this.canEquip(p, p.weapon) ? ITEMS[p.weapon] : null;
      const replace = c.mods.find((m) => m.replace)?.replace;
      if (replace) {
        s.atk = replace.atk;
        s.type = replace.type;
      } else if (w) {
        s.atk = w.atk!;
        s.type = w.type!;
      }
      const ar = p.armor && this.canEquip(p, p.armor) ? ITEMS[p.armor] : null;
      if (ar) s.def = ar.def!;
      for (const it of p.bag) {
        const pw = ITEMS[it].power;
        if (pw && 'passive' in pw && ITEMS[it].level <= p.level) {
          s.atk += pw.mods.atk ?? 0;
          s.def += pw.mods.def ?? 0;
          s.dmg += pw.mods.dmg ?? 0;
        }
      }
    } else {
      const m = c.monster!;
      s = { hp: 1, atk: m.atk, def: m.def, dmg: m.dmg, type: m.type, shield: 0, firstStrike: false, cancelPower: false };
      if (this.globalEvent === 'blood_moon') s.atk += 1;
      if (combat.ambush) {
        s.type = 'ranged';
        s.dmg += 1;
      }
    }
    s.atk += sum('atk') + otherSum('enemyAtk');
    s.def += sum('def') + otherSum('enemyDef');
    s.dmg += sum('dmg');
    s.shield = sum('shield');
    if (combat.stage !== 'pre')
      for (const m of c.mods)
        if (m.onFace?.faces.includes(c.face)) {
          s.atk += m.onFace.mods.atk ?? 0;
          s.def += m.onFace.mods.def ?? 0;
          s.dmg += m.onFace.mods.dmg ?? 0;
        }
    if (c.mods.some((m) => m.melee) && !c.mods.some((m) => m.replace)) s.type = 'melee';
    if (c.mods.some((m) => m.ranged)) s.type = 'ranged';
    if (s.type === 'ranged') s.atk -= c.mods.filter((m) => m.meleeOnly).reduce((n, m) => n + (m.atk ?? 0), 0);
    s.firstStrike = c.mods.some((m) => m.firstStrike);
    s.cancelPower = c.mods.some((m) => m.cancelEnemyPower);
    return s;
  }

  async fight(p: PlayerState, m: MonsterDef, source: Combat['source'], undefSlot?: number) {
    const c: Combat = {
      a: this.heroCombatant(p, 'a'), d: this.monsterCombatant(m), pvp: false, space: p.space, source, undefSlot,
      defenderEnergy: 0, ambush: this.ambushThisTurn, log: [], stage: 'pre',
    };
    await this.runCombat(c);
    const won = c.d.defeated && !c.a.defeated;
    const both = c.d.defeated && c.a.defeated;
    if (c.d.defeated) {
      if (source === 'undefeated' && undefSlot !== undefined) {
        this.undefeated[undefSlot] = null;
        await this.fx({ t: 'undefeatedRemoved', slot: undefSlot });
      }
      this.onEncounterDefeated(p, m);
    }
    if (won) await this.winBonuses(p, c.a);
    if (won) {
      if (m.board) {
        const b = m.board;
        if (b.valor && !p.trophies.includes(m.id)) {
          p.trophies.push(m.id);
          await this.fx({ t: 'trophy', p: p.idx, monster: m.id, valor: b.valor });
          await this.log(`${this.heroName(p)} claims the trophy of ${m.name}! (+${b.valor} valor)`, 'epic');
          await this.addValor(p, b.valor);
          if (this.stopped) return;
        }
        if (m.item && !this.allItems(p).includes(m.item)) await this.gainItem(p, m.item);
        if (b.gainLevel !== undefined && p.level < b.gainLevel) await this.gainLevel(p, b.gainLevel);
      } else {
        if (m.item) await this.gainItem(p, m.item);
        if (m.level >= p.level && p.level < 3) {
          p.renown++;
          await this.log(`${this.heroName(p)} earns renown (${p.renown}/${RENOWN_PER_LEVEL}).`, 'good');
          if (p.renown >= RENOWN_PER_LEVEL) await this.gainLevel(p, (p.level + 1) as Level);
        }
      }
    } else if (both) {
      if (source === 'deck') this.decks[m.level].unshift({ kind: 'enc', id: m.id });
    } else if (!m.board) {
      if (source === 'deck' || source === 'location') await this.placeUndefeated(m, c.space);
    }
    if (c.a.defeated) await this.defeatHero(p);
  }

  /** Healing cards: heal all, Woe or Bloom, or (Red+) a trip to any city instead. */
  async restore(p: PlayerState, m: Mods) {
    if (m.bloom) {
      if (p.damage === 0) {
        p.bonusHp += 1;
        await this.log(`${this.heroName(p)} blooms with vigour (+1 max health until defeated).`, 'good');
      } else await this.heal(p, 2);
      return;
    }
    if (m.orCity) {
      const go = await this.ctrl(p).choose(this, p, 'Lanternlight: heal all damage, or travel to any city instead?', [
        { label: 'Heal all damage', value: false },
        { label: 'Travel to a city', value: true },
      ]);
      if (go) {
        const city = await this.ctrl(p).chooseSpace(this, p, 'Lanternlight: travel to which city?', CITIES.filter((s) => s !== p.space));
        p.space = city;
        this.moveLeft = 0;
        await this.fx({ t: 'teleport', p: p.idx, to: city, kind: 'rune' });
        await this.log(`${this.heroName(p)} follows the lantern to ${SPACES[city].name}.`);
        return;
      }
    }
    await this.heal(p, p.damage);
  }

  /** Strike rivals at range with a curse or a shockwave (never reaches into a city). */
  async hex(p: PlayerState, h: NonNullable<Mods['hex']>, name: string) {
    const inRange = this.players
      .filter((o) => o !== p && !SPACES[o.space].city && this.distance(p.space, o.space) <= h.range)
      .sort((a, b) => this.distance(p.space, a.space) - this.distance(p.space, b.space) || b.valor - a.valor);
    if (!inRange.length) {
      await this.log(`${name} finds no rival within ${h.range} spaces.`);
      return;
    }
    for (const o of h.all ? inRange : [inRange[0]]) {
      let dmg = h.dmg ?? 0;
      if (h.near && this.distance(p.space, o.space) <= h.near.range) dmg += h.near.dmg;
      let lost = 0;
      for (let i = 0; i < (h.discard ?? 0) && o.hand.length; i++, lost++) o.discard.push(o.hand.splice(Math.floor(this.rng() * o.hand.length), 1)[0]);
      const parts = [dmg ? `${dmg} damage` : '', lost ? `${lost} card${lost > 1 ? 's' : ''} discarded` : ''].filter(Boolean).join(', ');
      await this.log(`${name} strikes ${this.heroName(o)}${parts ? ` (${parts})` : ''}.`, 'bad');
      if (dmg && (await this.damage(o, dmg))) await this.defeatHero(o);
      if (this.stopped) return;
    }
  }

  /** Take cards back from the discard pile (not the card that did it). */
  async recall(p: PlayerState, n: number, self: string) {
    for (let i = 0; i < n; i++) {
      const opts = [...new Set(p.discard.filter((c) => c !== self))];
      if (!opts.length) return;
      const pick = await this.ctrl(p).choose(this, p, 'Second Wind: take a card back from your discard pile',
        opts.map((c) => ({ label: ABILITIES[c].name, value: c, detail: ABILITIES[c].text })));
      p.discard.splice(p.discard.indexOf(pick), 1);
      p.hand.push(pick);
      await this.log(`${this.heroName(p)} takes back ${ABILITIES[pick].name}.`, 'good');
    }
  }

  /** Remove the nearest aggro foe within the movement roll; it returns to the bottom of its deck. */
  async purge(p: PlayerState) {
    const range = this.rolledMove;
    const hit = this.undefeated
      .filter((u): u is Undefeated => !!u && u.aggro && this.distance(p.space, u.space) <= range)
      .sort((a, b) => this.distance(p.space, a.space) - this.distance(p.space, b.space))[0];
    if (!hit) {
      await this.log(`No aggro foe within ${range} spaces.`);
      return;
    }
    this.undefeated[hit.slot] = null;
    this.decks[MONSTERS[hit.monster].level].unshift({ kind: 'enc', id: hit.monster });
    await this.fx({ t: 'undefeatedRemoved', slot: hit.slot });
    await this.log(`${this.heroName(p)} hunts down ${MONSTERS[hit.monster].name}.`, 'good');
  }

  async winBonuses(p: PlayerState, side: Combatant) {
    const heal = side.mods.reduce((n, m) => n + (m.healOnWin ?? 0), 0);
    const energy = side.mods.reduce((n, m) => n + (m.energyOnWin ?? 0), 0);
    if (heal) await this.heal(p, heal);
    if (energy) {
      p.bonusEnergy += energy;
      await this.log(`${this.heroName(p)} stores ${energy} energy for next turn.`, 'good');
    }
  }

  async placeUndefeated(m: MonsterDef, space: string) {
    let slot = this.undefeated.findIndex((u) => !u);
    if (slot < 0) {
      let best = 0;
      let bestD = 999;
      this.undefeated.forEach((u, i) => {
        const d = this.distance(u!.space, space);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      const old = this.undefeated[best]!;
      this.decks[MONSTERS[old.monster].level].unshift({ kind: 'enc', id: old.monster });
      this.undefeated[best] = null;
      await this.fx({ t: 'undefeatedRemoved', slot: best });
      slot = best;
    }
    const u: Undefeated = { slot, monster: m.id, space, aggro: !!m.aggro };
    this.undefeated[slot] = u;
    await this.fx({ t: 'undefeated', u });
    await this.log(`${m.name} remains at ${SPACES[space].name}${m.aggro ? ' and blocks the way (aggro)' : ''}.`, 'bad');
  }

  async duel(a: PlayerState, d: PlayerState) {
    const c: Combat = {
      a: this.heroCombatant(a, 'a'), d: this.heroCombatant(d, 'd'), pvp: true, space: a.space, source: 'pvp',
      defenderEnergy: 1, ambush: false, log: [], stage: 'pre',
    };
    await this.log(`${this.heroName(a)} challenges ${this.heroName(d)} to a duel!`, 'epic');
    await this.runCombat(c);
    const aDown = c.a.defeated;
    const dDown = c.d.defeated;
    if (aDown !== dDown) {
      const winner = aDown ? d : a;
      const loser = aDown ? a : d;
      await this.winBonuses(winner, aDown ? c.d : c.a);
      for (const qi of winner.quests) if (QUESTS[qi.id].req.type === 'duel') qi.progress++;
      if (loser.bag.length) {
        const item = await this.ctrl(winner).choose(this, winner, `Take one item from ${this.heroName(loser)}'s bag`,
          loser.bag.map((it) => ({ label: ITEMS[it].name, value: it, detail: `${LEVEL_NAMES[ITEMS[it].level]} ${ITEMS[it].kind}` })));
        loser.bag.splice(loser.bag.indexOf(item), 1);
        winner.bag.push(item);
        await this.log(`${this.heroName(winner)} takes ${ITEMS[item].name}.`, 'good');
      }
      await this.defeatHero(loser);
    } else if (aDown && dDown) {
      await this.defeatHero(d);
      await this.defeatHero(a);
    }
  }

  firePower(c: Combatant, combat: Combat) {
    const other = c.side === 'a' ? combat.d : combat.a;
    if (c.powerFired) return null;
    let power: { faces: number[]; text: string; mods: Mods } | null = null;
    if (c.monster?.power) power = c.monster.power;
    else if (c.hero) {
      const replace = c.mods.some((m) => m.replace);
      const w = c.hero.weapon && this.canEquip(c.hero, c.hero.weapon) ? ITEMS[c.hero.weapon] : null;
      if (!replace && w?.power && 'faces' in w.power) power = w.power;
    }
    if (!power || !power.faces.includes(c.face)) return null;
    const cancelled = other.mods.some((m) => m.cancelEnemyPower);
    c.powerFired = true;
    if (cancelled) return `${power.text} — cancelled!`;
    c.mods.push(power.mods);
    c.powerText = power.text;
    return power.text;
  }

  async runCombat(c: Combat) {
    this.combat = c;
    await this.fx({ t: 'combatStart', c });
    // battle stances are declared before any card is played
    for (const side of [c.d, c.a]) {
      const h = side.hero;
      const st = h && this.stanceMods(h);
      if (!h || !st) continue;
      const def = HEROES[h.hero].stance!;
      h.frenzy = await this.ctrl(h).choose(this, h, `Battle stance: fight Steady or in ${def.name}?`, [
        { label: 'Steady', value: false, detail: 'No change to your stats' },
        { label: def.name, value: true, detail: def.text },
      ]);
      if (h.frenzy) {
        side.mods.push(st);
        await this.log(`${this.heroName(h)} enters ${def.name}!`, 'epic');
      }
      await this.fx({ t: 'formChanged', p: h.idx });
    }
    // pre-roll windows: defender first
    if (c.d.hero) await this.ctrl(c.d.hero).combatWindow(this, c.d.hero, c, 'pre');
    await this.ctrl(c.a.hero!).combatWindow(this, c.a.hero!, c, 'pre');
    const breaker = [c.a, c.d].find((x) => x.mods.some((m) => m.breakOff));
    if (breaker) {
      c.brokeOff = true;
      c.stage = 'resolved';
      c.result = 'draw';
      await this.log(`${breaker.name} breaks off the fight — nobody is hurt.`, 'info');
      await this.fx({ t: 'combatEnd', c });
      this.combat = null;
      for (const x of [c.a, c.d]) if (x.hero) x.hero.frenzy = false;
      const h = breaker.hero;
      if (h && breaker.mods.some((m) => m.sidestep)) {
        const opts = SPACES[h.space].links.filter((s) => this.canEnter(h, s));
        if (opts.length) {
          const to = await this.ctrl(h).chooseSpace(this, h, 'Sidestep: step to a neighbouring space', opts);
          h.space = to;
          await this.fx({ t: 'teleport', p: h.idx, to, kind: 'map' });
        }
      }
      return;
    }
    // roll
    c.a.face = this.d6();
    c.d.face = this.d6();
    c.stage = 'rolled';
    await this.fx({ t: 'combatRoll', c });
    for (const side of [c.d, c.a]) {
      const h = side.hero;
      if (!h || !HEROES[h.hero].faith || !h.lantern || side.face !== 2) continue;
      const use = await this.ctrl(h).choose(this, h, 'Faith: turn your roll of 2 into a 4?', [
        { label: 'Use the lantern (2 → 4)', value: true },
        { label: 'Keep it lit', value: false },
      ]);
      if (!use) continue;
      side.face = 4;
      h.lantern = false;
      await this.log(`${this.heroName(h)}'s lantern flares — the 2 becomes a 4.`, 'good');
      await this.fx({ t: 'combatRoll', c });
      await this.fx({ t: 'formChanged', p: h.idx });
    }
    if (c.d.hero) await this.ctrl(c.d.hero).combatWindow(this, c.d.hero, c, 'post');
    await this.ctrl(c.a.hero!).combatWindow(this, c.a.hero!, c, 'post');
    // powers: defender first
    for (const side of [c.d, c.a]) {
      const txt = this.firePower(side, c);
      if (txt) await this.fx({ t: 'combatPower', c, side: side.side, text: txt });
    }
    // steps
    // First strike beats the step order: a first striker whose step comes later (melee vs a ranged foe)
    // strikes before the ranged step, then sits out its own step.
    const struck = new Set<Combatant>();
    {
      const ea = this.eff(c.a, c);
      const ed = this.eff(c.d, c);
      const fs = ea.firstStrike && !ed.firstStrike ? c.a : ed.firstStrike && !ea.firstStrike ? c.d : null;
      if (fs && (fs === c.a ? ea : ed).type === 'melee' && (fs === c.a ? ed : ea).type === 'ranged') {
        await this.strike(c, fs, 'melee');
        struck.add(fs);
        this.markDowns(c);
      }
    }
    for (const step of ['ranged', 'melee'] as AtkType[]) {
      if (c.a.defeated || c.d.defeated) break;
      const ea = this.eff(c.a, c);
      const ed = this.eff(c.d, c);
      const attackers = [c.a, c.d].filter((x) => !struck.has(x) && (x === c.a ? ea : ed).type === step);
      if (!attackers.length) continue;
      // first strike ordering
      attackers.sort((x, y) => Number((y === c.a ? ea : ed).firstStrike) - Number((x === c.a ? ea : ed).firstStrike));
      const first = attackers.length === 2 && (attackers[0] === c.a ? ea : ed).firstStrike && !(attackers[1] === c.a ? ea : ed).firstStrike;
      for (const atk of attackers) {
        if (first && atk === attackers[1] && (this.isDown(atk, c) || this.isDown(atk === c.a ? c.d : c.a, c))) continue;
        await this.strike(c, atk, step, atk === c.a ? ea : ed, atk === c.a ? ed : ea);
        if (first) this.markDowns(c);
      }
      this.markDowns(c);
    }
    c.stage = 'resolved';
    c.result = c.a.defeated && c.d.defeated ? 'both' : c.d.defeated ? 'won' : c.a.defeated ? 'lost' : 'draw';
    await this.fx({ t: 'combatEnd', c });
    this.combat = null;
    for (const side of [c.a, c.d]) {
      const h = side.hero;
      if (!h) continue;
      if (h.frenzy) {
        h.frenzy = false;
        await this.fx({ t: 'formChanged', p: h.idx });
      }
      if (side.dealt > 0 && side.mods.some((m) => m.drawOnHit)) await this.draw(h, side.dealt);
    }
  }

  /** One attack: roll + attack vs defense, shields soak damage, retaliation strikes back (also soaked by shields). */
  async strike(c: Combat, atk: Combatant, step: AtkType, es = this.eff(atk, c), et = this.eff(atk === c.a ? c.d : c.a, c)) {
    const tgt = atk === c.a ? c.d : c.a;
    const total = atk.face + es.atk;
    const hit = total >= et.def;
    const dmg = hit ? this.soak(tgt, es.dmg, et.shield) : 0;
    if (dmg > 0) {
      atk.dealt += dmg;
      tgt.hits += dmg;
      if (tgt.hero) {
        tgt.hero.damage += dmg;
        await this.fx({ t: 'damage', p: tgt.hero.idx, amount: dmg });
      }
    }
    await this.fx({ t: 'combatStrike', c, side: atk.side, hit, dmg, total, vs: et.def, step });
    // "Whoever hits you takes N damage back" — even when that hit is the one that fells you
    const back = tgt.mods.reduce((n, m) => n + (m.retaliate ?? 0), 0);
    if (hit && back > 0 && !this.isDown(atk, c)) {
      const taken = this.soak(atk, back, this.eff(atk, c).shield);
      tgt.dealt += taken;
      if (taken > 0) {
        atk.hits += taken;
        if (atk.hero) {
          atk.hero.damage += taken;
          await this.fx({ t: 'damage', p: atk.hero.idx, amount: taken });
        }
      }
      await this.fx({ t: 'combatPower', c, side: tgt.side, text: taken > 0 ? `Retaliates for ${taken} damage!` : 'Retaliation absorbed!', retaliate: taken });
      await this.log(`${tgt.name.split(' ')[0]} strikes back for ${taken} damage${taken < back ? ` (${back - taken} absorbed)` : ''}.`, 'good');
    }
  }

  /** Damage after a shield; the used part of the shield is spent for the rest of the fight. */
  soak(x: Combatant, dmg: number, shield: number) {
    const used = Math.min(Math.max(0, shield), dmg);
    if (used > 0) x.mods.push({ shield: -used });
    return dmg - used;
  }

  isDown(x: Combatant, c: Combat) {
    void c;
    if (x.monster) return x.hits >= 1;
    return x.hero!.damage >= this.maxHp(x.hero!);
  }

  markDowns(c: Combat) {
    for (const x of [c.a, c.d]) if (this.isDown(x, c)) x.defeated = true;
  }
}

export function itemLine(it: ItemDef): string {
  if (it.kind === 'weapon') return `${it.type === 'ranged' ? 'Ranged' : 'Melee'} ${it.atk}`;
  if (it.kind === 'armor') return `Defense ${it.def}`;
  return 'Bag';
}
