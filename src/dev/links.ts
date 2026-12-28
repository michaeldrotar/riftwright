import { ABILITIES } from '../data/abilities';
import { ENEMIES } from '../data/enemies';
import { CHASSIS, CHASSIS_LIST, slotType } from '../data/parts';
import { MAPS, type MapDef } from '../data/maps';
import { SYNERGIES, type Trait } from '../data/synergies';
import type { SlotType } from '../data/types';
import { computeBuild, type Build } from '../game/build';
import { newSave, STARTERS } from '../game/workshop';
import { roster } from '../sim/director';
import { abilityTraits, armTraits } from '../sim/draft';
import { SAMPLES, type Sample } from './builds';
import { sampleMech } from './mechs';

/** Everything as a new player finds it: no training, no mastery, every design at Mk 1. */
export const FRESH = newSave(0, STARTERS[0], '');
/** Aliens of a front with how much of their group they make up at the end of a run. */
export const crowd = (d: MapDef) => [false, true].flatMap((big) => { const all = roster(d, big), sum = all.reduce((a, x) => a + x.w, 0); return all.map((x) => ({ ...x, big, share: x.w / sum, def: ENEMIES[x.id] })); });
export const frontsOf = (alien: string) => MAPS.flatMap((d) => { const x = crowd(d).find((q) => q.id === alien); return x ? [{ map: d, from: x.from }] : []; });
export const buildsWith = (part: string) => SAMPLES.filter((s) => Object.values(s.parts).includes(part));
export const buildsOn = (chassis: string) => SAMPLES.filter((s) => s.chassis === chassis);
/** Frames with a button for a part of this kind. */
export const wiredOn = (t: SlotType) => CHASSIS_LIST.filter((c) => c.live.some((k) => k !== 'chassis' && slotType(k) === t));
const built = new Map<string, Build>();
export const buildOf = (s: Sample) => { let b = built.get(s.id); if (!b) built.set(s.id, (b = computeBuild(sampleMech(s), FRESH))); return b; };
/** Synergies two of its parts can reach. */
export const synergiesOf = (s: Sample) => { const b = buildOf(s), guns = new Set(b.weapons.map((w) => w.slot)); const all: Trait[][] = [...b.weapons.map((w) => armTraits({ cur: w.def, def: w.def })), ...b.abilities.filter((a) => !guns.has(a.slot)).map((a) => abilityTraits({ id: a.id, def: ABILITIES[a.id] }))]; return SYNERGIES.filter((y) => all.some((p, i) => p.includes(y.a) && all.some((q, j) => i !== j && q.includes(y.b)))); };
export const slotsOf = (id: string) => CHASSIS[id].slots;
