import { expect, it } from 'vitest';
import { Pace } from '../src/core/pace';

/** Runs a display at `hz` for some seconds and counts what was drawn and how much time passed in the picture. */
const run = (p: Pace, from: number, secs: number, hz: number, moving: boolean) => { let drawn = 0, passed = 0; for (let i = 1; i <= secs * hz; i++) { const dt = p.step(from + (i * 1000) / hz, moving); if (dt !== null) { drawn++; passed += dt; } } return { drawn, passed }; };

it('draws every frame while things move, and none once they stand still', () => {
  const p = new Pace(); expect(run(p, 0, 2, 60, true).drawn).toBe(120); expect(run(p, 2000, 5, 60, false).drawn).toBe(0); expect(p.still).toBe(true);
  const back = run(p, 7000, 1, 60, true); expect(back.drawn).toBe(60); expect(back.passed).toBeCloseTo(1, 1); expect(p.still).toBe(false);
});
it('draws a change to a still picture', () => {
  const p = new Pace(); run(p, 0, 1, 60, false); p.stir(1000); expect(run(p, 1000, 1, 60, false).drawn).toBeGreaterThan(0); expect(p.still).toBe(true); expect(run(p, 2000, 1, 60, false).drawn).toBe(0);
});
it('draws every other frame on displays faster than 100 a second', () => { for (const [hz, n] of [[60, 60], [100, 100], [120, 60], [144, 72]]) expect(run(new Pace(), 0, 1, hz, true).drawn).toBe(n); });
it('draws every frame a faster display offers when asked to', () => {
  const p = new Pace(); expect(run(p, 0, 1, 120, true).drawn).toBe(60); p.full = true; const { drawn, passed } = run(p, 1000, 1, 120, true); expect(drawn).toBe(120); expect(passed).toBeCloseTo(1, 1);
});
it('draws about 30 frames a second while slowed down, whatever else was asked for', () => {
  for (const hz of [60, 120]) { const p = new Pace(); p.full = p.slow = true; const { drawn, passed } = run(p, 0, 2, hz, true); expect(drawn).toBe(60); expect(passed).toBeCloseTo(2, 1); p.slow = false; expect(run(p, 2000, 1, hz, true).drawn).toBe(hz); }
});
it('draws evenly on browsers that only tell the time in whole milliseconds', () => {
  const p = new Pace(), drawn: number[] = []; for (let i = 1; i <= 240; i++) if (p.step(Math.round((i * 1000) / 120), true) !== null) drawn.push(i); expect(drawn).toEqual(Array.from({ length: 120 }, (_, i) => i * 2 + 1));
});
