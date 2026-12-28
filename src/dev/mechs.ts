import { PAINTS } from '../data/projects';
import type { Mech } from '../game/model';
import { makePart, newMech } from '../game/workshop';
import { SAMPLES, type Sample } from './builds';

/** A sample as a mech you could deploy. */
export const sampleMech = (s: Sample): Mech => { const m = newMech(s.chassis, s.name, SAMPLES.indexOf(s) % PAINTS.length); for (const k in s.parts) m.parts[k] = makePart(s.parts[k]); return m; };
