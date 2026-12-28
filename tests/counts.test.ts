// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import type { RunResult } from '../src/game/model';
import { STARTERS, newSave } from '../src/game/workshop';
import { runStarted } from '../src/ui/counts';
import { enter } from '../src/ui/title';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));

const page = globalThis as { counts?: [string, Record<string, unknown>][] };
const events = (name: string) => page.counts!.filter(([event]) => event === name).map(([, facts]) => facts);
const workshop = () => { const s = newSave(1, STARTERS[0], 'Private callsign'); s.mechs[0].name = 'Private mech'; return s; };
beforeEach(() => { page.counts = []; });

it('says what goes out, and no name anybody chose', () => {
  runStarted(workshop(), 'farm', 1);
  const [run] = events('run_started');
  expect(run).toMatchObject({ front: 'The Home Farm', threat: 1, run: 1, fronts_won: 0 });
  expect(run.parts).toHaveLength(Object.keys(STARTERS[0].parts).length);
  expect(JSON.stringify(page.counts)).not.toMatch(/Private/);
});

it('counts a run that ended with the page when the workshop opens again', () => {
  const s = workshop(), run: RunResult = { map: 'farm', threat: 1, won: false, time: 61.4, kills: 12, quests: [{ type: 'defend', won: true }, { type: 'hold', won: false }], bossDown: false, hurt: 0, level: 3, mats: {}, counts: {}, best: [], picks: [{ name: 'Sharper', icon: '', color: '', n: 2 }] };
  s.run = run;
  enter(s);
  const [over, ...rest] = events('run_over');
  expect(rest).toEqual([]);
  expect(over).toMatchObject({ front: 'The Home Farm', ended: 'closed', won: false, seconds: 61, level: 3, kills: 12, quests: 2, quests_won: 1, upgrades: ['Sharper'] });
  expect(over.parts).toHaveLength(Object.keys(STARTERS[0].parts).length);
  enter(s);
  expect(events('run_over')).toHaveLength(1);
});
