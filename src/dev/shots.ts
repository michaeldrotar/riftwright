import * as THREE from 'three';
import { newSave, STARTERS } from '../game/workshop';
import { BattleView } from '../render/battle';
import { Gfx } from '../render/gfx';
import { lookOf, type MechLook } from '../render/mech';
import { Sight } from '../render/sight';
import { Thumbs } from '../render/thumbs';
import { Bot } from '../sim/bot';
import type { Spot } from '../sim/map';
import { World } from '../sim/world';
import { SAMPLES, type Sample } from './builds';
import { sampleMech } from './mechs';

/** Paints everything the page shows with the game's own renderer, one picture at a time and only when asked. */
const gfx = new Gfx(document.createElement('canvas'), true), thumbs = new Thumbs(gfx);
const queue: (() => Promise<void>)[] = []; let busy = false; const pause = () => new Promise((ok) => setTimeout(ok, 4));
const drain = async () => { for (let j = queue.shift(); j; j = queue.shift()) { await j(); await pause(); } };
const work = async () => { busy = true; await drain(); busy = false; };
const made = new Map<string, Promise<unknown>>();
const once = <T>(key: string, make: () => T | Promise<T>): Promise<T> => { let p = made.get(key) as Promise<T> | undefined; if (!p) { p = new Promise((ok, no) => queue.push(async () => { try { ok(await make()); } catch (e) { no(e); } })); made.set(key, p); if (!busy) work(); } return p; };

/** "arm:rivetgun", "chassis:rivet", "alien:skitter". Modules have no model. */
export const portrait = (key: string) => once(key, () => { thumbs.get(key); thumbs.tick(1); return thumbs.get(key); });
export const mechPhoto = (look: MechLook) => once(JSON.stringify(look), () => thumbs.mech(look));
export const photo = (s: Sample) => mechPhoto(lookOf(sampleMech(s)));

export interface Survey { plan: string; wide: string; half: number; base: Spot; portals: Spot[]; sites: Spot[] }
/** Who is out there in the picture of each front. */
const PILOT: Record<string, string> = { farm: 'nail-house', mesa: 'pit-fighter', jungle: 'grave-shift', tundra: 'cold-snap', foundry: 'many-moods', station: 'night-shift', glass: 'weather-system', hollow: 'half-there' };
const MINUTES = 2.6, W = 960, H = 540;
const start = (map: string, seed: number) => new World(sampleMech(SAMPLES.find((s) => s.id === PILOT[map])!), newSave(0, STARTERS[0], ''), { map, threat: 1, seed });
const view = (w: World) => { gfx.w = W; gfx.h = H; const v = new BattleView(w, gfx); v.intro = 0; return v; };
/** Sees everything, for a picture from somewhere the player never looks from. */
const ALL = Object.assign(new Sight(), { sees: () => true });
/** A front as dealt from one seed: from above and from the south. */
export const survey = (id: string, seed: number) => once(`map:${id}:${seed}`, (): Survey => {
  const w = start(id, seed), { half } = w.map, v = view(w), s = v.scene; for (const o of s.children) o.visible = o === v.scenery.group || o instanceof THREE.Light;
  v.scenery.show(ALL); s.fog = null; const { sun } = v, R = half + 14; sun.target.position.set(0, 0, 0); sun.position.set(40, 90, 28); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.12;
  const top = new THREE.OrthographicCamera(-half, half, half, -half, 1, 300); top.up.set(0, 0, -1); top.position.set(0, 150, 0); top.lookAt(0, 0, 0); const plan = snap(s, top, 900, 900);
  const far = new THREE.PerspectiveCamera(30, W / H, 1, 900), d = half * 3.1; far.position.set(0, Math.sin(0.72) * d, Math.cos(0.72) * d); far.lookAt(0, 0, half * 0.12); s.fog = new THREE.Fog(s.background as THREE.Color, d + half * 0.6, d + half * 2.4); const wide = snap(s, far, W, H);
  v.dispose(); return { plan, wide, half, base: w.map.base, portals: w.map.portals, sites: w.map.sites };
});
/** The same front a few minutes into a fight, seen the way the player sees it. The fight is played in short turns, with other pictures in between, so the page keeps scrolling. */
export const scene = (id: string, seed: number) => once(`fight:${id}:${seed}`, async () => {
  const w = start(id, seed), bot = new Bot(w), end = MINUTES * 60; while (w.t < end) { const t = performance.now(); while (w.t < end && performance.now() - t < 10) { w.me.hp = w.me.max; w.step(bot.think()); if (w.t < end - 0.4) w.fx.length = 0; } await pause(); await drain(); }
  const v = view(w); for (let i = 0; i < 20; i++) v.update(1 / 60, 1); const url = snap(v.scene, v.cam, W, H); v.dispose(); return url;
});
/** Drawn at twice the size and shrunk, which smooths the edges. */
function snap(s: THREE.Scene, cam: THREE.Camera, w: number, h: number) { const r = gfx.r; r.setRenderTarget(null); r.setPixelRatio(1); r.setSize(w * 2, h * 2, false); r.render(s, cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(gfx.canvas, 0, 0, w, h); return c.toDataURL('image/webp', 0.86); }
