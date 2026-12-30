// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { input, type Action } from '../src/core/input';
import { DEFAULTS } from '../src/core/save';
import { G, setSettings } from '../src/ui/state';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));

let muted = 0, did: Action[] = []; input.start(); input.onMute = () => { muted++; }; input.onAction = (a) => { did.push(a); };
beforeEach(() => { muted = 0; did = []; document.body.innerHTML = '<input id="name"><input id="volume" type="range">'; });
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
