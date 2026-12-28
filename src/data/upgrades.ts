import { special } from './special';
import type { AbilityDef, Special, StatKey, WeaponDef, WeaponKind } from './types';

export const RARITY = [
  { id: 0, name: 'Common', color: '#cfc5ad' }, { id: 1, name: 'Rare', color: '#58b4ff' }, { id: 2, name: 'Epic', color: '#c583ff' }, { id: 3, name: 'Legendary', color: '#ffb02e' },
] as const;
export const SYNERGY_COLOR = '#4fe3c1', POWER_COLOR = '#ffd34d', SPECIAL_COLOR = '#ff7a6b', TUNE_COLOR = '#ffa64d';
export type Rarity = 0 | 1 | 2 | 3;
/** How often each rarity turns up. Luck and a long run raise all but the first. */
export const ODDS = [62, 26, 9, 2.6];
const GROW = [1, 1.6, 2.4, 3.6];
/** Upgrades a part needs before each major upgrade. Every part can hold one; workshop training adds the others. */
export const SPECIAL_AT = [8, 16, 24] as const;
/** Once a part holds all the major upgrades it can, it is tuned every this many upgrades instead. */
export const TUNE_EVERY = 4;
/** The next reward for a part with `n` upgrades that can hold a major upgrade at each of `stops`. */
export const nextStop = (n: number, stops: readonly number[]) => { const i = stops.findIndex((s) => s > n); if (i >= 0) return { from: stops[i - 1] ?? 0, at: stops[i], tune: false }; const last = stops[stops.length - 1], from = last + Math.floor((n - last) / TUNE_EVERY) * TUNE_EVERY; return { from, at: from + TUNE_EVERY, tune: true }; };

/** Bonuses for the whole mech. */
export interface StatUp { k: StatKey; name: string; icon: string; v: number }
export const STAT_UPS: StatUp[] = [
  { k: 'dmg', name: 'Heavier Slugs', icon: 'bullet-impacts', v: 0.1 }, { k: 'rate', name: 'Quick Feed', icon: 'machine-gun-magazine', v: 0.08 }, { k: 'area', name: 'Wide Charge', icon: 'expand', v: 0.1 }, { k: 'crit', name: 'Hairline Cracks', icon: 'convergence-target', v: 0.06 }, { k: 'critDmg', name: 'Exposed Nerve', icon: 'backstab', v: 0.25 },
  { k: 'hullPct', name: 'Bolt-On Armor', icon: 'metal-plate', v: 0.12 }, { k: 'armor', name: 'Sloped Plate', icon: 'layered-armor', v: 6 }, { k: 'speedPct', name: 'Loose Governor', icon: 'sprint', v: 0.05 }, { k: 'repair', name: 'Living Weld', icon: 'auto-repair', v: 0.7 }, { k: 'shield', name: 'Spare Emitter', icon: 'shield', v: 14 }, { k: 'haste', name: 'Short Cycle', icon: 'stopwatch', v: 0.1 }, { k: 'magnet', name: 'Rich Seam', icon: 'magnet', v: 0.4 },
];
export const statValue = (u: StatUp, r: Rarity) => u.v * GROW[r];

/** Bonuses for one weapon: a little more than the same bonus for the whole mech. */
export type WeaponUpKey = 'dmg' | 'rate' | 'area' | 'count' | 'pierce' | 'chain' | 'crit' | 'amt' | 'dur' | 'range' | 'heal' | 'shield' | 'make' | 'cast';
export interface WeaponUp { name: string; icon: string; v: number; min?: Rarity; whole?: number[] }
export const WEAPON_UPS: Record<WeaponUpKey, WeaponUp> = {
  dmg: { name: 'damage', icon: 'bullet-impacts', v: 0.15 }, rate: { name: 'fire rate', icon: 'machine-gun-magazine', v: 0.11 }, area: { name: 'area', icon: 'expand', v: 0.14 }, range: { name: 'range', icon: 'spyglass', v: 0.12 }, crit: { name: 'critical chance', icon: 'convergence-target', v: 0.08 },
  count: { name: 'more', icon: 'triple-scratches', v: 1, min: 2, whole: [0, 0, 1, 2] }, pierce: { name: 'aliens pierced', icon: 'spiral-thrust', v: 1, whole: [1, 2, 3, 5] }, chain: { name: 'jumps', icon: 'lightning-arc', v: 1, whole: [1, 1, 2, 3] },
  amt: { name: 'effect strength', icon: 'chemical-drop', v: 0.25 }, dur: { name: 'duration', icon: 'hourglass', v: 0.14 }, heal: { name: 'repair', icon: 'health-capsule', v: 0.17 }, shield: { name: 'shield', icon: 'shield', v: 0.17 }, make: { name: 'build speed', icon: 'gears', v: 0.13 }, cast: { name: 'ability recharge', icon: 'stopwatch', v: 0.2 },
};
export const weaponUpValue = (k: WeaponUpKey, r: Rarity) => WEAPON_UPS[k].whole?.[r] ?? WEAPON_UPS[k].v * GROW[r];
/** Some kinds have their own word for a bonus. */
const WORD: Partial<Record<WeaponKind, Partial<Record<WeaponUpKey, string>>>> = { turret: { rate: 'build speed' }, mines: { rate: 'laying speed' }, mender: { rate: 'repair speed' }, ward: { rate: 'recharge speed' }, melee: { rate: 'swing speed' }, orbit: { rate: 'blade speed' }, strike: { rate: 'strike speed' }, nova: { rate: 'burst speed' }, well: { rate: 'opening speed' } };
export const upName = (kind: WeaponKind, k: WeaponUpKey) => WORD[kind]?.[k] ?? WEAPON_UPS[k].name;
/** What each kind of weapon can roll. */
export const KIND_UPS: Record<WeaponKind, WeaponUpKey[]> = {
  gun: ['dmg', 'rate', 'count', 'pierce', 'crit', 'range'], melee: ['dmg', 'rate', 'area', 'crit'], cone: ['dmg', 'area', 'amt', 'range'], beam: ['dmg', 'rate', 'range', 'count'], lob: ['dmg', 'rate', 'area', 'count'], homing: ['dmg', 'rate', 'count', 'crit'], chain: ['dmg', 'rate', 'chain', 'range'],
  drone: ['dmg', 'rate', 'make', 'dur', 'crit'], turret: ['dmg', 'rate', 'dur'], mines: ['dmg', 'rate', 'area', 'count'], orbit: ['dmg', 'rate', 'area', 'count'], nova: ['dmg', 'rate', 'area'], strike: ['dmg', 'rate', 'area', 'count'], well: ['dmg', 'area', 'dur', 'rate'], mender: ['heal', 'rate'], ward: ['shield', 'rate'],
};
export type AbilityUpKey = 'haste' | 'power';
export const ABILITY_UPS: Record<AbilityUpKey, WeaponUp> = { haste: { name: 'recharge', icon: 'stopwatch', v: 0.2 }, power: { name: 'power', icon: 'electric', v: 0.2 } };
export const abilityUpValue = (k: AbilityUpKey, r: Rarity) => ABILITY_UPS[k].v * GROW[r];

/* ───────── major upgrades any part can take, once its own have been used ───────── */
export const SHARED = ['Open Wounds|bleeding-wound|What it hits takes 25% more damage from everything|mark+0.25', 'Chain Reaction|mine-explosion|Whatever it kills explodes|bang+1', 'Appetite|carnivore-mouth|Each kill makes it hit harder for a while, up to 70%|hunger+0.7', 'Feedback|recycle|Its kills recharge your abilities|refund+0.1'].map(special);
export const SOFT = ['Charged Up|shield-echoes|All your weapons hit 30% harder while a shield holds|poise+0.3', 'Double Shift|gears|Works half again as fast|rate*1.5'].map(special);
/* ───────── tuning: smaller, and it can be taken again and again ───────── */
const TUNE = Object.fromEntries(['dmg|Hard Knocks|bullet-impacts|30% more damage|dmg*1.3', 'rate|Fresh Bearings|gears|25% faster|rate*1.25', 'range|Longer Lens|spyglass|30% more reach|range*1.3', 'crit|Fine Sights|convergence-target|20% more critical hits|crit+0.2', 'count|One More|triple-scratches|One more at a time|count+1', 'pierce|Sharp End|spiral-thrust|Goes through 3 more aliens|pierce+3', 'chain|Loose Wire|lightning-arc|Jumps to 2 more aliens|chain+2',
  'dur|Long Shift|hourglass|Lasts 30% longer|dur*1.3', 'make|Second Bench|factory|Builds 30% faster|make*1.3', 'amt|Strong Mix|chemical-drop|Its effect is 50% stronger|amt*1.5', 'big|Big Game|giant|40% more damage to big aliens|giant+0.4', 'heal|Clean Weld|health-capsule|Repairs 30% more|heal*1.3', 'shield|Thick Glass|shield|Shields 30% stronger|shield*1.3'].map((l) => { const i = l.indexOf('|'); return [l.slice(0, i), special(l.slice(i + 1))]; })) as Record<string, Special>;
const KIND_TUNE: Record<WeaponKind, string> = {
  gun: 'dmg rate count pierce range crit', melee: 'dmg rate range big crit', cone: 'dmg rate range amt', beam: 'dmg rate range big', lob: 'dmg rate count big', homing: 'dmg rate count crit', chain: 'dmg rate chain range', drone: 'dmg make dur crit', turret: 'dmg rate dur',
  mines: 'dmg rate count big', orbit: 'dmg rate count big', nova: 'dmg rate big', strike: 'dmg rate count big', well: 'dmg rate dur', mender: 'heal rate', ward: 'shield rate',
};
/** What a weapon can be tuned with. A decoy does its damage in one go, so it is only built faster and lasts longer. */
export const tunings = (d: WeaponDef): Special[] => KIND_TUNE[d.kind].split(' ').filter((k) => (k !== 'amt' || d.amt) && (k !== 'dmg' || d.dmg)).map((k) => TUNE[k]);
export const ABILITY_TUNES: { name: string; icon: string; text: string; add: Partial<Record<AbilityUpKey, number>> }[] = [{ name: 'Short Circuit', icon: 'stopwatch', text: 'Recharges 35% faster', add: { haste: 0.35 } }, { name: 'High Voltage', icon: 'electric', text: '40% more power', add: { power: 0.4 } }];

export const sharedSpecials = (d: WeaponDef): Special[] => (d.kind === 'mender' || d.kind === 'ward' ? SOFT : SHARED);

/** Major upgrades for abilities, by what they switch on. */
export type AbilityTrick = 'charge' | 'twice' | 'wave' | 'guard' | 'fury' | 'clock' | 'long' | 'rush';
export const ABILITY_TRICKS: Record<AbilityTrick, { name: string; icon: string; text: string }> = {
  charge: { name: 'Second Charge', icon: 'battery-pack', text: 'Holds one more charge' }, twice: { name: 'Say It Again', icon: 'echo-ripples', text: 'Goes off a second time right after the first' }, wave: { name: 'Shockwave', icon: 'earth-crack', text: 'Using it also blasts everything around you' }, guard: { name: 'Cushion', icon: 'shield', text: 'Using it also gives you a shield worth a fifth of your hull' },
  fury: { name: 'Adrenaline', icon: 'enrage', text: 'You hit 40% harder for 5 s after using it' }, clock: { name: 'Blood Clock', icon: 'sands-of-time', text: 'Every kill takes 0.2 s off its recharge' }, long: { name: 'Long Fuse', icon: 'hourglass', text: 'Lasts 60% longer' }, rush: { name: 'Slipstream', icon: 'sprint', text: 'You move 40% faster for 4 s after using it' },
};
const ORDER: Record<AbilityDef['kind'], AbilityTrick[]> = { mobility: ['charge', 'wave', 'fury', 'guard', 'clock'], offense: ['twice', 'clock', 'charge', 'rush', 'guard'], defense: ['fury', 'wave', 'clock', 'charge', 'rush'], summon: ['twice', 'clock', 'guard', 'charge', 'fury'], form: ['long', 'wave', 'clock', 'guard', 'charge'] };
/** Abilities that last a while, so lasting longer means something. */
const LASTS = new Set(['brace', 'skitter', 'phasewalk', 'mark', 'rally', 'rampage', 'fear', 'overclock', 'divineseal', 'timestop', 'nanitecloud', 'cloak', 'surge', 'overdrive', 'storm', 'golem', 'armydead', 'dominate']);
export const abilityTricks = (d: AbilityDef): AbilityTrick[] => (LASTS.has(d.id) ? ['long' as const, ...ORDER[d.kind].filter((x) => x !== 'twice')] : ORDER[d.kind]);
