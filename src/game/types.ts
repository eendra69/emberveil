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
}

export interface AbilityDef {
  id: string;
  name: string;
  cost: number;
  timing: 'move' | 'combat';
  text: string;
  mods: Mods;
  improved?: { level: Level; text: string; mods: Mods };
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
  | { type: 'defeat'; level: Level; count: number }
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
}

export interface DiscoveryDef {
  id: string;
  name: string;
  keep: boolean;
  text: string;
  icon: string;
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
}

export interface Undefeated {
  slot: number;
  monster: string;
  space: string;
  aggro: boolean;
}
