export type Level = 0 | 1 | 2 | 3;
export type AtkType = 'melee' | 'ranged';
export type ResKind = 'scroll' | 'book' | 'healSmall' | 'healLarge' | 'discovery' | 'flight' | 'market' | 'quest';
export type Potion = 'health' | 'mana' | 'swift';
export type Phase = 'movement' | 'exploration' | 'challenge' | 'maintenance';

export const LEVEL_NAMES = ['Grey', 'Green', 'Yellow', 'Red'] as const;
export const LEVEL_COLORS = ['#b9b6ad', '#5fbf4a', '#e6b93a', '#d9432f'] as const;

export interface Space {
  id: string;
  name: string;
  x: number;
  z: number;
  level: Level;
  city?: boolean;
  res?: ResKind;
  board?: string; // board encounter monster id
  links: string[];
}

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  dmg: number;
  type: AtkType;
}

/** Declarative modifiers used by abilities, item powers and monster powers. */
export interface Mods {
  atk?: number;
  def?: number;
  dmg?: number;
  heal?: number;
  move?: number;
  draw?: number;
  shield?: number; // ignore N incoming damage this combat
  ranged?: boolean; // attack becomes ranged
  replace?: { atk: number; type: AtkType }; // weapon replacement
  enemyAtk?: number;
  enemyDef?: number;
  cancelEnemyPower?: boolean;
  firstStrike?: boolean; // hits resolve before enemy even if same step; enemy damage only if it survives
  energy?: number;
  /** Deal this much damage back to whoever hits you (a monster falls to any retaliation). */
  retaliate?: number;
  /** Attack becomes melee (Ursine form). */
  melee?: boolean;
  /** Extra effect when your combat die shows one of these faces. */
  onFace?: { faces: number[]; mods: Mods };
  /** Heal this much if you win the combat. */
  healOnWin?: number;
  /** Gain this much energy at the start of your next turn if you win the combat. */
  energyOnWin?: number;
  /** Movement card: skip the challenge phase this turn (even an aggro foe lets you pass). */
  evade?: boolean;
  /** Movement card: toggle the hero's alternate form. */
  shift?: boolean;
  /** Movement card: strike rivals within `range` spaces (not in a city): damage and/or random ability discards.
   *  `all` hits every rival in range, otherwise the nearest; `near` adds extra damage to rivals within a shorter range. */
  hex?: { range: number; dmg?: number; discard?: number; all?: boolean; near?: { range: number; dmg: number } };
  /** +N max health until the hero is defeated. */
  fortify?: number;
  /** Heal 2, or +1 max health when undamaged (Woe or Bloom). */
  bloom?: boolean;
  /** Heal every point of damage. */
  healAll?: boolean;
  /** Movement card: may instead travel to any city (offered with healAll). */
  orCity?: boolean;
  /** Combat card, before the roll: the fight ends at once and nobody is hurt. */
  breakOff?: boolean;
  /** With breakOff: step to a neighbouring space afterwards. */
  sidestep?: boolean;
  /** Movement card: take N cards from your discard pile into your hand. */
  recall?: number;
  /** Draw one card per damage you deal in this fight. */
  drawOnHit?: boolean;
  /** Movement card: remove one aggro foe within as many spaces as your movement roll. */
  purge?: boolean;
  /** Movement card: gain an item of your level. */
  gainItem?: boolean;
  /** Attack bonus only counts when you attack in melee. */
  meleeOnly?: boolean;
  /** Movement card: attach to your equipped weapon or armour; its mods last while that item stays equipped. */
  attach?: 'weapon' | 'armor';
}

export interface AbilityDef {
  id: string;
  name: string;
  cost: number;
  timing: 'move' | 'combat';
  text: string;
  mods: Mods;
  improved?: { level: Level; text: string; mods: Mods };
  /** A Vow: playing it sets a lasting effect applied in every combat until another Vow replaces it. */
  vow?: boolean;
  /** Extra mods while the hero is in its alternate form. */
  formBonus?: Mods;
}

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  faction: 'covenant' | 'pact';
  color: string;
  stats: [Stats, Stats, Stats, Stats];
  weaponTags: string[];
  armorTags: string[];
  deck: string[];
  blurb: string;
  /** Alternate form (e.g. Ursine): name, portrait suffix and the mods it adds to every combat. */
  form?: { name: string; text: string; mods: Mods };
  /** Faith: discard a bag item to light a lantern; while lit, one combat roll of 2 may become a 4. */
  faith?: boolean;
  /** Battle stance chosen at the start of every fight. */
  stance?: { name: string; text: string; mods: Mods; improved: { level: Level; mods: Mods } };
}

export interface TriggerPower {
  faces: number[]; // die faces that trigger (6 = star)
  text: string;
  mods: Mods;
}

export interface MonsterDef {
  id: string;
  name: string;
  level: Level;
  type: AtkType;
  atk: number;
  def: number;
  dmg: number;
  aggro?: boolean;
  power?: TriggerPower;
  item?: string;
  board?: { gainLevel?: Level; valor?: number; once?: boolean; respawn?: boolean };
  art: string;
  /** Expansion content: only shuffled in when this hero is in the game. */
  pack?: string;
}

export interface ItemDef {
  id: string;
  name: string;
  level: Level;
  kind: 'weapon' | 'armor' | 'bag';
  atk?: number;
  type?: AtkType;
  def?: number;
  tag?: string; // weapon/armor class tag; undefined = anyone
  potions: Potion[];
  power?: TriggerPower | { passive: true; text: string; mods: Mods };
}

export interface EventDef {
  id: string;
  name: string;
  level: Level;
  kind: 'global' | 'special' | 'location';
  text: string;
  /** location events: space id + monster that waits there */
  location?: { space: string; monster: string };
}

export type QuestReq =
  | { type: 'travel'; space: string }
  | { type: 'collect'; space: string }
  | { type: 'defeat'; level: Level; count: number; exact?: boolean }
  | { type: 'slay'; monster: string }
  | { type: 'duel' };

export interface QuestDef {
  id: string;
  name: string;
  tier: 'start' | 'elite';
  text: string;
  valor: number;
  req: QuestReq;
  reward?: { level?: Level; item?: Level; draw?: number };
  pack?: string;
}

export interface DiscoveryDef {
  id: string;
  name: string;
  keep: boolean;
  text: string;
  icon: string;
  pack?: string;
}

export type ChallengeCard = { kind: 'enc'; id: string } | { kind: 'event'; id: string };

export interface QuestInst {
  id: string;
  progress: number;
  collected?: boolean;
}

export interface PlayerState {
  idx: number;
  hero: string;
  human: boolean;
  space: string;
  level: Level;
  damage: number;
  hand: string[];
  deck: string[];
  discard: string[];
  weapon: string | null;
  armor: string | null;
  bag: string[];
  quests: QuestInst[];
  completed: string[];
  valor: number;
  renown: number;
  keeps: string[];
  blight: boolean;
  trophies: string[];
  playedThisTurn: string[];
  /** Active Vow card id, if any. */
  vow: string | null;
  /** In alternate form (e.g. Ursine). */
  shifted: boolean;
  /** Energy added at the start of the next turn. */
  bonusEnergy: number;
  /** Extra max health until defeated (Fortify). */
  bonusHp: number;
  /** Cards attached to equipped gear; each lasts while that exact item stays in its slot. */
  attached: { card: string; slot: 'weapon' | 'armor'; item: string }[];
  /** Faith lantern lit. */
  lantern: boolean;
  /** Fighting in the aggressive stance this combat. */
  frenzy: boolean;
}

export interface Undefeated {
  slot: number;
  monster: string;
  space: string;
  aggro: boolean;
}
