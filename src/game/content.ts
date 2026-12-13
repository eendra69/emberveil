import type {
  AbilityDef,
  ChallengeCard,
  DiscoveryDef,
  EventDef,
  HeroDef,
  ItemDef,
  Level,
  MonsterDef,
  QuestDef,
  ResKind,
  Space,
} from './types';

// ---------------------------------------------------------------- Board
type RawSpace = [id: string, name: string, x: number, z: number, level: Level, res?: ResKind, extra?: Partial<Space>];

const RAW: RawSpace[] = [
  // Grey moorland
  ['highmere', 'Highmere', -3.5, 1.4, 0, 'quest', { city: true }],
  ['saltreach', 'Saltreach Harbor', -0.6, 7, 0, 'flight', { city: true }],
  ['cinderhold', 'Cinderhold', 3.4, 1.4, 0, 'flight', { city: true }],
  ['millbrook', 'Millbrook', -1.1, 2.6, 0, 'healSmall'],
  ['watchtower', 'Old Watchtower', -5.6, 3.6, 0, 'scroll'],
  ['fenwick', 'Fenwick Crossing', -3, 5.1, 0, 'discovery'],
  ['briarhollow', 'Briar Hollow', 0.6, 0, 0, 'quest'],
  ['mossgate', 'Mossgate', -6.5, 0.6, 0, 'book'],
  ['duskmere', 'Duskmere Ford', 1.4, 4, 0, 'market'],
  ['wrensrest', "Wren's Rest", -5.6, 6.6, 0, 'healSmall', { board: 'mirefang' }],
  // Green forests
  ['thornwood', 'Thornwood', -6, -1.6, 1, 'scroll'],
  ['elderglade', 'Elderglade', -3.5, -2, 1, 'quest'],
  ['silverbrook', 'Silverbrook Mill', -7.6, -4, 1, 'healLarge'],
  ['hollowoak', 'Hollow Oak', -5, -4.6, 1, 'discovery'],
  ['greywolf', 'Greywolf Pass', -1.5, -3.6, 1, 'flight'],
  ['bramblefen', 'Bramble Fen', -7.4, -7, 1, 'book', { board: 'gnarlbark' }],
  ['whispervale', 'Vale of Whispers', -3, -6.6, 1, 'market'],
  ['moonwell', 'Moonwell Shrine', -5.2, -8.1, 1, 'healSmall'],
  // Yellow steppes
  ['ambersteppe', 'Amber Steppe', 1.2, -2.2, 2, 'scroll'],
  ['sunscar', 'Sunscar Canyon', 3, -4.6, 2, 'discovery'],
  ['goldmane', 'Goldmane Plains', 5, -2.1, 2, 'healSmall'],
  ['dustwind', 'Dustwind Ruins', 0.8, -6.6, 2, 'book'],
  ['ochrespire', 'Ochre Spire', 6.5, -5, 2, 'quest'],
  ['lionrock', 'Lionrock Hold', 3.9, -7.6, 2, 'flight'],
  ['rattlinggulch', 'Rattling Gulch', 7.6, -1.4, 2, 'healLarge'],
  ['wyrmbone', 'Wyrmbone Ridge', 6.6, -8, 2, 'market', { board: 'khaz' }],
  // Red volcanic wastes
  ['ashfall', 'Ashfall Gate', 3.6, 4.4, 3, 'scroll'],
  ['emberflow', 'Emberflow', 6, 3, 3, 'discovery'],
  ['obsidian', 'Obsidian Wastes', 4.2, 7, 3, 'healLarge'],
  ['smoldering', 'Smoldering Pit', 7.6, 5.6, 3, 'book'],
  ['blackspire', 'Blackspire Citadel', 6, 7.9, 3, 'quest'],
  ['caldera', 'Cinder Caldera', 6.7, 0.7, 3, undefined, { board: 'vaelthrax' }],
  ['cinderdocks', 'Cinder Docks', 2.4, 7.6, 3, 'flight'],
];

const LINKS: [string, string][] = [
  ['highmere', 'millbrook'], ['highmere', 'watchtower'], ['highmere', 'mossgate'], ['highmere', 'fenwick'],
  ['highmere', 'elderglade'], ['millbrook', 'briarhollow'], ['millbrook', 'duskmere'], ['millbrook', 'fenwick'],
  ['watchtower', 'mossgate'], ['watchtower', 'wrensrest'], ['watchtower', 'fenwick'], ['fenwick', 'saltreach'],
  ['fenwick', 'wrensrest'], ['saltreach', 'duskmere'], ['saltreach', 'cinderdocks'], ['briarhollow', 'cinderhold'],
  ['duskmere', 'cinderhold'], ['briarhollow', 'ambersteppe'], ['briarhollow', 'greywolf'], ['mossgate', 'thornwood'],
  ['thornwood', 'elderglade'], ['thornwood', 'silverbrook'], ['thornwood', 'hollowoak'], ['elderglade', 'hollowoak'],
  ['elderglade', 'greywolf'], ['silverbrook', 'hollowoak'], ['silverbrook', 'bramblefen'], ['hollowoak', 'whispervale'],
  ['bramblefen', 'moonwell'], ['moonwell', 'whispervale'], ['whispervale', 'greywolf'], ['greywolf', 'ambersteppe'],
  ['whispervale', 'dustwind'], ['ambersteppe', 'sunscar'], ['ambersteppe', 'goldmane'], ['sunscar', 'dustwind'],
  ['sunscar', 'goldmane'], ['sunscar', 'lionrock'], ['dustwind', 'lionrock'], ['goldmane', 'ochrespire'],
  ['goldmane', 'rattlinggulch'], ['ochrespire', 'lionrock'], ['ochrespire', 'wyrmbone'], ['lionrock', 'wyrmbone'],
  ['ochrespire', 'rattlinggulch'], ['goldmane', 'cinderhold'], ['rattlinggulch', 'caldera'], ['cinderhold', 'ashfall'],
  ['cinderhold', 'emberflow'], ['ashfall', 'emberflow'], ['ashfall', 'obsidian'], ['ashfall', 'duskmere'],
  ['emberflow', 'smoldering'], ['emberflow', 'caldera'], ['obsidian', 'smoldering'], ['obsidian', 'blackspire'],
  ['obsidian', 'cinderdocks'], ['smoldering', 'blackspire'], ['smoldering', 'caldera'],
];

export const SPACES: Record<string, Space> = {};
for (const [id, name, x, z, level, res, extra] of RAW) {
  SPACES[id] = { id, name, x, z, level, res, links: [], ...(extra ?? {}) };
}
for (const [a, b] of LINKS) {
  SPACES[a].links.push(b);
  SPACES[b].links.push(a);
}
export const SPACE_IDS = Object.keys(SPACES);
export const CITIES = SPACE_IDS.filter((id) => SPACES[id].city);

export const RES_INFO: Record<ResKind, { name: string; text: string }> = {
  scroll: { name: 'Scroll', text: 'Draw 1 ability card.' },
  book: { name: 'Tome', text: 'Draw 2 ability cards. Each rival draws 1 then discards 1.' },
  healSmall: { name: 'Minor Remedy', text: 'Heal 1 damage.' },
  healLarge: { name: 'Greater Remedy', text: 'Heal 2 damage and cure Blight.' },
  discovery: { name: 'Seed Discovery', text: 'Place a random discovery facedown on another non-city space.' },
  flight: { name: 'Gryphon Roost', text: 'Fly to any other Gryphon Roost you may enter.' },
  market: { name: 'Bazaar', text: 'Trade one of your items for a new item of the same level.' },
  quest: { name: 'Quest Board', text: 'Draw an elite quest (max 2 active).' },
};

// ---------------------------------------------------------------- Abilities
export const ABILITIES: Record<string, AbilityDef> = {};
function ab(def: AbilityDef) {
  ABILITIES[def.id] = def;
}
// Kaelen — Warden
ab({ id: 'k_bash', name: 'Shield Bash', cost: 1, timing: 'combat', text: '+2 defense.', mods: { def: 2 },
  improved: { level: 1, text: 'Also +1 attack.', mods: { atk: 1 } } });
ab({ id: 'k_rally', name: 'Rallying Cry', cost: 1, timing: 'move', text: 'Heal 2 damage.', mods: { heal: 2 },
  improved: { level: 2, text: 'Heal 1 more.', mods: { heal: 1 } } });
ab({ id: 'k_charge', name: 'Charge', cost: 1, timing: 'move', text: '+2 movement.', mods: { move: 2 } });
ab({ id: 'k_cleave', name: 'Cleave', cost: 2, timing: 'combat', text: '+1 damage, +1 attack.', mods: { dmg: 1, atk: 1 } });
ab({ id: 'k_bulwark', name: 'Bulwark', cost: 0, timing: 'combat', text: 'Ignore the first 1 damage.', mods: { shield: 1 },
  improved: { level: 2, text: 'Ignore 2 instead.', mods: { shield: 1 } } });
ab({ id: 'k_dawn', name: 'Dawnbreaker', cost: 2, timing: 'combat', text: 'Play instead of your weapon: melee attack 5.',
  mods: { replace: { atk: 5, type: 'melee' } }, improved: { level: 3, text: '+2 attack.', mods: { atk: 2 } } });
ab({ id: 'k_vigil', name: 'Vigilance', cost: 1, timing: 'combat', text: "Cancel the enemy's triggered power. +1 defense.",
  mods: { cancelEnemyPower: true, def: 1 } });
// Sera — Starcaller
ab({ id: 's_bolt', name: 'Starbolt', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 2, text: '+1 damage.', mods: { dmg: 1 } } });
ab({ id: 's_blink', name: 'Blink', cost: 1, timing: 'move', text: '+3 movement.', mods: { move: 3 } });
ab({ id: 's_barrier', name: 'Prismatic Barrier', cost: 1, timing: 'combat', text: 'Ignore the first 2 damage.', mods: { shield: 2 } });
ab({ id: 's_insight', name: 'Astral Insight', cost: 1, timing: 'move', text: 'Draw 2 ability cards.', mods: { draw: 2 } });
ab({ id: 's_nova', name: 'Comet Fall', cost: 2, timing: 'combat', text: 'Play instead of your weapon: ranged attack 5.',
  mods: { replace: { atk: 5, type: 'ranged' } }, improved: { level: 2, text: '+1 damage.', mods: { dmg: 1 } } });
ab({ id: 's_frost', name: 'Frost Veil', cost: 1, timing: 'combat', text: 'Enemy -2 attack.', mods: { enemyAtk: -2 } });
ab({ id: 's_mend', name: 'Starmend', cost: 1, timing: 'move', text: 'Heal 2 damage.', mods: { heal: 2 } });
// Torvald — Ravager
ab({ id: 't_rage', name: 'Ember Rage', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 1, text: '+1 damage.', mods: { dmg: 1 } } });
ab({ id: 't_leap', name: 'Ravaging Leap', cost: 1, timing: 'move', text: '+2 movement.', mods: { move: 2 } });
ab({ id: 't_hide', name: 'Ironhide', cost: 1, timing: 'combat', text: '+2 defense.', mods: { def: 2 } });
ab({ id: 't_sunder', name: 'Sunder', cost: 1, timing: 'combat', text: 'Enemy -2 defense.', mods: { enemyDef: -2 } });
ab({ id: 't_throw', name: 'Axe Throw', cost: 1, timing: 'combat', text: 'Your attack becomes ranged.', mods: { ranged: true },
  improved: { level: 2, text: '+1 attack.', mods: { atk: 1 } } });
ab({ id: 't_feast', name: 'Bloodfeast', cost: 0, timing: 'move', text: 'Heal 1 damage.', mods: { heal: 1 },
  improved: { level: 1, text: 'Heal 1 more.', mods: { heal: 1 } } });
ab({ id: 't_quake', name: 'Earthsplitter', cost: 2, timing: 'combat', text: 'Play instead of your weapon: melee attack 6.',
  mods: { replace: { atk: 6, type: 'melee' } } });
// Nyx — Ashstalker
ab({ id: 'n_aimed', name: 'Aimed Shot', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 2, text: '+1 attack.', mods: { atk: 1 } } });
ab({ id: 'n_dash', name: 'Shadow Dash', cost: 0, timing: 'move', text: '+1 movement.', mods: { move: 1 },
  improved: { level: 1, text: '+1 more.', mods: { move: 1 } } });
ab({ id: 'n_smoke', name: 'Smoke Veil', cost: 1, timing: 'combat', text: 'Enemy -2 attack.', mods: { enemyAtk: -2 } });
ab({ id: 'n_ember', name: 'Ember Arrow', cost: 1, timing: 'combat', text: '+1 damage.', mods: { dmg: 1 } });
ab({ id: 'n_trap', name: 'Snare Trap', cost: 1, timing: 'combat', text: 'Strike first: you resolve before the enemy.',
  mods: { firstStrike: true } });
ab({ id: 'n_volley', name: 'Cinder Volley', cost: 2, timing: 'combat', text: 'Play instead of your weapon: ranged attack 5.',
  mods: { replace: { atk: 5, type: 'ranged' } }, improved: { level: 3, text: '+2 attack.', mods: { atk: 2 } } });
ab({ id: 'n_scav', name: 'Scavenge', cost: 1, timing: 'move', text: 'Draw 1 card and heal 1.', mods: { draw: 1, heal: 1 } });

// ---------------------------------------------------------------- Heroes
const deck = (spec: Record<string, number>) => Object.entries(spec).flatMap(([id, n]) => Array(n).fill(id));

export const HEROES: Record<string, HeroDef> = {
  kaelen: {
    id: 'kaelen', name: 'Kaelen Thornwarden', title: 'Knight-Warden', faction: 'covenant', color: '#4f8fe0',
    stats: [
      { hp: 6, atk: 2, def: 5, dmg: 1, type: 'melee' },
      { hp: 7, atk: 3, def: 6, dmg: 1, type: 'melee' },
      { hp: 8, atk: 4, def: 7, dmg: 2, type: 'melee' },
      { hp: 9, atk: 5, def: 8, dmg: 2, type: 'melee' },
    ],
    weaponTags: ['blade', 'axe'], armorTags: ['cloth', 'leather', 'mail', 'plate'],
    deck: deck({ k_bash: 3, k_rally: 2, k_charge: 2, k_cleave: 2, k_bulwark: 2, k_dawn: 2, k_vigil: 2 }),
    blurb: 'Unbreakable defender. High health and defense; wins long fights.',
  },
  sera: {
    id: 'sera', name: 'Sera Valemist', title: 'Starcaller', faction: 'covenant', color: '#9b7cf0',
    stats: [
      { hp: 5, atk: 2, def: 4, dmg: 1, type: 'ranged' },
      { hp: 6, atk: 3, def: 5, dmg: 1, type: 'ranged' },
      { hp: 7, atk: 4, def: 6, dmg: 2, type: 'ranged' },
      { hp: 8, atk: 5, def: 7, dmg: 2, type: 'ranged' },
    ],
    weaponTags: ['staff'], armorTags: ['cloth'],
    deck: deck({ s_bolt: 3, s_blink: 2, s_barrier: 2, s_insight: 2, s_nova: 2, s_frost: 2, s_mend: 2 }),
    blurb: 'Ranged caster. Strikes before melee foes and draws extra cards.',
  },
  torvald: {
    id: 'torvald', name: 'Torvald Ashbrand', title: 'Ravager', faction: 'pact', color: '#e0623a',
    stats: [
      { hp: 7, atk: 3, def: 4, dmg: 1, type: 'melee' },
      { hp: 8, atk: 4, def: 5, dmg: 1, type: 'melee' },
      { hp: 9, atk: 5, def: 6, dmg: 2, type: 'melee' },
      { hp: 10, atk: 6, def: 7, dmg: 2, type: 'melee' },
    ],
    weaponTags: ['axe', 'blade'], armorTags: ['leather', 'mail'],
    deck: deck({ t_rage: 3, t_leap: 2, t_hide: 2, t_sunder: 2, t_throw: 2, t_feast: 2, t_quake: 2 }),
    blurb: 'Brutal bruiser. Biggest health pool and hardest hits.',
  },
  nyx: {
    id: 'nyx', name: 'Nyx Embermoth', title: 'Ashstalker', faction: 'pact', color: '#e8a33a',
    stats: [
      { hp: 5, atk: 3, def: 4, dmg: 1, type: 'ranged' },
      { hp: 6, atk: 4, def: 5, dmg: 1, type: 'ranged' },
      { hp: 7, atk: 5, def: 6, dmg: 2, type: 'ranged' },
      { hp: 8, atk: 6, def: 7, dmg: 2, type: 'ranged' },
    ],
    weaponTags: ['bow', 'blade'], armorTags: ['cloth', 'leather'],
    deck: deck({ n_aimed: 3, n_dash: 2, n_smoke: 2, n_ember: 2, n_trap: 2, n_volley: 2, n_scav: 2 }),
    blurb: 'Swift archer. Accurate ranged attacks and great mobility.',
  },
};
export const HERO_IDS = Object.keys(HEROES);

// ---------------------------------------------------------------- Items
export const ITEMS: Record<string, ItemDef> = {};
function it(def: ItemDef) {
  ITEMS[def.id] = def;
}
// grey
it({ id: 'rusty_blade', name: 'Notched Shortsword', level: 0, kind: 'weapon', atk: 3, type: 'melee', tag: 'blade', potions: ['health'] });
it({ id: 'hand_axe', name: 'Woodsman Hatchet', level: 0, kind: 'weapon', atk: 3, type: 'melee', tag: 'axe', potions: ['swift'] });
it({ id: 'ash_staff', name: 'Ashwood Staff', level: 0, kind: 'weapon', atk: 3, type: 'ranged', tag: 'staff', potions: ['mana'] });
it({ id: 'short_bow', name: 'Hunter Shortbow', level: 0, kind: 'weapon', atk: 4, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'padded_vest', name: 'Padded Vest', level: 0, kind: 'armor', def: 5, tag: 'cloth', potions: ['health'] });
it({ id: 'hide_jerkin', name: 'Hide Jerkin', level: 0, kind: 'armor', def: 5, tag: 'leather', potions: ['health', 'swift'] });
it({ id: 'lucky_coin', name: 'Lucky Copper', level: 0, kind: 'bag', potions: ['mana', 'swift'],
  power: { passive: true, text: '+1 attack in combat.', mods: { atk: 1 } } });
it({ id: 'herb_pouch', name: 'Herb Pouch', level: 0, kind: 'bag', potions: ['health', 'health'] });
// green
it({ id: 'ranger_blade', name: 'Ranger Longsword', level: 1, kind: 'weapon', atk: 4, type: 'melee', tag: 'blade', potions: ['health'],
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
it({ id: 'bearded_axe', name: 'Bearded Axe', level: 1, kind: 'weapon', atk: 5, type: 'melee', tag: 'axe', potions: ['swift'] });
it({ id: 'moon_staff', name: 'Moonlit Staff', level: 1, kind: 'weapon', atk: 4, type: 'ranged', tag: 'staff', potions: ['mana'],
  power: { faces: [5, 6], text: 'On 5-★: +1 attack.', mods: { atk: 1 } } });
it({ id: 'yew_bow', name: 'Yew Longbow', level: 1, kind: 'weapon', atk: 5, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'chain_shirt', name: 'Chain Shirt', level: 1, kind: 'armor', def: 6, tag: 'mail', potions: ['health'] });
it({ id: 'silk_robe', name: 'Spellsilk Robe', level: 1, kind: 'armor', def: 6, tag: 'cloth', potions: ['mana'] });
it({ id: 'ward_charm', name: 'Warding Charm', level: 1, kind: 'bag', potions: ['health', 'mana'],
  power: { passive: true, text: '+1 defense in combat.', mods: { def: 1 } } });
it({ id: 'wolf_fang', name: 'Wolf-Fang Totem', level: 1, kind: 'bag', potions: ['swift', 'swift'] });
// yellow
it({ id: 'sun_saber', name: 'Sunforged Saber', level: 2, kind: 'weapon', atk: 6, type: 'melee', tag: 'blade', potions: ['health'] });
it({ id: 'war_axe', name: 'Canyon Waraxe', level: 2, kind: 'weapon', atk: 6, type: 'melee', tag: 'axe', potions: ['swift'],
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
it({ id: 'sand_staff', name: 'Staff of Shifting Sands', level: 2, kind: 'weapon', atk: 6, type: 'ranged', tag: 'staff', potions: ['mana'] });
it({ id: 'harpy_bow', name: 'Harpy-Wing Bow', level: 2, kind: 'weapon', atk: 6, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'scale_mail', name: 'Scorpid Scale Mail', level: 2, kind: 'armor', def: 7, tag: 'mail', potions: ['health'] });
it({ id: 'dune_leathers', name: 'Dune Leathers', level: 2, kind: 'armor', def: 7, tag: 'leather', potions: ['swift'] });
it({ id: 'gold_idol', name: 'Golden Idol', level: 2, kind: 'bag', potions: ['mana', 'health'],
  power: { passive: true, text: '+1 damage in combat.', mods: { dmg: 1 } } });
// red
it({ id: 'cinder_blade', name: 'Cinderheart Blade', level: 3, kind: 'weapon', atk: 7, type: 'melee', tag: 'blade', potions: ['health'],
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
it({ id: 'magma_axe', name: 'Magmacleaver', level: 3, kind: 'weapon', atk: 8, type: 'melee', tag: 'axe', potions: ['swift'] });
it({ id: 'pyre_staff', name: 'Pyreheart Staff', level: 3, kind: 'weapon', atk: 7, type: 'ranged', tag: 'staff', potions: ['mana'] });
it({ id: 'wyrm_bow', name: 'Wyrmsinew Bow', level: 3, kind: 'weapon', atk: 7, type: 'ranged', tag: 'bow', potions: ['swift'],
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
it({ id: 'obsidian_plate', name: 'Obsidian Plate', level: 3, kind: 'armor', def: 9, tag: 'plate', potions: ['health'] });
it({ id: 'ember_cloak', name: 'Emberweave Cloak', level: 3, kind: 'armor', def: 8, tag: 'cloth', potions: ['mana'] });
it({ id: 'flame_heart', name: 'Heart of Flame', level: 3, kind: 'bag', potions: ['health', 'mana', 'swift'],
  power: { passive: true, text: '+1 attack and +1 damage.', mods: { atk: 1, dmg: 1 } } });
// board rewards
it({ id: 'bog_hide', name: 'Mirefang Hide', level: 1, kind: 'armor', def: 6, tag: 'leather', potions: ['health'] });
it({ id: 'heartwood', name: 'Heartwood Bow', level: 2, kind: 'weapon', atk: 6, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'khaz_plate', name: 'Sandreaver Plate', level: 3, kind: 'armor', def: 8, tag: 'plate', potions: ['health'] });

// ---------------------------------------------------------------- Monsters
export const MONSTERS: Record<string, MonsterDef> = {};
function mo(def: Omit<MonsterDef, 'art'> & { art?: string }) {
  MONSTERS[def.id] = { art: `mon_${def.id}`, ...def };
}
// grey: player grey atk 2-3 (+die) vs def 5-6; monster atk 1-2 vs player def 4-5
mo({ id: 'bog_rat', name: 'Mire Rat Swarm', level: 0, type: 'melee', atk: 1, def: 5, dmg: 1, item: 'herb_pouch',
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
mo({ id: 'thicket_kobold', name: 'Thicket Kobold', level: 0, type: 'melee', atk: 2, def: 5, dmg: 1, item: 'rusty_blade' });
mo({ id: 'marsh_wisp', name: 'Marsh Wisp', level: 0, type: 'ranged', atk: 1, def: 6, dmg: 1, item: 'ash_staff' });
mo({ id: 'cutpurse', name: 'Roadside Cutpurse', level: 0, type: 'melee', atk: 2, def: 5, dmg: 1, item: 'lucky_coin',
  power: { faces: [1], text: 'On 1: +2 defense (slips away).', mods: { def: 2 } } });
mo({ id: 'gravecrow', name: 'Gravecrow Flock', level: 0, type: 'ranged', atk: 1, def: 6, dmg: 1, item: 'short_bow' });
mo({ id: 'mudling', name: 'Mudling', level: 0, type: 'melee', atk: 2, def: 6, dmg: 1, aggro: true, item: 'hide_jerkin' });
mo({ id: 'hedge_boar', name: 'Thornback Boar', level: 0, type: 'melee', atk: 2, def: 5, dmg: 1, item: 'hand_axe' });
mo({ id: 'tomb_shade', name: 'Barrow Shade', level: 0, type: 'ranged', atk: 1, def: 6, dmg: 1, item: 'padded_vest' });
// green
mo({ id: 'greymaw', name: 'Greymaw Wolf', level: 1, type: 'melee', atk: 3, def: 6, dmg: 1, aggro: true, item: 'wolf_fang',
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
mo({ id: 'sporecap', name: 'Sporecap Shaman', level: 1, type: 'ranged', atk: 2, def: 7, dmg: 1, item: 'moon_staff' });
mo({ id: 'briar_troll', name: 'Briar Troll', level: 1, type: 'melee', atk: 3, def: 7, dmg: 2, item: 'bearded_axe' });
mo({ id: 'moss_stalker', name: 'Moss Stalker', level: 1, type: 'melee', atk: 3, def: 6, dmg: 1, item: 'chain_shirt',
  power: { faces: [5, 6], text: 'On 5-★: +1 attack.', mods: { atk: 1 } } });
mo({ id: 'blight_archer', name: 'Blighted Archer', level: 1, type: 'ranged', atk: 3, def: 6, dmg: 1, item: 'yew_bow' });
mo({ id: 'withered_dryad', name: 'Withered Dryad', level: 1, type: 'ranged', atk: 2, def: 7, dmg: 1, item: 'silk_robe' });
mo({ id: 'thorn_sprite', name: 'Thorn Sprites', level: 1, type: 'ranged', atk: 2, def: 6, dmg: 1, item: 'ward_charm' });
mo({ id: 'elder_bear', name: 'Gloomfur Bear', level: 1, type: 'melee', atk: 3, def: 7, dmg: 1, item: 'ranger_blade' });
// yellow
mo({ id: 'dune_scorpid', name: 'Dune Scorpid', level: 2, type: 'melee', atk: 4, def: 8, dmg: 2, aggro: true, item: 'scale_mail',
  power: { faces: [6], text: 'On ★: +1 damage (venom).', mods: { dmg: 1 } } });
mo({ id: 'harpy', name: 'Sunscar Harpy', level: 2, type: 'ranged', atk: 4, def: 7, dmg: 1, item: 'harpy_bow' });
mo({ id: 'jackal_warlord', name: 'Jackal Warlord', level: 2, type: 'melee', atk: 5, def: 8, dmg: 2, item: 'sun_saber' });
mo({ id: 'dust_elemental', name: 'Dust Elemental', level: 2, type: 'melee', atk: 4, def: 8, dmg: 1, item: 'gold_idol',
  power: { faces: [1, 2], text: 'On 1-2: +2 defense.', mods: { def: 2 } } });
mo({ id: 'canyon_ogre', name: 'Canyon Ogre', level: 2, type: 'melee', atk: 5, def: 7, dmg: 2, item: 'war_axe' });
mo({ id: 'sand_seer', name: 'Sandseer Hexer', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 1, item: 'sand_staff' });
mo({ id: 'sand_raider', name: 'Dune Raider', level: 2, type: 'melee', atk: 4, def: 7, dmg: 1, item: 'dune_leathers' });
// red
mo({ id: 'magma_hound', name: 'Magma Hound', level: 3, type: 'melee', atk: 5, def: 9, dmg: 2, aggro: true, item: 'magma_axe' });
mo({ id: 'ash_wraith', name: 'Ash Wraith', level: 3, type: 'ranged', atk: 5, def: 9, dmg: 1, item: 'ember_cloak',
  power: { faces: [6], text: 'On ★: +2 attack.', mods: { atk: 2 } } });
mo({ id: 'obsidian_colossus', name: 'Obsidian Colossus', level: 3, type: 'melee', atk: 6, def: 10, dmg: 2, item: 'obsidian_plate' });
mo({ id: 'cinder_cultist', name: 'Cinder Cultist', level: 3, type: 'ranged', atk: 5, def: 9, dmg: 1, item: 'pyre_staff' });
mo({ id: 'flame_drake', name: 'Flamewing Drake', level: 3, type: 'ranged', atk: 6, def: 9, dmg: 2, item: 'wyrm_bow' });
mo({ id: 'ashen_knight', name: 'Ashen Knight', level: 3, type: 'melee', atk: 6, def: 9, dmg: 2, item: 'cinder_blade',
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
mo({ id: 'pyre_imp', name: 'Pyre Imps', level: 3, type: 'ranged', atk: 5, def: 9, dmg: 1, item: 'flame_heart' });
// board encounters
mo({ id: 'mirefang', name: 'Mirefang the Bog Lurker', level: 0, type: 'melee', atk: 3, def: 7, dmg: 2, item: 'bog_hide',
  board: { gainLevel: 1, respawn: true }, power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
mo({ id: 'gnarlbark', name: 'Old Gnarlbark', level: 1, type: 'melee', atk: 4, def: 8, dmg: 2, item: 'heartwood',
  board: { gainLevel: 2, valor: 1, once: true, respawn: true } });
mo({ id: 'khaz', name: 'Sandreaver Khaz', level: 2, type: 'melee', atk: 6, def: 9, dmg: 2, item: 'khaz_plate',
  board: { gainLevel: 3, valor: 1, once: true, respawn: true }, power: { faces: [5, 6], text: 'On 5-★: +1 attack.', mods: { atk: 1 } } });
mo({ id: 'vaelthrax', name: 'Vaelthrax, the Cinder Wyrm', level: 3, type: 'ranged', atk: 7, def: 11, dmg: 3,
  board: { valor: 3, once: true, respawn: true }, power: { faces: [6], text: 'On ★: +2 attack (wyrmfire).', mods: { atk: 2 } } });
mo({ id: 'bandit_chief', name: 'Bandit Chief Varro', level: 1, type: 'ranged', atk: 3, def: 7, dmg: 1, item: 'ward_charm' });

// ---------------------------------------------------------------- Events
export const EVENTS: Record<string, EventDef> = {
  blood_moon: { id: 'blood_moon', name: 'Blood Moon', level: 0, kind: 'global', text: 'All encounters gain +1 attack while this remains.' },
  harvest: { id: 'harvest', name: 'Harvest Festival', level: 0, kind: 'global', text: 'Healing remedies heal 1 extra damage.' },
  ley_storm: { id: 'ley_storm', name: 'Ley Storm', level: 1, kind: 'global', text: 'Ability cards cost 1 less energy (min 0).' },
  ash_fog: { id: 'ash_fog', name: 'Fog of Ash', level: 3, kind: 'global', text: 'Movement rolls are reduced by 1 (min 1).' },
  pilgrim: { id: 'pilgrim', name: 'Wandering Healer', level: 0, kind: 'special', text: 'Every hero heals 2 damage.' },
  caravan: { id: 'caravan', name: 'Abandoned Caravan', level: 1, kind: 'special', text: 'Gain an item of this deck’s level.' },
  tremor: { id: 'tremor', name: 'Rift Tremor', level: 2, kind: 'special', text: 'Two discoveries are scattered across the realm.' },
  bandits: { id: 'bandits', name: 'Bandit Encampment', level: 1, kind: 'location', text: 'Bandit Chief Varro makes camp at Thornwood.',
    location: { space: 'thornwood', monster: 'bandit_chief' } },
  wyrm_herald: { id: 'wyrm_herald', name: 'Wyrm Herald', level: 2, kind: 'location', text: 'A Jackal Warlord seizes Goldmane Plains.',
    location: { space: 'goldmane', monster: 'jackal_warlord' } },
};

// ---------------------------------------------------------------- Challenge decks
const enc = (ids: string[]): ChallengeCard[] => ids.map((id) => ({ kind: 'enc', id }));
const evt = (ids: string[]): ChallengeCard[] => ids.map((id) => ({ kind: 'event', id }));
export const CHALLENGE_DECKS: ChallengeCard[][] = [
  [...enc(['bog_rat', 'thicket_kobold', 'marsh_wisp', 'cutpurse', 'gravecrow', 'mudling', 'hedge_boar', 'tomb_shade',
    'bog_rat', 'thicket_kobold', 'cutpurse', 'gravecrow']), ...evt(['blood_moon', 'harvest', 'pilgrim'])],
  [...enc(['greymaw', 'sporecap', 'briar_troll', 'moss_stalker', 'blight_archer', 'withered_dryad', 'thorn_sprite', 'elder_bear',
    'greymaw', 'moss_stalker', 'blight_archer']), ...evt(['ley_storm', 'caravan', 'bandits'])],
  [...enc(['dune_scorpid', 'harpy', 'jackal_warlord', 'dust_elemental', 'canyon_ogre', 'sand_seer', 'sand_raider', 'harpy',
    'canyon_ogre', 'dune_scorpid']), ...evt(['tremor', 'wyrm_herald'])],
  [...enc(['magma_hound', 'ash_wraith', 'obsidian_colossus', 'cinder_cultist', 'flame_drake', 'ashen_knight', 'pyre_imp',
    'ash_wraith', 'cinder_cultist']), ...evt(['ash_fog'])],
];

// ---------------------------------------------------------------- Quests
export const QUESTS: Record<string, QuestDef> = {};
function qu(def: QuestDef) {
  QUESTS[def.id] = def;
}
// starting
qu({ id: 'sq_watch', name: 'Light the Watchfire', tier: 'start', valor: 1, text: 'Travel to the Old Watchtower.', req: { type: 'travel', space: 'watchtower' } });
qu({ id: 'sq_ford', name: 'Ferryman’s Toll', tier: 'start', valor: 1, text: 'Collect the toll token at Duskmere Ford.', req: { type: 'collect', space: 'duskmere' } });
qu({ id: 'sq_vermin', name: 'Vermin Cull', tier: 'start', valor: 1, text: 'Defeat 2 Grey encounters.', req: { type: 'defeat', level: 0, count: 2 }, reward: { draw: 1 } });
qu({ id: 'sq_moss', name: 'Mossgate Supplies', tier: 'start', valor: 1, text: 'Collect the supply crate at Mossgate.', req: { type: 'collect', space: 'mossgate' } });
qu({ id: 'sq_fen', name: 'Fenwick Lanterns', tier: 'start', valor: 1, text: 'Travel to Fenwick Crossing.', req: { type: 'travel', space: 'fenwick' } });
qu({ id: 'sq_briar', name: 'Briar Hollow Rumours', tier: 'start', valor: 1, text: 'Collect the letter at Briar Hollow.', req: { type: 'collect', space: 'briarhollow' } });
qu({ id: 'sq_wren', name: 'The Lurker of Wren’s Rest', tier: 'start', valor: 1, text: 'Defeat Mirefang the Bog Lurker.', req: { type: 'slay', monster: 'mirefang' } });
qu({ id: 'sq_mill', name: 'Millbrook Grain', tier: 'start', valor: 1, text: 'Collect the grain sack at Millbrook.', req: { type: 'collect', space: 'millbrook' }, reward: { item: 0 } });
// elite
qu({ id: 'eq_wolves', name: 'Thinning the Pack', tier: 'elite', valor: 1, text: 'Defeat 2 Green (or higher) encounters.', req: { type: 'defeat', level: 1, count: 2 } });
qu({ id: 'eq_moonwell', name: 'Moonwell Vigil', tier: 'elite', valor: 1, text: 'Travel to the Moonwell Shrine.', req: { type: 'travel', space: 'moonwell' }, reward: { draw: 2 } });
qu({ id: 'eq_oak', name: 'Seeds of Hollow Oak', tier: 'elite', valor: 1, text: 'Collect the seed at Hollow Oak.', req: { type: 'collect', space: 'hollowoak' }, reward: { item: 1 } });
qu({ id: 'eq_gnarl', name: 'Fell the Elder Tree', tier: 'elite', valor: 2, text: 'Defeat Old Gnarlbark.', req: { type: 'slay', monster: 'gnarlbark' } });
qu({ id: 'eq_ruins', name: 'Secrets of Dustwind', tier: 'elite', valor: 2, text: 'Collect the relic at Dustwind Ruins.', req: { type: 'collect', space: 'dustwind' } });
qu({ id: 'eq_steppe', name: 'Steppe Hunt', tier: 'elite', valor: 2, text: 'Defeat 2 Yellow (or higher) encounters.', req: { type: 'defeat', level: 2, count: 2 } });
qu({ id: 'eq_spire', name: 'Signal from Ochre Spire', tier: 'elite', valor: 1, text: 'Travel to Ochre Spire.', req: { type: 'travel', space: 'ochrespire' }, reward: { item: 2 } });
qu({ id: 'eq_khaz', name: 'The Sandreaver', tier: 'elite', valor: 2, text: 'Defeat Sandreaver Khaz.', req: { type: 'slay', monster: 'khaz' } });
qu({ id: 'eq_duel', name: 'Rivalry', tier: 'elite', valor: 2, text: 'Defeat a rival hero in a duel.', req: { type: 'duel' } });
qu({ id: 'eq_obsidian', name: 'Heart of Obsidian', tier: 'elite', valor: 2, text: 'Collect the shard in the Obsidian Wastes.', req: { type: 'collect', space: 'obsidian' } });
qu({ id: 'eq_ash', name: 'Ashen Purge', tier: 'elite', valor: 3, text: 'Defeat 2 Red encounters.', req: { type: 'defeat', level: 3, count: 2 } });
qu({ id: 'eq_citadel', name: 'Storm Blackspire', tier: 'elite', valor: 2, text: 'Travel to Blackspire Citadel.', req: { type: 'travel', space: 'blackspire' } });
qu({ id: 'eq_wyrm', name: 'Wyrmslayer', tier: 'elite', valor: 3, text: 'Defeat Vaelthrax, the Cinder Wyrm.', req: { type: 'slay', monster: 'vaelthrax' } });
qu({ id: 'eq_silver', name: 'Silverbrook Errand', tier: 'elite', valor: 1, text: 'Collect the parcel at Silverbrook Mill.', req: { type: 'collect', space: 'silverbrook' } });
qu({ id: 'eq_gulch', name: 'Bones of the Gulch', tier: 'elite', valor: 1, text: 'Travel to Rattling Gulch.', req: { type: 'travel', space: 'rattlinggulch' }, reward: { draw: 2 } });
qu({ id: 'eq_veteran', name: 'Seasoned Veteran', tier: 'elite', valor: 1, text: 'Defeat 3 encounters of any level.', req: { type: 'defeat', level: 0, count: 3 } });

export const START_QUESTS = Object.values(QUESTS).filter((q) => q.tier === 'start').map((q) => q.id);
export const ELITE_QUESTS = Object.values(QUESTS).filter((q) => q.tier === 'elite').map((q) => q.id);

// ---------------------------------------------------------------- Discoveries
export const DISCOVERIES: Record<string, DiscoveryDef> = {
  gold: { id: 'gold', name: 'Gold Hoard', keep: true, icon: 'coin', text: 'Keep. In a city, discard to gain an item of your level.' },
  rune: { id: 'rune', name: 'Homeward Rune', keep: true, icon: 'rune', text: 'Keep. Instead of moving, discard to travel to any city.' },
  eye: { id: 'eye', name: 'Seer’s Eye', keep: true, icon: 'eye', text: 'Keep. During movement, discard to remove a hidden discovery anywhere.' },
  boots: { id: 'boots', name: 'Gearwing Boots', keep: true, icon: 'boots', text: 'Keep. Discard to reroll your movement or combat die.' },
  peddler: { id: 'peddler', name: 'Wandering Peddler', keep: true, icon: 'pack', text: 'Keep. During movement, discard to swap a bag item with a rival.' },
  ambush: { id: 'ambush', name: 'Ambush', keep: false, icon: 'dagger', text: 'If you fight this turn, your foe’s attack is ranged and deals +1 damage.' },
  map: { id: 'map', name: 'Misleading Map', keep: false, icon: 'map', text: 'The rival on your right moves you up to 2 spaces.' },
  leech: { id: 'leech', name: 'Mana Leech', keep: false, icon: 'leech', text: 'Discard 2 random ability cards.' },
  blight: { id: 'blight', name: 'Blight', keep: false, icon: 'skull', text: 'Max health -1 until you are defeated or take a Greater Remedy.' },
  keg: { id: 'keg', name: 'Powder Keg', keep: false, icon: 'bomb', text: 'You take 2 damage.' },
};
export const DISCOVERY_POOL: string[] = [
  ...Array(3).fill('gold'), ...Array(3).fill('rune'), ...Array(2).fill('eye'), ...Array(3).fill('boots'), ...Array(2).fill('peddler'),
  ...Array(2).fill('ambush'), ...Array(2).fill('map'), ...Array(2).fill('leech'), ...Array(2).fill('blight'), ...Array(3).fill('keg'),
];

/** Movement die faces: [move, energy]. */
export const MOVE_DIE: [number, number][] = [
  [2, 3], [3, 2], [3, 2], [4, 1], [4, 2], [5, 1],
];

export const WIN_VALOR = 8;
export const RENOWN_PER_LEVEL = 4;
export const UNDEFEATED_SLOTS = 4;
export const HAND_LIMIT = 10;

// Balance pass (tuned with tools/sim.ts): deck encounters hit harder and are tougher to drop.
for (const m of Object.values(MONSTERS)) {
  if (m.board) continue;
  m.def += 1;
  if (m.level >= 1) m.atk += 1;
  if (m.level >= 2 && m.dmg < 2) m.dmg += 1;
}
for (const m of Object.values(MONSTERS)) {
  if (m.board) {
    m.def += 1;
    m.atk += 1;
    if (m.id === 'gnarlbark' || m.id === 'khaz') m.board.valor = 0;
  } else if (m.level === 3) m.dmg += 1;
}
for (const [id, v] of Object.entries({ eq_gnarl: 1, eq_ruins: 1, eq_duel: 1, eq_ash: 2, eq_wolves: 1, eq_steppe: 1 })) QUESTS[id].valor = v;
// Pacing pass: the wyrm no longer pays out twice (trophy + quest) in a single blow.
MONSTERS.vaelthrax.board!.valor = 2;
QUESTS.eq_wyrm.valor = 1;
for (const s of HEROES.kaelen.stats) s.atk += 1;
for (const s of HEROES.sera.stats) { s.atk += 1; s.hp += 1; }
