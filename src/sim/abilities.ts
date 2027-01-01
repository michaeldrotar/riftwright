import { TAU, ahead, dist } from '../core/util';
import { ABILITIES } from '../data/abilities';
import type { AbilityDef, Tag } from '../data/types';
import type { AbilityTrick } from '../data/upgrades';
import type { BuiltAbility } from '../game/build';
import type { Unit } from './unit';
import { Arm, fire, flock, mine, opt, pick, turret, volley, well } from './weapons';
import { BRACE, type World } from './world';

export interface Slotted { id: string; def: AbilityDef; slot: string; tags: Tag[]; pow: number; fam: number; /** The weapon it belongs to, if it came with one. */ arm?: Arm; tricks: Set<AbilityTrick>; n: number; haste: number; power: number; cd: number; charges: number; queued: number; used: number }
export const makeSlotted = (b: BuiltAbility, fam: number, arm?: Arm): Slotted => ({ id: b.id, def: ABILITIES[b.id], slot: b.slot, tags: b.tags, pow: b.pow, fam, arm, tricks: new Set(), n: 0, haste: 0, power: 0, cd: 0, charges: 1, queued: 0, used: 9 });
export const maxCharges = (w: World, a: Slotted) => 1 + (a.tricks.has('charge') ? 1 : 0) + w.flag('charge') + (a.def.kind === 'mobility' ? w.flag('legCharge') : 0);
export const cooldown = (w: World, a: Slotted) => a.def.cd / (1 + w.st.haste + a.haste + (a.arm?.ups.cast ?? 0));
const FORMS = ['siege', 'beast', 'sky'];

export function stepAbilities(w: World) {
  for (const a of w.abs) { a.used += 1 / 60; const m = maxCharges(w, a); if (a.charges < m) { a.cd -= 1 / 60; if (a.cd <= 0) { a.charges++; a.cd = a.charges < m ? cooldown(w, a) : 0; if (a.charges === 1) w.sfx('ready', undefined, 0.35); } } if (a.queued > 0 && (a.queued -= 1 / 60) <= 0 && !w.silent()) run(w, a); }
}
export function useAbility(w: World, k: number): boolean {
  const a = w.abs[k]; if (!a || w.silent()) return false; if (a.charges <= 0) { w.sfx('error', undefined, 0.4); return false; } if (a.def.kind === 'mobility' && w.dash) return false;
  const m = maxCharges(w, a); if (a.charges >= m) a.cd = cooldown(w, a); a.charges--; a.used = 0; w.inc('abilities'); if (a.def.kind === 'mobility') w.inc('dash'); run(w, a); if (a.def.kind === 'mobility' && w.flag('dashBlast')) afterburn(w); if (a.tricks.has('twice') || w.rng.next() < w.flag('echo')) a.queued = 0.45;
  const me = w.me; if (a.tricks.has('wave')) { w.blast(me, 6 * w.area(), 50 + w.level() * 18, { dt: 'kin', knock: 2, stun: 0.4 }, true); w.ring(me, 6 * w.area(), 'gold'); w.sfx('slam', me, 0.6); } if (a.tricks.has('guard')) w.guard(me.max * 0.2); if (a.tricks.has('fury')) w.addBuff('fury', 5); if (a.tricks.has('rush')) w.addBuff('rush', 4); return true;
}
/** Dashes along the ground already hit what they pass; everything else blasts where it lands or starts. */
function afterburn(w: World) { const me = w.me, d = w.dash, go = () => w.blast(me, 3.2 * w.area(), 30 + w.level() * 12, { dt: 'therm', knock: 1.5 }); if (!d) go(); else if (d.hop) { const land = d.land; d.land = () => { land?.(); go(); }; } }
function shape(w: World, form: string, t: number) { if (w.flag('formLong')) t *= 2; w.form = form; w.addBuff('form', t * (1 + w.st.dur)); w.buff('form')!.t = t * (1 + w.st.dur); w.inc('forms'); w.sfx('morph', w.me); if (w.flag('formSurge')) { w.addBuff('surgeform', 5); w.blast(w.me, 6, 40 + w.level() * 14, { dt: 'arc', knock: 2 }); } }
/** Everything here either goes the way you are moving, happens around you, or finds its own target. */
function run(w: World, a: Slotted) {
  const me = w.me, v = a.def.v, d = (w.st.dur + 1) * (a.tricks.has('long') ? 1.6 : 1); if (a.arm) return launch(w, a, a.arm, v, d); const pw = a.pow * (1 + w.st.power + a.power + a.fam); const dt = a.def.dt ?? 'kin'; const hurt = (x: number) => x * pw * (1 + w.st.dmg + w.st[dt]) * (0.8 + 0.2 * w.level()); const ar = w.area(); const s = (id: string, vol = 0.8) => w.sfx(id, me, vol), L = a.tricks.has('long') ? 1.6 : 1;
  switch (a.id) {
    case 'sidestep': s('dash'); w.startDash(v[0], 32, { ghost: true }); break;
    case 'bulldoze': s('charge'); w.startDash(v[0], 21, { dmg: hurt(v[1]), r: 1.1, stun: 0.3 }); break;
    case 'brace': s('deploy'); w.addBuff('brace', v[0] * d); w.ring(me, BRACE, 'gold'); break;
    case 'pounce': case 'leap': s('jump'); w.startDash(v[0], a.id === 'leap' ? 15 : 18, { hop: a.id === 'leap' ? 4.6 : 2.6, ghost: true, land: () => w.blast(me, (a.id === 'leap' ? 4.4 : 3.4) * ar, hurt(v[1]), { dt, stun: 0.8, knock: 2, status: a.id === 'leap' ? 'burn' : undefined, amt: 0.2 }) }); break;
    case 'boost': s('dash'); w.startDash(v[0], 26, { ghost: true, land: () => w.addBuff('boost', 2 * d) }); break;
    case 'skitter': s('dash'); w.addBuff('skitter', v[0] * d); break;
    case 'drift': s('charge'); w.startDash(v[0], 25, { trail: hurt(v[1]) }); break;
    case 'quake': s('slam'); w.blast(me, v[1] * ar, hurt(v[0]), { dt, stun: 1, knock: 1.5 }); w.shake(0.4); break;
    case 'phasewalk': s('cloak'); w.addBuff('phase', v[0] * d); break;
    case 'mark': { const u = biggest(w, 18, true); if (u) { u.markT = v[1] * d; u.markA = v[0] / 100; s('alarm', 0.4); w.ring(u, u.r * 2.4, 'gold'); } break; }
    case 'rally': s('horn', 0.7); for (const u of w.units) if (u.kind === 'ally' && !u.dead) { u.hp = u.max; u.life += 5; } w.addBuff('rally', v[0] * d); w.ring(me, 9, 'gold'); break;
    case 'rampage': s('roar', 0.6); w.addBuff('rampage', v[0] * d); break;
    case 'ramcharge': s('charge'); w.startDash(v[0], 24, { dmg: hurt(v[1]), r: 1, stun: 1 }); break;
    case 'fear': s('screech'); w.foes.each(me, 9 * ar, (u) => { if (u.kind === 'foe' && dist(u, me) < 9 * ar) { u.fear = v[0] * d * (u.big ? 0.5 : 1); u.wind = 0; } }); w.blast(me, 9 * ar, hurt(v[1]), { dt }, true); w.ring(me, 9 * ar, dt); break;
    case 'overclock': s('charge'); for (const b of w.abs) if (b !== a) { b.charges = maxCharges(w, b); b.cd = 0; } w.addBuff('overclock', v[0] * d); break;
    case 'dominate': { const u = biggest(w, 16, false); if (u) { u.dead = true; w.dir.slain(u); w.ally(u.type, u, null, { tag: 'charmed', hp: u.max * 2, dmg: u.dmg * 3 * w.hard.hp ** 0.55, r: u.r, speed: Math.max(5.5, u.speed), reach: 1.8, rate: 0.9, life: v[0] * d, scale: u.scale }); w.ring(u, 3, 'void'); s('raise'); } break; }
    case 'divineseal': s('holy'); w.addBuff('seal', v[0] * d); w.heal(me.max * (v[1] / 100)); w.ring(me, 5, 'gold'); break;
    case 'morphBeast': shape(w, 'beast', v[0] * L); break; case 'morphSiege': shape(w, 'siege', v[0] * L); break; case 'morphSky': shape(w, 'sky', v[0] * L); break; case 'proteus': shape(w, FORMS[w.formN++ % 3], v[0] * L); break;
    case 'timestop': s('cloak'); w.stop = v[0] * d; w.ring(me, 16, 'void'); break;
    case 'selfrepair': s('repair'); w.heal((me.max * v[0]) / 100); w.ring(me, 3, 'heal'); break;
    case 'nanitecloud': s('swarm'); w.zone(me, { style: 'nanite', r: 5.5 * ar, dur: v[1] * d, every: 0.25, follow: me, fn: (q) => { w.blastQuiet(q, q.r, hurt(v[0]) * 0.25, { dt }); w.heal(me.max * 0.0025, true); } }); break;
    case 'cloak': s('cloak'); w.addBuff('cloak', v[0] * d); break; case 'surge': s('charge'); w.addBuff('surge', v[0] * d); break; case 'overdrive': s('dash'); w.addBuff('overdrive', v[0] * d); break;
    case 'blink': { const from = { x: me.x, z: me.z }, out = () => w.blast(me, 3.6 * ar, hurt(v[1]), { dt, knock: 1 }); s('blink'); out(); let q = v[0]; while (q > 1 && !w.obs.free(w.along(q), me.r)) q -= 0.4; me.place(w.along(q)); w.show('blink', from); w.show('blink', me); out(); break; }
    case 'barrage': s('missile'); for (let i = 0; i < v[1]; i++) w.lob(me, w.near(w.randomFoe(me, 17) ?? me, 2.5), 0.9, 9, { y: 3, dmg: hurt(v[0]), size: 1.5, splash: 3 * ar, style: 'missile', o: { dt, status: 'burn', amt: 0.15 } }, i * 0.06); break;
    case 'golem': s('deploy'); w.show('spawn', w.ally('golem', w.along(3), null, { hp: me.max * 3 * pw, dmg: hurt(60), rate: 0.8, reach: 2.4, r: 1.3, speed: 6.2, life: v[0] * d, scale: 1.1 }), { r: 2.4 }); break;
    case 'siphon': { s('void'); const r = 9 * ar; let n = 0; w.foes.each(me, r, (u) => { if (u.dead || dist(u, me) > r) return; if (n++ < 24) w.show('beam', u, { x2: me.x, z2: me.z, dt, w: 0.16 }); w.hit(u, hurt(v[0]), { dt }); }); w.heal((me.max * Math.min(20, n) * v[1]) / 100); break; }
    case 'novaburst': s('bigboom'); w.blast(me, v[1] * ar, hurt(v[0]), { dt, status: 'burn', amt: 0.5, knock: 2 }); w.shake(0.4); break;
    case 'storm': s('bigzap'); w.zone(me, { style: 'storm', r: 10 * ar, dur: v[1] * d, every: 1 / 6, follow: me, fn: (q) => { const u = w.randomFoe(me, q.r); if (!u) return; w.bolt(u, 'arc', 0.5); w.sfx('zap', u, 0.3); w.blast(u, 1.6, hurt(v[0]), { dt: 'arc' }, true); } }); break;
    case 'armydead': s('raise'); for (let i = 0; i < v[0]; i++) { const p = w.spotNear(ahead(me, (i / v[0]) * TAU, 3.4), 0.6), k = pw * (1 + w.flag('thrallPower')); w.ally('thrall', p, null, { hp: 90 * w.hard.hp * k, dmg: 11 * w.hard.hp ** 0.7 * k, reach: 1.4, speed: 7, r: 0.65, life: v[1] * d, tag: 'army' }); w.show('spawn', p, { r: 1 }); } break;
  }
}
/** Everything within reach of the mech, nearest first come first served. */
const around = (w: World, r: number, fn: (u: Unit) => void) => w.inCone(w.me, 0, TAU, r, fn);
/** Abilities that come with a weapon use its numbers, upgrades and all. */
function launch(w: World, s: Slotted, a: Arm, v: number[], d: number) {
  const me = w.me, c = a.cur, k = 1 + w.st.power + s.power, dmg = w.dmgOf(a) * k, r = w.range(a), far = Math.max(r, 12); const say = (id: string, vol = 0.8) => w.sfx(id, me, vol); const kick = () => w.kick(a.slot, me.aim, c.dt);
  switch (s.id) {
    case 'fullauto': say('charge', 0.6); a.hot = v[0] * d; break;
    case 'ringfire': for (let i = 0; i < v[0]; i++) w.later(0.02 + i * 0.16, () => { volley(w, a, Math.max(16, Math.round(c.count! * 1.6)), r, k); w.sfx('shotgun', me, 0.7); kick(); }); break;
    case 'whirl': w.zone(me, { dur: v[0] * d, every: 1 / 8, fn: (z) => { const R = r * 1.15; around(w, R, (u) => w.hit(u, dmg * 0.6, opt(a))); w.show('swing', me, { ang: z.t * 20, arc: 4.5, r: R, dt: c.dt, slot: a.slot }); w.sfx('saw', me, 0.4); } }); break;
    case 'slam': { const R = r * 1.35 + 1; say('slam', 1); w.blast(me, R, dmg * v[0], opt(a, { stun: 1.2, knock: 2 })); w.ring(me, R, c.dt); w.shake(0.4); kick(); break; }
    case 'flashover': { say('bigboom', 0.7); const R = r * 1.15; around(w, R, (u) => w.hit(u, dmg * c.rate * v[0], opt(a, { knock: 1 }))); for (let i = 0; i < 5; i++) w.show('cone', me, { ang: (i / 5) * TAU, arc: 1.4, r: R, dt: c.dt, slot: a.slot }); w.ring(me, R, c.dt); break; }
    case 'sweep': { say('laser'); const q0 = me.aim, seen = new Set<number>(), T = 0.9; w.zone(me, { dur: T, every: 1 / 60, fn: (z) => { const q = q0 + (z.t / T) * TAU, to = ahead(me, q, far); w.inLine(me, q, far, 0.9 * a.area, (u) => { if (seen.has(u.id)) return; seen.add(u.id); w.hit(u, dmg * c.rate * v[0], opt(a)); }); w.show('beam', me, { x2: to.x, z2: to.z, dt: c.dt, w: 0.8, slot: a.slot, t: 0.08 }); } }); break; }
    case 'salvo': for (let i = 0; i < v[0]; i++) w.later(0.02 + i * 0.17, () => { const t = w.randomFoe(me, r); if (t) fire(w, a, t, r); }); break;
    case 'surgearc': { say('bigzap'); let n = 0; around(w, r, (u) => { if (n++ < 30) w.fx.push({ k: 'arc', pts: [me.x, me.z, u.x, u.z], dt: c.dt }); w.hit(u, dmg * v[0], opt(a)); }); kick(); break; }
    case 'dive': say('swarm'); for (const u of w.units) if (u.arm === a && !u.dead && !u.state) { u.state = 1; u.aux = v[0] * k; u.t = -w.rng.range(0, 0.4); } a.launch += Math.round(flock(w, a)); a.cd = 0.8; break;
    case 'gunline': case 'crowd': { const n = v[0]; for (let i = 0; i < n; i++) turret(w, a, i, n, true); break; }
    case 'minering': for (let i = 0; i < v[0]; i++) mine(w, a, i, ahead(me, (i / v[0]) * TAU, i % 2 ? 3.2 : 5.6)); break;
    case 'fling': say('dash'); a.hot = v[0] * d; break;
    case 'pulse': for (let i = 0; i < v[0]; i++) w.later(0.02 + i * 0.4, () => fire(w, a, me, r)); break;
    case 'collapse': well(w, a, pick(w, { aim: 'pack' }, me, far, false) ?? me, c.splash! * w.area(a) * 2, dmg * v[0]); say('void'); break;
    case 'patch': say('repair'); w.heal((me.max * v[0] * k) / 100); w.ring(me, 3, 'heal'); break;
    case 'raiseshield': say('shield', 1); w.guard(c.shield! * a.pow * (1 + a.fam) * v[0] * k); w.blast(me, 6, 30 + w.level() * 8, { dt: 'kin', arm: a, knock: 5 }, true); w.ring(me, 6, 'shield'); break;
  }
}
const biggest = (w: World, r: number, bosses: boolean) => w.least(w.me, r + 3, 0, (u) => ((!bosses && (u.kind !== 'foe' || u.elite || u.type === 'runner')) || dist(u, w.me) - u.r > r ? 0 : -u.hp * (u.kind === 'boss' ? 1e6 : 1)));
