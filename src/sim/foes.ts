import { TAU, ahead, angDiff, course, inFan, turn, dist, toward, type Spot } from '../core/util';
import type { Shot, Unit } from './unit';
import type { World } from './world';

const o = { x: 0, z: 0 };
/** Can something walk there in a straight line? */
const straight = (w: World, u: Unit, t: Unit) => { const d = dist(t, u) - t.r; const n = Math.ceil(d / 0.6); for (let i = 1; i < n; i++) { const k = (i / n) * (d / (d + t.r)); if (!w.nav.open[w.nav.cell({ x: u.x + (t.x - u.x) * k, z: u.z + (t.z - u.z) * k })]) return false; } return true; };
/** Decides what an alien is after: the mech, unless a decoy or a machine is in the way or it was sent for a building. */
function decide(w: World, u: Unit) {
  const me = w.me, d = dist(me, u), hidden = me.dead || !!w.buff('cloak'); let t: Unit | null = null, bd = 3.6; w.allies.each(u, 11, (a) => { if (a.dead || a.invuln > 0 || a.flying) return; const q = dist(a, u) - (a.type === 'decoy' ? 8 : a.type === 'golem' ? 4 : 0); if (q < bd && (q < d - 1 || a.type === 'decoy')) { bd = q; t = a; } });
  if (!t && !hidden && (!u.goal || d < 14 || u.hurtT < 2.5)) t = me; if (!t) t = u.goal && !u.goal.dead ? u.goal : hidden ? null : me; u.tgt = t; u.direct = !!t && (u.flying || (dist(t, u) < 18 && straight(w, u, t)));
}
function way(w: World, u: Unit, t: Unit) { if (!u.direct) { const f = t === w.me ? w.toMe : t.solid >= 0 ? w.dir.field(t) : null; if (f && w.nav.dir(f, u, o)) return; } const l = dist(u, t) || 1; o.x = (t.x - u.x) / l; o.z = (t.z - u.z) / l; }
const go = (k = 1): [number, number] => [o.x * k, o.z * k];
const near: Unit[] = [];

export function stepFoes(w: World, dt: number) {
  const me = w.me, slow = !!w.flag('slowAura');
  for (const u of w.units) {
    if (u.team !== 1 || u.dead) continue; u.flash = Math.max(0, u.flash - dt * 6); u.hurtT += dt; u.shockCd -= dt; if (u.shockT > 0) u.shockT -= dt; if (u.markT > 0) u.markT -= dt; if (u.buffed > 0) u.buffed -= dt; if (u.born > 0) u.born = Math.max(0, u.born - dt * 1.8);
    if (u.burnT > 0 || u.corrode > 0) { u.aux2 += dt; if (u.aux2 >= 0.5) { u.aux2 -= 0.5; if (u.burnT > 0) w.hit(u, u.burnD * 0.5, { dt: 'therm', arm: u.arm, quiet: true }); if (u.corrode > 0 && w.flag('plague') && !u.dead) w.hit(u, u.corrode * (2 + w.level()) * 0.5, { dt: 'bio', arm: u.arm, quiet: true }); if (u.dead) continue; } if (u.burnT > 0) u.burnT -= dt; else u.burnD = 0; if (u.corrode > 0 && (u.corrodeT -= dt) <= 0) u.corrode = 0; } if (u.chill > 0) u.chill = Math.max(0, u.chill - dt * 0.1);
    if (u.maxShield && u.hurtT > 3) u.shield = Math.min(u.maxShield, u.shield + u.maxShield * 0.2 * dt); if (u.kind !== 'foe') continue;
    const kb = Math.exp(-dt * 7); u.x += u.kx * dt; u.z += u.kz * dt; u.kx *= kb; u.kz *= kb; if (u.frozen > 0) { u.frozen -= dt; u.vx = u.vz = 0; settle(w, u); continue; } if (u.stun > 0) { u.stun -= dt; u.vx *= 0.8; u.vz *= 0.8; settle(w, u); continue; }
    const quick = u.affixes.includes('swift') ? 1.35 : 1; u.cd -= dt * quick * (1 - u.chill * 0.4); if (u.affixes.length) affix(w, u, dt); if (u.tag === 'champion') champion(w, u, dt);
    if ((u.think -= dt) <= 0) { u.think = 0.28 + w.rng.next() * 0.14; decide(w, u); } const t = u.tgt; let sp = u.speed * (slow && dist(u, me) < 7 ? 0.6 : 1) * (1 - u.chill * 0.55) * (u.buffed > 0 ? 1.25 : 1); let gx = 0, gz = 0, look = u.face;
    if (u.fear > 0) { u.fear -= dt; ({ x: gx, z: gz } = course(me, u)); look = Math.atan2(gx, gz); }
    else if (u.def!.ai === 'runner') { [gx, gz] = flee(w, u); look = Math.atan2(gx, gz); }
    else if (u.state === 1) { // lunging or charging: committed
      u.t -= dt; u.vx = u.tx; u.vz = u.tz; u.move(dt); if (u.def!.ai === 'leap') u.y = Math.sin(Math.max(0, u.t / u.aux) * Math.PI) * 1.8; else { if (!u.hits!.has(me.id) && w.gap(u, me) < 0.25) { u.hits!.add(me.id); w.strike(u, me, u.dmg); const l = Math.hypot(u.tx, u.tz); if (!w.dash) { me.vx += (u.tx / l) * 14; me.vz += (u.tz / l) * 14; } } w.allies.each(u, u.r + 1, (a) => { if (!u.hits!.has(a.id) && w.gap(u, a) < 0.2) { u.hits!.add(a.id); w.hurtAlly(a, u.dmg); } }); }
      if (u.t <= 0) { u.state = 0; u.y = 0; u.vx = u.vz = 0; if (u.def!.ai === 'leap') { w.enemyBlast(u, 1.7, u.dmg, u.dt, u, false); w.ring(u, 1.7, 'kin'); } } settle(w, u); continue;
    }
    else if (u.wind > 0) { u.wind -= dt * quick; const a = t ? toward(u, t) : u.face; u.face = turn(u.face, a, dt * (u.big ? 0.5 : 2.4)); u.vx *= 0.82; u.vz *= 0.82; if (!u.big && t && u.def!.ai === 'melee') { u.vx += Math.sin(a) * sp * 0.05; u.vz += Math.cos(a) * sp * 0.05; } u.move(dt); if (u.wind <= 0 && !u.stomp) strike(w, u, t); settle(w, u); continue; }
    else if (t) { const d = w.gap(u, t); look = toward(u, t); [gx, gz] = plan(w, u, t, d); }
    const l = Math.hypot(gx, gz); if (l > 1) { gx /= l; gz /= l; } u.steer(gx * sp, gz * sp, Math.min(1, dt * (u.big ? 5 : 9)), dt); if (l > 0.3 && !u.direct && u.def!.ai !== 'runner') look = Math.atan2(gx, gz); u.face = turn(u.face, look, dt * (u.big ? 3.5 : 9)); if (u.flying) u.y = 1.5 + Math.sin(w.t * 3 + u.id) * 0.2; settle(w, u);
  }
  crowd(w);
}
function settle(w: World, u: Unit) { if (!u.flying) w.obs.resolve(u, Math.min(u.r, 0.95)); else { const m = w.map.half - 0.5; u.x = Math.max(-m, Math.min(m, u.x)); u.z = Math.max(-m, Math.min(m, u.z)); } }
/** Pushes two bodies apart if they are closer than a share of their sizes; the first one takes `k` of the way, the second the rest. */
function apart(a: Unit, b: Unit, close: number, push: number, k: number) { const dx = b.x - a.x, dz = b.z - a.z, R = (a.r + b.r) * close, d2 = dx * dx + dz * dz; if (d2 >= R * R) return; const d = Math.sqrt(d2) || 0.01, p = (R - d) * push; a.x -= (dx / d) * p * k; a.z -= (dz / d) * p * k; b.x += (dx / d) * p * (1 - k); b.z += (dz / d) * p * (1 - k); }
/** Bodies push each other apart. The mech shoves small aliens aside; big ones shove it. */
function crowd(w: World) {
  const me = w.me; for (const u of w.units) {
    if (u.team !== 1 || u.dead || u.kind === 'struct' || u.y > 0.5 && !u.flying) continue; near.length = 0; w.foes.each(u, u.r + 1.6, (q) => { if (q.id > u.id && !q.dead && q.flying === u.flying) near.push(q); });
    for (const q of near) { apart(u, q, 0.92, 0.45, q.kind === 'struct' ? 1 : (q.r * q.r) / (q.r * q.r + u.r * u.r)); }
    if (u.flying || me.dead || me.y > 1 || w.dash?.ghost || w.dash?.hop || w.buff('skitter') || w.buff('phase') || u.vis <= 0) continue; apart(u, me, 1, 1, u.kind === 'boss' ? 0 : u.big ? 0.25 : w.dash ? 1 : 0.72);
  }
  for (const u of w.units) if (u.team === 1 && u.kind === 'struct' && !u.dead) { const dx = me.x - u.x, dz = me.z - u.z, R = u.r + me.r, d = Math.hypot(dx, dz) || 0.01; if (d < R && me.y < 1) { me.x = u.x + (dx / d) * R; me.z = u.z + (dz / d) * R; } } if (me.y < 1 && !w.buff('phase')) w.obs.resolve(me, me.r);
}
/** Where it walks, and whether it starts an attack. Nothing hurts by touch: every attack winds up first. */
function plan(w: World, u: Unit, t: Unit, d: number): [number, number] {
  const f = u.def!, R = f.range, see = () => t.solid >= 0 || w.obs.clear(u, t); const warn = f.ai === 'melee' || f.ai === 'burst' ? f.windup : f.windup * (1 + (1 - w.pace()) * 0.8); const start = () => { u.wind = u.windMax = warn; };
  way(w, u, t); switch (f.ai) {
    case 'melee': case 'burst': if (d < R * (f.ai === 'burst' ? 0.9 : 0.75)) { if (u.cd <= 0) { start(); if (u.big && f.ai === 'melee') { const len = R + u.r * 2 + 1.1; const a = u.face; w.tele(u, f.windup, u.dt, () => { if (u.dead || u.stun > 0 || u.frozen > 0) return; w.sfx('slam', u, 0.7); w.show('swing', u, { ang: a, arc: 1.9, r: len, dt: u.dt }); inCone(w, u, a, 1.9, len, u.dmg); }, { shape: 'cone', len, w: 1.9, ang: a }); } } return d < 0.25 ? [0, 0] : go(0.5); } return go();
    case 'blink': if (d > 4 && d < 13 && u.t <= 0 && see()) { u.t = 6; const a = t.face + Math.PI + w.rng.range(-0.6, 0.6), p = w.spotNear(ahead(t, a, t.r + u.r + 0.7), u.r); w.show('blink', u); w.show('blink', p); u.place(p); u.wind = u.windMax = 0.62 / w.pace(); w.sfx('blink', p, 0.5); return [0, 0]; } u.t -= 1 / 60; if (d < R * 0.75) { if (u.cd <= 0) start(); return [0, 0]; } return go();
    case 'leap': if (d < R && d > 2.5 && u.cd <= 0 && see()) { start(); const to = t.soon(0.35); u.tx = to.x; u.tz = to.z; w.circle(to, 1.7, warn + 0.35, u.dt); return [0, 0]; } if (d < 6 && t.kind === 'mech') { const s = u.id % 2 ? 1 : -1, q = d < 3.5 ? -0.5 : 0.35; return [o.x * q + o.z * s, o.z * q - o.x * s]; } if (d < 1 && u.cd <= 0) { u.tx = t.x; u.tz = t.z; start(); } return go();
    case 'charge': if (d < R && u.cd <= 0 && see()) { start(); const a = toward(u, t); u.face = a; u.tx = Math.sin(a); u.tz = Math.cos(a); w.tele(u, warn, u.dt, () => { }, { shape: 'line', ang: a, len: 15, w: u.r * 2.1 }); w.sfx('charge', u, 0.4); return [0, 0]; } return d < 4 ? go(-0.6) : go();
    case 'ranged': case 'artillery': case 'summon': case 'static': case 'drain': { const ok = d < R * 0.95 && see(); if (ok && u.cd <= 0) { start(); if (f.ai === 'artillery') { const to = t.soon(0.7); w.circle(to, 3, warn + 0.35, u.dt, () => w.enemyBlast(to, 3, u.dmg, u.dt, u)); } return [0, 0]; } if (f.ai === 'static') return ok ? [0, 0] : go(); if (ok && d < R * 0.5 && t.kind === 'mech') return go(-0.7); if (ok) { const s = u.id % 2 ? 0.35 : -0.35; return t.kind === 'mech' ? [o.z * s, -o.x * s] : [0, 0]; } return go(); }
    case 'support': if (u.cd <= 0) start(); return d < 8 ? go(-1) : d < 12 ? [0, 0] : go();
  } return go();
}
function inCone(w: World, u: Unit, a: number, arc: number, len: number, dmg: number) { const ok = (t: Unit) => inFan(u, a, arc, len, t); if (ok(w.me)) w.strike(u, w.me, dmg); w.allies.each(u, len + 1, (q) => { if (ok(q)) w.hurtAlly(q, dmg); }); for (const b of w.dir.buildings) if (!b.dead && w.gap(u, b) < len - u.r) w.hurtAlly(b, dmg); }
/** The windup is over. It only connects if the target is still there. */
function strike(w: World, u: Unit, t: Unit | null) {
  const f = u.def!, pace = w.pace(); u.cd = f.atkCd * w.rng.range(0.9, 1.15); if (!t || t.dead) return; const a = toward(u, t); const shot = (ang: number, v: number, x: Partial<Shot> = {}) => w.spit(u, ang, v * pace, { y: 1.3 + u.y * 0.5, life: (f.range + 9) / (v * pace), style: u.dt === 'kin' ? 'spark' : 'orb', ...x });
  switch (f.ai) {
    case 'melee': case 'blink': if (u.big && f.ai === 'melee') return; if (w.gap(u, t) < f.range + 0.3 && (t.solid >= 0 || Math.abs(angDiff(u.face, a)) < 1.2)) { w.strike(u, t, u.dmg); w.sfx('slash', u, 0.25); } w.show('swing', u, { ang: u.face, arc: 1.6, r: u.r + f.range + 0.3, dt: u.dt }); return;
    case 'burst': u.dead = true; w.show('die', u, { y: 0, type: u.type, r: 1, faction: f.faction }); w.enemyBlast(u, 3, u.dmg, u.dt, u); return;
    case 'leap': { const dx = u.tx - u.x, dz = u.tz - u.z; u.aux = u.t = 0.35; u.tx = dx / 0.35; u.tz = dz / 0.35; u.state = 1; return; }
    case 'charge': u.state = 1; u.aux = u.t = 0.62; u.tx *= 23; u.tz *= 23; u.hits = new Set(); w.sfx('dash', u, 0.5); return;
    case 'ranged': if (u.type === 'spitter') { const T = Math.max(0.65, dist(t, u) / 13) / pace, to = t.soon(T * 0.6); w.circle(to, 1.9, T, u.dt); w.lob(u, to, T, 4, { dmg: u.dmg, splash: 1.9, style: 'glob', team: 1, o: { dt: u.dt }, from: u }); w.sfx('spit', u, 0.4); } else if (u.type === 'acolyte') { shot(a, 9.5, { homing: t, turn: 1.1 * pace, life: 3 / pace }); w.sfx('pew', u, 0.3); } else if (u.type === 'gunner') { for (let i = -1; i < 2; i++) shot(a + i * 0.13, 15); w.sfx('gun', u, 0.3); } else { shot(a, 14); w.sfx('pew', u, 0.25); } return;
    case 'static': for (let i = -1; i < 2; i++) shot(a + i * 0.35, 9, { size: 1.3 }); return;
    case 'summon': { const young = Math.min(4, 2 + Math.floor(w.t / 400)); for (let i = 0; i < young && w.alive < 320; i++) { const q = w.foe('skitter', w.near(ahead(u, a, 2), 1), { goal: u.goal }); q.xp = 0.4; q.kx = Math.sin(a) * 8; q.kz = Math.cos(a) * 8; } w.sfx('spit', u, 0.6); return; }
    case 'support': w.foes.each(u, 9, (q) => { if (q !== u && !q.dead && q.kind === 'foe') { q.maxShield = Math.max(q.maxShield, q.max * 0.25); q.shield = q.maxShield; } }); w.ring(u, 9, 'shield'); return;
    case 'drain': if (w.gap(u, t) < f.range + 1) { w.show('beam', u, { x2: t.x, z2: t.z, dt: 'arc', w: 0.2, t: 0.3 }); w.strike(u, t, u.dmg); if (t === w.me) for (const b of w.abs) if (b.cd > 0) b.cd += 0.25; } return;
  }
}
function affix(w: World, u: Unit, dt: number) { u.aux3 += dt; const me = w.me; if (u.affixes.includes('arcing') && u.aux3 > 3.2 && dist(me, u) < 14) { u.aux3 = 0; for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + w.rng.range(0, 1), at = i ? ahead(u, a, 4.5) : { x: me.x, z: me.z }; w.circle(at, 1.9, 0.9, 'arc', () => { w.bolt(at, 'arc', 0.6); w.enemyBlast(at, 1.9, u.dmg * 0.8, 'arc', u, false); }); } } else if (u.affixes.includes('herald') && u.aux3 > 9) { u.aux3 = 0; for (let i = 0; i < 5; i++) w.litter(u, 2); w.show('spawn', u, { r: 3 }); } }
/** The hunted kind: a wide stomp between its ordinary attacks. */
function champion(w: World, u: Unit, dt: number) { u.aux3 += dt; if (u.wind <= 0) u.stomp = false; const me = w.me; if (u.aux3 < 5.5 || u.wind > 0 || u.state || dist(me, u) > 8) return; u.aux3 = 0; u.stomp = true; u.wind = u.windMax = 1; u.cd = 2; w.sfx('roar', u, 0.5); w.circle(u, 6, 1, u.dt, () => { if (!u.dead && u.stun <= 0 && u.frozen <= 0) w.enemyBlast(u, 6, u.dmg * 1.4, u.dt, u); }, { follow: u }); }
/** Runs for whichever corner is farthest from the mech, and never stops to fight. */
function flee(w: World, u: Unit): [number, number] {
  const me = w.me; u.t -= 1 / 60; if (u.t <= 0 || Math.hypot(u.tx - u.x, u.tz - u.z) < 5) { u.t = 7; let b: Spot = u, s = -1e9; for (const p of [...w.map.sites, ...w.map.portals]) { const v = dist(p, me) - dist(p, u) * 0.45 + w.rng.range(0, 14); if (v > s && dist(p, u) > 8) { s = v; b = p; } } u.tx = b.x; u.tz = b.z; w.nav.flow(b, w.dir.runField); }
  const d = dist(me, u); if (d > 22) return [0, 0]; if (!w.nav.dir(w.dir.runField, u, o)) { u.t = 0; return [0, 0]; } let x = o.x, z = o.z; if (d < 6) { x += ((u.x - me.x) / d) * 0.7; z += ((u.z - me.z) / d) * 0.7; } return [x, z];
}
