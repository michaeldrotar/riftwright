import { report, reportLeaving } from '../core/report';
import { BOSSES } from '../data/bosses';
import { MAP, MAPS } from '../data/maps';
import { CHASSIS, PARTS } from '../data/parts';
import { SYNERGY } from '../data/synergies';
import type { RunResult, Save } from '../game/model';
import { activeMech, record } from '../game/workshop';
import { G } from './state';

/** The mech that goes out: its frame and working parts, never the name somebody gave it. */
export const fielded = (s: Save) => { const m = activeMech(s); return { frame: CHASSIS[m.chassis].name, parts: Object.values(m.parts).filter((p) => p && p.dura > 0).map((p) => PARTS[p!.def].name).sort() }; };
const won = (s: Save) => MAPS.filter((m) => record(s, m.id).wins).length;
export const runStarted = (s: Save, map: string, threat: number) => report('run_started', { front: MAP[map].name, threat, run: (s.count.runs ?? 0) + 1, fronts_won: won(s), ...fielded(s) });
/** `mech` as it went out, because a lost run takes parts. */
export const runOver = (r: RunResult, ended: 'won' | 'lost' | 'abandoned' | 'closed', mech: ReturnType<typeof fielded>, synergies?: string[]) => report('run_over', {
  front: MAP[r.map].name, threat: r.threat, ended, won: r.won, seconds: Math.round(r.time), level: r.level, kills: r.kills, quests: r.quests.length, quests_won: r.quests.filter((q) => q.won).length, boss: BOSSES[r.boss ?? MAP[r.map].boss].name,
  best_weapon: r.best[0]?.name, upgrades: r.picks.map((p) => p.name), synergies: synergies?.map((id) => SYNERGY[id].name), ...mech,
});

const opened = new Set<string>();
/** A part of the workshop has been opened. */
export const seen = (station: string) => { opened.add(station); };
export const countLeaving = () => reportLeaving(() => { const stations = [...opened]; opened.clear(); return { screen: G.screen, fronts_won: G.save ? won(G.save) : undefined, opened: stations }; });
