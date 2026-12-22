import { ABILITIES, DISCOVERIES, EVENTS, HEROES, ITEMS, MONSTERS, QUESTS, RENOWN_PER_LEVEL, RES_INFO, SPACES, WIN_VALOR } from '../game/content';
import type { Combat, Combatant, Engine } from '../game/engine';
import { LEVEL_COLORS, LEVEL_NAMES, type Phase, type PlayerState, type Potion } from '../game/types';
import { iconUrl, type IconId } from '../render/icons';
import { artUrl, hasArt, heroArtName, waitForCssArt } from '../render/art';

export type Intent =
  | { type: 'card'; id: string }
  | { type: 'item'; id: string }
  | { type: 'keep'; id: string }
  | { type: 'space'; id: string }
  | { type: 'button'; value: string };

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mask = (id: IconId) => `--m:url(${iconUrl(id, '#fff', '#fff', 64)})`;

export function heroArt(hero: string, level = 0, shifted = false) {
  return `url('${artUrl(heroArtName(hero, level, shifted))}')`;
}

/** Illustration for an event card, or null when none exists. */
export function eventArtCss(eventId: string): string | null {
  return hasArt(`evt_${eventId}`) ? `url(${artUrl(`evt_${eventId}`)})` : null;
}

/** Illustration for an ability card, or null when none exists. */
export function abilityArtCss(cardId: string): string | null {
  return hasArt(`abil_${cardId}`) ? `url(${artUrl(`abil_${cardId}`)})` : null;
}

/** Banner art for a quest card, or null when none was generated. */
export function questArtCss(questId: string): string | null {
  return hasArt(`quest_${questId}`) ? `url(${artUrl(`quest_${questId}`)})` : null;
}

/** Illustration URL for an item card, or null when none exists. */
export function itemArtUrl(itemId: string): string | null {
  return hasArt(`item_${itemId}`) ? artUrl(`item_${itemId}`) : null;
}

/** Illustration for a discovery token, or null when none exists. */
export function discoveryArtCss(discId: string): string | null {
  return hasArt(`disc_${discId}`) ? `url(${artUrl(`disc_${discId}`)})` : null;
}

export function monsterArtCss(monsterId: string) {
  const art = MONSTERS[monsterId].art;
  if (hasArt(art)) return `url(${artUrl(art)})`;
  const col = LEVEL_COLORS[MONSTERS[monsterId].level];
  return `url(${iconUrl(MONSTERS[monsterId].board ? 'crown' : 'skull', '#f6e2b5', '#c0392b', 200)}) center/46% no-repeat, radial-gradient(circle at 50% 40%, ${col}, #120b08 75%)`;
}

export class Ui {
  intents: ((i: Intent) => void) | null = null;
  playableCards = new Set<string>();
  usableItems = new Set<string>();
  usableKeeps = new Set<string>();
  humanIdx = 0;
  private logEl = $('#log');
  private bannerTimer = 0;

  constructor() {
    document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => el.setAttribute('style', mask(el.dataset.icon as IconId)));
    $('#log-toggle').addEventListener('click', () => $('#log-panel').classList.toggle('collapsed'));
    document.addEventListener('pointermove', (e) => this.moveTooltip(e.clientX, e.clientY));
  }

  emit(i: Intent) {
    this.intents?.(i);
  }

  // ---------------------------------------------------------------- full refresh
  render(g: Engine) {
    this.renderPlayers(g);
    this.renderTop(g);
    const me = g.players[this.humanIdx];
    if (me) {
      this.renderHeroCard(g, me);
      this.renderGear(g, me);
      this.renderHand(g, me);
      this.renderQuests(g, me);
    }
  }

  renderPlayers(g: Engine) {
    const el = $('#players');
    el.innerHTML = g.players.map((p) => {
      const h = HEROES[p.hero];
      const max = g.baseStats(p).hp + p.bonusHp;
      const hp = Array.from({ length: max }, (_, i) => {
        const blighted = p.blight && i === max - 1;
        const lost = i >= max - p.damage - (p.blight ? 1 : 0) && !blighted;
        return `<i class="${blighted ? 'blight' : lost ? 'lost' : ''}"></i>`;
      }).join('');
      return `<div class="plate ${g.turn === p.idx ? 'active' : ''}" style="--c:${h.color};--lc:${LEVEL_COLORS[p.level]}" data-p="${p.idx}">
        <div class="por" style="background-image:${heroArt(p.hero, p.level, p.shifted)}"><span class="lvl" title="${LEVEL_NAMES[p.level]} level"></span></div>
        <div class="nm">${esc(h.name.split(' ')[0])}<small>${p.human ? 'You' : 'Rival'} · ${LEVEL_NAMES[p.level]}</small></div>
        <div class="hp" title="Health ${max - p.damage - (p.blight ? 1 : 0)}/${max}">${hp}</div>
        <div class="valor"><span class="star">★ ${p.valor}</span><span class="vbar"><b style="width:${Math.min(100, (p.valor / WIN_VALOR) * 100)}%"></b></span><span>${WIN_VALOR}</span></div>
      </div>`;
    }).join('');
    el.querySelectorAll<HTMLElement>('.plate').forEach((plate) => {
      const p = g.players[Number(plate.dataset.p)];
      plate.addEventListener('pointerenter', () => this.showTooltip(this.playerTip(g, p)));
      plate.addEventListener('pointerleave', () => this.hideTooltip());
    });
  }

  playerTip(g: Engine, p: PlayerState) {
    const h = HEROES[p.hero];
    const s = g.baseStats(p);
    const gear = [p.weapon, p.armor].filter(Boolean).map((i) => ITEMS[i!].name).join(', ') || 'none';
    return `<b>${esc(h.name)}</b>${h.title} · ${LEVEL_NAMES[p.level]} · ${SPACES[p.space].name}<br>
      ATK ${s.atk} ${s.type} · DEF ${s.def} · DMG ${s.dmg}<br>Gear: ${esc(gear)} · Bag ${p.bag.length}<br>
      Hand ${p.hand.length} · Quests ${p.quests.length} · Renown ${p.renown}/${RENOWN_PER_LEVEL}`;
  }

  renderTop(g: Engine) {
    $('#round-num').textContent = String(g.round);
    this.setPhase(g.phase);
    const ge = $('#global-event');
    if (g.globalEvent) {
      ge.hidden = false;
      const art = eventArtCss(g.globalEvent);
      const pic = art ? `<span class="ge-art" style="background-image:${art}"></span>` : `<img src="${iconUrl('flame', '#ff8a2a', '#fff', 48)}" width="24" height="24" alt="">`;
      ge.innerHTML = `${pic}<div><b>${esc(EVENTS[g.globalEvent].name)}</b>${esc(EVENTS[g.globalEvent].text)}</div>`;
    } else ge.hidden = true;
  }

  setPhase(phase: Phase) {
    document.querySelectorAll('#phase-rail li').forEach((li) => li.classList.toggle('on', (li as HTMLElement).dataset.phase === phase));
  }

  renderHeroCard(g: Engine, p: PlayerState) {
    const h = HEROES[p.hero];
    const s = g.baseStats(p);
    const w = p.weapon ? ITEMS[p.weapon] : null;
    const a = p.armor ? ITEMS[p.armor] : null;
    const stance = p.frenzy ? g.stanceMods(p) : null;
    const last = stance ? [...g.lastingMods(p), stance] : g.lastingMods(p);
    const add = (k: 'atk' | 'def' | 'dmg') => last.reduce((n, m) => n + ((m[k] as number) ?? 0), 0);
    const atk = (w?.atk ?? s.atk) + add('atk');
    const type = last.some((m) => m.melee) ? 'melee' : w?.type ?? s.type;
    const def = (a?.def ?? s.def) + add('def');
    const form = h.form && p.shifted ? h.form : null;
    const vow = p.vow ? ABILITIES[p.vow] : null;
    const lasting = [
      form ? `<span class="lasting form" title="${esc(form.text)}">${esc(form.name)}</span>` : '',
      p.frenzy && h.stance ? `<span class="lasting frenzy" title="${esc(h.stance.text)}">${esc(h.stance.name)}</span>` : '',
      h.faith && p.lantern ? `<span class="lasting lantern" title="Faith: one combat roll of 2 becomes a 4">Lantern lit</span>` : '',
      ...g.activeAttachments(p).map((a) => `<span class="lasting attach" title="${esc(ABILITIES[a.card].text)}">${esc(ABILITIES[a.card].name)}</span>`),
      vow ? `<span class="lasting vow" title="${esc(vow.improved && p.level >= vow.improved.level ? `${vow.text} ${vow.improved.text}` : vow.text)}">Vow · ${esc(vow.name.replace(/^Vow of /, ''))}</span>` : '',
    ].join('');
    const hpLeft = g.maxHp(p) - p.damage;
    const isMine = g.turn === p.idx;
    const energy = isMine ? g.energy : 0;
    const energyMax = isMine ? Math.max(g.energy, g.rolledEnergy) : 0;
    $('#hero-card').innerHTML = `
      <div class="hc-top" style="background-image:${heroArt(p.hero, p.level, p.shifted)};--lc:${LEVEL_COLORS[p.level]}"><div class="hc-name">${esc(h.name)}<small>${LEVEL_NAMES[p.level]} ${h.title}</small></div>${lasting ? `<div class="hc-lasting">${lasting}</div>` : ''}</div>
      <div class="hc-stats">
        <div class="stat" title="Attack (${type})"><i style="${mask(type === 'ranged' ? 'bow' : 'sword')}"></i><b>${atk}</b><span>${type === 'ranged' ? 'Ranged' : 'Melee'}</span></div>
        <div class="stat" title="Defense"><i style="${mask('shield')}"></i><b>${def}</b><span>Def</span></div>
        <div class="stat" title="Damage"><i style="${mask('flame')}"></i><b>${s.dmg + add('dmg')}</b><span>Dmg</span></div>
        <div class="stat" title="Health"><i style="${mask('heart')}"></i><b>${hpLeft}</b><span>of ${g.maxHp(p)}</span></div>
      </div>
      <div class="hc-res">
        <span class="energy" title="Energy this turn">${Array.from({ length: Math.max(3, energyMax) }, (_, i) => `<i style="${mask('energy')}" class="${i < energy ? '' : 'spent'}"></i>`).join('')}</span>
        ${isMine && g.phase === 'movement' ? `<span class="moves">${g.moveLeft} move</span>` : `<span class="renown" title="Renown: defeat ${RENOWN_PER_LEVEL} foes of your level to level up">Renown ${p.renown}/${RENOWN_PER_LEVEL}</span>`}
      </div>`;
  }

  itemHtml(g: Engine, p: PlayerState, id: string, equipped: boolean) {
    const it = ITEMS[id];
    const icon: IconId = it.kind === 'weapon' ? (it.type === 'ranged' ? 'bow' : 'sword') : it.kind === 'armor' ? 'shield' : 'bag';
    const val = it.kind === 'weapon' ? `${it.atk}` : it.kind === 'armor' ? `${it.def}` : '';
    const pots = it.potions.map((pt) => `<i class="pot-${pt}"></i>`).join('');
    const art = itemArtUrl(id);
    const cls = ['item', art ? 'has-art' : '', equipped ? 'equipped' : '', this.usableItems.has(id) ? 'usable' : ''].join(' ');
    void g;
    void p;
    return `<div class="${cls}" style="--lc:${LEVEL_COLORS[it.level]}" data-item="${id}" tabindex="0"><img src="${art ?? iconUrl(icon, '#f3e2b0', '#c0392b', 52)}"${art ? ' class="art"' : ''} alt=""><b>${esc(it.name)}</b><span>${val}</span><div class="pots">${pots}</div></div>`;
  }

  renderGear(g: Engine, p: PlayerState) {
    const slot = (label: string) => `<div class="slot">${label}</div>`;
    const keeps = p.keeps.map((k) => `<button class="keep${discoveryArtCss(k) ? ' has-art' : ''} ${this.usableKeeps.has(k) ? 'usable' : ''}" data-keep="${k}" style="background-image:${discoveryArtCss(k) ?? `url(${iconUrl(DISCOVERIES[k].icon as IconId, '#f3e2b0', '#c0392b', 64)})`}" aria-label="${esc(DISCOVERIES[k].name)}"></button>`).join('');
    $('#gear').innerHTML = `
      ${p.weapon ? this.itemHtml(g, p, p.weapon, true) : slot('Weapon')}
      ${p.armor ? this.itemHtml(g, p, p.armor, true) : slot('Armor')}
      <div class="bag-strip">${p.bag.map((b) => this.itemHtml(g, p, b, false)).join('')}</div>
      ${keeps ? `<div class="keeps bag-strip">${keeps}</div>` : ''}`;
    $('#gear').querySelectorAll<HTMLElement>('[data-item]').forEach((el) => {
      const id = el.dataset.item!;
      el.addEventListener('click', () => this.emit({ type: 'item', id }));
      el.addEventListener('pointerenter', () => this.showTooltip(this.itemTip(g, p, id)));
      el.addEventListener('pointerleave', () => this.hideTooltip());
    });
    $('#gear').querySelectorAll<HTMLElement>('[data-keep]').forEach((el) => {
      const id = el.dataset.keep!;
      el.addEventListener('click', () => this.emit({ type: 'keep', id }));
      el.addEventListener('pointerenter', () => this.showTooltip(`<b>${esc(DISCOVERIES[id].name)}</b>${esc(DISCOVERIES[id].text)}`));
      el.addEventListener('pointerleave', () => this.hideTooltip());
    });
  }

  itemTip(g: Engine, p: PlayerState, id: string) {
    const it = ITEMS[id];
    const stat = it.kind === 'weapon' ? `${it.type} attack ${it.atk}` : it.kind === 'armor' ? `defense ${it.def}` : 'bag item';
    const pw = it.power ? `<br><i>${esc(it.power.text)}</i>` : '';
    const usable = it.kind !== 'bag' ? (g.canEquip(p, id) ? '' : `<br><span style="color:#f2a08f">Can't equip (${it.level > p.level ? 'level too low' : 'wrong class'})</span>`) : '';
    const pots = it.potions.map((x) => ({ health: 'Health: heal 1 (move phase)', mana: 'Mana: +1 energy', swift: 'Swiftness: +1 move (move phase)' })[x]).join('<br>');
    return `<b>${esc(it.name)}</b><span class="tl" style="background:${LEVEL_COLORS[it.level]}"></span>${LEVEL_NAMES[it.level]} ${it.tag ?? ''} ${it.kind} · ${stat}${pw}${usable}<br><small>Discard as potion —<br>${pots}</small>`;
  }

  cardHtml(p: PlayerState, card: string, i: number, n: number) {
    const c = ABILITIES[card];
    const h = HEROES[p.hero];
    const cost = c.cost ? Array.from({ length: c.cost }, () => `<i style="${mask('energy')}"></i>`).join('') : '<span class="free">FREE</span>';
    const imp = c.improved
      ? `<div class="imp ${p.level >= c.improved.level ? '' : 'locked'}" style="--ic:${LEVEL_COLORS[c.improved.level]}"><b>${LEVEL_NAMES[c.improved.level]}+:</b> ${esc(c.improved.text)}</div>` : '';
    const mid = (n - 1) / 2;
    const rot = n > 1 ? (i - mid) * Math.min(4, 22 / n) : 0;
    const lift = Math.abs(i - mid) * Math.abs(i - mid) * 1.6;
    const cls = this.playableCards.has(card) ? 'playable' : this.playableCards.size ? 'dim' : '';
    const art = abilityArtCss(card);
    return `<div class="acard ${cls}${art ? ' has-art' : ''}" data-card="${card}" style="--rot:${rot}deg;margin-top:${lift}px;animation-delay:${i * 0.04}s" tabindex="0">
      <div class="cn">${esc(c.name)}</div><div class="cost">${cost}</div>
      <div class="tm"><i style="${mask(c.timing === 'move' ? 'boot' : 'sword')}"></i>${c.timing === 'move' ? 'Movement' : 'Combat'}</div>${art ? `<div class="art" style="background-image:${art}"></div>` : ''}
      <div class="tx">${esc(c.text)}</div>${imp}<i class="sig" style="${mask(h.faction === 'covenant' ? 'shield' : 'flame')}"></i></div>`;
  }

  private lastHandKey = '';
  renderHand(g: Engine, p: PlayerState) {
    const key = p.hand.join(',') + '|' + [...this.playableCards].join(',') + '|' + p.level;
    if (key === this.lastHandKey) return;
    this.lastHandKey = key;
    const hand = $('#hand');
    hand.innerHTML = p.hand.map((c, i) => this.cardHtml(p, c, i, p.hand.length)).join('');
    this.fitHand();
    hand.querySelectorAll<HTMLElement>('.acard').forEach((el) => {
      this.bindCardZoom(el);
      el.addEventListener('click', (e) => {
        if (this.zoomSwallowClick) { this.zoomSwallowClick = false; e.preventDefault(); return; }
        if (el.classList.contains('playable')) this.emit({ type: 'card', id: el.dataset.card! });
      });
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && el.classList.contains('playable')) this.emit({ type: 'card', id: el.dataset.card! });
      });
    });
    void g;
  }

  private zoomSwallowClick = false;
  /** Touch-and-hold (or click-and-hold) a hand card to see it enlarged; releasing hides it and does not play the card. */
  private bindCardZoom(el: HTMLElement) {
    let timer = 0;
    let x0 = 0;
    let y0 = 0;
    const cancel = () => { window.clearTimeout(timer); timer = 0; };
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      x0 = e.clientX; y0 = e.clientY;
      cancel();
      timer = window.setTimeout(() => {
        timer = 0;
        this.zoomSwallowClick = true;
        this.showCardZoom(el);
        const end = () => {
          this.hideCardZoom();
          window.removeEventListener('pointerup', end);
          window.removeEventListener('pointercancel', end);
          // a click may or may not follow the release; forget the swallow flag soon after
          window.setTimeout(() => { this.zoomSwallowClick = false; }, 350);
        };
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
      }, 380);
    });
    el.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
  }

  private showCardZoom(card: HTMLElement) {
    let layer = document.getElementById('card-zoom');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'card-zoom';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    const clone = card.cloneNode(true) as HTMLElement;
    clone.classList.remove('dim');
    clone.removeAttribute('tabindex');
    clone.style.cssText = '';
    layer.replaceChildren(clone);
    // the preview card has its own roomier layout; scale it to fill most of the screen
    const scale = Math.min((window.innerWidth * 0.8) / clone.offsetWidth, (window.innerHeight * 0.62) / clone.offsetHeight, 2.6);
    clone.style.setProperty('--zoom', String(scale));
    layer.classList.add('show');
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
  }

  private hideCardZoom() {
    document.getElementById('card-zoom')?.classList.remove('show');
  }

  /** Overlap cards so the whole hand fits the space beside the hero card and gear. */
  fitHand() {
    const wrap = document.querySelector<HTMLElement>('#hand-wrap');
    const cards = [...document.querySelectorAll<HTMLElement>('#hand .acard')];
    if (!wrap || !cards.length) return;
    const cw = cards[0].offsetWidth;
    const avail = wrap.clientWidth - 24;
    const n = cards.length;
    // phones: barely overlap so every title stays readable; the hand row scrolls sideways instead
    const narrow = window.innerWidth <= 520;
    const m = narrow ? Math.max(-3, Math.min(4, (avail - n * cw) / (2 * n))) : Math.max(-cw * 0.4, Math.min(-10, (avail - n * cw) / (2 * n)));
    for (const c of cards) c.style.margin = `${c.style.marginTop || '0px'} ${m}px 0`;
  }

  renderQuests(g: Engine, p: PlayerState) {
    $('#quest-list').innerHTML = p.quests.map((qi) => {
      const q = QUESTS[qi.id];
      let prog = '';
      if (q.req.type === 'defeat') prog = ` (${qi.progress}/${q.req.count})`;
      if (q.req.type === 'collect' && qi.collected) prog = ' ✓';
      const reward = q.reward ? ` · ${q.reward.item !== undefined ? 'item' : q.reward.draw ? `+${q.reward.draw} cards` : 'level'}` : '';
      const ready = g.questDone({ ...p, space: p.space }, qi);
      const art = questArtCss(qi.id);
      // A url() inside a custom property resolves against the stylesheet, so make it absolute.
      const look = art ? ` has-art" style="--qa:${art.replace(/url\((.*)\)/, (_m, u) => `url(${new URL(u, location.href).href})`)}` : '';
      return `<div class="quest ${ready ? 'done-ready' : ''}${look}"><span class="qv">★${q.valor}</span><b>${esc(q.name)}</b><p>${esc(q.text)}${prog}${reward}</p></div>`;
    }).join('') + (p.completed.length ? `<p style="margin:2px 0 0;font-size:.7rem;color:var(--ink-dim)">Completed: ${p.completed.length}</p>` : '');
  }

  // ---------------------------------------------------------------- prompt & modal
  prompt(text: string, buttons: { label: string; value: string; style?: 'alt' | 'danger'; key?: string; disabled?: boolean }[] = []) {
    const el = $('#prompt');
    el.hidden = false;
    $('#prompt-text').innerHTML = text;
    const btns = $('#prompt-btns');
    btns.innerHTML = buttons.map((b) => `<button class="act-btn ${b.style ?? ''}" data-v="${esc(b.value)}" ${b.disabled ? 'disabled' : ''}>${esc(b.label)}${b.key ? `<span class="k">${b.key}</span>` : ''}</button>`).join('');
    btns.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => this.emit({ type: 'button', value: b.dataset.v! })));
  }

  hidePrompt() {
    $('#prompt').hidden = true;
  }

  modal<T>(title: string, options: { label: string; value: T; detail?: string }[]): Promise<T> {
    return new Promise((resolve) => {
      const m = $('#modal');
      m.hidden = false;
      $('#modal-title').textContent = title;
      $('#modal-body').innerHTML = `<div class="choices">${options.map((o, i) => `<button class="choice" data-i="${i}"><b>${esc(o.label)}</b>${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</button>`).join('')}</div>`;
      m.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) => b.addEventListener('click', () => {
        m.hidden = true;
        resolve(options[Number(b.dataset.i)].value);
      }));
      m.querySelector<HTMLButtonElement>('.choice')?.focus();
    });
  }

  infoModal(title: string, html: string, buttons: { label: string; value: string; style?: string }[] = [{ label: 'Close', value: 'close' }]): Promise<string> {
    return new Promise((resolve) => {
      const m = $('#modal');
      m.hidden = false;
      $('#modal-title').textContent = title;
      $('#modal-body').innerHTML = `${html}<div class="menu-btns">${buttons.map((b) => `<button class="act-btn ${b.style ?? ''}" data-v="${b.value}">${esc(b.label)}</button>`).join('')}</div>`;
      m.querySelectorAll<HTMLButtonElement>('.menu-btns button').forEach((b) => b.addEventListener('click', () => {
        m.hidden = true;
        resolve(b.dataset.v!);
      }));
    });
  }

  // ---------------------------------------------------------------- feedback
  banner(text: string, sub = '', bad = false) {
    const el = $('#banner');
    el.innerHTML = `<div class="bn ${bad ? 'bad' : ''}">${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (el.innerHTML = ''), 2300);
  }

  log(text: string, kind = 'info') {
    const li = document.createElement('li');
    li.className = kind;
    li.textContent = text;
    this.logEl.appendChild(li);
    while (this.logEl.children.length > 80) this.logEl.firstElementChild!.remove();
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  clearLog() {
    this.logEl.innerHTML = '';
  }

  async reveal(kind: string, title: string, text: string, opts: { icon?: IconId; art?: string; artPos?: string; wide?: boolean; color?: string } = {}, ms = 1700): Promise<void> {
    // Never flash an empty frame: give the illustration a moment to arrive before showing the card.
    await waitForCssArt(opts.art);
    const el = $('#reveal');
    el.hidden = false;
    const media = opts.art ? `<div class="ri art${opts.wide ? ' wide' : ''}" style="background:${opts.art};background-size:cover;background-position:${opts.artPos ?? '50% 25%'}"></div>` : `<div class="ri"><img src="${iconUrl(opts.icon ?? 'star', '#3b2615', '#c0392b', 160)}" alt=""></div>`;
    el.innerHTML = `<div class="rcard" style="--c:${opts.color ?? '#7a4e1d'}"><div class="rk">${esc(kind)}</div>${media}<h4>${esc(title)}</h4><p>${esc(text)}</p></div>`;
    return new Promise((resolve) => {
      setTimeout(() => {
        el.firstElementChild?.classList.add('out');
        setTimeout(() => {
          el.hidden = true;
          resolve();
        }, 330);
      }, ms);
    });
  }

  floatText(text: string, x: number, y: number, cls = '') {
    const d = document.createElement('div');
    d.className = `dmg-float ${cls}`;
    d.textContent = text;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    $('#float-layer').appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  showTooltip(html: string) {
    const t = $('#tooltip');
    t.innerHTML = html;
    t.hidden = false;
  }

  hideTooltip() {
    $('#tooltip').hidden = true;
  }

  private moveTooltip(x: number, y: number) {
    const t = $('#tooltip');
    if (t.hidden) return;
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    t.style.left = `${Math.min(window.innerWidth - w - 8, x + 16)}px`;
    t.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y - h - 12))}px`;
  }

  spaceTip(g: Engine, id: string) {
    const s = SPACES[id];
    const res = s.res ? `<br>${RES_INFO[s.res].name}: ${RES_INFO[s.res].text}` : '';
    const disc = g.discoveries[id]?.length ? `<br>${g.discoveries[id].length} hidden discover${g.discoveries[id].length > 1 ? 'ies' : 'y'}` : '';
    const u = g.undefeated.find((x) => x && x.space === id);
    const und = u ? `<br><span style="color:${u.aggro ? '#ff8f78' : '#ffd36e'}">${MONSTERS[u.monster].name} lurks here${u.aggro ? ' (aggro — blocks movement)' : ''}</span>` : '';
    const board = s.board ? `<br><span style="color:#ffb0a0">Lair: ${MONSTERS[s.board].name}</span>` : '';
    const loc = g.locationEvents[id] ? `<br><span style="color:#ff9c7a">${EVENTS[g.locationEvents[id]].name}</span>` : '';
    const who = g.players.filter((p) => p.space === id).map((p) => HEROES[p.hero].name.split(' ')[0]).join(', ');
    const tag = s.city ? 'City · safe haven' : `${LEVEL_NAMES[s.level]} zone`;
    return `<b>${esc(s.name)}</b><span class="tl" style="background:${LEVEL_COLORS[s.level]}"></span>${tag}${res}${disc}${und}${board}${loc}${who ? `<br>Here: ${esc(who)}` : ''}`;
  }

  // ---------------------------------------------------------------- combat overlay
  combatantHtml(g: Engine, c: Combat, x: Combatant) {
    const e = g.eff(x, c);
    let color = '#d8ab5a';
    let sub = '';
    let power = '';
    let hp = '';
    if (x.hero) {
      const h = HEROES[x.hero.hero];
      color = h.color;
      sub = `${LEVEL_NAMES[x.hero.level]} ${h.title}${x.side === 'd' ? ' · Defender' : ''}`;
      const w = x.hero.weapon && g.canEquip(x.hero, x.hero.weapon) ? ITEMS[x.hero.weapon] : null;
      if (w?.power && 'faces' in w.power) power = `${w.name}: ${w.power.text}`;
      const max = g.maxHp(x.hero);
      hp = `<div class="hp">${Array.from({ length: max }, (_, i) => `<i class="${i >= max - x.hero!.damage ? 'lost' : ''}"></i>`).join('')}</div>`;
    } else {
      const m = x.monster!;
      color = LEVEL_COLORS[m.level];
      sub = `${LEVEL_NAMES[m.level]} ${m.board ? 'Lair Boss' : 'Encounter'}${m.aggro ? ' · Aggro' : ''}`;
      if (m.power) power = m.power.text;
    }
    const mods = x.mods.filter((m) => !('shield' in m && m.shield! < 0)).map((m) => this.modsLabel(m as Record<string, unknown>)).filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('');
    return `<div class="cname">${esc(x.name)}<small style="color:${color}">${esc(sub)}</small></div>
      ${c.stage !== 'pre' ? `<div class="croll" title="Combat roll">${x.face === 6 ? '★' : x.face}</div>` : ''}
      <div class="cstats">
        <div class="stat"><i style="${mask(e.type === 'ranged' ? 'bow' : 'sword')}"></i><b>${e.atk}</b><span>${e.type}</span></div>
        <div class="stat"><i style="${mask('shield')}"></i><b>${e.def}</b><span>Def</span></div>
        <div class="stat"><i style="${mask('flame')}"></i><b>${e.dmg}</b><span>Dmg</span></div>
        <div class="stat"><i style="${mask('heart')}"></i><b>${x.monster ? 1 : g.maxHp(x.hero!) - x.hero!.damage}</b><span>HP</span></div>
      </div>${hp}
      ${power ? `<div class="cpower ${x.powerFired && x.powerText ? 'fired' : ''}">⚡ ${esc(power)}</div>` : ''}
      <div class="mods">${mods}</div>`;
  }

  modsLabel(m: Record<string, unknown>): string {
    const parts: string[] = [];
    if (m.replace) parts.push(`${(m.replace as { type: string; atk: number }).type} ${(m.replace as { atk: number }).atk}`);
    if (m.atk) parts.push(`${(m.atk as number) > 0 ? '+' : ''}${m.atk} atk`);
    if (m.def) parts.push(`${(m.def as number) > 0 ? '+' : ''}${m.def} def`);
    if (m.dmg) parts.push(`+${m.dmg} dmg`);
    if (m.shield) parts.push(`ward ${m.shield}`);
    if (m.enemyAtk) parts.push(`foe ${m.enemyAtk} atk`);
    if (m.enemyDef) parts.push(`foe ${m.enemyDef} def`);
    if (m.ranged) parts.push('ranged');
    if (m.firstStrike) parts.push('first strike');
    if (m.cancelEnemyPower) parts.push('cancel power');
    return parts.join(', ');
  }

  showCombat(g: Engine, c: Combat, boss = false) {
    const el = $('#combat');
    el.hidden = false;
    el.classList.toggle('boss', boss);
    $('#boss-title').innerHTML = boss ? `${esc(c.d.name)}<small>Lair Boss</small>` : '';
    document.body.classList.add('in-combat');
    $('#cb-steps').innerHTML = '';
    $('#cb-result').textContent = '';
    $('#cb-result').className = '';
    this.updateCombat(g, c);
  }

  updateCombat(g: Engine, c: Combat) {
    for (const x of [c.a, c.d]) {
      const el = $(x.side === 'a' ? '#cb-a' : '#cb-d');
      el.innerHTML = this.combatantHtml(g, c, x);
      el.style.setProperty('--c', x.hero ? HEROES[x.hero.hero].color : LEVEL_COLORS[x.monster!.level]);
      el.classList.toggle('down', x.defeated);
    }
  }

  combatStep(text: string, cls: string) {
    const li = document.createElement('li');
    li.className = cls;
    li.innerHTML = text;
    $('#cb-steps').appendChild(li);
  }

  /** Numbers rise from the figure on the stage; the plate shakes with it. */
  combatHit(side: 'a' | 'd', dmg: number, hit: boolean) {
    const el = $(side === 'a' ? '#cb-a' : '#cb-d');
    if (hit && dmg > 0) {
      el.classList.remove('hit');
      void el.offsetWidth;
      el.classList.add('hit');
    }
    const portrait = window.innerWidth / window.innerHeight < 0.9;
    const x = window.innerWidth * (portrait ? (side === 'a' ? 0.27 : 0.73) : side === 'a' ? 0.4 : 0.6);
    const y = window.innerHeight * (portrait ? 0.15 : 0.27);
    this.floatText(hit ? (dmg > 0 ? `-${dmg}` : 'Warded') : 'Miss', x, y, hit && dmg > 0 ? '' : 'miss');
  }

  combatResult(c: Combat) {
    const el = $('#cb-result');
    const humanA = c.a.hero?.idx === this.humanIdx;
    const humanD = c.d.hero?.idx === this.humanIdx;
    const map = { won: humanD ? 'Defeated' : 'Victory', lost: humanD ? 'Victory' : 'Defeated', draw: 'Standoff', both: 'Mutual Ruin' };
    let label = map[c.result!];
    if (!humanA && !humanD) label = { won: `${c.a.name.split(' ')[0]} wins`, lost: `${c.d.name.split(' ')[0]} wins`, draw: 'Standoff', both: 'Mutual Ruin' }[c.result!];
    el.textContent = label;
    const cls = c.result === 'won' ? (humanD ? 'lost' : 'won') : c.result === 'lost' ? (humanD ? 'won' : 'lost') : c.result!;
    el.className = cls;
  }

  hideCombat() {
    $('#combat').hidden = true;
    document.body.classList.remove('in-combat');
  }

  combatHtmlAvailable() {
    return !$('#combat').hidden;
  }

  potionLabel(p: Potion) {
    return { health: 'Health potion (heal 1)', mana: 'Mana potion (+1 energy)', swift: 'Swiftness potion (+1 move)' }[p];
  }
}
