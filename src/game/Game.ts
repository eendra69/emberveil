import { preloadAllArt } from '../render/art';
import { AiController } from './ai';
import { ABILITIES, DISCOVERIES, EVENTS, HEROES, HERO_IDS, ITEMS, MONSTERS, QUESTS, RES_INFO, SPACES, WIN_VALOR } from './content';
import { Engine, type FxEvent } from './engine';
import { LEVEL_COLORS, LEVEL_NAMES } from './types';
import { BoardView } from '../render/BoardView';
import { DiceLayer } from '../render/DiceLayer';
import { iconUrl, type IconId } from '../render/icons';
import { Sfx } from '../audio/Sfx';
import { Ui, abilityArtCss, discoveryArtCss, eventArtCss, heroArt, itemArtUrl, monsterArtCss, questArtCss } from '../ui/Ui';
import { Aborted, HumanController } from '../ui/HumanController';
import { RULES_HTML } from '../ui/rules';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;


export class Game {
  readonly view: BoardView;
  readonly dice: DiceLayer;
  readonly ui = new Ui();
  readonly sfx = new Sfx();
  engine: Engine | null = null;
  human: HumanController | null = null;
  private token = 0;
  private last = performance.now();
  private frame = 0;
  private fpsAvg = 60;
  private paused = false;
  private pauseResolvers: (() => void)[] = [];
  private speed = 1; // 1 normal, 2 swift
  private pickedHero = 'kaelen';
  private rivals = 3;
  private autoHuman = false;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private screenshotPause = false;
  private hookSeed = 7;
  private titleShown = true;

  constructor() {
    this.view = new BoardView($('#board-canvas') as HTMLCanvasElement);
    this.dice = new DiceLayer($('#dice-canvas') as HTMLCanvasElement);
    this.view.onHover = (space) => {
      if (space && this.engine) this.ui.showTooltip(this.ui.spaceTip(this.engine, space));
      else this.ui.hideTooltip();
    };
    this.view.onPick = (space) => {
      this.sfx.play('click');
      this.ui.emit({ type: 'space', id: space });
    };
    this.ui.intents = (i) => this.human?.push(i);
    this.bindSystem();
    this.installHooks();
    window.setInterval(() => this.publishDiagnostics(), 400);
    window.addEventListener('resize', () => this.ui.fitHand());
  }

  async boot() {
    const bar = $('#title-loading .bar i');
    await this.view.load((f) => (bar.style.width = `${Math.round(f * 100)}%`));
    if (window.matchMedia('(max-width: 820px), (pointer: coarse)').matches) this.view.setQuality('low');
    this.loop();
    this.buildTitle();
    $('#title-loading').hidden = true;
    $('#title-setup').hidden = false;    // Fetch the remaining illustrations in the background while the player picks a hero.
    preloadAllArt();
  }

  // ---------------------------------------------------------------- frame loop
  private loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame++;
    this.fpsAvg = this.fpsAvg * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    this.view.resize();
    this.dice.resize();
    if (!this.screenshotPause) {
      this.view.update(this.reducedMotion ? dt * 0.5 : dt);
      this.dice.update(dt);
    }
    if (!this.titleShown) this.view.render();
    this.dice.render();
    requestAnimationFrame(this.loop);
  };

  // ---------------------------------------------------------------- title / setup
  private buildTitle() {
    const picks = $('#hero-picks');
    picks.classList.toggle('many', HERO_IDS.length > 4);
    picks.style.setProperty('--cols', String(Math.max(4, Math.ceil(HERO_IDS.length / 2))));
    picks.innerHTML = HERO_IDS.map((id) => {
      const h = HEROES[id];
      const s = h.stats[0];
      return `<button class="hpick ${id === this.pickedHero ? 'on' : ''}" data-h="${id}" style="--c:${h.color}">
        <span class="faction ${h.faction}">${h.faction === 'covenant' ? 'Dawnward Covenant' : 'Ashen Pact'}</span>
        <div class="art" style="background-image:${heroArt(id)}"></div>
        <div class="info"><small>${h.title}</small><b>${h.name}</b><p>${h.blurb}</p>
        <div class="row"><span>❤ ${s.hp}</span><span>${s.type === 'ranged' ? '🏹' : '⚔'} ${s.atk}</span><span>🛡 ${s.def}</span></div></div></button>`;
    }).join('');
    picks.querySelectorAll<HTMLButtonElement>('.hpick').forEach((b) => b.addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.play('card');
      this.pickedHero = b.dataset.h!;
      picks.querySelectorAll('.hpick').forEach((x) => x.classList.toggle('on', x === b));
    }));
    const seg = (sel: string, cb: (v: number) => void) => {
      const el = $(sel);
      el.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
        this.sfx.unlock();
        this.sfx.play('click');
        el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        cb(Number(b.dataset.v));
      }));
    };
    seg('#rival-seg', (v) => (this.rivals = v));
    seg('#speed-seg', (v) => (this.speed = v));
    $('#btn-start').addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.play('levelUp');
      this.sfx.startMusic();
      void this.startGame(this.pickedHero, this.rivals, (Math.random() * 1e9) | 0);
    });
    $('#btn-rules').addEventListener('click', () => {
      this.sfx.unlock();
      void this.ui.infoModal('How to play Emberveil', RULES_HTML);
    });
  }

  async startGame(hero: string, rivals: number, seed: number) {
    this.abortCurrent();
    const my = ++this.token;
    const others = HERO_IDS.filter((h) => h !== hero);
    // deterministic rival pick by seed (Fisher–Yates on a small LCG)
    let r = seed >>> 0 || 1;
    for (let i = others.length - 1; i > 0; i--) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
      const j = r % (i + 1);
      [others[i], others[j]] = [others[j], others[i]];
    }
    const order = [hero, ...others.slice(0, rivals)];
    const g = new Engine(seed, order, 0);
    this.engine = g;
    this.ui.humanIdx = 0;
    this.ui.clearLog();
    this.human = new HumanController(this.ui, this.view, () => this.refresh());
    g.controllers = order.map((_, i) => (i === 0 && !this.autoHuman ? this.human! : new AiController((ms) => this.wait(ms, my))));
    g.presenter = { fx: (e) => this.present(e, my) };
    $('#title-screen').hidden = true;
    this.titleShown = false;
    $('#end-screen').hidden = true;
    $('#hud').hidden = false;
    this.view.setPlayers(order.map((h, idx) => ({ idx, hero: h, color: HEROES[h].color })), order.map(() => 'highmere'));
    try {
      await g.setup();
      this.view.setPlayers(order.map((h, idx) => ({ idx, hero: h, color: HEROES[h].color })), g.players.map((p) => p.space));
      this.view.setDiscoveries(g.discoveries);
      this.view.setUndefeated(g.undefeated);
      this.view.setLocationEvents(g.locationEvents);
      this.refresh();
      this.view.resetView();
      this.ui.banner('The Realm Awaits', `First to ${WIN_VALOR} valor wins`);
      this.ui.log(`A new adventure begins. ${HEROES[hero].name} sets out from ${SPACES[g.players[0].space].name}.`, 'epic');
      await this.wait(1600, my);
      await g.run(2000);
    } catch (err) {
      if (!(err instanceof Aborted)) {
        console.error(err);
        throw err;
      }
    }
  }

  private abortCurrent() {
    this.token++;
    if (this.engine) this.engine.stopped = true;
    this.human?.abort();
    $('#modal').hidden = true;
    this.ui.hideCombat();
    this.ui.hidePrompt();
    this.dice.clear();
    this.paused = false;
    this.pauseResolvers.splice(0).forEach((r) => r());
  }

  private refresh() {
    if (!this.engine) return;
    this.ui.render(this.engine);
    const me = this.engine.players[0];
    const targets: { space: string; color: string }[] = [];
    for (const qi of me.quests) {
      const r = QUESTS[qi.id].req;
      if ((r.type === 'travel' || r.type === 'collect') && !qi.collected) targets.push({ space: r.space, color: '#ffd34d' });
      if (r.type === 'slay') {
        const s = Object.values(SPACES).find((x) => x.board === r.monster);
        if (s) targets.push({ space: s.id, color: '#ff9a6a' });
      }
    }
    this.view.setQuestMarkers(targets);
  }

  // ---------------------------------------------------------------- pacing
  private aiTurn() {
    return !!this.engine && !this.engine.active.human;
  }

  private async wait(ms: number, token: number) {
    if (token !== this.token) throw new Aborted();
    const scaled = this.aiTurn() ? ms / this.speed : ms;
    await new Promise((r) => setTimeout(r, scaled));
    while (this.paused) await new Promise<void>((r) => this.pauseResolvers.push(r));
    if (token !== this.token) throw new Aborted();
  }

  private reveal(...args: Parameters<Ui['reveal']>) {
    // Swift pace shortens reveals, but never below what can still be read.
    if (this.aiTurn() && typeof args[4] === 'number') args[4] = Math.max(700, args[4] / this.speed);
    return this.ui.reveal(...args);
  }

  private name(idx: number) {
    return HEROES[this.engine!.players[idx].hero].name.split(' ')[0];
  }

  // ---------------------------------------------------------------- presenter
  private async present(e: FxEvent, token: number) {
    if (token !== this.token) throw new Aborted();
    const g = this.engine!;
    const W = (ms: number) => this.wait(ms, token);
    const isMe = (idx: number) => idx === 0;
    switch (e.t) {
      case 'formChanged':
        this.view.setFigureForm(e.p, g.players[e.p].shifted);
        this.refresh();
        this.sfx.play('card');
        break;
      case 'turnStart': {
        this.view.setActive(e.p);
        this.view.focus(g.players[e.p].space, 17);
        this.refresh();
        this.sfx.play('turn');
        this.ui.banner(isMe(e.p) ? 'Your Turn' : `${this.name(e.p)}’s Turn`, `Round ${g.round}`);
        await W(isMe(e.p) ? 900 : 700);
        break;
      }
      case 'phase':
        this.ui.setPhase(e.phase);
        if (e.phase === 'exploration') this.dice.clear();
        break;
      case 'moveRoll':
        this.sfx.play('dice');
        await this.dice.roll([{ kind: 'move', value: e.face }], 'low', this.aiTurn() ? this.speed : 1);
        this.sfx.play('diceLand');
        this.ui.log(`${this.name(e.p)} rolls ${e.move} movement and ${e.energy} energy.`);
        this.refresh();
        await W(350);
        break;
      case 'move':
        await this.view.moveFigure(e.p, e.path, this.aiTurn() ? 0.3 / this.speed : 0.3, (s) => {
          this.sfx.play('step');
          this.view.focus(s);
        });
        break;
      case 'teleport':
        this.sfx.play('whoosh');
        await this.view.teleport(e.p, e.to, e.kind);
        this.view.setFigureForm(e.p, g.players[e.p].shifted);
        break;
      case 'discoveryReveal': {
        const d = DISCOVERIES[e.disc];
        this.view.burst('discovery', this.view.figurePosition(e.p));
        this.sfx.play(d.keep ? 'reveal' : 'bad');
        this.view.setDiscoveries(g.discoveries);
        await this.reveal(d.keep ? 'Discovery · Keep' : 'Discovery', d.name, d.text, { ...(discoveryArtCss(e.disc) ? { art: discoveryArtCss(e.disc)!, artPos: '50% 50%' } : { icon: d.icon as IconId }), color: d.keep ? '#2f6d5f' : '#8f2a1c' }, isMe(e.p) ? 1700 : 1100);
        break;
      }
      case 'discoveryPlaced':
      case 'discoveryRemoved':
        this.view.setDiscoveries(g.discoveries);
        if (e.t === 'discoveryPlaced') this.view.burst('discovery', e.space, 0.6);
        break;
      case 'resource': {
        const res = SPACES[e.space].res!;
        this.sfx.play(res === 'healSmall' || res === 'healLarge' ? 'heal' : 'card');
        this.ui.log(`${this.name(e.p)} uses the ${RES_INFO[res].name} at ${SPACES[e.space].name}.`);
        this.ui.banner(RES_INFO[res].name, RES_INFO[res].text);
        await W(500);
        break;
      }
      case 'heal': {
        this.sfx.play('heal');
        this.view.burst('heal', this.view.figurePosition(e.p));
        this.refresh();
        await W(250);
        break;
      }
      case 'damage':
        if (!g.combat) {
          this.sfx.play('hit');
          this.view.burst('damage', this.view.figurePosition(e.p));
        }
        this.refresh();
        break;
      case 'draw':
        this.sfx.play('card');
        this.refresh();
        break;
      case 'cardPlayed': {
        this.sfx.play('cardPlay');
        const c = ABILITIES[e.card];
        if (!isMe(e.p)) {
          const p = g.players[e.p];
          // Rivals' cards are the player's only read on a fight they are not in: hold them long enough to read,
          // and finish one before the next can replace it.
          const art = abilityArtCss(e.card);
          await this.reveal(`${this.name(e.p)} plays`, c.name, c.text,
            art ? { art, artPos: '50% 50%', wide: true, color: HEROES[p.hero].color } : { art: heroArt(p.hero, p.level), color: HEROES[p.hero].color }, 1600);
        }
        if (g.combat) this.ui.updateCombat(g, g.combat);
        this.refresh();
        break;
      }
      case 'potion':
        this.sfx.play('heal');
        this.refresh();
        break;
      case 'event': {
        const ev = EVENTS[e.event];
        this.sfx.play('event');
        this.view.burst('event', this.view.figurePosition(e.p));
        const ea = eventArtCss(e.event);
        await this.reveal(`${ev.kind} event`, ev.name, ev.text,
          ea ? { art: ea, artPos: '50% 45%', color: '#9a3b17' } : { icon: 'flame', color: '#9a3b17' }, 1800);
        break;
      }
      case 'combatStart':
        this.sfx.play('whoosh');
        this.ui.showCombat(g, e.c);
        this.view.burst('event', e.c.space, 0.5);
        await W(700);
        break;
      case 'combatRoll': {
        this.sfx.play('dice');
        const sides = [e.c.a, e.c.d];
        await this.dice.roll(sides.map((s, i) => ({ kind: i === 0 ? 'red' : 'black', value: s.face })), 'center', this.aiTurn() ? this.speed : 1);
        this.sfx.play('diceLand');
        this.ui.updateCombat(g, e.c);
        await W(300);
        break;
      }
      case 'combatPower':
        this.sfx.play('power');
        this.ui.combatStep(`⚡ ${e.side === 'a' ? e.c.a.name.split(' ')[0] : e.c.d.name.split(',')[0]}: ${e.text}`, 'pw');
        this.ui.updateCombat(g, e.c);
        await W(650);
        break;
      case 'combatStrike': {
        const who = (e.side === 'a' ? e.c.a : e.c.d).name.split(/[ ,]/)[0];
        const label = e.step === 'ranged' ? 'Ranged' : 'Melee';
        this.ui.combatStep(`<b>${label}</b> · ${who}: ${e.total} vs ${e.vs} — ${e.hit ? (e.dmg ? `hit for ${e.dmg}` : 'warded!') : 'miss'}`, e.hit ? 'hit' : 'miss');
        this.ui.combatHit(e.side === 'a' ? 'd' : 'a', e.dmg, e.hit);
        this.sfx.play(e.hit ? (e.dmg >= 2 ? 'heavyHit' : 'hit') : 'miss');
        this.ui.updateCombat(g, e.c);
        this.refresh();
        await W(750);
        break;
      }
      case 'combatEnd': {
        this.ui.updateCombat(g, e.c);
        this.ui.combatResult(e.c);
        const meWon = (e.c.a.hero?.idx === 0 && e.c.result === 'won') || (e.c.d.hero?.idx === 0 && e.c.result === 'lost');
        const meLost = (e.c.a.hero?.idx === 0 && (e.c.result === 'lost' || e.c.result === 'both')) || (e.c.d.hero?.idx === 0 && (e.c.result === 'won' || e.c.result === 'both'));
        this.sfx.play(meWon ? 'quest' : meLost ? 'defeat' : e.c.result === 'won' ? 'coin' : 'miss');
        this.ui.prompt(`Combat over — <b>${$('#cb-result').textContent}</b>`, []);
        await W(1500);
        this.ui.hidePrompt();
        this.ui.hideCombat();
        this.dice.clear();
        this.refresh();
        break;
      }
      case 'itemGained': {
        const it = ITEMS[e.item];
        this.sfx.play('loot');
        this.view.burst('loot', this.view.figurePosition(e.p));
        this.refresh();
        const icon: IconId = it.kind === 'weapon' ? (it.type === 'ranged' ? 'bow' : 'sword') : it.kind === 'armor' ? 'shield' : 'bag';
        const stat = it.kind === 'weapon' ? `${it.type} attack ${it.atk}` : it.kind === 'armor' ? `defense ${it.def}` : it.power?.text ?? 'potion stash';
        await this.reveal(isMe(e.p) ? 'Loot!' : `${this.name(e.p)} loots`, it.name, `${LEVEL_NAMES[it.level]} ${it.kind} — ${stat}`, itemArtUrl(e.item) ? { art: `url(${itemArtUrl(e.item)})`, artPos: '50% 50%', color: LEVEL_COLORS[it.level] } : { icon, color: LEVEL_COLORS[it.level] }, isMe(e.p) ? 1400 : 800);
        break;
      }
      case 'levelUp': {
        const lp = g.players[e.p];
        this.sfx.play('levelUp');
        this.view.burst('level', this.view.figurePosition(e.p));
        this.view.setFigureLevel(e.p, e.level);
        this.refresh();
        await this.reveal(`${LEVEL_NAMES[e.level]} Level`, HEROES[lp.hero].name, `${this.name(e.p)} grows stronger — new gear, new power.`,
          { art: heroArt(lp.hero, e.level), color: LEVEL_COLORS[e.level] }, isMe(e.p) ? 2200 : 1300);
        break;
      }
      case 'questDrawn': {
        const q = QUESTS[e.quest];
        this.refresh();
        if (isMe(e.p) && g.turnsTaken + g.round > 1) {
          this.sfx.play('reveal');
          const qa = questArtCss(e.quest);
          await this.reveal('New Quest', q.name, `${q.text} (★${q.valor})`,
            qa ? { art: qa, artPos: '62% 50%', wide: true, color: '#9a7a1c' } : { icon: 'quest', color: '#9a7a1c' }, 1500);
        }
        break;
      }
      case 'questDone': {
        const q = QUESTS[e.quest];
        this.sfx.play('quest');
        this.view.burst('quest', this.view.figurePosition(e.p));
        this.ui.banner('Quest Complete', `${this.name(e.p)} · ${q.name} · +${q.valor} valor`);
        this.refresh();
        await W(1700);
        break;
      }
      case 'trophy':
        this.sfx.play('victory');
        this.view.burst('quest', this.view.figurePosition(e.p), 1.6);
        this.ui.banner('Trophy Claimed', `${MONSTERS[e.monster].name} · +${e.valor} valor`);
        await W(1800);
        break;
      case 'defeated':
        this.sfx.play('defeat');
        this.view.burst('smoke', this.view.figurePosition(e.p), 1.4);
        if (isMe(e.p)) this.ui.banner('You Have Fallen', 'You recover in the nearest city', true);
        await W(900);
        break;
      case 'undefeated':
      case 'undefeatedRemoved':
        this.view.setUndefeated(g.undefeated);
        break;
      case 'globalEvent':
        this.ui.renderTop(g);
        break;
      case 'locationEvent':
        this.view.setLocationEvents(g.locationEvents);
        break;
      case 'win':
        await W(600);
        this.showEnd(e.winners);
        break;
      case 'log':
        this.ui.log(e.text, e.kind);
        break;
    }
  }

  private showEnd(winners: number[]) {
    const g = this.engine!;
    const w = g.players[winners[0]];
    const h = HEROES[w.hero];
    const iWon = winners.includes(0);
    this.sfx.play(iWon ? 'victory' : 'defeat');
    this.view.burst('level', this.view.figurePosition(w.idx), 2);
    const rows = [...g.players].sort((a, b) => b.valor - a.valor).map((p) =>
      `<tr><td>${HEROES[p.hero].name}${p.human ? ' (you)' : ''}</td><td>★ ${p.valor}</td><td>${LEVEL_NAMES[p.level]}</td><td>${p.completed.length}</td><td>${p.trophies.length}</td></tr>`).join('');
    const el = $('#end-screen');
    el.hidden = false;
    el.innerHTML = `<div class="modal-card end-card" style="--c:${h.color}">
      <div class="wpor" style="background-image:${heroArt(w.hero, w.level)}"></div>
      <h2 class="${iWon ? '' : 'lose'}">${iWon ? 'Victory' : 'Defeat'}</h2>
      <p class="serif">${iWon ? `${h.name} is hailed as Champion of Emberveil after ${g.round} rounds.` : `${h.name} claims the realm’s glory after ${g.round} rounds.`}</p>
      <table class="end-table"><tr><th>Hero</th><th>Valor</th><th>Level</th><th>Quests</th><th>Trophies</th></tr>${rows}</table>
      <div class="setup-actions" style="justify-content:center"><button class="primary-btn" id="btn-again">Play Again</button><button class="ghost-btn" id="btn-title">Title Screen</button></div></div>`;
    $('#btn-again').addEventListener('click', () => void this.startGame(this.pickedHero, this.rivals, (Math.random() * 1e9) | 0));
    $('#btn-title').addEventListener('click', () => this.toTitle());
  }

  private toTitle() {
    this.abortCurrent();
    this.engine = null;
    $('#end-screen').hidden = true;
    $('#hud').hidden = true;
    $('#title-screen').hidden = false;
    this.titleShown = true;
    this.view.setPlayers([], []);
    this.view.resetView();
  }

  // ---------------------------------------------------------------- system controls
  private bindSystem() {
    $('#btn-overview').addEventListener('click', () => this.view.resetView());
    $('#quests-panel').addEventListener('click', () => $('#quests-panel').classList.toggle('open'));
    $('#btn-sound').addEventListener('click', () => this.toggleMute());
    $('#btn-help').addEventListener('click', () => void this.ui.infoModal('How to play Emberveil', RULES_HTML));
    $('#btn-menu').addEventListener('click', () => void this.openMenu());
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      const modalOpen = !$('#modal').hidden;
      if (e.key === 'Escape') {
        if (modalOpen) return;
        void this.openMenu();
      } else if (modalOpen) return;
      else if (e.key === ' ' || e.key === 'Enter') {
        const btn = document.querySelector<HTMLButtonElement>('#prompt:not([hidden]) #prompt-btns button:not(.alt):not(:disabled)');
        if (btn) {
          e.preventDefault();
          btn.click();
        }
      } else if (e.key.toLowerCase() === 's') document.querySelector<HTMLButtonElement>('#prompt-btns button[data-v="stay"]')?.click();
      else if (e.key.toLowerCase() === 'r') document.querySelector<HTMLButtonElement>('#prompt-btns button[data-v="rune"]')?.click();
      else if (e.key.toLowerCase() === 'o') this.view.resetView();
      else if (e.key.toLowerCase() === 'm') this.toggleMute();
      else if (e.key.toLowerCase() === 'h') void this.ui.infoModal('How to play Emberveil', RULES_HTML);
    });
    document.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sfx.setMuted(true);
      else this.sfx.setMuted(this.muted);
    });
  }
  private muted = false;

  private toggleMute() {
    this.muted = !this.muted;
    this.sfx.setMuted(this.muted);
    $('#btn-sound').classList.toggle('off', this.muted);
  }

  private async openMenu() {
    if (!this.engine || !$('#title-screen').hidden) return;
    this.paused = true;
    const choice = await this.ui.infoModal('Paused', `
      <div class="settings-row"><span>Sound effects</span><input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${this.sfx.volume}"></div>
      <div class="settings-row"><span>Music</span><input type="range" id="vol-music" min="0" max="1" step="0.05" value="${this.sfx.musicVolume}"></div>
      <div class="settings-row"><span>Rival pace</span><span><button class="act-btn alt" id="pace-btn">${this.speed === 1 ? 'Normal' : 'Swift'}</button></span></div>
      <div class="settings-row"><span>Hero figures</span><span><button class="act-btn alt" id="fig-btn">${this.view.figureStyle === 'mini' ? 'Miniatures' : 'Standees'}</button></span></div>
      <div class="settings-row"><span>Graphics quality</span><span><button class="act-btn alt" id="gfx-btn">${this.view.quality === 'high' ? 'High' : 'Performance'}</button></span></div>`,
    [{ label: 'Resume', value: 'resume' }, { label: 'Restart', value: 'restart', style: 'alt' }, { label: 'Quit to Title', value: 'quit', style: 'danger' }]);
    this.paused = false;
    this.pauseResolvers.splice(0).forEach((r) => r());
    if (choice === 'restart') void this.startGame(this.pickedHero, this.rivals, (Math.random() * 1e9) | 0);
    if (choice === 'quit') this.toTitle();
  }

  // settings controls inside the pause modal are delegated
  readonly settingsBound = (() => {
    document.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'vol-sfx' || t.id === 'vol-music') {
        this.sfx.setVolumes(Number(($('#vol-sfx') as HTMLInputElement).value), Number(($('#vol-music') as HTMLInputElement).value));
      }
    });
    document.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.id === 'pace-btn') {
        this.speed = this.speed === 1 ? 2 : 1;
        t.textContent = this.speed === 1 ? 'Normal' : 'Swift';
      }
      if (t.id === 'fig-btn') {
        this.view.setFigureStyle(this.view.figureStyle === 'mini' ? 'standee' : 'mini');
        t.textContent = this.view.figureStyle === 'mini' ? 'Miniatures' : 'Standees';
      }
      if (t.id === 'gfx-btn') {
        this.view.setQuality(this.view.quality === 'high' ? 'low' : 'high');
        t.textContent = this.view.quality === 'high' ? 'High' : 'Performance';
      }
    });
    return true;
  })();

  // ---------------------------------------------------------------- diagnostics + test hooks
  private publishDiagnostics() {
    const info = this.view.renderer.info;
    const g = this.engine;
    const c = this.view.renderer.domElement;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      fps: Math.round(this.fpsAvg),
      screen: !$('#title-screen').hidden ? 'title' : !$('#end-screen').hidden ? 'end' : !$('#combat').hidden ? 'combat' : g ? 'play' : 'none',
      game: g ? {
        round: g.round, turn: g.turn, phase: g.phase, winners: g.winners, combat: !!g.combat,
        players: g.players.map((p) => ({ hero: p.hero, space: p.space, level: p.level, valor: p.valor, damage: p.damage, hand: p.hand.length, quests: p.quests.length })),
      } : null,
      renderer: { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures },
      canvas: { clientWidth: c.clientWidth, clientHeight: c.clientHeight, width: c.width, height: c.height, dpr: this.view.renderer.getPixelRatio() },
    };
  }

  private installHooks() {
    window.__THREE_GAME_TEST_HOOKS__ = {
      start: (hero = 'kaelen', rivals = 3, seed = 7, speed = 4) => {
        this.speed = speed;
        this.pickedHero = hero;
        this.rivals = rivals;
        void this.startGame(hero, rivals, seed);
        return true;
      },
      setAutoHuman: (on: boolean) => {
        this.autoHuman = on;
      },
      setSpeed: (s: number) => {
        this.speed = s;
      },
      seed: (v: number) => {
        this.hookSeed = v;
      },
      setState: async (name: string) => {
        if (name === 'title') {
          this.toTitle();
          await new Promise((r) => setTimeout(r, 300));
        } else if (name === 'play' || name === 'overview') {
          this.autoHuman = false;
          void this.startGame('kaelen', 3, this.hookSeed);
          const t0 = performance.now();
          while (!(this.engine?.phase === 'movement' && !$('#prompt').hidden) && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
          if (name === 'overview') this.view.overview();
          await new Promise((r) => setTimeout(r, 900));
        } else throw new Error(`Unknown state: ${name}`);
        return { state: name };
      },
      setPausedForScreenshot: (p: boolean) => {
        this.screenshotPause = p;
      },
      setReducedMotion: (on: boolean) => {
        this.reducedMotion = on;
      },
      hideDebugUi: () => true,
      click: (value: string) => {
        this.ui.emit({ type: 'button', value });
      },
      pickSpace: (id: string) => {
        this.ui.emit({ type: 'space', id });
      },
      state: () => window.__THREE_GAME_DIAGNOSTICS__?.game,
      overview: () => this.view.overview(),
      focus: (s: string) => this.view.focus(s, 12),
      /** Test-only: give the human hero an item (plays the normal loot reveal). */
      grantItem: async (id: string) => {
        if (!this.engine || !ITEMS[id]) return false;
        await this.engine.gainItem(this.engine.players[0], id);
        return true;
      },
      /** Test-only: put an ability card in the human hero's hand. */
      grantCard: (id: string) => {
        if (!this.engine || !ABILITIES[id]) return false;
        this.engine.players[0].hand.push(id);
        this.refresh();
        return true;
      },
      /** Test-only: add valor to a hero (can end the game through the normal win path). */
      addValor: async (idx: number, n: number) => {
        const p = this.engine?.players[idx];
        if (!p) return false;
        await this.engine!.addValor(p, n);
        return true;
      },
    };
  }
}

export function itemIcon(kind: string): string {
  return iconUrl(kind === 'weapon' ? 'sword' : kind === 'armor' ? 'shield' : 'bag');
}
export { monsterArtCss };
