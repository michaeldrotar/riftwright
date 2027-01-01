import { ahead, course, turn, dist, toward } from '../core/util';
import { pick } from './weapons';
import type { Unit } from './unit';
import { BRACE, type World } from './world';

/** What a machine shoots at: whatever a weapon has painted, or what its bay was told to look for. */
const seek = (w: World, u: Unit, see: boolean, r: number) => { const p = w.painted; if (p && !p.dead && p.vis > 0 && dist(p, u) - p.r < r && (!see || w.obs.clear(u, p))) return p; return pick(w, { aim: u.arm?.cur.aim === 'big' ? 'big' : 'near' }, u, r, see); };
const push = (w: World, u: Unit) => { const v = u.arm; return (v ? w.dmgOf(v, u.dmg) : u.dmg * (1 + w.st.dmg)) * (1 + w.st.summon); };
/** Drones, turrets, thralls and the old guns at the base. */
export function stepAllies(w: World, dt: number) {
  const me = w.me, rally = w.buff('rally') ? 1.8 : 1, brace = !!w.buff('brace');
  for (const u of w.units) {
    if (u.kind !== 'ally' || u.dead) continue; u.life -= dt; const kami = u.arm?.cur.kami ?? 0, far = brace && dist(u, me) < BRACE ? 1.35 : 1; if (u.state || (kami && u.flying)) { if (!u.state && u.life < 0.6) { u.state = 1; u.aux = kami; u.t = 0; } if (u.state && dive(w, u, dt)) continue; } u.flash = Math.max(0, u.flash - dt * 6); u.born = Math.max(0, u.born - dt * 3); if (u.life <= 0) { u.dead = true; if (u.type !== 'sentry') w.endAlly(u); continue; } u.cd -= dt * rally * (w.rate() * 0.5 + 0.5);
    if (u.type === 'decoy') { u.vx = u.vz = 0; continue; }
    if (u.type === 'drone' || u.type === 'turret' || u.type === 'sentry') {
      if (u.type === 'drone') { const a = w.t * 1.3 + u.id * 2.4, R = 2.6 + (u.id % 3) * 0.7; const to = ahead(me, a, R), dx = to.x - u.x, dz = to.z - u.z; const q = Math.min(1, dt * 5); u.vx = (dx * q) / dt; u.vz = (dz * q) / dt; u.x += dx * q; u.z += dz * q; u.y = 2.4 + Math.sin(w.t * 3 + u.id) * 0.2; }
      else if (u.speed) follow(w, u, dt); const t = u.cd <= 0 || !u.tgt || u.tgt.dead ? (u.tgt = seek(w, u, u.type !== 'drone', u.reach * far)) : u.tgt; if (!t) { if (u.type === 'drone') u.face = turn(u.face, me.face, dt * 5); continue; } const ang = toward(u, t); u.face = turn(u.face, ang, dt * 14); if (u.cd > 0 || !u.rate) continue; u.cd = 1 / u.rate; const a = u.arm;
      w.shoot(ahead(u, ang, 0.7), ang, 34, { y: u.y + 0.9, dmg: push(w, u), size: u.type === 'drone' ? 0.6 : 0.85, life: (u.reach * far + 2) / 34, style: 'shot', o: { dt: a?.cur.dt ?? 'kin', arm: a, crit: a?.crit, ally: u } }); w.sfx('dronegun', u, 0.25); continue;
    }
    // Things that walk (or swarm) up and bite
    if ((u.think -= dt) <= 0 || !u.tgt || u.tgt.dead) { u.think = 0.35; const lost = dist(u, me) > 17; u.tgt = lost ? null : seek(w, u, false, u.flying ? u.reach : 10); }
    const t = u.tgt, to = t ?? ahead(me, u.id * 2.4, 2.6); let dx = to.x - u.x, dz = to.z - u.z; const d = Math.hypot(dx, dz) || 1, stop = t ? t.r + u.r + (u.flying ? 0.2 : u.reach * 0.6) : 1; dx /= d; dz /= d; if (!u.flying && d > 6) { const o = { x: 0, z: 0 }; if (!t && w.nav.dir(w.toMe, u, o)) { dx = o.x; dz = o.z; } }
    const sp = d > stop ? (u.speed || 10) * (!t && d > 8 ? 1.5 : 1) : 0; u.steer(dx * sp, dz * sp, Math.min(1, dt * 9), dt); u.face = turn(u.face, toward(u, to), dt * 10); if (u.flying) u.y = 1.6 + Math.sin(w.t * 5 + u.id) * 0.3; else w.obs.resolve(u, Math.min(u.r, 0.9)); if (u.wind > 0) u.wind -= dt;
    if (t && u.cd <= 0 && w.gap(u, t) < (u.flying ? 0.8 : u.reach)) { u.cd = 1 / u.rate; u.wind = u.windMax = 0.2; const c = u.arm?.cur; const dmg = push(w, u); const o = { dt: c?.dt ?? ('kin' as const), arm: u.arm, crit: u.arm?.crit, ally: u, status: u.flying ? c?.status : undefined, amt: c?.amt }; if (u.type === 'golem') w.blast(t, 3, dmg, { ...o, knock: 2, stun: 0.3 }); else if (u.r > 0.75) w.inCone(u, u.face, 2.2, u.reach + u.r + 0.6, (q) => w.hit(q, dmg, o)); else w.hit(t, dmg, o); }
  }
}
/** A drone on its last flight: down into the thickest crowd nearby. It waits a while for one to come. */
function dive(w: World, u: Unit, dt: number) {
  u.t += dt; if (u.t < 0) return false; if (!u.tgt || u.tgt.dead || !u.wind) { u.tgt = pick(w, { aim: 'pack' }, u, 15, false); u.wind = u.tgt ? 1 : 0; } const t = u.tgt; if (!t) { if (u.t < 6) u.life = Math.max(u.life, 0.5); return false; }
  u.life = 1; const c = course(u, t), d = dist(t, u), sp = Math.min(24, 10 + u.t * 18); u.face = toward(u, t); u.vx = c.x * sp; u.vz = c.z * sp; u.move(dt); if (u.flying) u.y += (0.8 - u.y) * Math.min(1, dt * 4); if (d < t.r + 0.6) w.burst(u, u.arm!, u.aux); return true;
}
/** Turrets that got up keep a loose ring around the mech. */
function follow(w: World, u: Unit, dt: number) { const to = ahead(w.me, u.id * 2.4, 3.6); let dx = to.x - u.x, dz = to.z - u.z; const d = Math.hypot(dx, dz), go = d > 0.8 ? 1 : 0, o = { x: 0, z: 0 }; if (d > 6 && w.nav.dir(w.toMe, u, o)) { dx = o.x; dz = o.z; } else { dx /= d || 1; dz /= d || 1; } const sp = u.speed * (d > 8 ? 1.7 : 1) * go; u.steer(dx * sp, dz * sp, Math.min(1, dt * 8), dt); w.obs.resolve(u, 0.6); }
