// @vitest-environment happy-dom
import { h, render } from 'preact';
import { beforeEach, expect, it, vi } from 'vitest';
import { input, type Action } from '../src/core/input';
import { DEFAULTS } from '../src/core/save';
import { App } from '../src/ui/app';
import { menuAction } from '../src/ui/nav';
import { G, go, modal, refresh, setSettings } from '../src/ui/state';
import { SettingsBox } from '../src/ui/title';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));

let muted = 0, did: Action[] = []; input.start(); input.onMute = () => { muted++; }; input.onAction = (a) => { did.push(a); };
beforeEach(() => { muted = 0; did = []; document.body.innerHTML = '<input id="name"><input id="volume" type="range">'; });
const pad = { connected: true, id: 'pad', axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; let now = 0, pads = [pad];
Object.defineProperty(navigator, 'getGamepads', { value: () => pads }); dispatchEvent(new Event('gamepadconnected')); const wait = (ms: number) => { for (const end = now + ms; now < end;) input.poll(now += 16); };
const press = (code: string, o: KeyboardEventInit = {}, on: EventTarget = document.body) => on.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, ...o }));

it('mutes with M in menus and in battle, where Tab opens the map', () => {
  input.setLayer('menu'); press('KeyM'); press('KeyM', {}, document.getElementById('volume')!); expect(muted).toBe(2);
  input.setLayer('battle'); press('KeyM'); expect(muted).toBe(3); expect(did).toEqual([]); press('Tab'); expect(did).toEqual(['map']);
});
it('leaves M alone while typing, with a modifier key and when it repeats', () => {
  press('KeyM', {}, document.getElementById('name')!); for (const o of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }]) press('KeyM', o); expect(muted).toBe(0);
});
it('keeps the volumes while muted', () => {
  setSettings({ master: 0.6, sfx: 0.3, music: 0.2 }); setSettings({ muted: true }); setSettings({ muted: false });
  expect(G.settings).toEqual({ ...DEFAULTS, master: 0.6, sfx: 0.3, music: 0.2 });
});
it('pauses with Esc alone', () => { input.setLayer('battle'); press('KeyP'); expect(did).toEqual([]); press('Escape'); expect(did).toEqual(['pause']); });

/** What the browser calls each kind of controller, what is on its bottom, right, left and top button, and which of them confirms. */
const KINDS = {
  Xbox: ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'A', 'B', 'X', 'Y', 0],
  PlayStation: ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'Cross', 'Circle', 'Square', 'Triangle', 0],
  Nintendo: ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'B', 'A', 'Y', 'X', 1],
  unknown: ['Some Gamepad', 'Bottom', 'Right', 'Left', 'Top', 0],
} as const;
it.each(Object.entries(KINDS))('follows the names and the convention of the %s controller', (_, [id, bottom, right, left, top, confirm]) => {
  const tap = (i: number) => { did = []; pad.buttons[i].pressed = true; wait(50); pad.buttons[i].pressed = false; wait(50); return did; }; pad.id = id; wait(50); input.onAction = (a) => { did.push(a); };
  input.setLayer('menu'); expect(tap(confirm)).toEqual(['ok']); expect(tap(1 - confirm)).toEqual(['back']); expect([input.glyph('ok'), input.glyph('back')]).toEqual(confirm ? [right, bottom] : [bottom, right]);
  input.setLayer('battle'); expect([2, 0, 1, 3].flatMap(tap)).toEqual(['ab0', 'ab1', 'ab2', 'ab3']); expect((['ab0', 'ab1', 'ab2', 'ab3'] as const).map((a) => input.glyph(a))).toEqual([left, bottom, right, top]);
});
it('shows the names of another controller as soon as it is used', async () => {
  const other = { ...pad, id: KINDS.Nintendo[0], buttons: pad.buttons.map((b) => ({ ...b })) }, shown = () => new Promise((r) => setTimeout(r, 60)), names = () => [...document.querySelectorAll('.controls tr:nth-child(2) td:nth-child(2) kbd, .btn kbd')].map((k) => k.textContent);
  pad.id = KINDS.PlayStation[0]; pads = [pad, other]; input.setLayer('menu'); input.onAction = () => { }; input.onDevice = refresh; pad.buttons[3].pressed = true; wait(50); pad.buttons[3].pressed = false; document.body.innerHTML = ''; go('title'); modal(() => h(SettingsBox, { quit: false })); render(h(App, {}), document.body); await shown();
  expect(names()).toEqual(['Square', 'Cross', 'Circle', 'Triangle', 'Circle']); other.buttons[3].pressed = true; wait(50); await shown(); expect(names()).toEqual(['Y', 'B', 'A', 'X', 'B']);
  modal(null); render(null, document.body); pads = [pad];
});
it('moves the menu with a controller, but not in the direction held while pausing', () => {
  const { buttons } = pad;
  input.setLayer('battle'); input.onAction = (a) => { did.push(a); if (a === 'pause') input.setLayer('menu'); };
  pad.axes[1] = 1; wait(1000); expect(did).toEqual([]); buttons[9].pressed = true; wait(1000); expect(did).toEqual(['pause']);
  pad.axes[1] = 0; wait(50); pad.axes[1] = 1; wait(50); expect(did).toEqual(['pause', 'down']); wait(1000); expect(did.length).toBeGreaterThan(5);
  pad.axes[1] = 0; wait(50); did = []; buttons[15].pressed = buttons[0].pressed = true; wait(50); expect(did).toEqual(['ok', 'right']);
});
it('leaves a controller alone while it is used in another window', () => {
  const at = { x: 0, z: 0 }, focus = vi.spyOn(document, 'hasFocus'); input.setLayer('battle'); for (const b of pad.buttons) b.pressed = false; pad.axes[1] = 1; focus.mockReturnValue(true); wait(50); input.move(at); expect(at.z).toBe(1);
  focus.mockReturnValue(false); did = []; pad.buttons[9].pressed = true; wait(50); input.move(at); expect(at.z).toBe(0); expect(did).toEqual([]);
  focus.mockRestore(); pad.axes[1] = 0; pad.buttons[9].pressed = false; wait(50);
});
it('opens and closes the settings on the title screen with Start and Esc, but not with B', async () => {
  const hold = async (i: number) => { pad.buttons[i].pressed = true; wait(50); pad.buttons[i].pressed = false; wait(50); await shown(); }, shown = () => new Promise((r) => setTimeout(r, 60)), open = () => !!document.querySelector('.settings');
  input.setLayer('menu'); input.onAction = menuAction; for (const b of pad.buttons) b.pressed = false; pad.axes[1] = 0; wait(50); document.body.innerHTML = ''; go('title'); render(h(App, {}), document.body); await shown();
  await hold(1); expect(open()).toBe(false); await hold(9); expect(open()).toBe(true); await hold(9); expect(open()).toBe(false);
  press('Escape'); await shown(); expect(open()).toBe(true); press('Escape'); await shown(); expect(open()).toBe(false); render(null, document.body);
});
