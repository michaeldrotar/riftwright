// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { audio } from '../src/audio/audio';

/** Stands in for any audio node or parameter: every property is another one, every call returns one. */
const node = (): any => new Proxy(() => { }, { get: () => node(), set: () => true, apply: () => node() });
let state = 'none';
class FakeContext {
  sampleRate = 8; currentTime = 0; destination = node(); createBuffer = () => ({ getChannelData: () => [] });
  createGain = node; createDynamicsCompressor = node; createDelay = node; createBiquadFilter = node;
  constructor() { state = 'running'; }
  get state() { return state; }
  async suspend() { state = 'suspended'; }
  async resume() { state = 'running'; }
}

const go = (h: boolean, f: boolean) => { if (f !== focused) { focused = f; dispatchEvent(new Event(f ? 'focus' : 'blur')); } if (h !== hidden) { hidden = h; document.dispatchEvent(new Event('visibilitychange')); } return state; };
let hidden = false, focused = true;

it('plays only while the game is the focused window and tab', () => {
  vi.stubGlobal('AudioContext', FakeContext); vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden); vi.spyOn(document, 'hasFocus').mockImplementation(() => focused);
  dispatchEvent(new Event('focus')); expect(state).toBe('none');
  audio.unlock(); expect(state).toBe('running');
  expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running');
  expect(go(true, true)).toBe('suspended'); expect(go(false, true)).toBe('running');
  expect(go(true, false)).toBe('suspended'); expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running');
});
it('plays on in the background when asked to, unless nothing would be heard', () => {
  audio.background = true; expect(go(false, false)).toBe('running'); expect(go(true, false)).toBe('running'); expect(go(false, true)).toBe('running');
  audio.muted = true; expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running'); audio.muted = false;
  audio.vol = { master: 0, sfx: 1, music: 1 }; expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running');
});
