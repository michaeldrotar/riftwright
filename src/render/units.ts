import * as THREE from 'three';
import { AFFIX } from '../data/enemies';
import { angDiff, clamp, lerp } from '../core/util';
import type { Unit } from '../sim/unit';
import { CREATURES } from './creatures';
import { Geo, NOISE } from './geo';
import type { Sight } from './sight';

export const uTime = { value: 0 };
const ANIM = /* glsl */`
  { float k=aAnim.z, w=aAnim.x, ph=aAnim.y;
    if(k<.5){ float s=sin(aI.x+ph)*w; transformed.z+=s*.42*aI.w; transformed.y+=max(0.,cos(aI.x+ph))*w*.34*aI.w; }
    else if(k<1.5){ transformed.y+=sin(uTime*34.+aSeed)*abs(position.x)*.55*w; }
    else if(k<2.5){ float q=aI.y; transformed.z+=(-q*.45+step(1.5,q)*0.)*w; transformed.y+=q*.4*w; }
    else if(k<3.5){ transformed+=normal*sin(uTime*3.4+ph+aSeed)*.05*w*(1.+aI.y*2.); }
    else if(k<4.5){ float a=uTime*w+ph+aSeed; float c=cos(a),s=sin(a); transformed.xz=mat2(c,-s,s,c)*transformed.xz; }
    else { transformed.x+=sin(uTime*2.1+ph+aSeed+transformed.y*.9)*.13*w; transformed.z+=cos(uTime*1.7+ph+aSeed+transformed.y*.7)*.1*w; }
    transformed.y+=abs(sin(aI.x))*.07*aI.w; }`;
const inject = (s: any, time = uTime) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aAnim; attribute vec4 aI; attribute float aSeed; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + ANIM); };

/** Shared lit material for every instanced model. */
export function creatureMaterial(rim = 0.5) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    inject(s); s.uniforms.uRim = { value: rim };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; attribute vec4 aT; varying vec3 vMt; varying vec3 vOb; varying vec4 vT; varying vec4 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt=aMat; vOb=position; vT=aT; vI=aI;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMt; varying vec3 vOb; varying vec4 vT; varying vec4 vI; uniform float uRim;${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat g1=vn(vOb*2.6), g2=vn(vOb*9.); diffuseColor.rgb*=mix(.7,1.15,g1*.6+g2*.4); diffuseColor.rgb=mix(diffuseColor.rgb,vT.rgb,vT.a*.55);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMt.y+(g2-.5)*.25,.1,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMt.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);\ntotalEmissiveRadiance+=vColor.rgb*vMt.z*.55*(1.+vI.y*1.2); totalEmissiveRadiance+=mix(vec3(.55,.5,.6),vT.rgb*2.,vT.a)*fr*uRim*(.35+vT.a); totalEmissiveRadiance+=vec3(1.,.92,.85)*vI.z*.9;');
  };
  m.customProgramCacheKey = () => 'creature'; return m;
}
export const animDepth = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => inject(s); return m; };

const geoCache = new Map<string, THREE.BufferGeometry>();
export const creatureGeo = (id: string) => { let g = geoCache.get(id); if (!g) { const b = new Geo(); (CREATURES[id] ?? CREATURES.skitter)(b); g = b.build(); geoCache.set(id, g); } return g; };

/** Numbers for each copy of something, side by side in one list, so that a frame's worth goes to the graphics card in one go. `names` says how many numbers each attribute has. */
export class Rows {
  readonly data: Float32Array; private list: THREE.InstancedInterleavedBuffer; readonly at: Record<string, THREE.InterleavedBufferAttribute> = {};
  constructor(cap: number, readonly wide: number, names: Record<string, number>) { this.data = new Float32Array(cap * wide); this.list = new THREE.InstancedInterleavedBuffer(this.data, wide); this.list.setUsage(THREE.DynamicDrawUsage); let i = 0; for (const n in names) { this.at[n] = new THREE.InterleavedBufferAttribute(this.list, names[n], i); i += names[n]; } }
  /** Hands some of them to the graphics card. */
  send(from: number, count: number) { this.list.clearUpdateRanges(); this.list.addUpdateRange(from * this.wide, count * this.wide); this.list.needsUpdate = true; }
}
export class Batch {
  mesh: THREE.InstancedMesh; n = 0; /** How far the model reaches from its own origin. */ readonly reach: number; private rows: Rows;
  constructor(src: THREE.BufferGeometry, public cap: number, mat: THREE.Material, depth?: THREE.Material) {
    const g = new THREE.BufferGeometry(); g.setIndex(src.index); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); const { instanceMatrix, ...own } = (this.rows = new Rows(cap, 25, { instanceMatrix: 16, aI: 4, aT: 4, aSeed: 1 })).at; for (const k in own) g.setAttribute(k, own[k]);
    if (!src.boundingSphere) src.computeBoundingSphere(); this.reach = src.boundingSphere!.center.length() + src.boundingSphere!.radius;
    this.mesh = new THREE.InstancedMesh(g, mat, 0); /* Three expects the places to be a list of their own, to read and to dispose of. */ this.mesh.instanceMatrix = Object.assign(instanceMatrix, { dispose() {} }) as unknown as THREE.InstancedBufferAttribute; this.mesh.getMatrixAt = (i, m) => m.fromArray(this.rows.data, i * 25); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; if (depth) this.mesh.customDepthMaterial = depth;
  }
  add(m: THREE.Matrix4, ph = 0, wind = 0, flash = 0, move = 0, r = 0, g = 0, b = 0, a = 0, seed = 0) { const i = this.n; if (i >= this.cap) return; this.n++; const d = this.rows.data, o = i * 25; m.toArray(d, o); d[o + 16] = ph; d[o + 17] = wind; d[o + 18] = flash; d[o + 19] = move; d[o + 20] = r; d[o + 21] = g; d[o + 22] = b; d[o + 23] = a; d[o + 24] = seed; }
  flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) this.rows.send(0, this.n); this.n = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
/** Models that stay where they are put. Only those in view are drawn. */
export class StillBatch extends Batch {
  private all = 0; private at: Float32Array; private seeds: Float32Array; /** Where each one is and how far it reaches, close together because all of them are checked in every frame. */ private balls: Float32Array; private on: Uint8Array;
  constructor(src: THREE.BufferGeometry, cap: number, mat: THREE.Material, depth?: THREE.Material) { super(src, cap, mat, depth); this.at = new Float32Array(cap * 16); this.seeds = new Float32Array(cap); this.balls = new Float32Array(cap * 4); this.on = new Uint8Array(cap); this.flush(); }
  put(m: THREE.Matrix4, seed: number) { const i = this.all++, e = m.elements; this.at.set(e, i * 16); this.seeds[i] = seed; this.balls.set([e[12], e[13], e[14], this.reach * m.getMaxScaleOnAxis() + 1], i * 4); return i; }
  /** Leaves one out from now on. */
  drop(i: number) { this.balls[i * 4 + 3] = -Infinity; }
  show(sight: Sight) {
    const { all, balls: b, on } = this; let news = false; for (let i = 0, k = 0; i < all; i++, k += 4) { const now = +sight.sees(b[k], b[k + 1], b[k + 2], b[k + 3]); if (now !== on[i]) { on[i] = now; news = true; } } if (!news) return;
    for (let i = 0; i < all; i++) if (on[i]) this.add(M.fromArray(this.at, i * 16), 0, 0, 0, 0, 0, 0, 0, 0, this.seeds[i]); this.flush();
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
const CAP: Record<string, number> = { skitter: 340, husk: 340, wisp: 340, locust: 120, burster: 160, spitter: 160, gunner: 160, acolyte: 160, needler: 160, stalker: 160, blinkfiend: 160 };
/** Units that wear a model made for something else. */
const MODEL: Record<string, string> = { nest: 'heart', golem: 'forgolem' };
/** Draws every unit except the player, one instanced batch per model. */
export class UnitView {
  group = new THREE.Group(); private b = new Map<string, Batch>(); private phase = new Map<number, number>(); private mat = creatureMaterial(); private depth = animDepth();
  private batch(id: string) { let b = this.b.get(id); if (!b) { b = new Batch(creatureGeo(id), CAP[id] ?? 60, this.mat, this.depth); this.b.set(id, b); this.group.add(b.mesh); } return b; }
  /** Something that is not a unit but shares their models, such as a portal. Call before update. */
  put(id: string, x: number, y: number, z: number, face: number, k: number, sy = k) { P.set(x, y, z); Q.setFromAxisAngle(Y, face); S.set(k, sy, k); M.compose(P, Q, S); this.batch(id).add(M); }
  update(units: Unit[], alpha: number, dt: number, fx: number, fz: number, reach: number, sight: Sight) {
    for (const u of units) {
      if (u.dead || u.vis <= 0 || u.type === 'mech' || u.type === 'building' || Math.abs(u.x - fx) > reach || Math.abs(u.z - fz) > reach) continue;
      const x = lerp(u.px, u.x, alpha), z = lerp(u.pz, u.z, alpha), y = lerp(u.py, u.y, alpha), face = u.pface + angDiff(u.pface, u.face) * alpha;
      const sp = Math.hypot(u.vx, u.vz); let ph = this.phase.get(u.id) ?? u.id * 1.7; ph += (dt * sp * 2.6) / Math.max(0.6, u.r) * (u.frozen > 0 ? 0 : 1); this.phase.set(u.id, ph);
      const grow = clamp(1 - u.born * 0.9, 0.05, 1), wind = u.windMax > 0 && u.wind > 0 ? 1 - u.wind / u.windMax : 0, shiver = u.stun > 0 ? Math.sin(uTime.value * 40) * 0.05 : 0;
      const k = u.scale * grow * (u.kind === 'foe' && !u.elite ? 1.12 : 1); P.set(x + shiver, y, z); Q.setFromEuler(E.set(u.tilt, face, 0)); S.set(k, k * (1 + wind * 0.1), k); M.compose(P, Q, S);
      const b = this.batch(MODEL[u.type] ?? u.type); if (!sight.sees(x, y, z, (b.reach + 1.3) * k * 1.1)) continue;
      let a = 0; if (u.frozen > 0) { col.set('#a8e8ff'); a = 1; } else if (u.elite) { col.set(AFFIX[u.affixes[0]]?.color ?? '#ffd060'); a = 0.5; } else if (u.kind === 'ally' && u.type !== 'sentry' && u.type !== 'golem') { col.set(u.tag === 'charmed' ? '#ff9bf0' : '#7de06b'); a = 0.3; } else if (u.chill > 0.15) { col.set('#8fd8ff'); a = u.chill * 0.8; } else if (u.burnT > 0) { col.set('#ff7a2a'); a = 0.35; } else if (u.corrode > 0.1) { col.set('#a8d040'); a = 0.4; }
      b.add(M, ph, wind, u.flash * (u.kind === 'boss' ? 0.16 : u.big ? 0.4 : 1), Math.min(1, sp / 2), col.r, col.g, col.b, a, (u.id * 0.77) % 6.28);
    }
    for (const b of this.b.values()) b.flush(); if (this.phase.size > 1500) this.phase.clear();
  }
  dispose() { for (const b of this.b.values()) b.dispose(); this.mat.dispose(); this.depth.dispose(); }
}
