import * as THREE from 'three';
import { TAU } from '../core/util';

/** Palette keys resolved when a model is built, so paint schemes recolor geometry directly. */
export type Pal = Record<string, string>;
const MATS: Record<string, [number, number, number]> = {
  // metalness, roughness, emissive
  a: [0.25, 0.52, 0], b: [0.3, 0.5, 0], s: [0.85, 0.36, 0], d: [0.6, 0.55, 0], k: [0.05, 0.85, 0], c: [0, 0.4, 2.6], w: [0.9, 0.25, 0], o: [0.8, 0.4, 0],
};
export const basePal: Pal = { s: '#8d9196', d: '#34363a', k: '#1a1a1c', w: '#d4d6d8', o: '#b98a4a', a: '#d99a1e', b: '#3a3d42', c: '#ffb347' };
export interface Opt { rx?: number; ry?: number; rz?: number; tx?: number; tz?: number; ch?: number; seg?: number; axis?: 'x' | 'y' | 'z'; m?: [number, number, number]; an?: [number, number, number]; sx?: number; sy?: number; sz?: number; det?: number; anY?: number; skew?: number }

const col = new THREE.Color(), n3 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), eul = new THREE.Euler(), quat = new THREE.Quaternion();
const normal = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => n3.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
/** A closed shape. Each face lists its points in order and turns by itself to where they lie from the middle. */
class Hull {
  idx: number[] = []; worn: boolean[] = [];
  constructor(public pts: THREE.Vector3[], private from = pts) { }
  face(worn: boolean, ...at: number[]) {
    const [a, b, c] = at.map((i) => this.pts[i]), inward = at.reduce((v, i) => v.add(this.from[i]), new THREE.Vector3()).dot(normal(a, b, c)) < 0;
    for (let i = 1; i < at.length - 1; i++) { if (inward) this.idx.push(at[0], at[i + 1], at[i]); else this.idx.push(at[0], at[i], at[i + 1]); this.worn.push(worn); }
  }
}
/** What a list of threes says about some corners. Graphics cards want a fourth number beside numbers of two bytes. */
const pick = (from: number[], corners: number[], last?: number, by = 1) => { const to: number[] = []; for (const i of corners) { to.push(from[i] * by, from[i + 1] * by, from[i + 2] * by); if (last !== undefined) to.push(last); } return to; };
const near = (l: number[], a: number, b: number) => Math.abs(l[a] - l[b]) < 1e-5 && Math.abs(l[a + 1] - l[b + 1]) < 1e-5 && Math.abs(l[a + 2] - l[b + 2]) < 1e-5;
/** Calls back for n points on a circle. */
export const round = (n: number, f: (x: number, z: number, a: number, i: number) => void, off = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + off; f(Math.cos(a), Math.sin(a), a, i); } };
export class Geo {
  p: number[] = []; n: number[] = []; c: number[] = []; mt: number[] = []; an: number[] = [];
  spins: { geo: Geo; x: number; y: number; z: number; axis: 'x' | 'y' | 'z'; speed: number; kind: 'spin' | 'fire' }[] = [];
  private ox = 0; private oy = 0; private oz = 0; mir = 1; private stackv: [number, number, number, number][] = [];
  constructor(public pal: Pal = basePal) { }
  push(x: number, y: number, z: number, mir = this.mir) { this.stackv.push([this.ox, this.oy, this.oz, this.mir]); this.ox += x * this.mir; this.oy += y; this.oz += z; this.mir = mir; return this; }
  pop() { [this.ox, this.oy, this.oz, this.mir] = this.stackv.pop()!; return this; }
  spin(x: number, y: number, z: number, axis: 'x' | 'y' | 'z', speed: number, kind: 'spin' | 'fire' = 'spin') { const g = new Geo(this.pal); this.spins.push({ geo: g, x: this.ox + x * this.mir, y: this.oy + y, z: this.oz + z, axis, speed, kind }); return g; }
  /** Adds triangles from local points, applying rotation, offset, mirroring and flat normals. Worn edges are lighter, unless they glow; on paint the metal shows through. */
  private tris(pts: THREE.Vector3[], idx: ArrayLike<number>, k: string, o: Opt, x: number, y: number, z: number, worn: boolean[] = [], paint = false) {
    eul.set(o.rx ?? 0, (o.ry ?? 0) * this.mir, (o.rz ?? 0) * this.mir); quat.setFromEuler(eul); const q = pts.map((p) => { const r = p.clone(); if (o.skew) r.z += r.y * o.skew; r.applyQuaternion(quat); r.x = r.x + x * this.mir + this.ox; r.y += y + this.oy; r.z += z + this.oz; return r; });
    const mat = o.m ?? MATS[k] ?? [0.1, 0.7, 0], edge = paint ? [0.6, 0.36, 0] : mat, color = col.set(this.pal[k] ?? k).toArray(), light = mat[2] ? color : color.map((v) => Math.min(1, v * (paint ? 1.45 : 1.25) + 0.05));
    const [power, phase, kind] = o.an ?? [0, 0, 0], { anY } = o;
    for (let i = 0; i < idx.length; i += 3) {
      const [A, B, C] = [q[idx[i]], q[idx[i + 1]], q[idx[i + 2]]], w = worn[i / 3]; normal(A, B, C).normalize(); if (!isFinite(n3.x)) continue;
      for (const P of [A, B, C]) { this.p.push(P.x, P.y, P.z); this.n.push(n3.x, n3.y, n3.z); this.c.push(...(w ? light : color)); this.mt.push(...(w ? edge : mat)); this.an.push(kind === 0 && anY !== undefined ? THREE.MathUtils.clamp((anY - P.y) / Math.max(0.01, anY), 0, 1.5) * power : power, phase, kind); }
    }
    return this;
  }
  /** Adds one of Three's shapes, stretched. */
  private shape(g: THREE.BufferGeometry, k: string, o: Opt, x: number, y: number, z: number) {
    const a = g.attributes.position, pts = Array.from({ length: a.count }, (_, i) => { const p = new THREE.Vector3().fromBufferAttribute(a, i); if (o.axis === 'y') p.set(p.x, p.z, -p.y); else if (o.axis === 'x') p.set(p.z, p.y, -p.x); return p.set(p.x * (o.sx ?? 1), p.y * (o.sy ?? 1), p.z * (o.sz ?? 1)); });
    return this.tris(pts, g.index?.array ?? pts.map((_, i) => i), k, o, x, y, z);
  }
  /** Chamfered box. tx/tz scale the top face; edges are lighter and shinier, like worn paint. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, k = 'a', o: Opt = {}) {
    const half = [w / 2, h / 2, d / 2], thin = Math.min(w, h, d), c = Math.min(o.ch ?? thin * 0.16, thin * 0.45), ends = [-1, 1], axes = [0, 1, 2], pts: THREE.Vector3[] = [], from: THREE.Vector3[] = [];
    // Every corner is cut off, which leaves a point on each of the three sides that meet there.
    for (const X of ends) for (const Y of ends) for (const Z of ends) for (const side of axes) { const [px, py, pz] = [X, Y, Z].map((s, i) => s * (half[i] - (i === side ? 0 : c))), t = (py + half[1]) / h; pts.push(new THREE.Vector3(px * (1 + ((o.tx ?? 1) - 1) * t), py, pz * (1 + ((o.tz ?? 1) - 1) * t))); from.push(new THREE.Vector3(X, Y, Z)); }
    const b = new Hull(pts, from);
    /** The point on a side near the corner at s along one axis and at u and v along the others. */
    const at = (axis: number, s: number, u: number, v: number, side: number) => { const q = [u, v]; q.splice(axis, 0, s); return ((q[0] * 4 + q[1] * 2 + q[2] + 7) / 2) * 3 + side; };
    for (const s of ends) for (const f of axes) b.face(false, at(f, s, -1, -1, f), at(f, s, 1, -1, f), at(f, s, 1, 1, f), at(f, s, -1, 1, f));
    if (c > 0.004) for (const u of ends) for (const v of ends) { for (const f of axes) { const [p, q] = axes.filter((i) => i !== f); b.face(true, at(f, -1, u, v, p), at(f, 1, u, v, p), at(f, 1, u, v, q), at(f, -1, u, v, q)); } for (const s of ends) b.face(true, ...axes.map((i) => at(2, s, u, v, i))); }
    return this.tris(pts, b.idx, k, o, x, y, z, b.worn, k === 'a' || k === 'b');
  }
  cyl(r1: number, r2: number, h: number, x: number, y: number, z: number, k = 's', o: Opt = {}) {
    const s = o.seg ?? 12, b = Math.min(h * 0.12, Math.max(r1, r2) * 0.14), pts: THREE.Vector3[] = [], rim = Array.from({ length: s }, (_, i) => i);
    for (const [r, up] of [[r1 - b, -h / 2], [r1, -h / 2 + b], [r2, h / 2 - b], [r2 - b, h / 2]]) for (const i of rim) { const a = (i / s) * TAU, R = Math.max(0.001, r), u = Math.cos(a) * R * (o.sx ?? 1), v = Math.sin(a) * R * (o.sz ?? 1); pts.push(o.axis === 'z' ? new THREE.Vector3(u, v, up) : o.axis === 'x' ? new THREE.Vector3(up, u, v) : new THREE.Vector3(u, up, v)); }
    const c = new Hull(pts); for (let j = 0; j < 3; j++) for (const i of rim) { const a = j * s + i, b = j * s + ((i + 1) % s); c.face(j !== 1, a, b, b + s, a + s); }
    c.face(false, ...rim); c.face(false, ...rim.map((i) => i + 3 * s)); return this.tris(pts, c.idx, k, o, x, y, z, c.worn);
  }
  /** Low-poly ellipsoid. */
  sph(r: number, x: number, y: number, z: number, k = 'a', o: Opt = {}) { return this.shape(new THREE.IcosahedronGeometry(r, o.det ?? 1), k, o, x, y, z); }
  cone(r: number, h: number, x: number, y: number, z: number, k = 's', o: Opt = {}) { return this.cyl(r, 0.012, h, x, y, z, k, { seg: 6, ...o }); }
  /** Ring standing in the given axis plane. */
  ring(R: number, t: number, x: number, y: number, z: number, k = 's', o: Opt = {}) { return this.shape(new THREE.TorusGeometry(R, t, 5, o.seg ?? 20), k, o, x, y, z); }
  /** Tapered limb between two points. */
  seg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r1: number, r2: number, k = 'a', o: Opt = {}) {
    const n = o.seg ?? 5, a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), d = b.clone().sub(a).normalize(), up = Math.abs(d.y) > 0.9, u = new THREE.Vector3(up ? 1 : 0, up ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), pts: THREE.Vector3[] = [], idx: number[] = [];
    for (const [end, r] of [[a, r1], [b, r2]] as const) for (let i = 0; i < n; i++) { const t = (i / n) * TAU; pts.push(end.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r)); }
    for (let i = 0; i < n; i++) { const q = (i + 1) % n; idx.push(i, q, n + q, i, n + q, n + i); } for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, n, n + i, n + i + 1); return this.tris(pts, idx, k, o, 0, 0, 0);
  }
  /** Row of rivets or bolts for scale. */
  bolts(n: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 0.03, k = 'w') { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; this.box(r * 2, r * 2, r * 2, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, k, { ch: r * 0.6 }); } return this; }
  build(): THREE.BufferGeometry {
    const { p, n, c, mt, an } = this, all: number[] = [], idx: number[] = [], g = new THREE.BufferGeometry();
    // Triangles that lie flat together share corners. Those follow each other, so a look at the last few finds them.
    for (let i = 0; i < p.length; i += 3) { let k = all.length - 1; const last = Math.max(0, k - 8); while (k >= last && !(near(p, all[k], i) && near(n, all[k], i) && near(c, all[k], i) && near(mt, all[k], i) && near(an, all[k], i))) k--; idx.push(k < last ? all.push(i) - 1 : k); }
    g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pick(p, all), 3)); g.setAttribute('normal', new THREE.Int16BufferAttribute(pick(n, all, 0, 32767), 4, true)); g.setAttribute('color', new THREE.Float16BufferAttribute(pick(c, all, 1), 4)); g.setAttribute('aMat', new THREE.Float16BufferAttribute(pick(mt, all, 0), 4)); if (an.some(Boolean)) g.setAttribute('aAnim', new THREE.Float32BufferAttribute(pick(an, all), 3)); g.computeBoundingSphere(); return g;
  }
  get empty() { return !this.p.length; }
}

const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
export { NOISE };
export interface HullUniforms { uFlash: { value: number }; uDmg: { value: number }; uGlow: { value: number }; uGhost: { value: number }; uTint: { value: THREE.Color } }
/** Painted metal with grime, scorch damage and hit flash. One program shared by every part. */
export function hullMaterial(): THREE.MeshStandardMaterial & { u: HullUniforms } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }) as THREE.MeshStandardMaterial & { u: HullUniforms };
  m.u = { uFlash: { value: 0 }, uDmg: { value: 0 }, uGlow: { value: 1 }, uGhost: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMt; varying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=aMat; vOb=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMt; varying vec3 vOb; uniform float uFlash,uDmg,uGlow,uGhost; uniform vec3 uTint;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float g1=vn(vOb*3.1), g2=vn(vOb*vec3(11.,3.,11.)), g3=vn(vOb*23.);
        float em=step(.01,vMt.z);
        diffuseColor.rgb*=mix(mix(.72,1.06,smoothstep(.15,.7,g1*.6+g2*.4)),1.,em);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.55,(1.-em)*smoothstep(.74,.82,g3*.6+g2*.4)*.5);
        float sc=smoothstep(1.05-uDmg*.95,1.25-uDmg*.95,g1*.7+g2*.45+.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.03,.028),sc*(1.-em));
        diffuseColor.rgb*=uTint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMt.y+(g2-.5)*.25+sc*.3,.12,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMt.x*(1.-sc*.6);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vColor.rgb*vMt.z*.6*uGlow*(1.-uDmg*.75);
        float rim=smoothstep(.62,1.25,uDmg)*smoothstep(.0,.25,sc)*(1.-smoothstep(.25,.7,sc)); totalEmissiveRadiance+=vec3(1.,.28,.05)*rim*1.1;
        totalEmissiveRadiance+=vec3(1.,.93,.85)*uFlash*.85;`)
      .replace('#include <opaque_fragment>', 'if(uGhost>.01){float fr=pow(1.-abs(dot(normalize(vNormal),vec3(0.,0.,1.))),1.6); if(vn(vOb*9.)<uGhost*.75-fr*.6)discard;}\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hull'; return m;
}
