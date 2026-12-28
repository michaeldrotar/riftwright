import { TAU, angDiff, clamp } from '../core/util';
import type { WeaponUpKey } from '../data/upgrades';
import { PARTS } from '../data/parts';
import type { Special, Status, Tag, WeaponDef } from '../data/types';
import type { World } from './world';
import { Unit, type HitOpt } from './unit';

/** How much of its speed, and of its damage, a broken weapon has left. */
export const LIMP = 0.5;
/** Condition a broken weapon has to get back to before it works properly. */
export const WORKING = 0.5;
/** A mounted weapon during a run: its base numbers, the upgrades it has gathered, and the numbers that result. */
export class Arm {
  /** Condition, 1 to 0. At 0 the weapon breaks: it limps along until enough of it has been repaired. */ hp = 1; broken = false;
  n = 0; ups: Partial<Record<WeaponUpKey, number>> = {}; cur: WeaponDef; bonus = 0; crit = 0; area = 1; /** Major upgrades it has taken, and what it has been tuned with. */ taken: Special[] = []; tuned: Special[] = [];
  cd = 0; heat = 0; shots = 0; spin = 0; dealt = 0; kills = 0; name: string; icon: string; beams: (Unit | null)[] = []; /** When each alien can be cut again. */ cut = new Map<number, number>(); tick = 0;
  /** 0 to 1: how much its recent kills have fed it. Seconds left of its own ability. Drones still to launch at once. */ fed = 0; hot = 0; launch = 0;
  constructor(public slot: string, public part: string, public def: WeaponDef, public pow: number, public tags: Tag[], public fam: number) { const p = PARTS[part]; this.name = p.name; this.icon = p.icon; this.cur = { ...def }; this.refit(); this.launch = Math.round((def.make ?? 0) * (def.dur ?? 0)); }
  /** Applies every upgrade to the base numbers. */
  refit() {
    const c: WeaponDef = { ...this.def }, u = this.ups, n = c as unknown as Record<string, number>;
    for (const m of [...this.taken, ...this.tuned]) { Object.assign(c, m.set); for (const k in m.add) n[k] = (n[k] ?? 0) + m.add[k as keyof WeaponDef]!; for (const k in m.mul) n[k] = (n[k] ?? 0) * m.mul[k as keyof WeaponDef]!; }
    c.rate *= 1 + (u.rate ?? 0); c.range *= 1 + (u.range ?? 0); c.count = Math.round(c.count ?? 1) + (u.count ?? 0); if (u.pierce) c.pierce = (c.pierce ?? 0) + u.pierce; if (u.chain) c.chain = (c.chain ?? 0) + u.chain; if (c.amt) c.amt *= 1 + (u.amt ?? 0); if (c.dur) c.dur *= 1 + (u.dur ?? 0); if (c.heal) c.heal *= 1 + (u.heal ?? 0); if (c.shield) c.shield *= 1 + (u.shield ?? 0); if (c.make) c.make *= 1 + (u.make ?? 0);
    this.area = 1 + (u.area ?? 0); this.crit = (u.crit ?? 0) + (c.crit ?? 0); this.bonus = u.dmg ?? 0; this.cur = c;
  }
  /** Puts some of its condition back. True if that was enough to get a broken weapon working properly again. */
  mend(v: number) { this.hp = Math.min(1, this.hp + v); if (!this.broken || this.hp < WORKING) return false; this.broken = false; return true; }
  add(k: WeaponUpKey, v: number) { this.ups[k] = (this.ups[k] ?? 0) + v; this.n++; this.refit(); }
  take(s: Special) { this.taken.push(s); this.refit(); }
  tune(s: Special) { this.tuned.push(s); this.refit(); }
}

const cand: { u: Unit; d: number }[] = [];
/** The best target for what this weapon is good at. `skip` keeps a second beam or arc off the first one's target. */
export function pick(w: World, a: { cur: WeaponDef }, x: number, z: number, range: number, see: boolean, skip?: (Unit | null)[]): Unit | null {
  cand.length = 0; const { aim, status } = a.cur; w.foes.each(x, z, range + 2.5, (u) => { if (u.dead || u.vis <= 0 || u.invuln > 0 || skip?.includes(u)) return; const d = Math.hypot(u.x - x, u.z - z) - u.r; if (d > range) return; cand.push({ u, d: aim === 'near' ? d : score(w, u, d, aim, status, range) }); });
  if (!cand.length) return null; cand.sort((p, q) => p.d - q.d); if (!see) return cand[0].u; for (let i = 0; i < Math.min(7, cand.length); i++) { const u = cand[i].u; if (u.flying || w.obs.clear(x, z, u.x, u.z, u.solid)) return u; } return null;
}
const score = (w: World, u: Unit, d: number, aim: WeaponDef['aim'], status: Status | undefined, range: number) => {
  switch (aim) {
    case 'big': return -(u.kind === 'boss' ? 1e9 : u.elite ? 1e8 : 0) - u.hp + d * 0.5;
    case 'pack': { let n = 0; w.foes.each(u.x, u.z, 3, (o) => { if (!o.dead) n += o.big ? 2 : 1; }); return -Math.min(14, n) + (d / range) * 2; }
    case 'fresh': return (w.afflicted(u, status) ? 1000 : 0) + d; case 'weak': return u.hp + d; default: return d;
  }
};
/** One step for every mounted weapon. */
export function stepWeapons(w: World, dt: number) {
  const me = w.me, full = dt, rate = w.rate(); let aim: Unit | null = null; if (w.silent()) return;
  for (const a of w.arms) {
    dt = a.broken ? full * LIMP : full; const c = a.cur, held = a.hot > 0 && c.kind === 'gun' ? 3 : 1; a.cd -= dt * rate * held; a.heat = Math.max(0, a.heat - dt * 0.5); a.fed = Math.max(0, a.fed - dt * 0.05); if (a.hot > 0) a.hot -= dt;
    switch (c.kind) {
      case 'orbit': orbit(w, a, dt, rate); continue; case 'drone': drones(w, a, dt); continue;
      case 'beam': { const t = beam(w, a, dt, rate); aim ??= t; continue; }
      case 'mender': if (a.cd <= 0) { a.cd = 1 / c.rate; if (me.hp < me.max || c.shield) { w.heal(c.heal! * a.pow * (1 + a.fam)); if (c.shield) w.guard(c.shield * a.pow); } if (c.boom) { w.blastQuiet(me.x, me.z, c.splash! * w.area(a), w.dmgOf(a, c.boom), opt(a)); w.fx.push({ k: 'ring', x: me.x, z: me.z, r: c.splash! * w.area(a), dt: 'gold' }); } } continue;
      case 'ward': if (a.cd <= 0) { a.cd = 1 / c.rate; w.guard(c.shield! * a.pow * (1 + a.fam)); w.sfx('shield', me.x, me.z, 0.5); if (c.boom) w.blast(me.x, me.z, c.splash! * w.area(a), w.dmgOf(a, c.boom), opt(a, { knock: c.knock })); } continue;
      case 'mines': if (a.cd <= 0) { a.cd = 1 / c.rate; for (let i = 0; i < c.count!; i++) mine(w, a, i); } continue;
      case 'turret': if (a.cd <= 0 && (w.foesNear(me.x, me.z, c.range + 4) || c.boom)) { if (c.boom && !w.foesNear(me.x, me.z, c.range)) continue; a.cd = 1 / (c.rate * (1 + (c.boom ? 0 : w.flag('quickBuild')))); const n = c.count! + (c.boom ? 0 : w.flag('extraSummon')); for (let i = 0; i < n; i++) turret(w, a, i, n); } continue;
    }
    if (a.cd > 0) continue; const range = w.range(a); const see = c.kind === 'gun' || c.kind === 'cone'; const t = c.kind === 'nova' ? w.foesNear(me.x, me.z, c.range * w.area(a)) : pick(w, a, me.x, me.z, range, see); if (!t) continue; aim ??= t;
    const spun = c.ramp && c.kind === 'gun' ? (a.heat = Math.min(1, a.heat + 0.12)) * c.ramp : 0; a.cd = Math.max(a.cd, -0.05) + 1 / (c.rate * (1 + spun)); a.shots++; fire(w, a, t, range);
  }
  if (aim) { me.aim = Math.atan2(aim.x - me.x, aim.z - me.z); w.aimT = 0.6; } else if ((w.aimT -= full) < 0) me.aim = me.face;
}
/** What a hit from this weapon carries with it. */
export const opt = (a: Arm, x: Partial<HitOpt> = {}): HitOpt => { const c = a.cur; return { dt: c.dt, arm: a, crit: a.crit, melee: c.kind === 'melee' || c.kind === 'orbit', status: c.status, amt: c.amt, knock: c.knock, stun: c.stun, freeze: c.freeze, leech: c.leech, raise: c.raise, execute: c.execute, nth: !!c.nth && a.shots % c.nth === 0, ...x }; };
const muzzle = (w: World, a: Arm, ang: number) => { const s = a.slot.includes('L') ? 1 : a.slot.includes('R') ? -1 : 0, k = w.build.scale; return { x: w.me.x + (Math.cos(ang) * 0.75 * s + Math.sin(ang) * 0.9) * k, z: w.me.z + (-Math.sin(ang) * 0.75 * s + Math.cos(ang) * 0.9) * k }; };
const SOUND: Partial<Record<WeaponDef['kind'], string>> = { cone: 'flame', lob: 'missile', homing: 'pew', chain: 'zap', nova: 'frost', strike: 'holy', well: 'void' };

/** Shots all the way around, evenly spread. */
export function volley(w: World, a: Arm, n: number, range = w.range(a), k = 1) { const c = a.cur, me = w.me, sp = c.speed!, off = w.rng.range(0, TAU); for (let i = 0; i < n; i++) { const q = off + (i / n) * TAU; w.shoot({ x: me.x + Math.sin(q) * 0.8, z: me.z + Math.cos(q) * 0.8, vx: Math.sin(q) * sp, vz: Math.cos(q) * sp, dmg: w.dmgOf(a) * k, dt: c.dt, size: c.size ?? 1, life: (range + 1.5) / sp, pierce: c.pierce ?? 0, splash: (c.splash ?? 0) * w.area(a), style: c.dmg > 60 ? 'rail' : c.splash && c.size ? 'plasma' : 'shot', o: opt(a), pool: c.pool, pull: c.pull, split: c.split, bounce: c.bounce }); } }
/** One sweep of a melee weapon. */
function swing(w: World, a: Arm, t: Unit, ang: number, range: number, dmg: number) {
  const c = a.cur, me = w.me, arc = Math.min(TAU, c.arc! * a.area); let hits = 0; w.foes.each(me.x, me.z, range + 2.5, (u) => { if (u.dead || Math.hypot(u.x - me.x, u.z - me.z) - u.r > range || (arc < 6.2 && Math.abs(angDiff(ang, Math.atan2(u.x - me.x, u.z - me.z))) > arc / 2 + Math.atan2(u.r, Math.hypot(u.x - me.x, u.z - me.z)))) return; hits++; w.hit(u, dmg * (c.ramp ? 1 + a.heat * c.ramp : 1), opt(a)); });
      if (c.ramp) a.heat = Math.min(1, a.heat + 0.35 / c.rate + 0.2 / c.rate); if (c.splash) w.blast(t.x, t.z, c.splash * w.area(a), dmg * 0.6, opt(a, { melee: true })); if (hits) { if (c.heal) w.heal(c.heal * a.pow * Math.min(8, hits)); if (c.shield) w.guard(c.shield * a.pow); if (c.pool) w.pool(t.x, t.z, (c.splash ?? 2) * w.area(a), dmg * c.pool, a); } w.fx.push({ k: 'swing', x: me.x, z: me.z, ang, arc: Math.min(6.28, arc), r: range, dt: c.dt, slot: a.slot });
}
export function fire(w: World, a: Arm, t: Unit, range = w.range(a)) {
  const c = a.cur, me = w.me, ang = Math.atan2(t.x - me.x, t.z - me.z), dmg = w.dmgOf(a), ar = w.area(a); const n = c.count ?? 1, split = w.flag('splitShot'); const id = c.kind === 'gun' ? (c.count! > 5 ? 'shotgun' : c.dmg > 60 ? 'rail' : c.splash ? 'plasma' : c.dmg > 15 ? 'cannon' : 'gun') : c.kind === 'melee' ? (c.dmg > 45 ? 'slam' : c.rate > 2.4 ? 'saw' : 'punch') : c.kind === 'lob' && c.dmg > 60 ? 'mortar' : c.dt === 'cryo' && c.kind === 'cone' ? 'spray' : SOUND[c.kind]; if (id) w.sfx(id, me.x, me.z, 0.55);
  switch (c.kind) {
    case 'gun': {
      const m = muzzle(w, a, ang), sp = c.speed!, lead = Math.min(0.8, Math.hypot(t.x - m.x, t.z - m.z) / sp); const base = Math.atan2(t.x + t.vx * lead - m.x, t.z + t.vz * lead - m.z); if (c.ring) { volley(w, a, n + split * 2, range); w.kick(a.slot, ang, c.dt); break; } const k = n + (n < 6 ? split : split * 2), fan = Math.max(c.spread ?? 0, k > 1 ? Math.min(0.5, 0.07 * (k - 1)) : 0); const nth = w.flag('fourthShot') && a.shots % 4 === 0;
      for (let i = 0; i < k; i++) { const off = k > 1 ? ((i / (k - 1)) * 2 - 1) * fan : (w.rng.next() * 2 - 1) * (c.spread ?? 0), q = base + off + (k > 5 ? w.rng.range(-0.04, 0.04) : 0); w.shoot({ x: m.x, z: m.z, vx: Math.sin(q) * sp, vz: Math.cos(q) * sp, dmg, dt: c.dt, size: c.size ?? 1, life: (range + 1.5) / sp, pierce: c.pierce ?? 0, splash: (c.splash ?? 0) * ar, style: c.dmg > 60 ? 'rail' : c.splash && c.size ? 'plasma' : 'shot', o: opt(a, nth ? { nth: true } : {}), pool: c.pool, pull: c.pull, split: c.split, bounce: c.bounce }); }
      w.fx.push({ k: 'muzzle', x: m.x, z: m.z, ang, dt: c.dt, slot: a.slot, big: c.dmg > 15 }); break;
    }
    case 'melee': {
      swing(w, a, t, ang, range, dmg); if (c.wave) { const sp = 24; w.shoot({ x: me.x, z: me.z, vx: Math.sin(ang) * sp, vz: Math.cos(ang) * sp, dmg: dmg * c.wave, dt: c.dt, size: 8 + range * 0.6, life: (range + 9) / sp, pierce: 99, style: 'wave', o: opt(a) }); } if (c.again) w.later(0.24, () => swing(w, a, t, ang, range, dmg * c.again!)); break;
    }
    case 'cone': { const arc = Math.min(TAU, c.arc! * a.area); w.inCone(me.x, me.z, ang, arc, range, (u) => w.hit(u, dmg, opt(a))); if (c.pool && a.shots % 4 === 0) w.pool(me.x + Math.sin(ang) * range * 0.7, me.z + Math.cos(ang) * range * 0.7, 2.2 * ar, dmg * c.pool * 2, a); w.fx.push({ k: 'cone', x: me.x, z: me.z, ang, arc, r: range, dt: c.dt, slot: a.slot }); break; }
    case 'lob': { const k = n + (split ? 1 : 0); for (let i = 0; i < k; i++) { let x = t.x + t.vx * 0.5, z = t.z + t.vz * 0.5; if (i) { const o = w.randomFoe(t.x, t.z, 5.5); x = (o ?? t).x + w.rng.range(-1.2, 1.2); z = (o ?? t).z + w.rng.range(-1.2, 1.2); } const T = clamp(Math.hypot(x - me.x, z - me.z) / c.speed!, 0.35, 1.2) + i * 0.05; w.shoot({ x: me.x, z: me.z, y: 2.6 * w.build.scale, vx: 0, vz: 0, dmg, dt: c.dt, size: c.dmg > 60 ? 1.6 : 1, life: 9, pierce: 0, splash: c.splash! * ar, style: c.dt === 'bio' ? 'glob' : c.dmg > 60 || c.dt === 'kin' ? 'shell' : 'missile', o: opt(a), pool: c.pool, split: c.split, lob: { sx: me.x, sz: me.z, tx: x, tz: z, t: 0, T, h: c.dmg > 60 ? 9 : 5 } }); } w.kick(a.slot, ang, c.dt); break; }
    case 'homing': { const k = n + split; for (let i = 0; i < k; i++) { const q = ang + (k > 1 ? ((i / (k - 1)) * 2 - 1) * Math.min(1.5, 0.25 * k) : w.rng.range(-0.3, 0.3)); const u = i ? w.randomFoe(t.x, t.z, 7) ?? t : t; w.shoot({ x: me.x, z: me.z, y: 1.8, vx: Math.sin(q) * c.speed!, vz: Math.cos(q) * c.speed!, dmg, dt: c.dt, size: c.size ?? 1, life: (range * 1.9) / c.speed!, pierce: c.pierce ?? 0, splash: (c.splash ?? 0) * ar, style: c.dt === 'therm' ? 'missile' : 'orb', o: opt(a), homing: u, turn: 9, seek: true, pull: c.pull, split: c.split }); } w.kick(a.slot, ang, c.dt); break; }
    case 'chain': for (let i = 0; i < n; i++) { const u = i ? w.randomFoe(me.x, me.z, range) ?? t : t; const e = w.chain(me.x, me.z, u, c.chain ?? 0, dmg, opt(a)); if (c.splash) w.blast(e.x, e.z, c.splash * ar, dmg, opt(a)); } w.kick(a.slot, ang, c.dt); break;
    case 'nova': { const r = c.range * ar, burst = (k: number) => { w.blast(me.x, me.z, r, dmg * k, opt(a), true); w.fx.push({ k: 'ring', x: me.x, z: me.z, r, dt: c.dt }); if (c.dt === 'kin') w.sfx('horn', me.x, me.z, 0.5); }; burst(1); if (c.again) w.later(0.5, () => burst(c.again!)); break; }
    case 'strike': for (let i = 0; i < n; i++) { const u = i ? w.randomFoe(me.x, me.z, range) ?? t : t, r = c.splash! * ar, x = u.x + u.vx * 0.3, z = u.z + u.vz * 0.3; w.tele({ shape: 'circle', x, z, r, dur: 0.35 + i * 0.07, team: 0, dt: c.dt, fn: () => { const o = opt(a); w.blast(x, z, r, dmg, o); w.fx.push({ k: 'beam', x, z, x2: x, z2: z, dt: c.dt, w: Math.min(1.6, r * 0.35), sky: true }); if (c.heal) w.heal(w.me.max * 0.01 * c.heal); if (c.shield) w.guard(c.shield * a.pow); if (c.pool) w.pool(x, z, r * 0.8, dmg * c.pool, a); } }); } w.kick(a.slot, ang, c.dt); break;
    case 'well': for (let i = 0; i < n; i++) { const u = i ? w.randomFoe(me.x, me.z, range) ?? t : t; well(w, a, u.x, u.z, c.splash! * ar, c.boom ? w.dmgOf(a, c.boom) : 0, !i && !!c.leash); } w.kick(a.slot, ang, c.dt); break;
  }
}
export function well(w: World, a: Arm, x: number, z: number, r: number, end: number, mine = false) { const c = a.cur, dmg = w.dmgOf(a); w.zone({ style: 'gravity', x, z, r, dur: c.dur! * (1 + w.st.dur), every: 0.25, team: 0, follow: mine ? w.me : undefined, fn: (q) => { w.blastQuiet(q.x, q.z, r, dmg * 0.25, opt(a)); w.pullTo(q.x, q.z, r * 1.15, c.pull! * (mine ? 0.45 : 1)); }, end: (q) => { if (end) w.blast(q.x, q.z, r, end, opt(a)); } }); }
/** A beam that turns around the mech. Every alien it crosses takes a good second of its fire. */
function sweep(w: World, a: Arm, dt: number, rate: number): Unit | null {
  const c = a.cur, me = w.me, n = c.count!, range = w.range(a), near = w.foesNear(me.x, me.z, range); if (!near) return null; a.spin = (a.spin + dt * 2.2 * (0.6 + 0.4 * rate)) % TAU; if (a.cd > 0) return near; a.cd = 0.03; a.shots++; const half = 0.6 * a.area * (c.size ?? 1), dmg = w.dmgOf(a) * c.rate * 1.5; if (a.cut.size > 500) a.cut.clear();
  for (let i = 0; i < n; i++) { const q = a.spin + (i / n) * TAU, m = muzzle(w, a, q); w.inLine(me.x, me.z, q, range, half, (u) => { if ((a.cut.get(u.id) ?? 0) > w.t) return; a.cut.set(u.id, w.t + 0.5); w.hit(u, dmg, opt(a)); }); w.fx.push({ k: 'beam', x: m.x, z: m.z, x2: me.x + Math.sin(q) * range, z2: me.z + Math.cos(q) * range, dt: c.dt, w: 0.35 * (c.size ?? 1), slot: a.slot, t: 0.07 }); } if (a.shots % 9 === 0) w.sfx('laser', me.x, me.z, 0.35); return near;
}
function beam(w: World, a: Arm, dt: number, rate: number): Unit | null {
  const c = a.cur; if (c.sweep) return sweep(w, a, dt, rate); const me = w.me, n = c.count!, range = w.range(a); a.beams.length = n; let first: Unit | null = null; a.tick -= dt; const re = a.tick <= 0; if (re) a.tick = 0.3; const go = a.cd <= 0; if (go) { a.cd = 1 / c.rate; a.shots++; }
  for (let i = 0; i < n; i++) {
    let t = a.beams[i] ?? null; if (t && (t.dead || t.vis <= 0 || t.invuln > 0 || Math.hypot(t.x - me.x, t.z - me.z) - t.r > range * 1.08)) { t = null; } if (!t || (re && c.aim === 'pack')) { const s = pick(w, a, me.x, me.z, range, true, a.beams.slice(0, i)); if (s !== t) { t = s; if (!c.pierce) a.heat *= 0.35; } } a.beams[i] = t; if (!t) continue; first ??= t; if (!go) continue;
    a.heat = Math.min(1, a.heat + (0.5 + 0.5 / rate) * 0.075 + 0.06); const dmg = w.dmgOf(a) * (1 + a.heat * (c.ramp ?? 0)); const ang = Math.atan2(t.x - me.x, t.z - me.z), m = muzzle(w, a, ang); let x2 = t.x, z2 = t.z;
    if (c.pierce) { x2 = me.x + Math.sin(ang) * range; z2 = me.z + Math.cos(ang) * range; w.inLine(me.x, me.z, ang, range, 0.5 * a.area * (c.size ?? 1), (u) => w.hit(u, dmg, opt(a))); } else w.hit(t, dmg, opt(a));
    w.fx.push({ k: 'beam', x: m.x, z: m.z, x2, z2, dt: c.dt, w: 0.22 + a.heat * 0.25 * (c.ramp ? 1 : 0) + (c.pierce ? 0.12 * (c.size ?? 1) ** 1.5 : 0), slot: a.slot, t: 0.16 }); if (a.shots % 3 === 0) w.sfx('laser', me.x, me.z, 0.4);
  } return first;
}
/** Blades weave between arm's length and the full circle, so nothing is safe inside it. */
export const bladeR = (w: World, a: Arm, i: number) => { const R = a.cur.range * w.area(a) * (a.hot > 0 ? 2 : 1), inner = Math.min(R, 2.4); return inner + (R - inner) * (0.5 + 0.5 * Math.sin(w.t * 2.3 + i * 2.4)); };
/** Every blade cuts what it passes, once per turn. */
function orbit(w: World, a: Arm, dt: number, rate: number) {
  const c = a.cur, me = w.me, n = c.count!; const speed = 3.4 * rate * (c.rate / a.def.rate) * (a.hot > 0 ? 1.6 : 1); a.spin = (a.spin + dt * speed) % TAU; if (a.cd > 0) return; a.cd = 0.05; const dmg = w.dmgOf(a), again = (0.7 * TAU) / (speed * n); if (a.cut.size > 500) a.cut.clear();
  for (let i = 0; i < n; i++) { const q = a.spin + (i / n) * TAU, R = bladeR(w, a, i), x = me.x + Math.sin(q) * R, z = me.z + Math.cos(q) * R; w.foes.each(x, z, 1.1 + 2, (u) => { if (u.dead || (a.cut.get(u.id) ?? 0) > w.t || Math.hypot(u.x - x, u.z - z) > u.r + 0.95) return; a.cut.set(u.id, w.t + again); w.hit(u, dmg, opt(a, { knock: 0.6 })); w.sfx('saw', x, z, 0.35); }); }
}
/** Most drones one bay can keep in the air, whatever its upgrades say. */
const FLOCK = 26;
/** How many drones a bay settles at: what it builds in the time one lasts. */
export const flock = (w: World, a: Arm) => Math.min(FLOCK, a.cur.make! * (a.cur.batch ? 1 + a.cur.batch : 1) * (1 + w.flag('quickBuild')) * a.cur.dur! * (1 + w.st.dur) + w.flag('extraSummon'));
function drones(w: World, a: Arm, dt: number) {
  const c = a.cur, me = w.me, life = c.dur! * (1 + w.st.dur), each = 1 + (c.batch ?? 0); if (a.launch <= 0) { a.tick -= dt * (0.7 + 0.3 * w.rate()); if (a.tick > 0) return; a.tick += life / Math.max(0.5, flock(w, a) / each); a.launch = each; } if (a.cd > 0) return; a.cd = 0.12; a.launch--;
  let n = 0; for (const u of w.units) if (u.arm === a && !u.dead) n++; if (n >= FLOCK) { a.launch = 0; return; } const big = (c.size ?? 1) > 1, locust = c.dt === 'bio' && !big;
  const u = w.ally(big ? 'thrall' : locust ? 'locust' : 'drone', me.x + w.rng.range(-1, 1), me.z + w.rng.range(-1, 1), a); u.dmg = c.dmg; u.rate = c.rate; u.reach = c.range; u.life = life * w.rng.range(0.9, 1.1); if (big) { u.tag = 'royal'; u.hp = u.max = 160 * a.pow * w.hard.hp * 0.6; u.scale = 1.25; u.r = 0.8; u.speed = 7.5; } if (a.launch <= 0) w.sfx('deploy', me.x, me.z, 0.3);
}
export function turret(w: World, a: Arm, i: number, n: number, around = false) {
  const c = a.cur, me = w.me, q = me.face + Math.PI + (around ? (i / n) * TAU : n > 1 ? (i / (n - 1) - 0.5) * 1.8 : 0), far = around ? 3.2 : 1.9; const p = { x: me.x + Math.sin(q) * far, z: me.z + Math.cos(q) * far }; w.obs.resolve(p, 0.6); const u = w.ally(c.boom ? 'decoy' : 'turret', p.x, p.z, a); u.dmg = c.dmg; u.rate = 2.2 * (c.boom ? 0 : 1); u.reach = c.range; u.life = c.dur! * (1 + w.st.dur); u.hp = u.max = (c.boom ? 260 : 150) * a.pow * w.hard.hp ** 0.7; u.r = 0.7; u.speed = c.walk ? 7 : 0; w.sfx('deploy', p.x, p.z, 0.6); w.kick(a.slot, me.aim, c.dt);
}
export function mine(w: World, a: Arm, i: number, at?: { x: number; z: number }) {
  const c = a.cur, me = w.me, q = w.rng.range(0, TAU), d = i ? w.rng.range(1.2, 2.6) : 0.4; const r = c.splash! * w.area(a);
  w.zone({ style: 'mine', x: at?.x ?? me.x + Math.sin(q) * d, z: at?.z ?? me.z + Math.cos(q) * d, r: 1.5, dur: c.dur! * (1 + w.st.dur), every: 0.1, team: 0, fn: (z) => { if (c.crawl && z.t > 0.5) { const t = w.foesNear(z.x, z.z, 7); if (t) { const dx = t.x - z.x, dz = t.z - z.z, l = Math.hypot(dx, dz) || 1; z.x += (dx / l) * Math.min(l, 0.75); z.z += (dz / l) * Math.min(l, 0.75); } } if (z.t < 0.5 || !w.foesNear(z.x, z.z, 1.1)) return; z.t = z.dur + 1; a.shots++; const o = opt(a); w.blast(z.x, z.z, r, w.dmgOf(a), o); if (c.split) w.shards(z.x, z.z, c.split, w.dmgOf(a) * 0.45, o); if (c.pool) w.pool(z.x, z.z, r, w.dmgOf(a) * c.pool, a); } }); if (!i) w.sfx('deploy', me.x, me.z, 0.25);
}
