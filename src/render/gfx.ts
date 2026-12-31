import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { skyEnv } from './env';

export type Quality = 'low' | 'medium' | 'high';
/** The last step, all in one go because every full-size pass costs as much as the picture itself: adds the bloom, maps the light to what a screen can show, and grades it. */
const finish = (bloom: boolean) => new THREE.RawShaderMaterial({
  depthTest: false, depthWrite: false, defines: bloom ? { BLOOM: '' } : {},
  uniforms: { tScene: { value: null }, tBloom: { value: null }, toneMappingExposure: { value: 1 }, uVig: { value: 0.42 }, uHurt: { value: 0 }, uSat: { value: 1.06 } },
  vertexShader: 'precision highp float;attribute vec3 position;attribute vec2 uv;varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp float;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    uniform sampler2D tScene,tBloom;uniform float uVig,uHurt,uSat;varying vec2 vUv;
    void main(){vec4 c=texture2D(tScene,vUv);
    #ifdef BLOOM
    c+=texture2D(tBloom,vUv);
    #endif
    c.rgb=ACESFilmicToneMapping(c.rgb);c=sRGBTransferOETF(c);
    vec2 q=vUv-.5;float d=dot(q,q);float l=dot(c.rgb,vec3(.3,.59,.11));c.rgb=mix(vec3(l),c.rgb,uSat*(1.-uHurt*.35));
    c.rgb=(c.rgb-.5)*1.05+.5;c.rgb*=1.-smoothstep(.1,.62,d)*uVig;c.rgb=mix(c.rgb,vec3(.75,.1,.05),smoothstep(.12,.5,d)*uHurt*.55);
    float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);c.rgb+=(n-.5)/200.;gl_FragColor=vec4(c.rgb,1.);}`,
});
const ACROSS = new THREE.Vector2(1, 0), DOWN = new THREE.Vector2(0, 1);
/** How the light in a picture is stored. */
type Light = Required<Pick<THREE.RenderTargetOptions, 'format' | 'type'>>;
const FULL: Light = { format: THREE.RGBAFormat, type: THREE.HalfFloatType }, SMALL: Light = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };
/** The bloom of a picture as a texture of its own, instead of added to the picture. */
class Bloom extends UnrealBloomPass {
  private quad = new FullScreenQuad();
  constructor(light: Light, threshold: number) { super(new THREE.Vector2(256, 256), 0.3, 0.5, threshold); for (const t of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) Object.assign(t.texture, light); }
  of(r: THREE.WebGLRenderer, scene: THREE.Texture) {
    // The first blur ends where it began, because nothing needs the bright parts any more.
    const H = this.renderTargetsHorizontal, V = [this.renderTargetBright, ...this.renderTargetsVertical.slice(1)], draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r); return to; };
    this.materialHighPassFilter.uniforms.tDiffuse.value = scene; let from = draw(this.materialHighPassFilter, this.renderTargetBright);
    this.separableBlurMaterials.forEach((m, i) => { m.uniforms.colorTexture.value = from.texture; m.uniforms.direction.value = ACROSS; draw(m, H[i]); m.uniforms.colorTexture.value = H[i].texture; m.uniforms.direction.value = DOWN; from = draw(m, V[i]); });
    const u = this.compositeMaterial.uniforms; u.blurTexture1.value = V[0].texture; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; return draw(this.compositeMaterial, H[0]).texture;
  }
  dispose() { this.quad.dispose(); super.dispose(); }
}
/** One renderer for the whole game; views hand it a scene and a camera. */
export class Gfx {
  r: THREE.WebGLRenderer; quality: Quality = 'high'; private target!: THREE.WebGLRenderTarget; private bloom: Bloom | null = null; grade!: THREE.RawShaderMaterial; private quad = new FullScreenQuad(); w = 1; h = 1; pm: THREE.PMREMGenerator; private slow = 0; scale = 1; auto = true; private busy = false; private stale = false; private cast: THREE.LightShadow | null = null; private light = FULL; /** How bright something has to be to glow. */ private glows = 1.05;
  /** Only drawing straight to the canvas, past `render`, needs `depth` there. */
  constructor(public canvas: HTMLCanvasElement, depth = false) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, depth, powerPreference: 'high-performance', stencil: false }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05; this.r.info.autoReset = false; this.pm = new THREE.PMREMGenerator(this.r);
    this.shrink(); this.make(); this.resize();
    addEventListener('resize', () => this.resize());
  }
  /** Stores light in four bytes a pixel instead of eight, which looks the same, if the graphics card can smooth edges in it. */
  private shrink() {
    const r = this.r, gl = r.getContext() as WebGL2RenderingContext; if (!(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)?.[0] >= 4)) return; this.light = SMALL;
    // Many cards round it down, by up to 1/64. Without a lower limit, what only just glows would stop.
    const test = new THREE.WebGLRenderTarget(1, 1, { ...SMALL, depthBuffer: false }), got = new Float32Array(4); r.setRenderTarget(test); gl.clearBufferfv(gl.COLOR, 0, [1.015, 1.015, 1.015, 1]); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, got); r.setRenderTarget(null); test.dispose(); if (got[0] < 1.01) this.glows -= 0.008;
  }
  private make() {
    this.target?.dispose(); this.bloom?.dispose(); this.grade?.dispose(); const low = this.quality === 'low';
    this.target = new THREE.WebGLRenderTarget(4, 4, { ...this.light, resolveDepthBuffer: false }); this.bloom = low ? null : new Bloom(this.light, this.glows); this.grade = this.quad.material = finish(!low);
  }
  setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; this.r.shadowMap.enabled = q !== 'low'; this.make(); this.shade(); this.resize(); }
  resize() { this.w = innerWidth; this.h = innerHeight; this.stale = true; }
  /** Sizing the canvas clears it, so it waits for the picture that fills it again. */
  private fit() { this.stale = false; const full = Math.min(devicePixelRatio || 1, this.quality === 'high' ? 2 : this.quality === 'medium' || !this.busy ? 1.5 : 1.25), pr = full * (this.busy ? this.scale : 1); this.smooth(this.quality === 'low' ? 0 : this.busy && full >= 2 ? 2 : 4); this.r.setPixelRatio(pr); this.r.setSize(this.w, this.h, false); this.target.setSize(this.w * pr, this.h * pr); this.bloom?.setSize(this.w * pr, this.h * pr); this.trim(); }
  /** How many spots of each pixel to check for edges. Battles on a sharp screen get by with two; a mech up close in the workshop gets four. */
  private smooth(samples: number) { if (this.target.samples === samples) return; this.target.dispose(); this.target.samples = samples; }
  /** Beside the depth of the smoothed picture, three keeps one for the finished picture that nothing uses. */
  private trim() {
    if (!this.target.samples) return; const r = this.r, gl = r.getContext(); r.initRenderTarget(this.target); const { __webglFramebuffer: frame, __webglMultisampledFramebuffer: smoothed, __webglDepthbuffer: spare } = r.properties.get(this.target) as Record<string, WebGLFramebuffer | undefined>; if (!frame || !smoothed || !spare) return;
    r.state.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(spare); r.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Sets the light that casts the shadows on screen, and how sharp they are. */
  shadow(cast: THREE.LightShadow, size: number) { cast.mapSize.set(size, size); cast.map = null; this.cast = cast; this.shade(); }
  /** Gives that light a shadow map at half of three's usual depth, without the picture three draws beside it that nothing looks at. Low quality has no shadows. */
  private shade() {
    const shadow = this.cast; if (!shadow) return; if (this.quality === 'low') { shadow.map?.dispose(); shadow.map = null; return; } if (shadow.map) return; const size = shadow.mapSize.x, depth = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const map = (shadow.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthTexture: depth })), r = this.r, gl = r.getContext(); r.initRenderTarget(map);
    r.state.bindFramebuffer(gl.FRAMEBUFFER, (r.properties.get(map) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.deleteTexture((r.properties.get(map.texture) as { __webglTexture: WebGLTexture }).__webglTexture); r.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Menus draw one mech, so even low quality can afford a sharp picture there. */
  work(busy: boolean) { if (busy !== this.busy) { this.busy = busy; this.resize(); } }
  /** Lowers internal resolution when frames run long, so combat stays responsive. */
  pace(ms: number) { if (!this.auto || document.hidden) return; this.slow = this.slow * 0.97 + (ms > 21 ? 1 : 0) * 0.03; if (this.slow > 0.6 && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.15); this.slow = 0; this.resize(); } }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    if (this.stale) this.fit(); const a = this.w / this.h; if (Math.abs(cam.aspect - a) > 1e-3) { cam.aspect = a; cam.updateProjectionMatrix(); } const r = this.r, u = this.grade.uniforms; r.info.reset();
    r.setRenderTarget(this.target); r.render(scene, cam); u.tScene.value = this.target.texture; if (this.bloom) u.tBloom.value = this.bloom.of(r, this.target.texture); u.toneMappingExposure.value = r.toneMappingExposure; r.setRenderTarget(null); this.quad.render(r);
  }
  env(sky: string, ground: string, sun: string) { return skyEnv(this.pm, sky, ground, sun); }
}
