import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RNG } from '../core/util';
import type { BiomeId } from '../data/maps';
import { NOISE } from './geo';

/* What never changes about the ground, worked out once and kept as textures, because the ground fills the screen. */

/** How many cells the tables have across, how many of those hold cracks, and how finely a crack's cell is divided. */
const CELLS = 256, GRID = 64, FINE = 8;
/** A table that repeats. Only the graphics card keeps it. */
const table = (n: number, format: THREE.PixelFormat, filter: THREE.MagnificationTextureFilter, data: () => Uint8Array | Uint16Array, type: THREE.TextureDataType = THREE.UnsignedByteType) => { let t: THREE.DataTexture | undefined; return () => {
  if (t) return t; t = new THREE.DataTexture(null, n, n, format, type); Object.defineProperty(t.image, 'data', { get: data }); t.minFilter = t.magFilter = filter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}; };
/** Two random numbers for each cell of a grid, such as where in it a crack's cell has its middle. */
const spots = () => { const r = new RNG(7); return Uint8Array.from({ length: CELLS * CELLS * 2 }, () => r.int(0, 255)); };
/** The corner values of NOISE on some planes through it. `at` says where. */
const planes = (many: number, at: (i: number, j: number, c: number) => number[]) => () => {
  const part = (v: number) => v - Math.floor(v), turn = (i: number) => (i < CELLS / 2 ? i : i - CELLS), d = new Uint8Array(CELLS * CELLS * many); let n = 0;
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) for (let c = 0; c < many; c++) { const [x, y, z] = at(turn(i), turn(j), c).map((v) => part(v * 0.1031)), k = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); d[n++] = part((x + y + 2 * k) * (z + k)) * 255 + 0.5; }
  return d;
};
/** For each small square of a grid, where the four nearest middles of crack cells are, so that no pixel has to look through nine. */
const middles = () => {
  const N = GRID * FINE, d = new Uint16Array(N * N * 4), o = spots(), wrap = (i: number) => (((i + GRID / 2) & (GRID - 1)) - GRID / 2) & (CELLS - 1), X = new Float64Array(9), Y = new Float64Array(9), both = new Uint16Array(9), far = new Float64Array(5), at = new Uint8Array(5);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    for (let k = 0; k < 9; k++) { const a = (k % 3) - 1, b = Math.floor(k / 3) - 1, c = (wrap(j + b) * CELLS + wrap(i + a)) * 2; X[k] = a + o[c] / 255; Y[k] = b + o[c + 1] / 255; both[k] = Math.round((X[k] + 1) * 85) | (Math.round((Y[k] + 1) * 85) << 8); }
    for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
      far.fill(Infinity); const n = ((j * FINE + v) * N + i * FINE + u) * 4;
      for (let k = 0; k < 9; k++) { const x = X[k] - (u + 0.5) / FINE, y = Y[k] - (v + 0.5) / FINE, f = x * x + y * y; let c = 4; while (c && f < far[c - 1]) { far[c] = far[c - 1]; at[c] = at[--c]; } far[c] = f; at[c] = k; }
      for (let c = 0; c < 4; c++) d[n + c] = both[at[c]];
    }
  }
  return d;
};
const cells = table(CELLS, THREE.RGFormat, THREE.NearestFilter, spots), cracks = table(GRID * FINE, THREE.RGBAIntegerFormat, THREE.NearestFilter, middles, THREE.UnsignedShortType);
/** Level planes at heights 0, 2, 3 and 7, and an upright one for how the edge of difficult ground wanders. */
const level = table(CELLS, THREE.RGBAFormat, THREE.LinearFilter, planes(4, (x, z, c) => [x, [0, 2, 3, 7][c], z])), upright = table(CELLS, THREE.RedFormat, THREE.LinearFilter, planes(1, (x, y) => [x, y & 127, 9]));
/** vn: noise on each of the four level planes. fb: three octaves of it from plane 0. crack: how much further the second nearest middle is than the nearest, 0 on a crack. hh: two random numbers for a cell. */
export const LOOKUP = `uniform sampler2D tC,tN,tE; uniform highp usampler2D tK;
  vec2 hh(vec2 p){return texelFetch(tC,ivec2(floor(p))&${CELLS - 1},0).rg;}
  vec4 vn(vec2 p){vec2 i=floor(p),f=p-i;return texture(tN,(i+f*f*(3.-2.*f)+.5)/${CELLS}.);}
  float fb(vec2 p){return vn(p).r*.55+vn(p*2.1+3.).b*.28+vn(p*4.3+7.).a*.17;}
  float wander(vec2 p){p*=2.9;vec2 i=floor(p),f=p-i;return (texture(tE,(i+f*f*(3.-2.*f)+.5)/${CELLS}.).r-.5)*.26;}
  float crack(vec2 x){vec2 f=fract(x);uvec4 s=texelFetch(tK,ivec2(floor(x*${FINE}.))&${GRID * FINE - 1},0);vec4 X=vec4(s&255u)/85.-1.-f.x,Y=vec4(s>>8)/85.-1.-f.y,d=X*X+Y*Y;vec2 lo=min(d.xy,d.zw),hi=max(d.xy,d.zw);return sqrt(min(max(lo.x,lo.y),min(hi.x,hi.y)))-sqrt(min(lo.x,lo.y));}`;
export const lookups = () => ({ tC: { value: cells() }, tN: { value: level() }, tE: { value: upright() }, tK: { value: cracks() } });

/* ── Drawn by the graphics card ────────────────────────────── */
/** Goes through the three places that make a slope. The count comes from outside, or the shader would be written out three times and take a second to build. */
const EACH = 'for(int i=0;i<three;i++)';
/** NOISE and its octaves without tables, too slow for every picture but fine once. It repeats where the tables do. */
const SLOW = `${NOISE.replace('p=fract(', 'p=mod(p+vec3(128.,0.,128.),vec3(256.,128.,256.))-vec3(128.,0.,128.);p=fract(')} uniform int three; float fb(vec3 p){float s=0.;${EACH}{vec3 o=i==0?vec3(1.,0.,.55):i==1?vec3(2.1,3.,.28):vec3(4.3,7.,.17);s+=vn(p*o.x+o.y)*o.z;}return s;}`;
const full = 'varying vec2 vP; void main(){vP=uv; gl_Position=vec4(position.xy,0.,1.);}';
const eye = new THREE.Camera();
/** Fills a new square texture, `n` across, with what a shader says, or draws a shape into it. */
function bake(r: THREE.WebGLRenderer, n: number, format: THREE.PixelFormat, fragmentShader: string, { tT = null as THREE.Texture | null, geo = null as THREE.BufferGeometry | null, vertexShader = full, wrap = THREE.ClampToEdgeWrapping as THREE.Wrapping } = {}) {
  const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, format, wrapS: wrap, wrapT: wrap }), m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { tT: { value: tT }, three: { value: 3 } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending }), was = r.getRenderTarget(); r.setRenderTarget(t);
  if (geo) { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; r.render(o, eye); } else { const q = new FullScreenQuad(m); q.render(r); q.dispose(); } r.setRenderTarget(was); m.dispose(); return t;
}

/** Metres after which the small bumps repeat, and the texture's size. */
export const SPAN = 51.2; const BUMPS = 768;
/** How far apart the two heights are that make a slope, and the steepest slope that is kept. */
const STEP = 0.12, STEEP = 0.4;
export const SLOPE = `${(STEEP * 2).toFixed(1)}`;
/** The slope of the small bumps. Octaves are nudged so that they repeat with the texture. */
export const bumps = (r: THREE.WebGLRenderer, plate: boolean) => bake(r, BUMPS, THREE.RGFormat, `${NOISE} varying vec2 vP; uniform int three;
  vec2 wrap(vec2 i,float n){return mod(i+floor(n*.5),n)-floor(n*.5);}
  float pn(vec2 p,float k,float o){float n=floor(k*${SPAN}+.5);p*=n/${SPAN};vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 a=wrap(i,n)+o,b=wrap(i+1.,n)+o;return mix(mix(h31(vec3(a.x,o,a.y)),h31(vec3(b.x,o,a.y)),f.x),mix(h31(vec3(a.x,o,b.y)),h31(vec3(b.x,o,b.y)),f.x),f.y);}
  float high(vec2 p){return ${plate ? 'pn(p,3.,0.)*.4' : '(pn(p,.9,0.)*.55+pn(p,1.89,3.)*.28+pn(p,3.87,7.)*.17)*.6+pn(p,5.,0.)*.25'};}
  void main(){vec3 h=vec3(0.);${EACH}h=vec3(h.yz,high(vP*${SPAN}+vec2(i==1,i==2)*${STEP}));gl_FragColor=vec4((h.x-h.yz)/${SLOPE}+.5,0.,1.);}`, { wrap: THREE.RepeatWrapping });

/** Land past the edge of a map gets this share of the texels, as far out as this. */
const OUTER = 0.35, FAR = 91;
/** The two noises that only one look uses. */
const MORE: Partial<Record<BiomeId, [string, string]>> = { farm: ['fb(w*.33+4.)', 'vn(vec3(w.z*.05,1.,0.))'], jungle: ['fb(w*.42+12.)', 'fb(w*.55+3.)'], tundra: ['fb(w*.2+31.)', 'fb(w*.3+5.)'], foundry: ['fb(w*.19+8.)', 'fb(w*.5+40.)'], hollow: ['fb(w*.4+20.)', 'fb(w*.55+3.)'] };
/** Where a place on the ground is in that texture, from 0 to 1. */
export const spread = (half: number) => `vec2 spread(vec2 p){vec2 a=abs(p);return sign(p)*(min(a,${half}.)+max(a-${half}.,0.)*${OUTER})/${(2 * (half + FAR * OUTER)).toFixed(2)}+.5;}`;
/** Everything slow that varies across one map: rg are the noises every look starts from, ba its own. Drawn from above with the ground's own shape, so slopes get theirs too. An even size keeps texels off the middle of the map, where the noise changes cells and rounding makes specks. */
export const broad = (r: THREE.WebGLRenderer, id: BiomeId, half: number, geo: THREE.BufferGeometry, perMetre: number) => bake(r, 2 * Math.round((half + FAR * OUTER) * perMetre), MORE[id] ? THREE.RGBAFormat : THREE.RGFormat,
  `${SLOW} varying vec3 w; void main(){gl_FragColor=vec4(fb(w*.045+1.7),fb(w*.16+9.),${MORE[id]?.join() ?? '0.,0.'});}`, { geo, vertexShader: `varying vec3 w; ${spread(half)} void main(){w=position; gl_Position=vec4(spread(position.xz)*2.-1.,0.,1.);}` });
/** How much of the small bumps difficult ground leaves, given how far inside it a place is. */
export const KEEP = ['', '1.-smoothstep(-.4,.9,d)', '1.-smoothstep(-.3,.5,d)', '1.-smoothstep(-.2,.3,d)', '1.-smoothstep(-.3,.4,d)'];
/** What each kind of difficult ground (sand, mud, ice, lava) does to the height. Lava's crust is left out, because it is too fine. */
const SHAPE = ['', 'h=mix(h,.55+.16*sin(p.x*2.6+p.z*1.1+vn(p*.6)*7.)+fb(p*.8)*.35,s)+s*.35;', 'h=mix(h,vn(p*1.1)*.22,s)-s*.35;', 'h=mix(h,vn(p*.5)*.12,s)-s*.18;', 'h=mix(h,0.,s)-s*.45;'];
/** rg: metres inside each of the map's kinds of difficult ground, from -2 to 2, with an edge that wanders widely. ba: the slope of its surface. `tT` has the plain distances. */
export function rough(r: THREE.WebGLRenderer, half: number, kinds: number[], plate: boolean, tT: THREE.Texture, perMetre: number) {
  const kind = (i: number) => `T.${'xyzw'[kinds[i] - 1]}`; return bake(r, Math.round(2 * half * perMetre), THREE.RGBAFormat, `${SLOW} varying vec2 vP; uniform sampler2D tT; vec4 L;
    vec4 land(vec2 p){vec2 w=(vec2(vn(vec3(p*.6,3.)),vn(vec3(p*.6,47.)))-.5)*.9;return (textureLod(tT,(p+w)/${2 * half}.+.5,0.)-.5)*4.;}
    float high(vec2 q){vec3 p=vec3(q.x,0.,q.y);L=land(q);vec4 T=L+(vn(vec3(q*2.9,9.))-.5)*.26;float b=${plate ? 'vn(p*3.)*.04' : 'fb(p*.9)*.6+vn(p*5.)*.25'},h=b,keep=1.,d,s; ${kinds.map((k, i) => `d=${kind(i)};s=${KEEP[k]};keep*=s;s=1.-s;${SHAPE[k]}`).join('')} return h-b*keep;}
    void main(){vec2 p=(vP-.5)*${2 * half}.;vec4 T;vec3 h=vec3(0.);${EACH}{h=vec3(h.yz,high(p+vec2(i==1,i==2)*${STEP}));if(i==0)T=L;}gl_FragColor=vec4(${kind(0)}/4.+.5,${kinds[1] ? kind(1) : '-2.'}/4.+.5,(h.x-h.yz)/${SLOPE}+.5);}`, { tT });
}
