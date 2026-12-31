// @vitest-environment happy-dom
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { audio } from '../src/audio/audio';
import { RNG } from '../src/core/util';
import { DEFAULTS, storeSave } from '../src/core/save';
import { PART_LIST } from '../src/data/parts';
import { STARTERS, newSave } from '../src/game/workshop';
import type { Battle } from '../src/ui/battle';
import { G, go, refresh, setSettings } from '../src/ui/state';
import { goStation } from '../src/ui/home';
import { startOnline } from '../src/ui/online';

/* Runs the whole game on a graphics card that only counts what it is told to draw. The counts are the same every time.
   Raise a limit only for something players can see. */
const random = new RNG(7); let draws = 0, triangles = 0, most = 0, due = new Map<number, FrameRequestCallback>(), asked = 0, focused = true, hidden = false, touch = false;
/** Counts a draw and its triangles. Some draws name the kind of their list before how many copies they make. */
const drawn = (kind?: unknown, a = 0, b: unknown = 0, c = 0, d = 1) => { draws++; if (kind === 'TRIANGLES') triangles += (typeof b === 'number' ? b * (c || 1) : a * d) / 3; }, nothing = () => ({});
const told = (name: string) => ({ VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', SCISSOR_BOX: [0, 0, 1, 1], VIEWPORT: [0, 0, 1, 1], ACTIVE_UNIFORMS: 0, ACTIVE_ATTRIBUTES: 0 } as Record<string, unknown>)[name] ?? 4096;
/** Answers what a drawing context is asked. Constants are their own names. */
const context = (counts: RegExp, answers: Record<string, unknown>) => new Proxy(answers, { get: (o, k: string) => (o[k] ??= /^[A-Z]/.test(k) ? k : counts.test(k) ? drawn : nothing) });
/** How many bytes each thing on the graphics card takes, one entry for every part of it. */
const held = new Map<unknown, Map<string, number>>(), bound: Record<string, unknown> = {}, bind = (kind: string, thing: unknown) => { bound[kind] = thing; }, drop = (thing: unknown) => { held.delete(thing); };
const BYTES: Record<string, number> = { R8: 1, RG8: 2, RGBA: 4, RGBA8: 4, SRGB8_ALPHA8: 4, R11F_G11F_B10F: 4, RGBA16F: 8, RGBA32F: 16, DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4 };
const keep = (kind: string, part: string, format: string, texels: number) => { const thing = bound[kind]; if (!thing) return; if (!held.has(thing)) held.set(thing, new Map()); held.get(thing)!.set(part, texels * (BYTES[format] ?? Infinity)); };
const texture = (target: string) => target.replace(/_POSITIVE_X\d$/, '');
const store = {
  bindTexture: bind, bindRenderbuffer: bind, bindBuffer: bind, deleteTexture: drop, deleteRenderbuffer: drop, deleteBuffer: drop,
  bufferData: (kind: string, data: ArrayBufferView | number) => { held.set(bound[kind], new Map([['', typeof data === 'number' ? data : data.byteLength]])); },
  renderbufferStorage: (kind: string, format: string, w: number, h: number) => keep(kind, '', format, w * h), renderbufferStorageMultisample: (kind: string, n: number, format: string, w: number, h: number) => keep(kind, '', format, n * w * h),
  texImage2D: (target: string, level: number, format: string, w: number, h: number) => keep(texture(target), target + level, format, w * h), texStorage2D: (target: string, levels: number, format: string, w: number, h: number) => keep(texture(target), '', format, w * h * (levels > 1 ? 4 / 3 : 1)), texStorage3D: (target: string, _: number, format: string, w: number, h: number, d: number) => keep(target, '', format, w * h * d),
};
const megabytes = () => [...held.values()].reduce((sum, parts) => sum + [...parts.values()].reduce((a, b) => a + b, 0), 0) / 2 ** 20;
const card = context(/^draw(Arrays|Elements)/, { ...store, getInternalformatParameter: () => [4], getParameter: told, getProgramParameter: (_: unknown, name: string) => told(name), getShaderPrecisionFormat: () => ({ precision: 23 }), getExtension: () => null, getSupportedExtensions: () => [], isContextLost: () => false, getProgramInfoLog: () => '', getShaderInfoLog: () => '' });
const flat = (canvas: unknown) => context(/^(fill|stroke|fillRect|drawImage|fillText|strokeText)$/, { canvas, createRadialGradient: () => ({ addColorStop: nothing }), createLinearGradient: () => ({ addColorStop: nothing }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) });

/** Lets some seconds go by and tells how much was drawn in each of the screen's frames. `most` is the most triangles in one of them. */
async function pass(secs: number, hz = 62.5) {
  const counts: number[] = []; most = 0; for (let i = 0; i < secs * hz; i++) { draws = triangles = 0; await vi.advanceTimersByTimeAsync(1000 / hz); const all = hidden ? [] : due; if (!hidden) due = new Map(); for (const f of all.values()) f(performance.now()); counts.push(draws); most = Math.max(most, triangles); } return counts;
}
const pictures = async (hz: number) => (await pass(1, hz)).filter(Boolean).length;
/** Goes to another window, which may cover this one, or comes back. */
const leave = (covered: boolean) => { focused = false; dispatchEvent(new Event('blur')); if (covered) { hidden = true; document.dispatchEvent(new Event('visibilitychange')); } };
const comeBack = () => { focused = true; if (hidden) { hidden = false; document.dispatchEvent(new Event('visibilitychange')); } dispatchEvent(new Event('focus')); };
const battle = () => (window as unknown as { game: { battle: Battle } }).game.battle;
/** Five minutes into the same fight every time. The mech walks in circles, takes the first upgrade offered and can't be destroyed. */
async function fight() {
  random.s = 7; G.startBattle('farm', 1); const { w } = battle(), step = w.step.bind(w);
  w.step = (i) => { w.me.hp = w.me.max; i.mx = Math.sin(w.t * 0.5) * 0.8; i.mz = Math.cos(w.t * 0.5) * 0.8; i.pick = w.draft.offer && w.t - w.draft.shown > 0.5 ? 0 : -1; step(i); };
  while (w.t < 300) { w.step({ mx: 0, mz: 0, ab: [false, false, false, false], pick: -1, reroll: false }); w.fx.length = 0; } await pass(0.1);
}

beforeAll(async () => {
  document.body.innerHTML = '<canvas id="view"></canvas><canvas id="over"></canvas><div id="ui"></div>';
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] }); vi.spyOn(Math, 'random').mockImplementation(() => random.next());
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { due.set(++asked, f); return asked; }); vi.stubGlobal('cancelAnimationFrame', (id: number) => due.delete(id)); vi.stubGlobal('Path2D', class { });
  Object.defineProperty(document, 'fonts', { value: { load: async () => [] } }); vi.spyOn(document, 'hasFocus').mockImplementation(() => focused); vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden); vi.stubGlobal('matchMedia', (query: string) => ({ matches: touch && query.includes('coarse') }));
  vi.stubGlobal('Worker', class { onmessage = nothing; private timer = setInterval(() => this.onmessage(), 50); terminate() { clearInterval(this.timer); } });
  const made = new WeakMap<object, unknown>(); HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) { if (!made.has(this)) made.set(this, kind === '2d' ? flat(this) : card); return made.get(this); } as never; HTMLCanvasElement.prototype.toBlob = (done) => done(new Blob(['picture']));
  vi.spyOn(audio, 'unlock').mockImplementation(nothing); await import('../src/main'); await pass(0.5);
});
beforeEach(() => { touch = false; comeBack(); setSettings({ ...DEFAULTS }); G.save = newSave(1, STARTERS[0], 'Test'); });

it('draws no more than it needs to in the menus', async () => {
  go('title'); expect(Math.max(...await pass(1))).toBeLessThan(55); expect(most).toBeLessThan(60_000);
  go('home'); goStation('bay'); await pass(0.5); expect(Math.max(...await pass(1))).toBeLessThan(65); expect(most).toBeLessThan(55_000);
});
it('draws no more than it needs to in a fight, and nothing while it is paused', async () => {
  await fight(); const counts = await pass(1); expect(Math.min(...counts)).toBeGreaterThan(50); expect(Math.max(...counts)).toBeLessThan(165); expect(most).toBeGreaterThan(200_000); expect(most).toBeLessThan(560_000);
  battle().pause(); await pass(0.5); expect(await pictures(62.5)).toBe(0);
  refresh(); expect(await pictures(62.5)).toBeGreaterThan(0); expect(await pictures(62.5)).toBe(0);
  battle().resume(); expect(await pictures(62.5)).toBeGreaterThan(60); battle().abandon();
}, 60_000);
it('holds no more on the graphics card than it needs to', async () => {
  const bay = async (quality: 'high' | 'low', most: number) => { setSettings({ quality }); await pass(1); expect(megabytes()).toBeLessThan(most); };
  go('home'); goStation('bay'); await bay('high', 47); await fight(); expect(megabytes()).toBeLessThan(65); battle().abandon(); await bay('high', 47); await bay('low', 16); await bay('high', 47);
}, 60_000);
it('draws about 60 pictures a second, or as many as the settings say', async () => {
  go('title'); expect(await pictures(125)).toBeCloseTo(62, -1); focused = false; expect(await pictures(125)).toBeCloseTo(62, -1);
  setSettings({ backgroundLimit: true }); await pass(0.1); expect(await pictures(125)).toBeCloseTo(30, -1); focused = true; expect(await pictures(125)).toBeCloseTo(62, -1);
  setSettings({ full: true }); await pass(0.1); expect(await pictures(125)).toBe(125);
});
it('sends the workshop to the account as soon as a run is over', async () => {
  const sent: (number | undefined)[] = [], runs = () => JSON.parse(localStorage.getItem('riftwright:slot1')!).count.runs; let tell = (_: { signedIn: boolean; status: null }) => { };
  await startOnline(async () => ({ available: true, ACCOUNT_PAGE: '', openAccount: (_, f) => { tell = f; return { usedBefore: () => true, signIn: async () => { }, check: async () => { sent.push(runs()); } }; } })); tell({ signedIn: true, status: null });
  G.startBattle('farm', 1); await pass(0.1); expect(sent).toEqual([]); battle().abandon(); expect(sent).toEqual([1]); tell({ signedIn: false, status: null });
}, 60_000);
it('ends a battle when another tab has changed its workshop', async () => {
  storeSave(G.save!); G.startBattle('farm', 1); await pass(0.5); const newer = JSON.stringify({ ...G.save, run: undefined, valor: 500 }); localStorage.setItem('riftwright:slot1', newer); dispatchEvent(new Event('pagehide')); await pass(0.1);
  expect([battle(), G.screen, G.save]).toEqual([null, 'title', null]); expect(localStorage.getItem('riftwright:slot1')).toBe(newer); expect(document.body.textContent).toContain('The run in this tab has ended');
}, 60_000);
it('makes the pictures of parts as fast on a fast screen as the screen is', async () => {
  go('title'); const keys = PART_LIST.filter((p) => p.slot === 'arm').slice(0, 20).map((p) => `arm:${p.id}`); for (const k of keys) G.thumbs.get(k);
  await pass(0.2, 125); expect(keys.filter((k) => !G.thumbs.get(k))).toEqual([]);
});

it('keeps a battle at full speed while the player is away, and draws it only where it can be seen', async () => {
  await fight(); const { w } = battle(); let from = w.t;
  leave(false); expect(await pictures(62.5)).toBeGreaterThan(60); expect(w.t - from).toBeCloseTo(1, 1); from = w.t;
  leave(true); expect(Math.max(...await pass(20))).toBe(0); expect(w.t - from).toBeCloseTo(20, 0); expect(w.t - G.save!.run!.time).toBeLessThan(11); from = w.t;
  comeBack(); expect(await pictures(62.5)).toBeGreaterThan(60); expect(w.t - from).toBeCloseTo(1, 1);
  battle().pause(); from = w.t; leave(true); await pass(5); comeBack(); await pass(1); expect(w.t).toBe(from); battle().abandon();
}, 60_000);
it('pauses a battle when the player leaves it on a phone', async () => {
  touch = true; G.startBattle('farm', 1); await pass(0.1); expect(battle().paused).toBe(false); leave(true); expect(battle().paused).toBe(true); battle().abandon();
});
it('stops walking when the player leaves with a key or the mouse held', async () => {
  const hold = { key: () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })), mouse: () => document.getElementById('view')!.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })) };
  for (const start of Object.values(hold)) {
    comeBack(); G.startBattle('farm', 1); const { me } = battle().w; await pass(0.5); start(); await pass(0.3); expect(Math.hypot(me.vx, me.vz)).toBeGreaterThan(1);
    leave(false); await pass(1); expect(Math.hypot(me.vx, me.vz)).toBeLessThan(0.1); battle().abandon();
  }
});
