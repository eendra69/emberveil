import { ABILITIES, CITIES, DISCOVERIES, ITEMS, SPACES } from '../game/content';
import type { ChallengeOption, Choice, Combat, Controller, Engine, MoveDecision } from '../game/engine';
import type { PlayerState, Potion } from '../game/types';
import type { BoardView } from '../render/BoardView';
import type { Intent, Ui } from './Ui';

export class Aborted extends Error {}

export class HumanController implements Controller {
  private queue: Intent[] = [];
  private waiter: ((i: Intent) => void) | null = null;
  private abortFn: ((e: Error) => void) | null = null;
  aborted = false;

  constructor(private readonly ui: Ui, private readonly view: BoardView, private readonly refresh: () => void) {}

  push(i: Intent) {
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w(i);
    } else this.queue.push(i);
  }

  abort() {
    this.aborted = true;
    this.abortFn?.(new Aborted());
  }

  private next(): Promise<Intent> {
    if (this.aborted) return Promise.reject(new Aborted());
    this.queue.length = 0;
    return new Promise((resolve, reject) => {
      this.waiter = resolve;
      this.abortFn = reject;
    });
  }

  private clearAffordances() {
    this.ui.playableCards.clear();
    this.ui.usableItems.clear();
    this.ui.usableKeeps.clear();
    this.view.highlight(null);
    this.ui.hidePrompt();
    this.refresh();
  }

  private async pickPotion(g: Engine, p: PlayerState, item: string): Promise<void> {
    const pots = [...new Set(ITEMS[item].potions)].filter((pt) => g.canUsePotion(p, pt));
    if (!pots.length) {
      this.ui.banner('Not now', 'That potion can’t be used in this phase', true);
      return;
    }
    const pick = await this.ui.modal<Potion | null>(`Drink ${ITEMS[item].name} as a potion? (the item is discarded)`, [
      ...pots.map((pt) => ({ label: this.ui.potionLabel(pt), value: pt as Potion | null })),
      { label: 'Keep the item', value: null },
    ]);
    if (pick) await g.usePotion(p, item, pick);
  }

  async movement(g: Engine, p: PlayerState): Promise<MoveDecision> {
    try {
      for (;;) {
        const reach = g.reachable(p, g.moveLeft);
        const dests = [...reach.keys()].filter((s) => s !== p.space);
        this.view.highlight([...dests, p.space]);
        this.ui.playableCards = new Set(p.hand.filter((c) => g.canPlay(p, c, 'move')));
        this.ui.usableItems = new Set(g.allItems(p).filter((it) => ITEMS[it].potions.some((pt) => pt !== 'mana' && g.canUsePotion(p, pt))));
        this.ui.usableKeeps = new Set(p.keeps.filter((k) => k === 'rune' || k === 'boots' || (k === 'eye' && Object.values(g.discoveries).some((d) => d.length)) ||
          (k === 'peddler' && g.players.some((o) => o !== p && o.bag.length))));
        const aggro = g.aggroAt(p.space);
        const msg = aggro
          ? `An <b>aggro</b> foe pins you here — you can’t move this turn.`
          : `Move up to <b>${g.moveLeft}</b> space${g.moveLeft === 1 ? '' : 's'}. Click a glowing space — or play movement cards first.`;
        const btns = [{ label: 'Stay here', value: 'stay', style: 'alt' as const, key: 'S' }];
        if (p.keeps.includes('rune')) btns.push({ label: 'Homeward Rune', value: 'rune', style: 'alt' as const, key: 'R' });
        this.ui.prompt(msg, btns);
        this.refresh();
        const i = await this.next();
        if (i.type === 'space') {
          if (i.id === p.space) return { kind: 'stay' };
          if (reach.has(i.id)) return { kind: 'move', path: reach.get(i.id)! };
          this.ui.banner('Out of reach', SPACES[i.id].level > p.level && !SPACES[i.id].city ? 'Your level is too low for that zone' : 'Too far this turn', true);
        } else if (i.type === 'card') await g.playCard(p, i.id);
        else if (i.type === 'item') await this.pickPotion(g, p, i.id);
        else if (i.type === 'keep') {
          if (i.id === 'rune') return await this.runeChoice(p) ?? { kind: 'stay' };
          if (!(await g.useKeep(p, i.id))) this.ui.banner('Not now', DISCOVERIES[i.id].text, true);
        } else if (i.type === 'button') {
          if (i.value === 'stay') return { kind: 'stay' };
          if (i.value === 'rune') {
            const r = await this.runeChoice(p);
            if (r) return r;
          }
        }
      }
    } finally {
      this.clearAffordances();
    }
  }

  private async runeChoice(p: PlayerState): Promise<MoveDecision | null> {
    const city = await this.ui.modal<string | null>('Homeward Rune: travel to which city?', [
      ...CITIES.filter((c) => c !== p.space).map((c) => ({ label: SPACES[c].name, value: c as string | null })),
      { label: 'Cancel', value: null },
    ]);
    return city ? { kind: 'rune', city } : null;
  }

  async choose<T>(g: Engine, p: PlayerState, prompt: string, options: Choice<T>[]): Promise<T> {
    void g;
    void p;
    return this.ui.modal(prompt, options);
  }

  async chooseSpace(g: Engine, p: PlayerState, prompt: string, spaces: string[]): Promise<string> {
    void g;
    void p;
    try {
      this.view.highlight(spaces);
      const btns = spaces.length <= 5 ? spaces.map((s) => ({ label: SPACES[s].name, value: s, style: 'alt' as const })) : [];
      this.ui.prompt(`${prompt}. Click a glowing space.`, btns);
      for (;;) {
        const i = await this.next();
        if (i.type === 'space' && spaces.includes(i.id)) return i.id;
        if (i.type === 'button' && spaces.includes(i.value)) return i.value;
      }
    } finally {
      this.clearAffordances();
    }
  }

  async challenge(g: Engine, p: PlayerState, options: Choice<ChallengeOption>[]): Promise<ChallengeOption> {
    void g;
    void p;
    return this.ui.modal('Challenge — choose how to test your mettle', options);
  }

  async combatWindow(g: Engine, p: PlayerState, c: Combat, stage: 'pre' | 'post'): Promise<void> {
    try {
      for (;;) {
        this.ui.playableCards = new Set(p.hand.filter((card) => g.canPlay(p, card, 'combat')));
        this.ui.usableItems = new Set(g.allItems(p).filter((it) => ITEMS[it].potions.includes('mana')));
        this.ui.usableKeeps = new Set(stage === 'post' && p.keeps.includes('boots') ? ['boots'] : []);
        const me = g.combatSide(p)!;
        const foe = me === c.a ? c.d : c.a;
        let msg: string;
        if (stage === 'pre') {
          const anyPlayable = this.ui.playableCards.size > 0;
          msg = `${me.side === 'd' ? '<b>You are attacked!</b> ' : ''}Energy <b>${g.energyFor(p)}</b>. ${anyPlayable ? 'Play combat cards to boost yourself, then roll.' : 'Roll the combat dice!'}`;
        } else {
          const em = g.eff(me, c);
          const ef = g.eff(foe, c);
          const mine = me.face + em.atk;
          const theirs = foe.face + ef.atk;
          const iHit = mine >= ef.def;
          const theyHit = theirs >= em.def;
          msg = `You rolled <b>${me.face === 6 ? '★' : me.face}</b>: ${mine} vs DEF ${ef.def} — <b>${iHit ? 'HIT' : 'miss'}</b>. Foe: ${theirs} vs your DEF ${em.def} — <b>${theyHit ? 'HIT' : 'miss'}</b>.${this.ui.playableCards.size ? ' Play a card to change fate?' : ''}`;
        }
        this.ui.prompt(msg, [{ label: stage === 'pre' ? 'Roll Dice' : 'Resolve', value: 'go', key: 'Space' }]);
        this.ui.updateCombat(g, c);
        this.refresh();
        const i = await this.next();
        if (i.type === 'button' && i.value === 'go') return;
        if (i.type === 'card') await g.playCard(p, i.id);
        if (i.type === 'item') await this.pickPotion(g, p, i.id);
        if (i.type === 'keep' && i.id === 'boots') await g.useKeep(p, 'boots');
      }
    } finally {
      this.clearAffordances();
      this.ui.updateCombat(g, c);
    }
  }

  async maintenance(g: Engine, p: PlayerState): Promise<void> {
    const equippable = () => p.bag.filter((it) => g.canEquip(p, it));
    const goldUsable = () => p.keeps.includes('gold') && SPACES[p.space].city;
    if (!equippable().length && !goldUsable()) return;
    try {
      for (;;) {
        this.ui.usableItems = new Set([...equippable(), ...(p.weapon ? [p.weapon] : []), ...(p.armor ? [p.armor] : [])]);
        this.ui.usableKeeps = new Set(goldUsable() ? ['gold'] : []);
        this.ui.prompt('Maintenance — click gear to equip or unequip it, then end your turn.', [{ label: 'End Turn', value: 'end', key: 'Space' }]);
        this.refresh();
        const i = await this.next();
        if (i.type === 'button' && i.value === 'end') return;
        if (i.type === 'item') {
          if (p.weapon === i.id) g.unequip(p, 'weapon');
          else if (p.armor === i.id) g.unequip(p, 'armor');
          else if (!g.equip(p, i.id)) this.ui.banner('Can’t equip', ITEMS[i.id].kind === 'bag' ? 'Bag items work from your bag' : 'Wrong class or level too low', true);
        }
        if (i.type === 'keep' && i.id === 'gold') await g.useKeep(p, 'gold');
      }
    } finally {
      this.clearAffordances();
    }
  }
}

export function abilityName(id: string) {
  return ABILITIES[id].name;
}
