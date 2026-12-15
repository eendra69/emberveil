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

// ---- Expansion heroes (original designs; archetypes only from the character-pack list)
// Oriel — Wildshaper
ab({ id: 'o_shift', name: 'Ursine Shift', cost: 0, timing: 'move', text: 'Switch form: Grove (ranged) ↔ Ursine (melee, +2 defense, +1 damage). Lasts until you switch back or fall.', mods: { shift: true } });
ab({ id: 'o_slumber', name: 'Deep Slumber', cost: 1, timing: 'move', text: 'Heal 3 damage.', mods: { heal: 3 },
  improved: { level: 2, text: 'Heal 4.', mods: { heal: 1 } } });
ab({ id: 'o_rake', name: 'Savage Rake', cost: 1, timing: 'combat', text: '+1 damage (+2 in Ursine form).', mods: { dmg: 1 }, formBonus: { dmg: 1 },
  improved: { level: 3, text: 'Also +1 attack.', mods: { atk: 1 } } });
ab({ id: 'o_mend', name: 'Verdant Mend', cost: 1, timing: 'move', text: 'Heal 2 damage.', mods: { heal: 2 },
  improved: { level: 1, text: 'Heal 2 and draw 1 card.', mods: { draw: 1 } } });
ab({ id: 'o_gale', name: 'Gale Rend', cost: 2, timing: 'combat', text: 'Play instead of your weapon: ranged attack 5.', mods: { replace: { atk: 5, type: 'ranged' } },
  improved: { level: 2, text: 'Ranged attack 6.', mods: { atk: 1 } } });
ab({ id: 'o_lunar', name: 'Lunar Brand', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 1, text: '+2 attack; +1 damage on ★.', mods: { onFace: { faces: [6], mods: { dmg: 1 } } } } });
ab({ id: 'o_stag', name: 'Stagstride', cost: 1, timing: 'move', text: '+3 movement.', mods: { move: 3 } });
ab({ id: 'o_dream', name: 'Dreamwalk', cost: 1, timing: 'combat', text: 'Enemy -2 attack.', mods: { enemyAtk: -2 } });
ab({ id: 'o_vines', name: 'Grasping Vines', cost: 1, timing: 'combat', text: 'Strike first: you resolve before the enemy.', mods: { firstStrike: true },
  improved: { level: 2, text: 'Also enemy -1 defense.', mods: { enemyDef: -1 } } });
// Aldric — Oathkeeper
ab({ id: 'a_vwrath', name: 'Vow of Wrath', cost: 1, timing: 'move', vow: true, text: 'VOW: +1 attack in every combat until another Vow replaces it or you are defeated.', mods: { atk: 1 },
  improved: { level: 3, text: '+1 attack and +1 damage.', mods: { dmg: 1 } } });
ab({ id: 'a_vzeal', name: 'Vow of Zeal', cost: 1, timing: 'move', vow: true, text: 'VOW: +1 damage when your combat die shows ★.', mods: { onFace: { faces: [6], mods: { dmg: 1 } } },
  improved: { level: 2, text: 'On 5-★.', mods: { onFace: { faces: [5, 6], mods: { dmg: 1 } } } } });
ab({ id: 'a_vradiance', name: 'Vow of Radiance', cost: 1, timing: 'move', vow: true, text: 'VOW: heal 1 whenever you win a combat.', mods: { healOnWin: 1 },
  improved: { level: 1, text: 'Heal 2.', mods: { healOnWin: 1 } } });
ab({ id: 'a_penance', name: 'Penance', cost: 1, timing: 'combat', text: 'Enemy -2 attack and -1 defense.', mods: { enemyAtk: -2, enemyDef: -1 } });
ab({ id: 'a_light', name: 'Hallowed Light', cost: 1, timing: 'move', text: 'Heal 3 damage.', mods: { heal: 3 },
  improved: { level: 2, text: 'Heal 4.', mods: { heal: 1 } } });
ab({ id: 'a_maul', name: 'Judgment Maul', cost: 2, timing: 'combat', text: "Play instead of your weapon: melee attack 5. Cancel the enemy's power.",
  mods: { replace: { atk: 5, type: 'melee' }, cancelEnemyPower: true }, improved: { level: 2, text: 'Melee attack 6.', mods: { atk: 1 } } });
ab({ id: 'a_might', name: 'Benediction of Might', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 3, text: '+3 attack.', mods: { atk: 1 } } });
ab({ id: 'a_insight', name: 'Benediction of Insight', cost: 1, timing: 'move', text: 'Draw 2 ability cards.', mods: { draw: 2 } });
ab({ id: 'a_aegis', name: 'Benediction of Aegis', cost: 1, timing: 'combat', text: 'Ignore the first 2 damage.', mods: { shield: 2 },
  improved: { level: 1, text: 'Ignore 3.', mods: { shield: 1 } } });
// Grimma — Flamecaller
ab({ id: 'g_lance', name: 'Inferno Lance', cost: 3, timing: 'combat', text: 'Play instead of your weapon: ranged attack 7.', mods: { replace: { atk: 7, type: 'ranged' } } });
ab({ id: 'g_step', name: 'Ember Step', cost: 1, timing: 'move', text: '+3 movement.', mods: { move: 3 },
  improved: { level: 2, text: '+5 movement.', mods: { move: 2 } } });
ab({ id: 'g_sear', name: 'Searing Touch', cost: 0, timing: 'combat', text: '+1 damage.', mods: { dmg: 1 } });
ab({ id: 'g_shock', name: 'Shockflare', cost: 1, timing: 'combat', text: 'Enemy -1 attack and -1 defense.', mods: { enemyAtk: -1, enemyDef: -1 } });
ab({ id: 'g_focus', name: 'Runic Focus', cost: 1, timing: 'move', text: 'Draw 2 ability cards.', mods: { draw: 2 } });
ab({ id: 'g_dash', name: 'Cinder Dash', cost: 0, timing: 'move', text: '+2 movement.', mods: { move: 2 } });
ab({ id: 'g_cone', name: 'Drakefire Cone', cost: 1, timing: 'combat', text: '+1 damage, enemy -1 defense.', mods: { dmg: 1, enemyDef: -1 },
  improved: { level: 3, text: '+2 damage, enemy -1 defense.', mods: { dmg: 1 } } });
ab({ id: 'g_well', name: 'Mana Well', cost: 0, timing: 'move', text: '+2 energy this turn.', mods: { energy: 2 } });
ab({ id: 'g_pillar', name: 'Pillar of Flame', cost: 2, timing: 'combat', text: 'Play instead of your weapon: ranged attack 5.', mods: { replace: { atk: 5, type: 'ranged' } },
  improved: { level: 2, text: 'Ranged attack 6.', mods: { atk: 1 } } });
ab({ id: 'g_orb', name: 'Blazing Orb', cost: 1, timing: 'combat', text: '+2 attack.', mods: { atk: 2 },
  improved: { level: 1, text: '+2 attack; +1 damage on ★.', mods: { onFace: { faces: [6], mods: { dmg: 1 } } } } });
ab({ id: 'g_ward', name: 'Runeward', cost: 1, timing: 'combat', text: 'Ignore the first 2 damage.', mods: { shield: 2 } });
ab({ id: 'g_tithe', name: 'Elemental Tithe', cost: 0, timing: 'combat', text: 'If you win this combat, gain 2 energy at the start of your next turn.', mods: { energyOnWin: 2 } });
ab({ id: 'g_mantle', name: 'Magma Mantle', cost: 1, timing: 'combat', text: '+1 defense. Whoever hits you takes 1 damage back.', mods: { def: 1, retaliate: 1 },
  improved: { level: 3, text: '+1 defense, 2 damage back.', mods: { retaliate: 1 } } });
ab({ id: 'g_break', name: 'Spellbreak', cost: 1, timing: 'combat', text: "Cancel the enemy's power. Draw 1 card.", mods: { cancelEnemyPower: true, draw: 1 } });
// Saelith — Bladedancer
ab({ id: 'd_fleet', name: 'Fleetfoot', cost: 0, timing: 'move', text: '+2 movement.', mods: { move: 2 } });
ab({ id: 'd_riposte', name: 'Riposte', cost: 1, timing: 'combat', text: 'Whoever hits you takes 2 damage back.', mods: { retaliate: 2 },
  improved: { level: 2, text: '3 damage back.', mods: { retaliate: 1 } } });
ab({ id: 'd_mastery', name: 'Blade Mastery', cost: 2, timing: 'combat', text: '+1 attack, +1 damage.', mods: { atk: 1, dmg: 1 },
  improved: { level: 3, text: '+2 attack, +1 damage.', mods: { atk: 1 } } });
ab({ id: 'd_goad', name: 'Goad', cost: 1, timing: 'combat', text: 'Enemy -2 defense.', mods: { enemyDef: -2 } });
ab({ id: 'd_veil', name: 'Duskveil', cost: 1, timing: 'move', text: 'Avoid every fight on the space where you end this turn.', mods: { evade: true } });
ab({ id: 'd_storm', name: 'Whirling Steel', cost: 2, timing: 'combat', text: 'Play instead of your weapon: melee attack 6.', mods: { replace: { atk: 6, type: 'melee' } } });
ab({ id: 'd_parry', name: 'Parry', cost: 1, timing: 'combat', text: 'Enemy -2 attack.', mods: { enemyAtk: -2 } });

// Hadrik — Twilight Confessor
ab({ id: 'h_draught', name: 'Umbral Ward Draught', cost: 1, timing: 'combat', text: "Cancel the enemy's triggered power.", mods: { cancelEnemyPower: true } });
ab({ id: 'h_unravel', name: 'Unravel', cost: 0, timing: 'move', text: 'HEX: the nearest rival within 4 spaces (not in a city) discards 1 random ability card.',
  mods: { hex: { range: 4, discard: 1 } }, improved: { level: 2, text: 'Discards 2 cards.', mods: { hex: { range: 4, discard: 2 } } } });
ab({ id: 'h_lantern', name: 'Lanternlight', cost: 2, timing: 'move', text: 'Heal all damage.', mods: { healAll: true },
  improved: { level: 3, text: 'Or instead travel to any city.', mods: { orCity: true } } });
ab({ id: 'h_spike', name: 'Thought Spike', cost: 1, timing: 'move', text: 'HEX: deal 1 damage to the nearest rival within 2 spaces (not in a city).',
  mods: { hex: { range: 2, dmg: 1 } }, improved: { level: 1, text: 'Also draw 1.', mods: { draw: 1 } } });
ab({ id: 'h_reliquary', name: 'Reliquary Find', cost: 1, timing: 'move', text: 'Gain an item of your level.', mods: { gainItem: true } });
ab({ id: 'h_chorus', name: 'Chorus of Mending', cost: 1, timing: 'combat', text: 'Ignore the first 1 damage.', mods: { shield: 1 } });
ab({ id: 'h_mist', name: 'Corroding Mist', cost: 2, timing: 'combat', text: 'Enemy -2 attack and -1 defense.', mods: { enemyAtk: -2, enemyDef: -1 } });
ab({ id: 'h_bloom', name: 'Woe or Bloom', cost: 2, timing: 'move', text: 'Heal 2. If you are undamaged: +1 max health until you are defeated.', mods: { bloom: true } });
ab({ id: 'h_leech', name: 'Leeching Dominion', cost: 1, timing: 'combat', text: '+1 damage; heal 1 if you win.', mods: { dmg: 1, healOnWin: 1 } });
ab({ id: 'h_weave', name: 'Shadow Weave', cost: 1, timing: 'combat', text: '+1 attack, +1 damage.', mods: { atk: 1, dmg: 1 },
  improved: { level: 3, text: '+2 attack, +2 damage.', mods: { atk: 1, dmg: 1 } } });
ab({ id: 'h_stave', name: 'Gravebloom Rite', cost: 0, timing: 'move', text: 'ATTACH to your weapon: +1 attack while it stays equipped.', mods: { attach: 'weapon', atk: 1 } });
ab({ id: 'h_halo', name: 'Halo Mantle', cost: 1, timing: 'combat', text: '+2 defense.', mods: { def: 2 } });
ab({ id: 'h_grace', name: 'Stillwater Grace', cost: 2, timing: 'combat', text: 'Ignore all combat damage this fight.', mods: { shield: 9 },
  improved: { level: 3, text: 'Also draw 1.', mods: { draw: 1 } } });
ab({ id: 'h_ward', name: 'Drinking Ward', cost: 2, timing: 'combat', text: 'Ignore the first 3 damage.', mods: { shield: 3 } });
ab({ id: 'h_penance', name: 'Shadowed Penance', cost: 1, timing: 'combat', text: 'Enemy -2 attack.', mods: { enemyAtk: -2 } });
ab({ id: 'h_dusk', name: 'Touch of Dusk', cost: 1, timing: 'combat', text: 'Play instead of your weapon: ranged attack 3.', mods: { replace: { atk: 3, type: 'ranged' } },
  improved: { level: 2, text: '+1 damage.', mods: { dmg: 1 } } });
ab({ id: 'h_fog', name: 'Mind Fog', cost: 1, timing: 'combat', text: 'Before the roll: BREAK OFF — the fight ends and nobody is hurt.', mods: { breakOff: true } });
// Ysolde — Battle-Mad Warden
ab({ id: 'y_drill', name: 'Weapon Drill', cost: 1, timing: 'move', text: 'ATTACH to your weapon: +1 attack while it stays equipped.', mods: { attach: 'weapon', atk: 1 } });
ab({ id: 'y_wind', name: 'Second Wind', cost: 1, timing: 'move', text: 'Take a card from your discard pile into your hand.', mods: { recall: 1 } });
ab({ id: 'y_wall', name: 'Shield Wall', cost: 2, timing: 'combat', text: 'Ignore the first 1 damage.', mods: { shield: 1 } });
ab({ id: 'y_press', name: 'Pressing Assault', cost: 1, timing: 'combat', text: 'Draw 1 card per damage you deal in this fight.', mods: { drawOnHit: true } });
ab({ id: 'y_rampage', name: 'Rampage', cost: 1, timing: 'combat', text: '+1 attack in melee.', mods: { atk: 1, meleeOnly: true } });
ab({ id: 'y_sidestep', name: 'Sidestep', cost: 1, timing: 'combat', text: 'Before the roll: BREAK OFF and step to a neighbouring space.', mods: { breakOff: true, sidestep: true } });
ab({ id: 'y_resolve', name: 'Grim Resolve', cost: 1, timing: 'combat', text: '+2 attack, -1 defense.', mods: { atk: 2, def: -1 } });
ab({ id: 'y_charge', name: 'Forward Rush', cost: 0, timing: 'move', text: '+1 movement.', mods: { move: 1 },
  improved: { level: 1, text: 'Also draw 1.', mods: { draw: 1 } } });
ab({ id: 'y_cyclone', name: 'Steel Cyclone', cost: 2, timing: 'move', text: 'HEX ALL: every rival within 2 spaces (not in a city) takes 1 damage.',
  mods: { hex: { range: 2, dmg: 1, all: true } }, improved: { level: 1, text: 'Rivals on your space take 1 more.', mods: { hex: { range: 2, dmg: 1, all: true, near: { range: 0, dmg: 1 } } } } });
ab({ id: 'y_quake', name: 'Seismic Stomp', cost: 1, timing: 'move', text: 'HEX ALL: every rival within 3 spaces (not in a city) takes 1 damage.',
  mods: { hex: { range: 3, dmg: 1, all: true } }, improved: { level: 3, text: 'Rivals within 1 space take 1 more.', mods: { hex: { range: 3, dmg: 1, all: true, near: { range: 1, dmg: 1 } } } } });
ab({ id: 'y_iron', name: 'Iron Constitution', cost: 2, timing: 'move', text: '+1 max health until you are defeated.', mods: { fortify: 1 } });
ab({ id: 'y_retribution', name: 'Retribution', cost: 1, timing: 'combat', text: 'Whoever hits you takes 2 damage back.', mods: { retaliate: 2 },
  improved: { level: 2, text: 'Also enemy -1 defense.', mods: { enemyDef: -1 } } });
ab({ id: 'y_redmist', name: 'Red Mist Hunt', cost: 3, timing: 'move', text: 'Remove an aggro foe within as many spaces as your movement roll.', mods: { purge: true } });
ab({ id: 'y_tracker', name: 'Hired Tracker', cost: 2, timing: 'combat', text: 'Play instead of your weapon: ranged attack 4 (a hired tracker shoots for you).', mods: { replace: { atk: 4, type: 'ranged' } } });
ab({ id: 'y_archer', name: 'Sellsword Archer', cost: 1, timing: 'combat', text: 'Play instead of your weapon: ranged attack 3.', mods: { replace: { atk: 3, type: 'ranged' } } });
ab({ id: 'y_greaves', name: 'Wrathplate Greaves', cost: 1, timing: 'move', text: 'ATTACH to your armour: +1 defense while it stays equipped.', mods: { attach: 'armor', def: 1 },
  improved: { level: 2, text: '+2 defense.', mods: { def: 1 } } });
ab({ id: 'y_poise', name: "Champion's Poise", cost: 1, timing: 'combat', text: '+1 damage.', mods: { dmg: 1 },
  improved: { level: 3, text: 'Also draw 1.', mods: { draw: 1 } } });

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
  oriel: {
    id: 'oriel', name: 'Oriel Thornsong', title: 'Wildshaper', faction: 'covenant', color: '#5fae5a',
    stats: [
      { hp: 5, atk: 2, def: 4, dmg: 1, type: 'ranged' },
      { hp: 6, atk: 3, def: 5, dmg: 1, type: 'ranged' },
      { hp: 7, atk: 4, def: 6, dmg: 2, type: 'ranged' },
      { hp: 8, atk: 5, def: 7, dmg: 2, type: 'ranged' },
    ],
    weaponTags: ['staff', 'bow'], armorTags: ['cloth', 'leather'],
    deck: deck({ o_shift: 2, o_slumber: 1, o_rake: 2, o_mend: 2, o_gale: 2, o_lunar: 3, o_stag: 2, o_dream: 1, o_vines: 1 }),
    blurb: 'Shapeshifter. A ranged healer who can take Ursine form to brawl.',
    form: { name: 'Ursine form', text: 'Ursine form: melee attack, +2 defense, +1 damage.', mods: { melee: true, def: 2, dmg: 1 } },
  },
  aldric: {
    id: 'aldric', name: 'Aldric Brightvow', title: 'Oathkeeper', faction: 'covenant', color: '#e6c35a',
    stats: [
      { hp: 6, atk: 2, def: 5, dmg: 1, type: 'melee' },
      { hp: 7, atk: 3, def: 6, dmg: 1, type: 'melee' },
      { hp: 8, atk: 4, def: 7, dmg: 2, type: 'melee' },
      { hp: 9, atk: 5, def: 8, dmg: 2, type: 'melee' },
    ],
    weaponTags: ['blade', 'axe'], armorTags: ['mail', 'plate'],
    deck: deck({ a_vwrath: 1, a_vzeal: 1, a_vradiance: 1, a_penance: 2, a_light: 2, a_maul: 2, a_might: 2, a_insight: 2, a_aegis: 2 }),
    blurb: 'Holy oathbound. Swears lasting Vows and mends his own wounds.',
  },
  hadrik: {
    id: 'hadrik', name: 'Hadrik Lanternbeard', title: 'Twilight Confessor', faction: 'covenant', color: '#b48cff',
    stats: [
      { hp: 5, atk: 2, def: 4, dmg: 1, type: 'ranged' },
      { hp: 6, atk: 3, def: 5, dmg: 1, type: 'ranged' },
      { hp: 7, atk: 4, def: 6, dmg: 2, type: 'ranged' },
      { hp: 8, atk: 5, def: 7, dmg: 2, type: 'ranged' },
    ],
    weaponTags: ['staff'], armorTags: ['cloth'],
    deck: deck({ h_draught: 1, h_unravel: 1, h_lantern: 1, h_spike: 1, h_reliquary: 1, h_chorus: 1, h_mist: 1, h_bloom: 1, h_leech: 1,
      h_weave: 1, h_stave: 1, h_halo: 1, h_grace: 1, h_ward: 1, h_penance: 1, h_dusk: 1, h_fog: 1 }),
    blurb: 'Lantern-bearing confessor. Heals with light, curses rivals from afar.',
    faith: true,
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
  grimma: {
    id: 'grimma', name: 'Grimma Cinderbellow', title: 'Flamecaller', faction: 'pact', color: '#ff7a2a',
    stats: [
      { hp: 4, atk: 3, def: 3, dmg: 1, type: 'ranged' },
      { hp: 5, atk: 4, def: 4, dmg: 1, type: 'ranged' },
      { hp: 6, atk: 5, def: 5, dmg: 2, type: 'ranged' },
      { hp: 7, atk: 6, def: 6, dmg: 2, type: 'ranged' },
    ],
    weaponTags: ['staff'], armorTags: ['cloth'],
    deck: deck({ g_lance: 1, g_step: 1, g_sear: 2, g_shock: 1, g_focus: 2, g_dash: 1, g_cone: 1, g_well: 1, g_pillar: 1, g_orb: 2,
      g_ward: 1, g_tithe: 1, g_mantle: 1, g_break: 1 }),
    blurb: 'Fire mage. Hits hardest of all, but has the frailest body.',
  },
  saelith: {
    id: 'saelith', name: 'Saelith Duskblade', title: 'Bladedancer', faction: 'pact', color: '#3fb7a8',
    stats: [
      { hp: 5, atk: 3, def: 5, dmg: 1, type: 'melee' },
      { hp: 6, atk: 4, def: 6, dmg: 1, type: 'melee' },
      { hp: 7, atk: 5, def: 7, dmg: 2, type: 'melee' },
      { hp: 8, atk: 6, def: 8, dmg: 2, type: 'melee' },
    ],
    weaponTags: ['blade', 'axe'], armorTags: ['leather', 'mail'],
    deck: deck({ d_fleet: 2, d_riposte: 2, d_mastery: 3, d_goad: 2, d_veil: 2, d_storm: 2, d_parry: 2 }),
    blurb: 'Elusive duelist. Dodges fights she cannot win and punishes every blow.',
  },
  ysolde: {
    id: 'ysolde', name: 'Ysolde Ravenmarch', title: 'Battle-Mad Warden', faction: 'pact', color: '#c8404f',
    stats: [
      { hp: 6, atk: 2, def: 5, dmg: 1, type: 'melee' },
      { hp: 7, atk: 3, def: 6, dmg: 1, type: 'melee' },
      { hp: 8, atk: 4, def: 7, dmg: 2, type: 'melee' },
      { hp: 9, atk: 5, def: 8, dmg: 2, type: 'melee' },
    ],
    weaponTags: ['blade', 'axe'], armorTags: ['mail', 'plate'],
    deck: deck({ y_drill: 1, y_wind: 1, y_wall: 1, y_press: 1, y_rampage: 1, y_sidestep: 1, y_resolve: 1, y_charge: 1, y_cyclone: 1,
      y_quake: 1, y_iron: 1, y_retribution: 1, y_redmist: 1, y_tracker: 1, y_archer: 1, y_greaves: 1, y_poise: 1 }),
    blurb: 'Discipline that cracks into fury: trades defense for raw damage each fight.',
    stance: { name: 'Frenzy', text: '+1 attack, -1 defense, +1 damage this fight (Yellow+: +2 attack, -2 defense).',
      mods: { atk: 1, def: -1, dmg: 1 }, improved: { level: 2, mods: { atk: 2, def: -2, dmg: 1 } } },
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
  power: { passive: true, text: '+1 attack in combat (from its level).', mods: { atk: 1 } } });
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
  power: { passive: true, text: '+1 defense in combat (from its level).', mods: { def: 1 } } });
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
  power: { passive: true, text: '+1 damage in combat (from its level).', mods: { dmg: 1 } } });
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
  power: { passive: true, text: '+1 attack and +1 damage (from its level).', mods: { atk: 1, dmg: 1 } } });
// board rewards
it({ id: 'bog_hide', name: 'Mirefang Hide', level: 1, kind: 'armor', def: 6, tag: 'leather', potions: ['health'] });
it({ id: 'heartwood', name: 'Heartwood Bow', level: 2, kind: 'weapon', atk: 6, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'khaz_plate', name: 'Sandreaver Plate', level: 3, kind: 'armor', def: 8, tag: 'plate', potions: ['health'] });
// expansion rewards
it({ id: 'smokeiron_cuirass', name: 'Smokeiron Cuirass', level: 3, kind: 'armor', def: 9, tag: 'mail', potions: ['health'] });
it({ id: 'artificer_lens', name: "Artificer's Lens", level: 3, kind: 'bag', potions: ['mana'],
  power: { passive: true, text: '+1 attack and +1 defense (from its level).', mods: { atk: 1, def: 1 } } });
it({ id: 'runebrand_sword', name: 'Runebrand Sword', level: 3, kind: 'weapon', atk: 8, type: 'melee', tag: 'blade', potions: ['health'] });
it({ id: 'emberbelly_staff', name: 'Emberbelly Staff', level: 3, kind: 'weapon', atk: 8, type: 'ranged', tag: 'staff', potions: ['mana'] });
it({ id: 'rimescale_plate', name: 'Rimescale Breastplate', level: 3, kind: 'armor', def: 9, tag: 'plate', potions: ['health'] });
it({ id: 'firemaw_handcannon', name: 'Firemaw Handcannon', level: 3, kind: 'weapon', atk: 8, type: 'ranged', tag: 'bow', potions: ['swift'] });
it({ id: 'duskwrought_plate', name: 'Duskwrought Breastplate', level: 3, kind: 'armor', def: 9, tag: 'plate', potions: ['health'] });
it({ id: 'idolstone_axe', name: 'Idolstone Axe', level: 3, kind: 'weapon', atk: 8, type: 'melee', tag: 'axe', potions: ['swift'] });
it({ id: 'quickblood_vial', name: 'Vial of Quickblood', level: 2, kind: 'bag', potions: ['health', 'health', 'health'] });
it({ id: 'sawtooth_cleaver', name: 'Sawtooth Cleaver', level: 2, kind: 'weapon', atk: 6, type: 'melee', tag: 'axe', potions: ['swift'],
  power: { faces: [6], text: 'On ★: +1 damage.', mods: { dmg: 1 } } });
it({ id: 'hallowed_longstaff', name: 'Hallowed Longstaff', level: 2, kind: 'weapon', atk: 6, type: 'ranged', tag: 'staff', potions: ['mana'] });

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
// expansion packs (only in the deck when that hero plays)
const star = (dmg = 1) => ({ faces: [6], text: `On ★: +${dmg} damage.`, mods: { dmg } });
// Oriel's pack
mo({ pack: 'oriel', id: 'daggerleg_spider', name: 'Daggerleg Spider', level: 1, type: 'melee', atk: 3, def: 6, dmg: 1, item: 'wolf_fang',
  power: { faces: [6], text: 'On ★: +1 damage (venom).', mods: { dmg: 1 } } });
mo({ pack: 'oriel', id: 'carrion_vulture', name: 'Carrion Vulture', level: 1, type: 'ranged', atk: 2, def: 6, dmg: 1, item: 'yew_bow' });
mo({ pack: 'oriel', id: 'mire_basilisk', name: 'Mire Basilisk', level: 1, type: 'melee', atk: 3, def: 7, dmg: 1, item: 'chain_shirt' });
mo({ pack: 'oriel', id: 'slag_elemental', name: 'Slag Elemental', level: 3, type: 'melee', atk: 6, def: 9, dmg: 2, item: 'flame_heart',
  power: { faces: [1, 2], text: 'On 1-2: +2 defense.', mods: { def: 2 } } });
// Aldric's pack
mo({ pack: 'aldric', id: 'burrowing_maw', name: 'Burrowing Maw', level: 2, type: 'melee', atk: 5, def: 8, dmg: 2, aggro: true, item: 'war_axe' });
// Grimma's pack
mo({ pack: 'grimma', id: 'cragtusk_boar', name: 'Cragtusk Boar', level: 0, type: 'melee', atk: 2, def: 5, dmg: 1, item: 'hand_axe' });
mo({ pack: 'grimma', id: 'cliff_lurker', name: 'Cliffside Lurker', level: 1, type: 'melee', atk: 3, def: 6, dmg: 1, item: 'bearded_axe' });
mo({ pack: 'grimma', id: 'forgeslag_insurgent', name: 'Forgeslag Insurgent', level: 1, type: 'melee', atk: 3, def: 7, dmg: 1, item: 'ranger_blade' });
mo({ pack: 'grimma', id: 'young_deepjaw', name: 'Young Deepjaw', level: 1, type: 'melee', atk: 3, def: 7, dmg: 2, item: 'bog_hide' });
mo({ pack: 'grimma', id: 'isle_raptor', name: 'Isle Raptor', level: 1, type: 'melee', atk: 3, def: 6, dmg: 1, aggro: true, item: 'wolf_fang' });
mo({ pack: 'grimma', id: 'highland_gorestalker', name: 'Highland Gorestalker', level: 2, type: 'melee', atk: 4, def: 7, dmg: 2, item: 'dune_leathers' });
mo({ pack: 'grimma', id: 'guild_enforcer', name: 'Shadowguild Enforcer', level: 2, type: 'melee', atk: 4, def: 8, dmg: 1, item: 'sun_saber',
  power: { faces: [1], text: 'On 1: +2 defense.', mods: { def: 2 } } });
mo({ pack: 'grimma', id: 'pyrewhite_matron', name: 'Pyrewhite Matron', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 1, item: 'sand_staff',
  power: { faces: [6], text: 'On ★: +2 defense (prayer).', mods: { def: 2 } } });
mo({ pack: 'grimma', id: 'ashen_inquisitor', name: 'Ashen Inquisitor', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 2, item: 'gold_idol' });
mo({ pack: 'grimma', id: 'ashrock_ambusher', name: 'Ashrock Ambusher', level: 2, type: 'melee', atk: 5, def: 7, dmg: 1, aggro: true, item: 'war_axe' });
mo({ pack: 'grimma', id: 'ancestral_shade', name: 'Ancestral Shade', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 1, item: 'harpy_bow' });
mo({ pack: 'grimma', id: 'cinderhide_saurian', name: 'Cinderhide Saurian', level: 3, type: 'melee', atk: 6, def: 9, dmg: 2, item: 'smokeiron_cuirass' });
mo({ pack: 'grimma', id: 'forgeheart_architect', name: 'Forgeheart Architect', level: 3, type: 'ranged', atk: 5, def: 10, dmg: 2, item: 'artificer_lens' });
mo({ pack: 'grimma', id: 'flamebound_warden', name: 'Flamebound Warden', level: 3, type: 'melee', atk: 6, def: 10, dmg: 2, item: 'runebrand_sword' });
mo({ pack: 'grimma', id: 'emberbelly_ogre', name: 'Emberbelly Ogre-Mage', level: 3, type: 'ranged', atk: 6, def: 9, dmg: 2, item: 'emberbelly_staff',
  power: { faces: [6], text: 'On ★: +2 attack.', mods: { atk: 2 } } });
mo({ pack: 'grimma', id: 'drakescale_spawn', name: 'Drakescale Spawn', level: 3, type: 'melee', atk: 6, def: 10, dmg: 2, item: 'rimescale_plate' });
// Saelith's pack
mo({ pack: 'saelith', id: 'reedfin_skulkers', name: 'Reedfin Skulkers', level: 0, type: 'melee', atk: 2, def: 5, dmg: 1, aggro: true, item: 'short_bow' });
mo({ pack: 'saelith', id: 'forgeslag_demolisher', name: 'Forgeslag Demolisher', level: 2, type: 'ranged', atk: 4, def: 7, dmg: 2, item: 'scale_mail' });
mo({ pack: 'saelith', id: 'mindleech_ghoul', name: 'Mindleech Ghoul', level: 2, type: 'melee', atk: 4, def: 8, dmg: 1, item: 'dune_leathers', power: star() });
mo({ pack: 'saelith', id: 'ashen_preserver', name: 'Ashen Preserver', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 1, item: 'sand_staff' });
mo({ pack: 'saelith', id: 'razorclaw_raptor', name: 'Razorclaw Raptor', level: 2, type: 'melee', atk: 5, def: 7, dmg: 1, aggro: true, item: 'quickblood_vial' });
mo({ pack: 'saelith', id: 'sawtooth_basilisk', name: 'Sawtooth Basilisk', level: 2, type: 'melee', atk: 5, def: 8, dmg: 2, item: 'sawtooth_cleaver' });
mo({ pack: 'saelith', id: 'temple_colossus', name: 'Sunken-Temple Colossus', level: 2, type: 'melee', atk: 5, def: 8, dmg: 2, item: 'scale_mail',
  power: { faces: [1, 2], text: 'On 1-2: +2 defense.', mods: { def: 2 } } });
mo({ pack: 'saelith', id: 'temple_deathwalker', name: 'Temple Deathwalker', level: 2, type: 'ranged', atk: 4, def: 8, dmg: 1, item: 'hallowed_longstaff' });
mo({ pack: 'saelith', id: 'alehall_bruiser', name: 'Alehall Bruiser', level: 3, type: 'melee', atk: 6, def: 9, dmg: 2, item: 'firemaw_handcannon' });
mo({ pack: 'saelith', id: 'vinejaw_berserker', name: 'Vinejaw Berserker', level: 3, type: 'melee', atk: 7, def: 9, dmg: 2, aggro: true, item: 'duskwrought_plate' });
mo({ pack: 'saelith', id: 'withering_matron', name: 'Withering Matron', level: 3, type: 'ranged', atk: 6, def: 9, dmg: 2, item: 'ember_cloak',
  power: { faces: [6], text: 'On ★: +2 attack.', mods: { atk: 2 } } });
mo({ pack: 'saelith', id: 'serpent_priest', name: 'Serpent-Idol High Priest', level: 3, type: 'ranged', atk: 6, def: 10, dmg: 2, item: 'idolstone_axe' });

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
// Expansion encounters join the deck of their level; the engine drops those whose hero is not playing.
const PACK_LEVELS: string[][] = [[], [], [], []];
for (const m of Object.values(MONSTERS)) if (m.pack && !m.board) PACK_LEVELS[m.level].push(m.id);
PACK_LEVELS.forEach((ids, lvl) => CHALLENGE_DECKS[lvl].push(...enc(ids)));

// ---------------------------------------------------------------- Quests
export const QUESTS: Record<string, QuestDef> = {};
function qu(def: QuestDef) {
  QUESTS[def.id] = def;
}
// starting
qu({ id: 'sq_watch', name: 'Light the Watchfire', tier: 'start', valor: 1, text: 'Travel to the Old Watchtower.', req: { type: 'travel', space: 'watchtower' } });
qu({ id: 'sq_ford', name: 'Ferryman’s Toll', tier: 'start', valor: 1, text: 'Collect the toll token at Duskmere Ford.', req: { type: 'collect', space: 'duskmere' } });
qu({ id: 'sq_vermin', name: 'Vermin Cull', tier: 'start', valor: 1, text: 'Defeat 2 Grey encounters (Grey only).', req: { type: 'defeat', level: 0, count: 2, exact: true }, reward: { draw: 1 } });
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
// expansion quests (only when that hero plays)
qu({ pack: 'oriel', id: 'oq_mend', name: 'Mending the Grove', tier: 'start', valor: 1, text: 'Travel to Hollow Oak.', req: { type: 'travel', space: 'hollowoak' } });
qu({ pack: 'oriel', id: 'oq_wings', name: 'Wings over Duskmere', tier: 'elite', valor: 1, text: 'Defeat 2 Green (or higher) encounters.', req: { type: 'defeat', level: 1, count: 2 }, reward: { draw: 2 } });
qu({ pack: 'oriel', id: 'oq_slag', name: 'The Slag Heart', tier: 'elite', valor: 2, text: 'Collect the slag heart in the Obsidian Wastes.', req: { type: 'collect', space: 'obsidian' } });
qu({ pack: 'oriel', id: 'oq_moon', name: 'Moonlit Pact', tier: 'elite', valor: 1, text: 'Travel to the Moonwell Shrine.', req: { type: 'travel', space: 'moonwell' }, reward: { item: 1 } });
qu({ pack: 'aldric', id: 'aq_oath', name: 'Oath at the Watchfire', tier: 'start', valor: 1, text: 'Travel to the Old Watchtower.', req: { type: 'travel', space: 'watchtower' } });
qu({ pack: 'aldric', id: 'aq_pilgrims', name: 'Shelter the Pilgrims', tier: 'elite', valor: 1, text: 'Collect the pilgrims’ tokens at Silverbrook Mill.', req: { type: 'collect', space: 'silverbrook' }, reward: { draw: 2 } });
qu({ pack: 'aldric', id: 'aq_maw', name: 'Seal the Burrowing Maw', tier: 'elite', valor: 2, text: 'Defeat 2 Yellow (or higher) encounters.', req: { type: 'defeat', level: 2, count: 2 } });
qu({ pack: 'aldric', id: 'aq_vigil', name: 'Vigil at Blackspire', tier: 'elite', valor: 2, text: 'Travel to Blackspire Citadel.', req: { type: 'travel', space: 'blackspire' } });
qu({ pack: 'grimma', id: 'gq_sparks', name: 'Sparks at Millbrook', tier: 'start', valor: 1, text: 'Collect the spark-crate at Millbrook.', req: { type: 'collect', space: 'millbrook' } });
qu({ pack: 'grimma', id: 'gq_uprising', name: 'The Forgeslag Uprising', tier: 'elite', valor: 1, text: 'Defeat 2 Green (or higher) encounters.', req: { type: 'defeat', level: 1, count: 2 }, reward: { item: 2 } });
qu({ pack: 'grimma', id: 'gq_ogre', name: 'Ogre in the Ashes', tier: 'elite', valor: 2, text: 'Defeat 2 Red encounters.', req: { type: 'defeat', level: 3, count: 2 } });
qu({ pack: 'grimma', id: 'gq_lens', name: 'Lens of the Architect', tier: 'elite', valor: 2, text: 'Collect the lens at Ochre Spire.', req: { type: 'collect', space: 'ochrespire' } });
qu({ pack: 'saelith', id: 'dq_reedfin', name: 'Reedfin Raid', tier: 'start', valor: 1, text: 'Defeat 2 Grey encounters (Grey only).', req: { type: 'defeat', level: 0, count: 2, exact: true }, reward: { draw: 1 } });
qu({ pack: 'saelith', id: 'dq_brawl', name: 'The Alehall Brawl', tier: 'elite', valor: 2, text: 'Defeat a rival hero in a duel.', req: { type: 'duel' } });
qu({ pack: 'saelith', id: 'dq_temple', name: 'The Sunken Temple', tier: 'elite', valor: 2, text: 'Collect the idol at Dustwind Ruins.', req: { type: 'collect', space: 'dustwind' } });
qu({ pack: 'saelith', id: 'dq_hundred', name: 'Dance of a Hundred Blades', tier: 'elite', valor: 1, text: 'Defeat 3 encounters of any level.', req: { type: 'defeat', level: 0, count: 3 } });

export const START_QUESTS = Object.values(QUESTS).filter((q) => q.tier === 'start').map((q) => q.id);
export const ELITE_QUESTS = Object.values(QUESTS).filter((q) => q.tier === 'elite').map((q) => q.id);

// ---------------------------------------------------------------- Discoveries
export const DISCOVERIES: Record<string, DiscoveryDef> = {
  gold: { id: 'gold', name: 'Gold Hoard', keep: true, icon: 'coin', text: 'Keep. In a city, discard to gain an item of your level.' },
  rune: { id: 'rune', name: 'Homeward Rune', keep: true, icon: 'rune', text: 'Keep. Instead of moving, discard to travel to any city.' },
  eye: { id: 'eye', name: 'Seer’s Eye', keep: true, icon: 'eye', text: 'Keep. During movement, discard to remove a hidden discovery anywhere.' },
  boots: { id: 'boots', name: 'Gearwing Boots', keep: true, icon: 'boots', text: 'Keep. Discard to reroll your movement or combat die.' },
  peddler: { id: 'peddler', name: 'Wandering Peddler', keep: true, icon: 'pack', text: 'Keep. During movement, discard to take an item from a rival’s bag; that rival then takes one from yours, if you have any.' },
  ambush: { id: 'ambush', name: 'Ambush', keep: false, icon: 'dagger', text: 'If you fight an encounter this turn (not a duel), its attack is ranged and deals +1 damage.' },
  map: { id: 'map', name: 'Misleading Map', keep: false, icon: 'map', text: 'The rival on your right moves you up to 2 spaces.' },
  leech: { id: 'leech', name: 'Mana Leech', keep: false, icon: 'leech', text: 'Discard 2 random ability cards.' },
  blight: { id: 'blight', name: 'Blight', keep: false, icon: 'skull', text: 'Max health -1 until you are defeated or take a Greater Remedy.' },
  keg: { id: 'keg', name: 'Powder Keg', keep: false, icon: 'bomb', text: 'You take 2 damage.' },
  veilrift: { id: 'veilrift', name: 'Fortune Card: Veilrift', keep: false, icon: 'rune', pack: 'saelith',
    text: 'Choose: draw 2 ability cards, or be pulled through the rift to a random space you may enter.' },
};
export const DISCOVERY_POOL: string[] = [
  ...Array(3).fill('gold'), ...Array(3).fill('rune'), ...Array(2).fill('eye'), ...Array(3).fill('boots'), ...Array(2).fill('peddler'),
  ...Array(2).fill('ambush'), ...Array(2).fill('map'), ...Array(2).fill('leech'), ...Array(2).fill('blight'), ...Array(3).fill('keg'), ...Array(2).fill('veilrift'),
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
// Expansion balance (tools/sim.ts, 4 of 8 heroes per game): the two plain melee covenant heroes needed more bite.
for (const s of HEROES.aldric.stats) s.atk += 1;
for (const s of HEROES.kaelen.stats) s.atk += 1;
// Second expansion balance (tools/sim.ts, 4 of 10 heroes per game): Hadrik gets the same lift Sera needed.
for (const s of HEROES.hadrik.stats) { s.atk += 2; s.hp += 1; }
for (const s of HEROES.ysolde.stats) s.atk += 1;
