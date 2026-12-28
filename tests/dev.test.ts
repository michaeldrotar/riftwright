import { expect, it } from 'vitest';
import { CHASSIS, CHASSIS_LIST, PARTS, PART_LIST } from '../src/data/parts';
import { SAMPLES } from '../src/dev/builds';
import { buildOf } from '../src/dev/links';

it.each(SAMPLES.map((s) => [s.name, s] as const))('%s fits its frame and works', (_, s) => {
  for (const m of CHASSIS[s.chassis].slots) expect(PARTS[s.parts[m.key]]?.slot, m.label).toBe(m.type);
  expect(buildOf(s).issues).toEqual([]);
  const offered = Object.values(s.parts).flatMap((d) => PARTS[d].specials ?? []).map((x) => x.name); expect(offered).toEqual(expect.arrayContaining(s.chase));
});
it('shows every part and frame in at least one build', () => {
  const used = new Set(SAMPLES.flatMap((s) => [...Object.values(s.parts), 'c:' + s.chassis])); expect([...PART_LIST.map((p) => p.id), ...CHASSIS_LIST.map((c) => 'c:' + c.id)].filter((id) => !used.has(id))).toEqual([]);
});
it('has every ability wired to a button in at least one build', () => {
  const wired = new Set(SAMPLES.flatMap((s) => CHASSIS[s.chassis].live.map((k) => s.parts[k]))); expect(PART_LIST.filter((p) => p.ability && !wired.has(p.id)).map((p) => p.id)).toEqual([]);
});
