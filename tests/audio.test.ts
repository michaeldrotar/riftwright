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

let hidden = false, focused = true;
/** Leaves or comes back, and tells whether the engine runs a moment later. */
const go = (h: boolean, f: boolean) => { if (f !== focused) { focused = f; dispatchEvent(new Event(f ? 'focus' : 'blur')); } if (h !== hidden) { hidden = h; document.dispatchEvent(new Event('visibilitychange')); } vi.advanceTimersByTime(200); return state; };
const change = (o: Partial<Pick<typeof audio, 'muted' | 'vol'>>) => { Object.assign(audio, o); audio.apply(); vi.advanceTimersByTime(5000); return state; };

it('plays only while the game is the focused window and tab', () => {
  vi.useFakeTimers(); vi.stubGlobal('AudioContext', FakeContext); vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden); vi.spyOn(document, 'hasFocus').mockImplementation(() => focused);
  dispatchEvent(new Event('focus')); expect(state).toBe('none');
  audio.unlock(); expect(state).toBe('running');
  expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running');
  expect(go(true, true)).toBe('suspended'); expect(go(false, true)).toBe('running');
  expect(go(true, false)).toBe('suspended'); expect(go(false, false)).toBe('suspended'); expect(go(false, true)).toBe('running');
});
it('plays on in the background when asked to, unless nothing would be heard', () => {
  audio.background = true; expect(go(false, false)).toBe('running'); expect(go(true, false)).toBe('running');
  const vol = audio.vol; expect(change({ muted: true })).toBe('suspended'); expect(change({ muted: false })).toBe('running');
  expect(change({ vol: { master: 0, sfx: 1, music: 1 } })).toBe('suspended'); expect(change({ vol })).toBe('running');
});
it('rests while muted', () => { go(false, true); expect(change({ muted: true })).toBe('suspended'); expect(change({ muted: false })).toBe('running'); });
