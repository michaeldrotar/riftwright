import { describe, expect, it } from 'vitest';
import { BOSSES } from '../src/data/bosses';
import { MAPS } from '../src/data/maps';
import { PARTS } from '../src/data/parts';
import { SPECIAL_AT, STAT_UPS, TUNE_EVERY, WEAPON_UPS, statValue, weaponUpValue, type Rarity } from '../src/data/upgrades';
import { STARTERS, activeMech, makePart, newMech, newSave } from '../src/game/workshop';
import { CREATURES } from '../src/render/creatures';
import { makeSlotted, useAbility } from '../src/sim/abilities';
import { Nav, Obstacles } from '../src/sim/grid';
import { makeMap } from '../src/sim/map';
import { Unit } from '../src/sim/unit';
import { PICKUP, World, idle, type Input } from '../src/sim/world';

const run = (map = 'farm', kit = 0) => { const s = newSave(1, STARTERS[kit], 'Test'); return new World(activeMech(s), s, { map, threat: 1, seed: 7 }); };
/** A run with no portals, so only what a test puts there can happen. */
const quiet = (kit = 0) => { const w = run('farm', kit); w.dir.step = () => { }; w.arms.length = 0; return w; };
const go = (w: World, secs: number, i: Partial<Input> = {}) => { for (let n = 0; n < secs * 60; n++) w.step({ ...idle(), ...i }); };

describe.each(MAPS.map((m) => [m.name, m.id]))('%s', (_, id) => {
  it.each([1, 2, 3, 4, 5, 6])('has a way from every portal and quest site to the base (seed %i)', (seed) => {
    const s = newSave(1, STARTERS[0], 'Test'), w = new World(activeMech(s), s, { map: id, threat: 1, seed }); expect(w.map.portals.length).toBeGreaterThan(2);
    for (const p of [...w.map.portals, ...w.map.sites]) expect(w.nav.dir(w.toBase, p.x, p.z, { x: 0, z: 0 }), `${p.x},${p.z}`).toBe(true);
  });
});
it('keeps your farm the same every time, and shuffles the jungle', () => {
  const at = (id: string, seed: number) => JSON.stringify(makeMap(id, seed).solids.map((s) => [s.x, s.z])); expect(at('farm', 1)).toBe(at('farm', 2)); expect(at('jungle', 1)).not.toBe(at('jungle', 2)); expect(at('jungle', 3)).toBe(at('jungle', 3));
});

describe('collision', () => {
  /** Walks the mech east between two walls that leave `gap` metres. Returns how far it got. */
  const squeeze = (gap: number) => { const w = quiet(), me = w.me, x = me.x; for (const s of [-1, 1]) w.map.solids.push({ id: 'wall', kind: 'wall', x: x + 6, z: me.z + s * (gap / 2 + 2), hw: 2, hd: 2, r: 0, h: 3, rot: 0, v: 0 }); w.obs = new Obstacles(w.map); go(w, 3, { mx: 1 }); return me.x - x; };
  it('lets the mech through a gap barely wider than it is, and not through a narrower one', () => { const width = quiet().me.r * 2; expect(squeeze(width + 0.1)).toBeGreaterThan(9); expect(squeeze(width - 0.2)).toBeLessThan(6); });
});

describe('aliens', () => {
  const attack = (dodge: boolean) => { const w = quiet(), me = w.me; w.foe('husk', me.x + 1.8, me.z, {}); let saw = false; for (let n = 0; n < 240 && me.hp === me.max; n++) { const u = w.units.find((q) => q.kind === 'foe')!; if (u.wind > 0) saw = true; w.step({ ...idle(), mx: saw && dodge ? -1 : 0 }); if (saw && dodge && u.wind <= 0) break; } return { saw, hurt: me.max - me.hp }; };
  it('wind up, then hit a mech that stays', () => { const r = attack(false); expect(r.saw).toBe(true); expect(r.hurt).toBeGreaterThan(0); });
  it('miss a mech that walks away in time', () => { const r = attack(true); expect(r.saw).toBe(true); expect(r.hurt).toBe(0); });
  it('do no harm by touch alone', () => { const w = quiet(), me = w.me; const u = w.foe('husk', me.x + 1, me.z, {}); u.cd = 1e9; go(w, 2); expect(me.hp).toBe(me.max); });
});

describe('finding a way', () => {
  it('leads an alien around a fence to the mech, not into it', () => { const w = quiet(), me = w.me; for (let i = -4; i <= 4; i++) w.map.solids.push({ id: 'fence', kind: 'fence', x: me.x + 6, z: me.z + i * 2, hw: 0.15, hd: 1, r: 0, h: 1, rot: 0, v: 0 }); w.obs = new Obstacles(w.map); w.nav = new Nav(w.map, w.obs); const u = w.foe('husk', me.x + 9, me.z, {}); u.cd = 1e9; go(w, 9); expect(Math.hypot(u.x - me.x, u.z - me.z)).toBeLessThan(3); });
});

describe('upgrades', () => {
  const offered = () => { const w = quiet(); w.draft.gain(w.draft.need); go(w, 0.5); return w; };
  it('arrive with a level and leave the fight running', () => { const w = offered(); expect(w.draft.offer!.cards).toHaveLength(3); const t = w.t; go(w, 1); expect(w.t).toBeGreaterThan(t + 0.9); expect(w.draft.offer).toBeTruthy(); });
  it('are taken once and make room for the next', () => { const w = offered(); w.step({ ...idle(), pick: 1 }); expect(w.draft.offer).toBeNull(); expect(w.draft.picks.size).toBe(1); });
  it('can be rerolled while rerolls last', () => { const w = offered(), had = w.draft.rerolls; const before = w.draft.offer!.cards.map((c) => c.key); w.step({ ...idle(), reroll: true }); expect(w.draft.rerolls).toBe(had - 1); expect(w.draft.offer!.cards.map((c) => c.key)).not.toEqual(before); w.draft.rerolls = 0; const last = w.draft.offer; w.step({ ...idle(), reroll: true }); expect(w.draft.offer).toBe(last); });
  it('are worth more the rarer they are, and more for one weapon than for the whole mech', () => { const all = STAT_UPS.find((u) => u.k === 'dmg')!; for (const r of [0, 1, 2, 3] as Rarity[]) { expect(weaponUpValue('dmg', r)).toBeGreaterThan(statValue(all, r)); if (r) expect(statValue(all, r)).toBeGreaterThan(statValue(all, (r - 1) as Rarity)); } });
});

describe('major upgrades', () => {
  /** Puts bonuses into the first weapon one card at a time, answering every special offer with its first card. */
  const grow = (w: World, n: number) => { const a = w.arms[0], names: string[][] = []; for (let i = 0; i < n; i++) { a.add('dmg', 0.01); w.draft.grow(a); for (go(w, 0.5); w.draft.offer?.ask.kind === 'special' || w.draft.offer?.ask.kind === 'tune'; go(w, 0.5)) { names.push(w.draft.offer.cards.map((c) => c.title)); w.step({ ...idle(), pick: 0 }); } } return names; };
  const one = (fittings = 0) => { const s = newSave(1, STARTERS[0], 'Test'); s.skills.fitting = fittings; const w = new World(activeMech(s), s, { map: 'farm', threat: 1, seed: 7 }); w.dir.step = () => { }; return w; };
  it('offer the three a weapon comes with at its 8th upgrade', () => { const w = one(); expect(grow(w, 7)).toEqual([]); const got = grow(w, 1); expect(got).toHaveLength(1); expect(got[0].sort()).toEqual(PARTS[w.arms[0].part].specials!.map((s) => s.name).sort()); });
  it('come again for a builder who has trained for it, never the same one twice', () => { const w = one(2), got = grow(w, SPECIAL_AT[2]); expect(got).toHaveLength(3); expect(new Set(w.arms[0].taken.map((s) => s.name)).size).toBe(3); });
  it('give way to a tuning every few upgrades once the weapon holds all it can, each making it stronger', () => {
    const w = one(), a = w.arms[0]; grow(w, SPECIAL_AT[0]); const power = () => a.cur.dmg * a.cur.rate * (a.cur.count ?? 1) * (1 + (a.cur.pierce ?? 0)) * a.cur.range * (1 + a.crit), before = power(); expect(grow(w, TUNE_EVERY - 1)).toEqual([]); expect(grow(w, 1)).toHaveLength(1); expect(a.taken).toHaveLength(1); expect(power()).toBeGreaterThan(before * 1.1); expect(grow(w, TUNE_EVERY * 2)).toHaveLength(2);
  });
  it('make drones built to dive blow up a crowd', () => {
    const s = newSave(1, STARTERS[2], 'Test'), w = new World(activeMech(s), s, { map: 'farm', threat: 1, seed: 3 }); w.dir.step = () => { }; w.arms = w.arms.filter((a) => a.part === 'dronebay'); const a = w.arms[0]; a.take(PARTS.dronebay.specials!.find((x) => x.name === 'Dive Bombers')!);
    const crowd = [0, 1, 2].map((i) => { const u = w.foe('husk', w.me.x + 9 + i * 0.8, w.me.z, {}); u.hp = u.max = 1e5; u.speed = 0; return u; }); let most = 0; for (let n = 0; n < 900; n++) { const hp = crowd.map((u) => u.hp); w.step(idle()); most = Math.max(most, crowd.filter((u, i) => hp[i] - u.hp > w.dmgOf(a) * 4).length); } expect(most).toBeGreaterThan(1);
  });
  it('answer a finished quest with powers for the mech itself', () => { const w = quiet(); w.draft.power(); go(w, 0.5); expect(w.draft.offer!.cards.map((c) => c.type)).toEqual(['power', 'power', 'power']); w.step({ ...idle(), pick: 2 }); expect(w.draft.powers).toHaveLength(1); });
});

describe('abilities', () => {
  it('that come with a weapon hit with its upgrades', () => { const hurt = (bonus: number) => { const s = newSave(1, STARTERS[1], 'Test'), w = new World(activeMech(s), s, { map: 'farm', threat: 1, seed: 1 }); w.dir.step = () => { }; const k = w.abs.findIndex((a) => a.arm), a = w.abs[k].arm!; a.add('dmg', bonus); w.arms = []; const u = w.foe('husk', w.me.x + 2, w.me.z, {}); u.hp = u.max = 1e6; u.speed = 0; go(w, 0.05); useAbility(w, k); go(w, 0.5); return 1e6 - u.hp; }; expect(hurt(0)).toBeGreaterThan(0); expect(hurt(3)).toBeGreaterThan(hurt(0) * 1.5); });
  it('Brace makes the mech take less and deal more', () => { const w = quiet(), u = w.foe('husk', w.me.x + 30, w.me.z, {}); u.hp = u.max = 1e6; const deal = () => w.hit(u, 100, { dt: 'kin', quiet: true }), take = () => { const h = w.me.hp; w.hurtMe(20, 'kin', undefined, true); return h - w.me.hp; }; const a = deal(), b = take(); w.addBuff('brace', 6); expect(deal()).toBeGreaterThan(a); expect(take()).toBeLessThan(b); });
});

describe('salvage', () => {
  const lies = (d: number, secs = 8) => { const w = quiet(); w.drop('xp', w.me.x + PICKUP * (1 + w.st.magnet) + d, w.me.z, 1); go(w, secs); return w.draft.xp; };
  it('waits for the mech to come close', () => { expect(lies(0.5)).toBe(0); expect(lies(-0.5)).toBe(1); });
  it('all comes at once with a magnet', () => { const w = quiet(); w.drop('xp', w.me.x + 30, w.me.z, 1); w.drop('magnet', w.me.x + 1, w.me.z, 1); go(w, 4); expect(w.draft.xp).toBe(1); });
});

describe('weapons', () => {
  it('blades reach an enemy pressed up against the mech', () => { const s = newSave(1, STARTERS[0], 'Test'), m = newMech('bulwark', 'x'); m.parts.shoL = makePart('bladehalo'); const w = new World(m, s, { map: 'farm', threat: 1, seed: 1 }); w.dir.step = () => { }; const u = w.foe('husk', w.me.x + 1.4, w.me.z, {}); u.hp = u.max = 1e6; u.speed = 0; go(w, 4); expect(u.hp).toBeLessThan(1e6); });
  it('count twice when two of the same are mounted', () => { const s = newSave(1, STARTERS[0], 'Test'), m = newMech('bulwark', 'x'); m.parts.shoL = makePart('bladehalo'); m.parts.shoR = makePart('bladehalo'); const w = new World(m, s, { map: 'farm', threat: 1, seed: 1 }); w.dir.step = () => { }; for (let i = 0; i < 4; i++) { const u = w.foe('husk', w.me.x + 4.4, w.me.z, {}); u.hp = u.max = 1e6; u.speed = 0; } go(w, 3); expect(w.arms.every((a) => a.dealt > 0)).toBe(true); });
});

describe('quests', () => {
  it('count a singer that was won over instead of killed', () => { const w = quiet(); w.dir.begin('ritual', { x: w.me.x + 6, z: w.me.z }); const q = w.dir.quest!; w.abs.push(makeSlotted({ id: 'dominate', slot: 'x', pow: 1, tags: [], icon: '' }, 0)); go(w, 0.1); expect(useAbility(w, w.abs.length - 1)).toBe(true); expect(q.done).toBe(1); });
  it('never let a champion leave the ground it stomps on', () => { const w = quiet(); w.me.max = w.me.hp = 1e9; const u = w.foe('stalker', w.me.x + 5, w.me.z, { elite: true }); u.tag = 'champion'; u.hp = u.max = 1e9; let top = 0; for (let i = 0; i < 1800; i++) { w.step(idle()); w.me.hp = w.me.max; top = Math.max(top, Math.hypot(u.x - u.px, u.z - u.pz) * 60); } expect(top).toBeLessThan(60); });
});

describe('bosses', () => {
  /** The moment one arrives, facing a mech that stands still and cannot shoot or be hurt. */
  const meet = (id: string) => { const s = newSave(1, STARTERS[0], 'Test'), w = new World(activeMech(s), s, { map: BOSSES[id].front, threat: 1, seed: 7, boss: id }); w.arms.length = 0; w.t = 1199.9; w.hurtMe = () => true; go(w, 3); return { w, u: w.dir.boss! }; };
  it.each(Object.values(BOSSES).map((b) => [b.name, b.id]))('%s has a body and gets through every attack of every phase', (_, id) => {
    expect(CREATURES[id]).toBeTypeOf('function'); const { w, u } = meet(id); expect(u.type).toBe(id);
    for (const [f, list] of [[1, u.boss!.phases[0]], [0.6, u.boss!.phases[1]], [0.3, u.boss!.phases[2]]] as const) { u.hp = u.max * f; const seen = new Set<string>(); for (let n = 0; n < 60 * 60 && seen.size < new Set(list).size; n++) { w.step(idle()); w.fx.length = 0; if (u.act) seen.add(u.act); } expect([...seen].sort()).toEqual([...new Set(list)].sort()); expect(Math.hypot(u.x - w.me.x, u.z - w.me.z)).toBeLessThan(45); }
  });
  it('keep their company coming', () => { const { w } = meet('maw'); for (const u of w.units) if (u.kind === 'foe') u.dead = true; go(w, 12); expect(w.alive).toBeGreaterThan(20); });
  it('outlast even the heaviest fire for more than a minute', () => { const { w, u } = meet('gorehorn'); let t = 0; while (!u.dead && t < 300) { for (let i = 0; i < 6; i++) w.hit(u, u.max / 60, { dt: 'kin' }); go(w, 0.1); t += 0.1; } expect(u.dead).toBe(true); expect(t).toBeGreaterThan(60); });
  it('dig under the ground, out of reach, and come back up', () => { const { w, u } = meet('maw'); expect(u.vis).toBe(1); u.boss = { ...u.boss!, phases: [['burrow'], ['burrow'], ['burrow']] }; let under = false; for (let n = 0; n < 12 * 60 && !(under && u.vis); n++) { go(w, 1 / 60); if (!u.vis) { under = true; const hp = u.hp; w.hit(u, 1e4, { dt: 'kin' }); expect(u.hp).toBe(hp); } } expect(under).toBe(true); expect(u.vis).toBe(1); });
});

describe('weapons in the field', () => {
  const armed = () => { const s = newSave(1, STARTERS[0], 'Test'), w = new World(activeMech(s), s, { map: 'farm', threat: 1, seed: 7 }); w.dir.step = () => { }; w.me.x = w.me.px += 30; return w; };
  /** Beats the hull down to a sliver over and over, away from the base. */
  const beat = (w: World, until: () => boolean) => { let n = 0; while (!until() && n++ < 400) { w.me.hp = w.me.max * 0.5; w.me.invuln = 0; w.hurtMe(w.me.max * 0.1, 'kin', undefined, true); w.step(idle()); } };
  it('hold while the hull is whole, and wear out quickly once it is open', () => { const w = armed(), worn = () => w.arms.reduce((n, a) => n + 1 - a.hp, 0); w.hurtMe(w.me.max * 0.1, 'kin'); const whole = worn(); w.me.hp = w.me.max * 0.4; w.me.invuln = 0; w.hurtMe(w.me.max * 0.1, 'kin'); expect(worn() - whole).toBeGreaterThan(whole * 3); });
  const broken = () => { const w = armed(); for (const a of w.arms) a.add('dmg', 0.5); beat(w, () => w.arms.some((a) => a.broken)); w.me.hp = w.me.max; return { w, a: w.arms.find((q) => q.broken)! }; };
  it('limp along when they break, with their upgrades still in place', () => { const { w, a } = broken(); expect(a.n).toBe(1); expect(a.ups.dmg).toBe(0.5); const weak = w.dmgOf(a); a.mend(1); expect(weak).toBeGreaterThan(0); expect(weak).toBeLessThan(w.dmgOf(a) * 0.6); });
  it('are repaired by standing still, wherever that is, and not on the move', () => { const { w, a } = broken(), had = a.hp; go(w, 2, { mx: -1 }); expect(a.hp).toBe(had); expect(a.broken).toBe(true); go(w, 6); expect(a.broken).toBe(false); });
});

describe('the end of a run', () => {
  it('stays a loss when the boss dies right after the mech', () => { const w = run(); w.arms.length = 0; w.t = 1199.9; go(w, 4); w.hurtMe(1e9, 'kin'); expect(w.over).toBe('dead'); w.dir.bossDown(w.dir.boss!); expect(w.over).toBe('dead'); });
  it('comes when the mech goes down', () => { const w = quiet(); w.strike(w.units.find((u) => u.team === 1) ?? new Unit('foe', 0, 0), w.me, 1e6, 'kin'); go(w, 0.1); expect(w.over).toBe('dead'); });
  it('does not come from anything that happens to the base', () => { const w = quiet(); w.hurtAlly(w.base, 1e9); go(w, 0.1); expect(w.over).toBe(''); });
  it('is a win once the boss is dead', () => { const w = run(); w.t = 1199.9; w.arms.length = 0; go(w, 4); expect(w.dir.boss).toBeTruthy(); for (let i = 0; i < 40 && !w.over; i++) { w.dir.boss!.hp = 1; w.hit(w.dir.boss!, 1e9, { dt: 'kin' }); go(w, 0.5); w.me.hp = w.me.max; } expect(w.over).toBe('won'); });
});
