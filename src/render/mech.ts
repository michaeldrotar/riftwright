import * as THREE from 'three';
import { CHASSIS, PARTS } from '../data/parts';
import type { Paint } from '../game/model';
import { TAU, turn } from '../core/util';
import { CHASSIS_MODEL } from './chassis';
import { Geo, basePal, hullMaterial, type HullUniforms, type Pal } from './geo';
import { ARM, BACK, HEAD, LEGS, SHOULDER, segment, staticLegs, type LegModel, type LegRig } from './partmodels';

type Mat = THREE.MeshStandardMaterial & { u: HullUniforms };
type Spin = Omit<Geo['spins'][number], 'geo'> & { mesh: THREE.Object3D };
/** kick and firing count down after a shot; z is where the part rests. */
export interface PartView { group: THREE.Object3D; mat: Mat; spins: Spin[]; kick: number; z: number; firing: number }
interface LegView { rig: LegRig; upper: THREE.Object3D; lower: THREE.Object3D; foot: THREE.Object3D; wx: number; wz: number; fx: number; fz: number; tx: number; tz: number; t: number }

export const palOf = (p: Paint): Pal => ({ ...basePal, a: p.a, b: p.b, c: p.c });
const mesh = (g: Geo, mat: THREE.Material) => { const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; m.receiveShadow = true; return m; };
/** Everything drawn so far, with what turns or recoils as meshes of its own. */
const assemble = (g: Geo, mat: Mat) => {
  const group = new THREE.Group(); if (!g.empty) group.add(mesh(g, mat));
  const spins: Spin[] = g.spins.map(({ geo, ...s }) => { const m = mesh(geo, mat); m.position.set(s.x, s.y, s.z); group.add(m); return { ...s, mesh: m }; }); return { group, mat, spins };
};
const MODEL: Record<string, Record<string, (g: Geo) => void>> = { arm: ARM, shoulder: SHOULDER, head: HEAD, back: BACK };
/** What shows where a part is missing. */
const SOCKET: Record<string, (g: Geo) => void> = {
  arm: (g) => g.cyl(0.17, 0.17, 0.16, 0, 0, 0, 'd', { axis: 'x' }).cyl(0.08, 0.08, 0.2, 0, 0, 0, 'k', { axis: 'x' }),
  shoulder: (g) => g.cyl(0.2, 0.2, 0.08, 0, 0, 0, 'd').cyl(0.1, 0.1, 0.12, 0, 0, 0, 'k'),
  head: (g) => g.cyl(0.12, 0.16, 0.1, 0, 0.02, 0, 'd'),
  back: (g) => g.box(0.4, 0.4, 0.08, 0, 0, -0.02, 'd'),
};
export function buildPart(slotType: string, def: string | null, pal: Pal, side: number) { const g = new Geo(pal); if (def) { g.mir = side; MODEL[slotType]?.[def]?.(g); } else SOCKET[slotType](g); return assemble(g, hullMaterial() as Mat); }
export interface MechLook { chassis: string; parts: Record<string, string | null>; paint: Paint }

/** How far each form sinks on its legs and leans forward. */
const CROUCH: Record<string, number> = { siege: 0.42, beast: 0.36 }, TILT: Record<string, number> = { beast: 0.42, sky: 0.3, siege: -0.05 };
/** A mech assembled from its parts. Legs find their own footing; the torso aims independently. */
export class MechView {
  root = new THREE.Group(); body = new THREE.Group(); hull: Mat; parts: Record<string, PartView> = {}; legs: LegView[] = []; legModel: LegModel | undefined; legStatic: THREE.Object3D | null = null; hipY = 0.75; scale: number; private t = Math.random() * 9; yaw = 0; aim = 0; private bob = 0; private crouch = 0; private lean = new THREE.Vector2(); form = ''; private morph = 0; mats: Mat[] = []; stepped = false;
  constructor(public look: MechLook) {
    const pal = palOf(look.paint), cm = CHASSIS_MODEL[look.chassis], ch = CHASSIS[look.chassis], g = new Geo(pal), { group: hull, mat } = (cm.build(g), this.keep(assemble(g, hullMaterial() as Mat))); this.scale = ch.scale; this.hull = mat; this.body.add(hull);
    const add = (slot: string, to: THREE.Object3D, p: ReturnType<typeof assemble>) => { to.add(p.group); this.parts[slot] = { ...p, kick: 0, z: p.group.position.z, firing: 0 }; };
    for (const { key, type } of ch.slots) { const at = cm.mounts[key]; if (type === 'mod' || type === 'legs' || !at) continue; const p = this.keep(buildPart(type, look.parts[key], pal, at.x < -0.05 ? -1 : 1)); p.group.position.set(at.x, at.y, at.z); p.group.scale.setScalar(at.s ?? 1); add(key, this.body, p); }
    const L = (this.legModel = LEGS[look.parts.legs ?? '']);
    if (L) {
      const legs = this.keep(assemble(new Geo(pal), hullMaterial() as Mat)), part = (f: (g: Geo) => void, mir = 1) => { const q = new Geo(pal); q.mir = mir; f(q); const p = assemble(q, legs.mat); legs.group.add(p.group); legs.spins.push(...p.spins); return p.group; }; this.hipY = cm.hip + L.hip;
      if (L.body) { this.legStatic = part(L.body); this.legStatic.position.y = this.hipY; } if (L.static) { this.legStatic = part(staticLegs[L.static]); this.legStatic.scale.y = this.hipY / 1.4; }
      for (const r of L.rigs) { const [upper, lower, foot] = (['upper', 'lower', 'foot'] as const).map((k) => part((q) => segment(q, r, k), r.x < 0 ? -1 : 1)); this.legs.push({ rig: r, upper, lower, foot, wx: 0, wz: 0, fx: 0, fz: 0, tx: 0, tz: 0, t: 1 }); }
      add('legs', this.root, legs);
    }
    this.body.position.y = this.hipY; this.root.add(this.body); this.root.scale.setScalar(this.scale); this.plant();
  }
  private keep<T extends { mat: Mat }>(p: T) { this.mats.push(p.mat); return p; }
  /** Snap every foot to its resting place. */
  plant() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.scale; for (const l of this.legs) { l.wx = l.fx = l.tx = this.root.position.x + (l.rig.fx * c + l.rig.fz * s) * k; l.wz = l.fz = l.tz = this.root.position.z + (-l.rig.fx * s + l.rig.fz * c) * k; l.t = 1; } }
  update(dt: number, x: number, y: number, z: number, yaw: number, aim: number, vx = 0, vz = 0, o: { form?: string; idle?: boolean } = {}) {
    this.t += dt; const k = this.scale; const jump = Math.hypot(x - this.root.position.x, z - this.root.position.z) > 6 * k; this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.yaw = yaw; this.aim = aim; if (jump) this.plant(); const sp = Math.hypot(vx, vz); this.stepped = false; const c = Math.cos(yaw), s = Math.sin(yaw);
    const f = o.form ?? ''; if (f !== this.form) { this.form = f; this.morph = 1; } this.morph = Math.max(0, this.morph - dt * 2.2); this.crouch += ((CROUCH[f] ?? 0) - this.crouch) * Math.min(1, dt * 7);
    const L = this.legModel; const air = y > 0.3; let lift = 0;
    if (L && this.legs.length) { const lead = Math.min(0.22, sp * 0.028); const sync = this.legs.find((l) => l.t < 1)?.rig.group; const spread = f === 'siege' ? 1.4 : 1; for (const l of this.legs) { const hx = x + (l.rig.fx * spread * c + l.rig.fz * spread * s) * k, hz = z + (-l.rig.fx * spread * s + l.rig.fz * spread * c) * k; const gx = hx + vx * lead, gz = hz + vz * lead; if (air) { l.wx += (hx - l.wx) * Math.min(1, dt * 14); l.wz += (hz - l.wz) * Math.min(1, dt * 14); l.t = 1; } else if (l.t < 1) { l.t = Math.min(1, l.t + dt * (3.2 + sp * 0.62)); l.tx = gx; l.tz = gz; const e = l.t * l.t * (3 - 2 * l.t); l.wx = l.fx + (l.tx - l.fx) * e; l.wz = l.fz + (l.tz - l.fz) * e; if (l.t >= 1) { this.stepped = true; this.bob = Math.min(1, this.bob + 0.6); } } else { const d = Math.hypot(gx - l.wx, gz - l.wz); const thr = L.stride * k * (sp > 0.5 ? 0.62 : 0.22); if (d > thr && (sync === undefined || sync === l.rig.group || d > thr * 2.4)) { l.t = 0; l.fx = l.wx; l.fz = l.wz; } } if (l.t < 1) lift += Math.sin(l.t * Math.PI) * 0.05; } }
    this.bob *= Math.exp(-dt * 9); const breathe = Math.sin(this.t * 1.7) * 0.018; const hov = L?.static === 'hover' || !L ? Math.sin(this.t * 2.3) * 0.07 : 0; if (this.legStatic && L?.static === 'hover') this.legStatic.position.y = hov;
    const hip = this.hipY * (1 - this.crouch) + lift - this.bob * 0.09 + breathe + hov; const lx = -(vx * c - vz * s) * 0.012, lz = (vx * s + vz * c) * 0.014; this.lean.x += (lz - this.lean.x) * Math.min(1, dt * 6); this.lean.y += (lx - this.lean.y) * Math.min(1, dt * 6);
    this.body.position.y = hip; this.body.rotation.set(this.lean.x + (TILT[f] ?? 0) * (1 - this.morph), aim - yaw, this.lean.y, 'YXZ'); const pop = 1 + Math.sin(this.morph * Math.PI) * 0.16; this.body.scale.set(pop, 1 / pop, pop); if (this.legStatic && L?.body) this.legStatic.position.y = hip;
    for (const key in this.parts) { const p = this.parts[key]; p.kick = Math.max(0, p.kick - dt * 6); p.firing = Math.max(0, p.firing - dt); const e = p.kick * p.kick; if (key.startsWith('arm')) { const swing = sp > 0.5 && L && this.legs.length ? Math.sin(this.t * sp * 0.9 + (key.includes('L') ? 0 : Math.PI)) * 0.07 : 0; p.group.position.z = p.z - (p.spins.some((q) => q.kind === 'fire') ? -e * 0.3 : e * 0.2); p.group.rotation.x = swing + breathe * 1.4 - this.lean.x * 0.6 - (f === 'beast' ? 0.36 * (1 - this.morph) : 0); } else if (key.startsWith('sho')) p.group.position.z = p.z - e * 0.12; for (const q of p.spins) { if (q.kind === 'fire') q.mesh.position.z = q.z + Math.sin(Math.min(1, p.kick) * Math.PI) * 0.85; else if (key === 'legs') q.mesh.rotation.x += (vx * s + vz * c) * dt * 0.9; else q.mesh.rotation[q.axis] += q.speed * dt * (p.firing > 0 ? 1.5 : o.idle ? 0.1 : 0.16); } }
    if (this.legs.length) this.solve(x, z, y, c, s, k, hip);
  }
  private solve(x: number, z: number, y: number, c: number, s: number, k: number, hip: number) {
    for (const l of this.legs) {
      const r = l.rig; const dx = (l.wx - x) / k, dz = (l.wz - z) / k; const fx = dx * c - dz * s, fz = dx * s + dz * c; let fy = l.t < 1 ? Math.sin(l.t * Math.PI) * this.legModel!.lift : 0; if (y > 0.3) fy = Math.min(0.9, y * 0.28) + 0.1; const ax = r.x, ay = hip, az = r.z; const ankle = 0.18; let vx = fx - ax, vy = fy + ankle - ay, vz = fz - az; let d = Math.hypot(vx, vy, vz); const a = r.len * 0.5, b = r.len * 0.5; const mx = r.len * 0.985; if (d > mx) { const q = mx / d; vx *= q; vy *= q; vz *= q; d = mx; }
      const ex = ax + vx, ey = ay + vy, ez = az + vz; dirV.set(vx / d, vy / d, vz / d); // pole: knees forward, backward, or outward and up
      if (r.knee === 2) pole.set(r.fx, 1.9, r.fz); else pole.set(Math.sign(r.x) * 0.12, 0, r.knee); pole.addScaledVector(dirV, -pole.dot(dirV)).normalize(); const h = (a * a - b * b + d * d) / (2 * d), up = Math.sqrt(Math.max(0, a * a - h * h)); const kx = ax + dirV.x * h + pole.x * up, ky = ay + dirV.y * h + pole.y * up, kz = az + dirV.z * h + pole.z * up;
      orient(l.upper, ax, ay, az, kx, ky, kz, a); orient(l.lower, kx, ky, kz, ex, ey, ez, b); l.foot.position.set(ex, ey - ankle, ez); l.foot.rotation.set(l.t < 1 ? Math.sin(l.t * Math.PI) * 0.35 : 0, r.knee === 2 ? Math.atan2(r.fx, r.fz) : 0, 0);
    }
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); for (const m of this.mats) m.dispose(); }
  /** World position of a slot mount, for UI callouts and effects. */
  slotPos(key: string, out: THREE.Vector3) { const p = this.parts[key]; if (key === 'legs' || !p) { out.set(0.7, this.hipY * 0.5, 0.3).multiplyScalar(this.scale).applyAxisAngle(upY, this.yaw).add(this.root.position); return out; } p.group.getWorldPosition(out); return out; }
}
const dirV = new THREE.Vector3(), pole = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0), mx4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
function orient(m: THREE.Object3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, len: number) { Y.set(ax - bx, ay - by, az - bz).normalize(); Z.copy(pole).addScaledVector(Y, -pole.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1); Z.normalize(); X.crossVectors(Y, Z); mx4.makeBasis(X, Y, Z); m.quaternion.setFromRotationMatrix(mx4); m.position.set(ax, ay, az); m.scale.set(1, len, 1); }
export const lookOf = (m: { chassis: string; parts: Record<string, { def: string; dura: number } | null>; paint: Paint }): MechLook => ({ chassis: m.chassis, paint: m.paint, parts: Object.fromEntries(Object.entries(m.parts).map(([k, v]) => [k, v && v.dura > 0 && PARTS[v.def] ? v.def : null])) });
export { TAU, turn };
