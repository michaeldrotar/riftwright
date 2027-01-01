import * as THREE from 'three';
import type { DmgType } from '../data/types';
import { NOISE } from './geo';
import { Rows, uTime } from './units';

/** Damage-type colors. Allied effects use these directly; hostile ground warnings are always red-orange. */
export const DCOL: Record<string, string> = { kin: '#ffd49a', therm: '#ff7a2a', arc: '#8ab8ff', cryo: '#8fe8ff', void: '#c77bff', bio: '#a8e04a', heal: '#59d977', shield: '#6db7ff', gold: '#ffd060', foe: '#ff3d5e' };
const cache = new Map<string, THREE.Color>(); export const C = (h: string) => { let c = cache.get(h); if (!c) cache.set(h, (c = new THREE.Color(h))); return c; }; export const dcol = (d: DmgType | string) => C(DCOL[d] ?? '#ffffff');
/** One square drawn many times in a single call. `names` says how many numbers each attribute has. */
class Squares {
  mesh: THREE.Mesh; protected n = 0; protected rows: Rows; protected g = new THREE.InstancedBufferGeometry();
  constructor(protected cap: number, names: Record<string, number>, order: number, look: THREE.ShaderMaterialParameters) {
    const g = this.g; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.rows = new Rows(cap, Object.values(names).reduce((a, b) => a + b), names); for (const k in this.rows.at) g.setAttribute(k, this.rows.at[k]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...look })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  /** Shows what was added since the last time, and starts over. */
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.rows.send(0, this.n); this.n = 0; }
}

export interface POpt { drag?: number; grav?: number; grow?: number; solid?: number; stretch?: number; hot?: number }
/** GPU-simulated particles in a ring buffer. */
export class Particles extends Squares {
  private i = 0; private lo = 1e9; private hi = -1; density = 1; held = false; private since = 0;
  constructor(cap = 7000) {
    super(cap, { aP: 4, aV: 4, aC: 4, aO: 4, aH: 1 }, 6, { uniforms: { uTime }, vertexShader: `attribute vec4 aP,aV,aC,aO;attribute float aH;uniform float uTime;varying vec2 vU;varying vec4 vC;varying float vS;varying float vK;
      void main(){float t=uTime-aP.w;float L=aV.w;if(t<0.||t>L){gl_Position=vec4(2.,2.,2.,1.);return;}float k=t/L;float dr=max(aO.x,.001);vec3 p=aP.xyz+aV.xyz*(1.-exp(-dr*t))/dr;p.y+=.5*aO.y*t*t;if(aO.y<0.)p.y=max(p.y,.08);
      vec4 mv=viewMatrix*vec4(p,1.);float s=aC.w*(1.+aO.z*k)*(aO.w>.5?1.:1.-k*.6);vec2 q=position.xy;if(aH>0.){vec3 v=aV.xyz*exp(-dr*t);v.y+=aO.y*t;vec2 d=(viewMatrix*vec4(v,0.)).xy;float l=length(d);d=l>.01?d/l:vec2(0.,1.);q=vec2(-d.y,d.x)*q.x*.45+d*q.y*(1.+l*aH);}
      mv.xy+=q*s;gl_Position=projectionMatrix*mv;vU=position.xy;vC=vec4(aC.rgb,1.-k);vS=aO.w;vK=fract(aP.x*7.3+aP.z*3.1);}`,
      fragmentShader: `varying vec2 vU;varying vec4 vC;varying float vS;varying float vK;${NOISE}void main(){float d=length(vU);if(d>1.)discard;if(vS>.5){float n=vn(vec3(vU*2.2+vK*20.,vC.a*2.));float a=smoothstep(1.,.35,d+n*.55-.2)*vC.a*min(1.,(1.-vC.a)*9.)*(vS-.5)*2.;gl_FragColor=vec4(vC.rgb*(.75+.5*n)*a,a);}else{float g=pow(1.-d,1.7);gl_FragColor=vec4(vC.rgb*g*vC.a*1.15+vec3(.6)*pow(1.-d,6.)*vC.a*min(1.,max(vC.r,vC.b)),0.);}}` });
    for (let i = 0; i < cap; i++) this.rows.data.fill(-99, i * 17, i * 17 + 4); this.g.instanceCount = cap;
  }
  /** Before emitting what smokes or sparks all the time: lets it out at most 60 times a second, however many frames are drawn. */
  hold(dt: number) { this.since += dt; this.held = dt <= 0.01 && this.since < 1 / 60; if (!this.held) this.since = dt > 0.01 ? 0 : this.since - 1 / 60; }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, o: POpt = {}) {
    if (this.held) return;
    const i = this.i; this.i = (i + 1) % this.cap; const d = this.rows.data, k = i * 17, h = o.hot ?? 1; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = uTime.value; d[k + 4] = vx; d[k + 5] = vy; d[k + 6] = vz; d[k + 7] = life; d[k + 8] = c.r * h; d[k + 9] = c.g * h; d[k + 10] = c.b * h; d[k + 11] = size; d[k + 12] = o.drag ?? 1.5; d[k + 13] = o.grav ?? 0; d[k + 14] = o.grow ?? 0; d[k + 15] = o.solid ? 0.5 + o.solid * 0.5 : 0; d[k + 16] = o.stretch ?? 0; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  burst(n: number, x: number, y: number, z: number, sp: number, life: number, size: number, c: THREE.Color, o: POpt & { up?: number; flat?: number } = {}) { n = Math.ceil(n * this.density); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = (Math.random() * 2 - 1) * (1 - (o.flat ?? 0)), r = Math.sqrt(Math.max(0, 1 - e * e)), s = sp * (0.35 + Math.random() * 0.75); this.emit(x, y, z, Math.cos(a) * r * s, Math.abs(e) * s * (o.up ?? 1), Math.sin(a) * r * s, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.7), c, o); } }
  flush() { if (this.hi < 0) return; this.rows.send(this.lo, this.hi - this.lo + 1); this.lo = 1e9; this.hi = -1; }
}

export const SH = { circle: 0, line: 1, cone: 2, ring: 3, shock: 4, thin: 5, fire: 6, acid: 7, nanite: 8, holy: 9, void: 10, dome: 11, swing: 12, scorch: 13, glow: 14, pad: 15, rune: 16, rift: 20, shadow: 21, tick: 22 } as const;
/** Ground decals drawn from signed-distance shapes, refilled every frame. */
export class Decals extends Squares {
  constructor(cap = 900) {
    super(cap, { aA: 4, aB: 4, aC: 4, aD: 4 }, 3, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uTime }, vertexShader: `attribute vec4 aA,aB,aC,aD;varying vec2 vU;varying vec4 vB;varying vec4 vC;varying vec4 vD;varying vec2 vW;void main(){float c=cos(aA.w),s=sin(aA.w);vec2 q=position.xy*aB.xy;vec2 p=vec2(q.x*c+q.y*s,-q.x*s+q.y*c);vec3 w=vec3(aA.x+p.x,aA.y,aA.z+p.y);vU=position.xy;vB=aB;vC=aC;vD=aD;vW=w.xz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, side: THREE.DoubleSide,
      fragmentShader: `varying vec2 vU;varying vec4 vB;varying vec4 vC;varying vec4 vD;varying vec2 vW;uniform float uTime;${NOISE}
      float ed(float d,float at,float w){return smoothstep(w,0.,abs(d-at));}
      void main(){int k=int(vB.z+.5);float p=vB.w;float d=length(vU);float R=vB.x;float px=max(fwidth(d),.001);float th=.09/R;float a=0.;float solid=0.;vec3 c=vC.rgb;float ang=atan(vU.x,vU.y);
      float ht=smoothstep(.55,.45,abs(fract((vW.x+vW.y)*.55-uTime*.35)-.5)*2.);
      if(k==0){if(d>1.)discard;float in_=step(d,p);a=.16+.10*ht+in_*.22+ed(d,1.-th*1.6,th*1.8)*1.1+ed(d,p,th*2.)*.7;solid=.25;}
      else if(k==1){float y=vU.y*.5+.5;float ex=(1.-abs(vU.x))*vB.x,ey=min(y,1.-y)*2.*vB.y;a=.15+.1*ht+step(y,p)*.2+smoothstep(.16,0.,min(ex,ey))*1.;solid=.25;}
      else if(k==2){if(d>1.||abs(ang)>vD.x)discard;float e=min((vD.x-abs(ang))*d*R,(1.-d)*R);a=.15+.1*ht+step(d,p)*.2+smoothstep(.16,0.,e);solid=.25;}
      else if(k==3){if(d>1.||d<vD.x)discard;a=.16+.1*ht+step(d,vD.x+(1.-vD.x)*p)*.2+ed(d,1.,th*2.)+ed(d,vD.x,th*2.);solid=.25;}
      else if(k==4){float q=1.-(1.-p)*(1.-p);float w=.10+.16*(1.-p);a=smoothstep(w,0.,abs(d-q*(1.-w)))*(1.-p)*1.4+smoothstep(q,q*.3,d)*0.+(d<q?.16*(1.-p):0.);}
      else if(k==5){float dash=vD.x>0.?smoothstep(.35,.45,abs(fract(ang/6.2832*vD.x+uTime*vD.y)-.5)*2.):1.;a=ed(d,1.-th,th*1.3)*dash;}
      else if(k==6){float z=1./(1.+R*.12);float n=vn(vec3(vW*1.3*z,uTime*1.6))*.65+vn(vec3(vW*3.1*z+uTime*.4,uTime*2.2))*.35;float e=smoothstep(1.,.55,d+n*.35);a=(e*smoothstep(.35,.8,n)*1.3+e*.2)*mix(1.,.5,smoothstep(3.,9.,R));c=mix(vec3(1.,.16,.02),vec3(1.,.72,.2),smoothstep(.45,.8,n));solid=.1;}
      else if(k==7){float n=vn(vec3(vW*.9,uTime*.4))*.6+vn(vec3(vW*2.6,uTime*.8))*.4;float e=smoothstep(1.,.86,d+n*.28);float b=smoothstep(.72,.8,vn(vec3(vW*2.2,uTime*1.3)));a=e*(.55+b*.6)+ed(d+n*.28,.93,.06)*.7;c=mix(c*.35,c*1.3,b+ed(d+n*.28,.93,.07));solid=.75;}
      else if(k==8){float n=vn(vec3(vW*5.,uTime*3.));float s=vn(vec3(vW*1.3+uTime*.7,uTime));a=smoothstep(1.,.7,d)*(smoothstep(.66,.8,n)*1.3+.14+.2*s)+ed(d,.96,.03)*.6;}
      else if(k==9){float r=smoothstep(.5,.0,abs(fract(ang/6.2832*12.+uTime*.12)-.5));a=smoothstep(1.,.2,d)*(.16+.3*r)+ed(d,.95,.025)+ed(d,.62,.018)*.8+ed(d,.3,.02)*.5;}
      else if(k==10){float s=sin(ang*3.+d*9.-uTime*5.);float rim=smoothstep(1.,.75,d);a=rim*(.3+.55*smoothstep(.1,.9,s))*smoothstep(.12,.5,d)+ed(d,.24,.06)*1.1;float dk=smoothstep(.95,.1,d);solid=.0;gl_FragColor=vec4(c*a*vC.a,dk*.8*vC.a);if(d>1.)discard;return;}
      else if(k==11){if(d>1.)discard;a=.05+.06*smoothstep(.4,1.,d)+ed(d,.98,.02)+.09*ht*smoothstep(.55,1.,d);}
      else if(k==12){if(d>1.)discard;float sw=mix(-vD.x,vD.x,p)*vD.y;float tr=(vD.y>0.?sw-ang:ang-sw);float o=smoothstep(0.,.1,tr)*smoothstep(1.7,.0,tr)*step(abs(ang),vD.x+.05);a=o*smoothstep(.35,.85,d)*smoothstep(1.,.93,d)*1.7*(1.-p*.5)+o*ed(d,.95,.05);}
      else if(k==13){float n=vn(vec3(vW*2.1,3.));a=smoothstep(1.,.25,d+n*.5-.15)*p;solid=1.;}
      else if(k==14){a=pow(max(0.,1.-d),2.);}
      else if(k==15){vec2 q=abs(vU);float m=max(q.x,q.y);a=.1+ed(m,.95,.035)+ed(m,.78,.02)*.6+(q.x<.36&&q.y<.5&&(q.x>.22||q.y<.07)?.7:0.)+step(vU.y*.5+.5,p)*.25;solid=.2;}
      else if(k==16){float r=uTime*.8;vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*vU;float tri=max(abs(q.x)*.866+q.y*.5,-q.y);a=ed(d,.92,.05)+ed(tri,.4,.045)+smoothstep(1.,0.,d)*.35;}
      else if(k==20){float s=sin(ang*4.-d*12.+uTime*9.);float o=smoothstep(1.,.8,d);a=o*(.35+.65*smoothstep(0.,1.,s))*smoothstep(0.,.45,d)+ed(d,.9,.08);a*=p<.15?p/.15:smoothstep(1.,.75,p);solid=.5;}
      else if(k==21){a=smoothstep(1.,.2,d)*.5;solid=1.;}
      else {vec2 q=abs(vU);a=smoothstep(.3,.2,min(q.x,q.y))*smoothstep(1.,.9,max(q.x,q.y));}
      a*=vC.a;gl_FragColor=vec4(c*a*(k==13||k==21?.3:1.),clamp(a*solid,0.,1.));}` });
  }
  add(shape: number, x: number, z: number, sx: number, sz: number, rot: number, prog: number, c: THREE.Color, alpha = 1, p1 = 0, p2 = 0, y = 0.09, hot = 1) { const i = this.n; if (i >= this.cap) return; this.n++; const d = this.rows.data, k = i * 16; d[k] = x; d[k + 1] = y + (i % 40) * 0.0006; d[k + 2] = z; d[k + 3] = rot; d[k + 4] = sx; d[k + 5] = sz; d[k + 6] = shape; d[k + 7] = prog; d[k + 8] = c.r * hot; d[k + 9] = c.g * hot; d[k + 10] = c.b * hot; d[k + 11] = alpha; d[k + 12] = p1; d[k + 13] = p2; }
}

/** Camera-facing ribbons for shots, beams and lightning, plus soft glow sprites. */
export class Strips extends Squares {
  constructor(cap = 1400) {
    super(cap, { aA: 4, aB: 4, aC: 4 }, 5, { uniforms: {}, side: THREE.DoubleSide, vertexShader: `attribute vec4 aA,aB,aC;varying vec2 vU;varying vec4 vC;varying float vG;void main(){vU=position.xy;vC=aC;vG=step(aB.w,-.5);if(vG>.5){vec4 mv=viewMatrix*vec4(aA.xyz,1.);mv.xy+=position.xy*aA.w;gl_Position=projectionMatrix*mv;return;}vec3 p=mix(aA.xyz,aB.xyz,position.y*.5+.5);vec3 d=aB.xyz-aA.xyz;vec3 s=normalize(cross(d+vec3(1e-4),cameraPosition-p));p+=s*position.x*mix(aA.w,aB.w,position.y*.5+.5);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 vU;varying vec4 vC;varying float vG;void main(){float a;float w;if(vG>.5){float d=length(vU);if(d>1.)discard;a=pow(1.-d,2.);w=pow(1.-d,7.);}else{float x=min(1.,abs(vU.x));a=pow(1.-x,1.6);w=smoothstep(.42,.0,x);float e=smoothstep(1.,.9,abs(vU.y));a*=e;w*=e;}gl_FragColor=vec4((vC.rgb*a+vec3(1.)*w*.55)*vC.a,0.);}` });
  }
  private add(x: number, y: number, z: number, a: number, x2: number, y2: number, z2: number, b: number, c: THREE.Color, alpha: number, hot: number) { const i = this.n; if (i >= this.cap) return; this.n++; const d = this.rows.data, k = i * 12; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = a; d[k + 4] = x2; d[k + 5] = y2; d[k + 6] = z2; d[k + 7] = b; d[k + 8] = c.r * hot; d[k + 9] = c.g * hot; d[k + 10] = c.b * hot; d[k + 11] = alpha; }
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, wa: number, wb: number, c: THREE.Color, alpha = 1, hot = 1.6) { this.add(ax, ay, az, wa, bx, by, bz, wb, c, alpha, hot); }
  glow(x: number, y: number, z: number, r: number, c: THREE.Color, alpha = 1, hot = 1.4) { this.add(x, y, z, r, 0, 0, 0, -1, c, alpha, hot); }
  bolt(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, c: THREE.Color, alpha: number, jag = 0.6) { const n = Math.max(2, Math.min(9, Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 1.1))); let x = ax, y = ay, z = az; for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : jag; const X = ax + (bx - ax) * t + (Math.random() - 0.5) * j * 2, Y = ay + (by - ay) * t + (Math.random() - 0.5) * j, Z = az + (bz - az) * t + (Math.random() - 0.5) * j * 2; this.line(x, y, z, X, Y, Z, w, w, c, alpha, 2); x = X; y = Y; z = Z; } }
}
