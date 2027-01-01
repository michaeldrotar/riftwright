import { RNG, TAU, ahead, angDiff, clamp, course, inFan, turn, dist, toward, type Spot } from '../core/util';
import { AFFIXES, ENEMIES } from '../data/enemies';
import { MAP, type MapDef } from '../data/maps';
import type { Cost, DmgType, Faction, Flag, Mat, Stats, Status } from '../data/types';
import { CHASSIS, PARTS, SLOT_NAME } from '../data/parts';
import { computeBuild, skillMeta, type Build } from '../game/build';
import type { Mech, Save } from '../game/model';
import { stepAbilities, useAbility, type Slotted, makeSlotted } from './abilities';
import { stepAllies } from './allies';
import { Director } from './director';
import { Draft } from './draft';
import { stepBoss, temper } from './boss';
import { stepFoes } from './foes';
import { Hash, Nav, Obstacles } from './grid';
import { makeMap, terrainAt, type GameMap } from './map';
import { Unit, type Buff, type Drop, type Fx, type HitOpt, type SayWho, type Shot, type Tele, type Zone } from './unit';
import { Arm, LIMP, opt, stepWeapons } from './weapons';

export const DT = 1 / 60;
export interface Input { mx: number; mz: number; ab: boolean[]; pick: number; reroll: boolean }
export const idle = (): Input => ({ mx: 0, mz: 0, ab: [false, false, false, false], pick: -1, reroll: false });
export interface RunSpec { map: string; threat: number; seed: number; /** Which of the front's bosses is coming. Left out, the one from its story. */ boss?: string }
type Pilot = Pick<Save, 'skills' | 'mastery' | 'marks' | 'synergies'>;
export interface Dash { vx: number; vz: number; t: number; dur: number; hop: number; ghost: boolean; dmg: number; r: number; dt: DmgType; stun: number; hits: Set<number>; land?: () => void; trail?: number }
const REACH = 2.5;
/** How far Brace reaches to the machines and thralls around the mech. */
export const BRACE = 9;
/** Buildings shrug off most of what a claw can do. */
const SIEGE = 0.14;
/** How close the mech has to walk to pick something up, before upgrades. */
export const PICKUP = 3.6;

/** Share of a hull's worth of damage that a struck weapon takes with it: little while the hull is whole, most once it is open. */
export const STRAIN = (hull: number) => (hull > 0.6 ? 0.35 : 1.8);
/** A weapon below this is about to go. */
export const FAILING = 0.35;
/** Aliens get tougher with every minute, every front and every threat level. A harder front takes ten minutes to show its full strength. */
export const hardness = (d: MapDef, threat: number, t: number) => { const m = t / 60, k = 0.4 + 0.6 * Math.min(1, m / 10), tier = 1.36 ** (d.difficulty - 1) * (1 + (threat - 1) * 0.5); return { hp: (1 + (tier - 1) * k) * (1 + 0.17 * m + 0.026 * m * m + 0.0019 * m * m * m), dmg: (1 + 0.045 * m) * (1 + (d.difficulty - 1) * 0.16 * k) * (1 + (threat - 1) * 0.18) }; };
/** What each effect on the mech adds to its rate of fire, damage and walking speed. */
const BUFFS: Record<string, { rate?: number; dmg?: number; speed?: number }> = { surge: { dmg: 0.6 }, cloak: { dmg: 1 }, surgeform: { dmg: 0.2 }, fury: { dmg: 0.4 }, boost: { speed: 0.35 }, skitter: { speed: 0.45 }, phase: { speed: 0.45 }, rampage: { rate: 0.5, speed: 0.2 }, overdrive: { speed: 0.6 }, rush: { speed: 0.4 }, brace: { rate: 0.3 }, overclock: { rate: 0.6 } };
/** The smallest alien of each kind. */
const SMALL: Record<Faction, string> = { brood: 'skitter', husk: 'husk', choir: 'wisp' };
/** Seconds the mech has to stand before it starts on a repair, and how much of a weapon it then repairs each second. */
export const SETTLE = 0.7, REPAIR = 0.125;

/** A run in progress: everything that decides what happens, nothing that decides how it looks. */
export class World {
  t = 0; rng: RNG; def: MapDef; map: GameMap; obs: Obstacles; nav: Nav; toMe: Uint16Array; toBase: Uint16Array; flowT = 0;
  me: Unit; build: Build & { scale: number }; st: Stats; units: Unit[] = []; foes = new Hash<Unit>(); allies = new Hash<Unit>(); shots: Shot[] = []; zones: Zone[] = []; teles: Tele[] = []; drops: Drop[] = []; fx: Fx[] = []; buffs: Buff[] = []; arms: Arm[] = []; abs: Slotted[] = [];
  base: Unit; dash: Dash | null = null; form = ''; formN = 0; still = 0; stop = 0; aimT = 0; momentum = 0; lastMove = { x: 0, z: 1 }; /** Speed built up by walking, 0 to 1. */ tilt = 0; /** What the machines should shoot first. */ painted: Unit | null = null; private poised = 0; private magnetT = 80; hurtT = 9; healed = 0; retri = 0; leechCap = 0; phoenix = 0; seal = 0; low = false; onPad = false; terrain = '';
  timers = { nova: 8, meteor: 7, storm: 3, trail: 0, step: 0, counter: 0, trample: 0, seal: 8, zap: 0, scan: 0 }; hard: { hp: number; dmg: number } = { hp: 1, dmg: 1 }; alive = 0; nearT = 0;
  over: '' | 'won' | 'dead' = ''; endT = 0; kills = 0; counts: Record<string, number> = {}; hurt = 0; mats: Cost = {}; dir: Director; draft: Draft; meta: ReturnType<typeof skillMeta>; private flagsRun: Partial<Record<Flag, number>> = {};
  constructor(public mech: Mech, public pilot: Pilot, public spec: RunSpec) {
    this.rng = new RNG(spec.seed); this.def = MAP[spec.map]; this.map = makeMap(spec.map, spec.seed); this.obs = new Obstacles(this.map); this.nav = new Nav(this.map, this.obs); const n = this.nav.n * this.nav.n; this.toMe = new Uint16Array(n); this.toBase = new Uint16Array(n);
    const b = computeBuild(mech, pilot); this.build = { ...b, scale: CHASSIS[mech.chassis].scale }; this.st = { ...b.stats }; this.meta = skillMeta(pilot);
    const bs = this.map.baseSolid; const me = (this.me = new Unit('mech', this.spotNear({ x: this.map.base.x, z: this.map.base.z + bs.hd + 4 }, 1))); me.team = 0; me.r = 0.78 * this.build.scale; me.max = me.hp = b.hull; me.shield = me.maxShield = b.shield; me.armor = b.stats.armor; me.speed = b.speed; me.scale = this.build.scale; me.vis = 1;
    this.base = this.building(this.map.solids.indexOf(bs), this.def.base, 1); this.base.invuln = 1e9;
    for (const x of b.weapons) this.arms.push(new Arm(x.slot, x.part, x.def, x.pow, x.tags, x.tags.reduce((a, t) => a + b.family[t], 0))); for (const a of this.arms) if (this.arms.some((q) => q !== a && q.part === a.part)) a.name = `${SLOT_NAME[a.slot].replace(/ (arm|shoulder|rail)$/, '')} ${PARTS[a.part].name}`; this.abs = b.abilities.map((a) => makeSlotted(a, a.tags.reduce((q, t) => q + b.family[t], 0), this.arms.find((q) => q.slot === a.slot)));
    for (const a of this.arms) a.hp = Math.max(0.4, mech.parts[a.slot]?.dura ?? 1);
    this.nav.flow(this.base, this.toBase, 6); this.nav.flow(me, this.toMe); this.scaleTo(0); this.draft = new Draft(this); this.dir = new Director(this);
  }
  scaleTo(t: number) { this.hard = hardness(this.def, this.spec.threat, t); }

  /** How fast alien shots fly and how short their warnings are, next to a hard front: early on there is time to change course. */
  pace() { return Math.min(1, 0.62 + 0.06 * (this.def.difficulty - 1) + (0.012 * this.t) / 60 + 0.05 * (this.spec.threat - 1)); }

  /* ───────── reading the mech ───────── */
  flag(f: Flag) { return (this.build.flags[f] ?? 0) + (this.flagsRun[f] ?? 0); }
  addFlag(f: Flag, v: number) { this.flagsRun[f] = (this.flagsRun[f] ?? 0) + v; }
  buff(id: string) { return this.buffs.find((b) => b.id === id); }
  addBuff(id: string, t: number, stacks = 1, most = 1) { const b = this.buff(id); if (b) { b.t = Math.max(b.t, t); b.max = Math.max(b.max, t); b.stacks = Math.min(most, b.stacks + stacks); } else this.buffs.push({ id, t, max: t, stacks }); }
  power(id: string) { return this.buff(id)?.stacks ?? 0; }
  /** What the effects on the mech add up to. */
  private boost(k: 'rate' | 'dmg' | 'speed') { let v = 0; for (const b of this.buffs) v += BUFFS[b.id]?.[k] ?? 0; return v; }
  rate() { return (1 + this.st.rate) * (1 + this.boost('rate') + this.power('frenzy') * 0.04); }
  private dmgUp() { return this.boost('dmg') + (this.form === 'siege' ? 0.6 : 0) + this.power('frenzy') * 0.03 + (this.flag('lastStand') && this.me.hp < this.me.max * 0.35 ? 0.4 : 0) + (this.flag('stationary') && this.still > 1 ? 0.25 : 0) + (this.still > 1 ? 0.6 * this.flag('bunker') : 0) + (this.flag('tilt') ? 0.6 * this.tilt : 0) + this.flag('growth') * this.level() + this.poised; }
  dmgOf(a: Arm, base = a.cur.dmg) { const c = a.cur, close = c.kind === 'melee' || c.kind === 'orbit' || c.range < 9.6; return base * a.pow * (1 + this.st.dmg + this.st[c.dt] + (c.kind === 'melee' || c.kind === 'orbit' ? this.st.melee : 0) + a.bonus + a.fam) * (a.broken ? LIMP : 1) * (1 + this.dmgUp() + (this.form === 'beast' && close ? 0.5 : 0)) * this.stance(a); }
  /** What this weapon gains from how the mech is being piloted, and from its own kills. */
  private stance(a: Arm) { const c = a.cur; return 1 + (this.still > 0.6 ? c.rooted ?? 0 : 0) + (this.still === 0 ? c.moving ?? 0 : 0) + (c.hunger ?? 0) * a.fed + (c.kind !== 'ward' && c.kind !== 'mender' && this.me.shield > 0 ? c.poise ?? 0 : 0); }
  area(a?: Arm) { return (a?.area ?? 1) * (1 + this.st.area + (this.form === 'siege' ? 0.3 : 0)); }
  range(a: Arm) { return a.cur.range * (1 + this.st.range + (this.form === 'siege' ? 0.3 : 0) + (this.still > 1 ? (this.flag('stationary') ? 0.15 : 0) + (this.flag('bunker') ? 0.25 : 0) : 0) + (this.buff('brace') ? 0.35 : 0)) * (a.cur.kind === 'melee' ? Math.sqrt(a.area) : 1); }
  silent() { return this.me.dead || !!this.over; }
  inc(k: string, n = 1) { this.counts[k] = (this.counts[k] ?? 0) + n; }

  /* ───────── making things ───────── */
  /** Something to see at a spot. */
  show<K extends Fx['k']>(k: K, at: Spot, o?: Omit<Extract<Fx, { k: K }>, 'k' | 'x' | 'z'>) { this.fx.push({ k, x: at.x, z: at.z, ...o } as unknown as Fx); }
  ring(at: Spot, r: number, dt: Extract<Fx, { k: 'ring' }>['dt']) { this.show('ring', at, { r, dt }); }
  shake(v: number) { this.fx.push({ k: 'shake', v }); }
  /** Lightning or light from straight above. */
  bolt(at: Spot, dt: DmgType, w: number) { this.show('beam', at, { x2: at.x, z2: at.z, dt, w, sky: true }); }
  private boom(at: Spot, r: number, dt: DmgType, v: number) { const big = r > 3.6; this.show('boom', at, { r, dt, big }); this.sfx(big ? 'bigboom' : 'boom', at, v); }
  sfx(id: string, at?: Spot, v?: number) { this.fx.push({ k: 'sfx', id, x: at?.x, z: at?.z, v }); }
  say(line: SayWho, now = false) { this.fx.push({ k: 'say', line, now }); }
  banner(title: string, sub: string | undefined, tone: 'good' | 'bad' | 'info' | 'boss') { this.fx.push({ k: 'banner', title, sub, tone }); }
  kick(slot: string, ang: number, dt: DmgType) { this.show('muzzle', this.me, { ang, dt, slot }); }
  tele(at: Spot, dur: number, dt: DmgType, fn: () => void, q: Partial<Tele> & Pick<Tele, 'shape'>) { this.teles.push({ x: at.x, z: at.z, r: 0, ang: 0, len: 0, w: 0, inner: 0, t: 0, dur, team: 1, dt, fn, ...q }); }
  /** A circle on the ground, and what happens when its time is up. */
  circle(at: Spot, r: number, dur: number, dt: DmgType, fn: () => void = () => { }, q: Partial<Tele> = {}) { this.tele(at, dur, dt, fn, { shape: 'circle', r, ...q }); }
  zone(at: Spot, q: Partial<Zone> & Pick<Zone, 'dur'>) { if (this.zones.length > 160) { const i = this.zones.findIndex((z) => z.team === 0 && !z.end); this.zones.splice(Math.max(0, i), 1); } this.zones.push({ style: '', x: at.x, z: at.z, r: 0, t: 0, acc: 0, every: Infinity, team: 0, fn: () => { }, ...q }); }
  shoot({ x, z }: Spot, ang: number, sp: number, q: Partial<Shot> & Pick<Shot, 'dmg' | 'life' | 'style' | 'o'>) { if (this.shots.length > 700) return; const y = q.y ?? 1.4; this.shots.push({ x, z, px: x, pz: z, py: y, vx: Math.sin(ang) * sp, vz: Math.cos(ang) * sp, team: 0, dt: q.o.dt, size: 1, age: 0, pierce: 0, hit: [], splash: 0, homing: null, turn: 0, seek: false, ...q, y }); }
  /** A shot from an alien. */
  spit(u: Unit, ang: number, sp: number, q: Partial<Shot> & Pick<Shot, 'life'>) { this.shoot(ahead(u, ang, u.r), ang, sp, { dmg: u.dmg, style: 'orb', team: 1, o: { dt: u.dt }, from: u, ...q }); }
  /** A shot that comes down on a spot after `T` seconds, by way of a height of `h`. */
  lob(from: Spot, to: Spot, T: number, h: number, q: Omit<Parameters<World['shoot']>[3], 'life'>, wait = 0) { this.shoot(from, 0, 0, { life: 9, ...q, lob: { sx: from.x, sz: from.z, tx: to.x, tz: to.z, t: -wait, T, h } }); }
  pool({ x, z }: Spot, r: number, dps: number, a: Arm | null, dt: DmgType = a?.cur.dt ?? 'therm', dur = 4) { const style = dt === 'bio' ? 'acid' : 'fire', near = this.zones.find((q) => q.team === 0 && q.style === style && Math.hypot(q.x - x, q.z - z) < r * 0.45 && q.r > r * 0.7); if (near) { near.t = Math.min(near.t, 0.3); return; } this.zone({ x, z }, { style, r, dur: dur * (1 + this.st.dur), every: 0.4, fn: (q) => this.blastQuiet(q, q.r, dps * 0.4, { dt, arm: a, status: dt === 'bio' ? 'corrode' : 'burn', amt: 0.15 }) }); }
  /** Does something once, a moment from now. */
  later(t: number, fn: () => void) { this.zones.push({ style: '', x: 0, z: 0, r: 0, t: 0, acc: 0, dur: t, every: 1e9, team: 0, fn: () => { }, end: () => { if (!this.silent()) fn(); } }); }
  /** Fragments flying out from a point. They hit like anything else but never break up again. */
  shards(at: Spot, n: number, dmg: number, o: HitOpt, q: Partial<Shot> = {}) { const off = this.rng.range(0, TAU); for (let i = 0; i < n; i++) this.shoot(at, off + (i / n) * TAU, 24, { y: 1, dmg, size: 0.8, life: 0.36, style: 'shot', o: { ...o, knock: 0 }, ...q }); }
  building(solid: number, name: string, hp: number) { const s = this.map.solids[solid]; const u = new Unit('struct', s, { type: 'building', name, team: 0, solid, hp, r: s.r || Math.min(s.hw, s.hd) }); this.units.push(u); return u; }
  ally(type: string, at: Spot, a: Arm | null, o: Partial<Unit> = {}) { const flying = type === 'drone' || type === 'locust', u = new Unit('ally', at, { team: 0, type, arm: a, born: 1, flying, ...(flying && { y: 2.4, py: 2.4, invuln: 1e9, r: 0.4 }), ...o }); this.units.push(u); return u; }
  foe(type: string, at: Spot, o: { elite?: boolean; hp?: number; goal?: Unit | null; affix?: string } = {}) {
    const d = ENEMIES[type], u = new Unit('foe', at); u.type = type; u.def = d; u.name = d.name; u.hp = u.max = d.hp * this.hard.hp * (o.hp ?? 1) * (d.big ? 1 : 0.68); u.dmg = d.dmg * this.hard.dmg * (d.big ? 1 : 0.82); u.speed = d.speed * this.rng.range(0.93, 1.07) * (d.big ? 1 : 1 + Math.min(0.18, this.t / 6000)); u.r = d.r; u.armor = d.armor ?? 0; u.flying = !!d.flying; u.y = u.py = d.flying ? 1.5 : 0; u.dt = d.dt; u.xp = d.xp * (d.big ? 1 : 0.66); u.big = !!d.big; u.front = d.frontShield ?? 0; u.born = 1; u.goal = o.goal ?? null; u.cd = this.rng.range(0.2, 1); u.think = this.rng.next() * 0.4; u.face = u.pface = toward(at, this.me);
    if (o.elite) { u.elite = true; u.big = true; u.scale = 1.45; u.r *= 1.4; u.hp = u.max *= d.big ? 4 : 9; u.dmg *= 1.35; u.xp = u.xp * 5 + 14; const k = o.affix ?? this.rng.pick(AFFIXES).id; u.affixes = [k]; if (k === 'swift') u.speed *= 1.35; if (k === 'plated') u.armor += 45; if (k === 'shielded') u.shield = u.maxShield = u.max * 0.3; }
    this.units.push(u); return u;
  }
  /** Somewhere around a spot, up to `d` off each way. */
  near(at: Spot, d: number): Spot { return { x: at.x + this.rng.range(-d, d), z: at.z + this.rng.range(-d, d) }; }
  /** One of the smallest of its kind, next to an alien. */
  litter(u: Unit, d: number) { return this.foe(SMALL[u.def!.faction], this.near(u, d)); }
  /** Closest open ground to a point. */
  spotNear({ x, z }: Spot, r: number, spread = 0) { for (let i = 0; i < 60; i++) { const a = this.rng.range(0, TAU), d = spread * Math.sqrt(this.rng.next()) + i * 0.25 * (spread ? 0.5 : 1), p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; if (this.obs.free(p, r) && (this.toBase[this.nav.cell(p)] !== 65535 || this.t === 0)) return p; } return { x, z }; }

  /* ───────── finding things ───────── */
  /** The alien around a spot with the lowest score, if any scores under the limit. */
  least(at: Spot, r: number, under: number, score: (u: Unit) => number): Unit | null { let b: Unit | null = null; this.foes.each(at, r, (u) => { if (u.dead || u.vis <= 0) return; const s = score(u); if (s < under) { under = s; b = u; } }); return b; }
  foesNear(at: Spot, r: number) { return this.least(at, r + REACH, r, (u) => (u.open ? dist(u, at) - u.r : r)); }
  randomFoe(at: Spot, r: number): Unit | null { let n = 0, b: Unit | null = null; this.foes.each(at, r, (u) => { if (u.open && dist(u, at) < r && this.rng.next() < 1 / ++n) b = u; }); return b; }
  inCone(at: Spot, ang: number, arc: number, len: number, fn: (u: Unit) => void) { this.foes.each(at, len + REACH, (u) => { if (!u.dead && u.vis > 0 && inFan(at, ang, arc, len, u)) fn(u); }); }
  inLine({ x, z }: Spot, ang: number, len: number, half: number, fn: (u: Unit) => void) { const s = Math.sin(ang), c = Math.cos(ang); this.foes.each({ x: x + (s * len) / 2, z: z + (c * len) / 2 }, len / 2 + REACH, (u) => { if (u.dead || u.vis <= 0) return; const dx = u.x - x, dz = u.z - z, f = dx * s + dz * c; if (f > -u.r && f < len + u.r && Math.abs(dx * c - dz * s) < half + u.r) fn(u); }); }
  /** Distance from the edge of one thing to the edge of another; buildings count as boxes. */
  gap(a: { x: number; z: number; r: number }, b: Unit) { if (b.solid >= 0) { const s = this.map.solids[b.solid]; if (!s.r) return Math.hypot(Math.max(0, Math.abs(a.x - s.x) - s.hw), Math.max(0, Math.abs(a.z - s.z) - s.hd)) - a.r; } return dist(a, b) - a.r - b.r; }
  afflicted(u: Unit, s?: Status) { return s === 'burn' ? u.burnT > 0.6 : s === 'chill' ? u.chill > 0.45 || u.frozen > 0 : s === 'shock' ? u.shockT > 0.5 : s === 'corrode' ? u.corrode > 3 : false; }

  /* ───────── hurting aliens ───────── */
  hit(u: Unit, amount: number, o: HitOpt): number {
    if (!u.open || u.team === 0) return 0; const st = this.st, boss = u.kind === 'boss', tough = boss || u.elite; let k = 1; const me = this.me;
    if (u.front && !o.blast && !o.quiet && u.frozen <= 0 && u.stun <= 0) { const s = o.ally ?? me; if (Math.abs(angDiff(u.face, toward(u, s))) < 1.1) { k *= 1 - u.front; if (this.rng.next() < 0.2) this.sfx('clang', u, 0.4); } }
    const cc = 0.05 + st.crit + (o.crit ?? 0); const c = o.arm?.cur; const crit = !o.quiet && this.rng.next() < cc; if (crit) { k *= 1.75 + st.critDmg + Math.max(0, cc - 1); this.inc('crits'); } if (o.nth) k *= 3;
    if (tough) k *= 1 + st.big + this.flag('giantSlayer'); if (c?.giant && (tough || u.big)) k *= 1 + c.giant; if (this.buff('brace') && (!o.ally || dist(o.ally, me) < BRACE)) k *= 1.4; const dm = dist(u, me) - u.r; if (dm < 5) k *= 1 + this.flag('clinch'); if (dm < 7 && this.flag('slowAura')) k *= 1.2; if (u.hp > u.max * 0.9) k *= 1 + this.flag('ambush'); if (u.burnT > 0 || u.chill > 0.1 || u.frozen > 0 || u.shockT > 0 || u.corrode > 0) k *= 1 + this.flag('conduct'); if (u.markT > 0) k *= 1 + u.markA; if (u.corrode) k *= 1 + u.corrode * 0.03; if (u.frozen > 0) k *= 1.2; if (this.flag('killZone') && this.dir.atPortal(u)) k *= 1 + this.flag('killZone'); if (u.def?.weak === o.dt || u.boss?.weak === o.dt) k *= 1.3; else if (u.def?.tough === o.dt) k *= 0.65;
    if (this.momentum > 0.1 && !o.quiet) { k *= 1 + this.momentum * 1.2; this.momentum = 0; } if (u.type === 'nest' && this.dir.quest) k *= this.dir.quest.guard(u); if (c?.mark) { u.markA = u.markT > 0 ? Math.max(u.markA, c.mark) : c.mark; u.markT = Math.max(u.markT, 3); } if (c?.paint) this.painted = u;
    const ar = Math.max(-10, u.armor - u.corrode * 7); let v = amount * k * (1 - ar / (ar + 70)); if (u.shield > 0) { const s = Math.min(u.shield, v); u.shield -= s; u.hurtT = 0; v -= s; this.show('num', u, { y: u.r * 2 + u.y, v: s, dt: 'shield' }); }
    if (boss) v = temper(u, v); u.hp -= v; u.flash = Math.min(1, u.flash + (o.quiet ? 0.12 : 0.5)); u.hurtT = 0; if (o.arm) o.arm.dealt += v; if (v >= 0.5) this.show('num', u, { y: u.r * 2 + u.y, v, dt: o.dt, crit }); if (!u.tgt && u.goal && !o.quiet) u.tgt = me;
    if (o.knock && !boss && u.kind !== 'struct') { u.shove({ x: o.kx ?? me.x, z: o.kz ?? me.z }, (o.knock * 7) / (u.big ? 3.2 : 1)); const m = Math.hypot(u.kx, u.kz); if (m > 26) { u.kx *= 26 / m; u.kz *= 26 / m; } }
    if (o.stun && !boss) { u.stun = Math.max(u.stun, o.stun * (u.big ? 0.5 : 1)); u.wind = 0; } if (o.status) this.afflict(u, o.status, o.amt ?? 0.3, amount * k, o); const lch = (o.quiet ? 0 : st.leech) + (o.leech ?? 0) + (this.form === 'beast' && !o.quiet ? 0.02 : 0); if (lch) this.leech(v * lch); if (o.ally && this.flag('droneLeech')) this.leech(v * this.flag('droneLeech'));
    if (!o.quiet) {
      const R = this.rng; if (R.next() < this.flag('burnHit')) this.afflict(u, 'burn', 0.4, amount * k, o); if (this.flag('chillHit')) this.afflict(u, 'chill', 0.06, 0, o); if (R.next() < this.flag('corrodeHit')) this.afflict(u, 'corrode', 1, amount, o); if (R.next() < this.flag('shockHit')) this.chain(u, u, 3, amount * 0.35, { dt: 'arc', arm: o.arm, quiet: true });
      if (u.shockT > 0 && u.shockCd <= 0) { u.shockCd = 0.35; const q = this.other(u, 5); if (q) { this.fx.push({ k: 'arc', pts: [u.x, u.z, q.x, q.z], dt: 'arc' }); this.hit(q, amount * 0.35, { dt: 'arc', arm: o.arm, quiet: true }); } } if (crit && this.flag('critChain')) { let n = this.flag('critChain'); this.beside(u, 4, (q) => { if (n-- > 0) this.hit(q, amount * k * 0.5, { dt: o.dt, arm: o.arm, quiet: true }); }); }
      if (o.ally && this.flag('liveDrones') && R.next() < 0.3) this.chain(u, u, 2, amount * 0.6, { dt: 'arc', arm: o.arm, quiet: true }); if (this.flag('thermalShock') && u.burnT > 0 && (u.chill > 0.2 || u.frozen > 0) && u.shockCd <= 0) { u.shockCd = 0.8; this.blastQuiet(u, 2.6, u.burnD * 5 + amount, { dt: 'therm', arm: o.arm }); this.show('boom', u, { r: 2.2, dt: 'cryo' }); }
    }
    const ex = (tough ? 0 : 1) * Math.max(o.execute ?? 0, this.flag('execute')); if (u.hp > 0 && ex && u.hp < u.max * ex) u.hp = 0; if (u.hp <= 0) this.slay(u, o); return v;
  }
  /** What hits and kills give back to the mech, up to as much as it can still take. */
  private leech(v: number) { if (this.leechCap <= 0) return; const h = Math.min(this.leechCap, v); this.leechCap -= h; this.heal(h, true); }
  /** The living aliens around one of them. */
  private beside(u: Unit, r: number, fn: (q: Unit, d: number) => void) { this.foes.each(u, r, (q) => { const d = dist(q, u); if (q !== u && !q.dead && d < r) fn(q, d); }); }
  /** The closest one to jump to from an alien. */
  private other(u: Unit, r: number, skip?: (q: Unit) => boolean) { return this.least(u, r, r, (q) => (q === u || skip?.(q) ? r : dist(q, u))); }
  afflict(u: Unit, s: Status, amt: number, dmg: number, o: HitOpt) {
    const k = u.kind === 'boss' ? 0.2 : u.big ? 0.45 : 1; if (u.kind === 'struct' && s !== 'burn' && s !== 'corrode') return;
    if (s === 'burn') { u.burnT = 3 * (1 + this.st.dur); u.burnD = Math.max(u.burnD, Math.min(u.burnD + dmg * amt * 0.5, dmg * amt * 3)); u.arm = o.arm ?? u.arm; } else if (s === 'chill') { if (u.frozen > 0) return; u.chill = Math.min(1, u.chill + amt * k); if (u.chill >= 0.999) { u.frozen = (1.3 + (o.freeze ?? 0)) * (u.big ? 0.6 : 1) * (u.kind === 'boss' ? 0.5 : 1); u.chill = 0; u.wind = 0; this.sfx('frost', u, 0.25); } } else if (s === 'shock') u.shockT = 3 * (1 + this.st.dur); else { u.corrode = Math.min(8, u.corrode + amt); u.corrodeT = 5 * (1 + this.st.dur); u.arm = o.arm ?? u.arm; }
  }
  blast({ x, z }: Spot, r: number, dmg: number, o: HitOpt, quietFx = false) { const pull = quietFx ? 0 : Math.max(this.flag('undertow') ? 5 : 0, (o.arm?.cur.suck ?? 0) * 6); if (pull) this.pullTo({ x, z }, r * 1.7, pull); this.foes.each({ x, z }, r + REACH, (u) => { if (Math.hypot(u.x - x, u.z - z) - u.r <= r) this.hit(u, dmg, { ...o, blast: true, kx: x, kz: z }); }); if (!quietFx) this.boom({ x, z }, r, o.dt, Math.min(1, 0.3 + r * 0.12)); }
  blastQuiet(at: Spot, r: number, dmg: number, o: HitOpt) { this.blast(at, r, dmg, { ...o, quiet: true, knock: 0 }, true); }
  pullTo({ x, z }: Spot, r: number, f: number) { this.foes.each({ x, z }, r, (u) => { if (u.kind !== 'foe') return; const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz); if (d > r || d < 0.6) return; const k = (f * 1.5) / (u.big ? 2.5 : 1); u.kx = clamp(u.kx + (dx / d) * k, -18, 18); u.kz = clamp(u.kz + (dz / d) * k, -18, 18); }); }
  chain({ x, z }: Spot, t: Unit, jumps: number, dmg: number, o: HitOpt): Spot { const pts = [x, z], seen: Unit[] = []; let u: Unit | null = t; for (let i = 0; u && i <= jumps; i++) { pts.push(u.x, u.z); seen.push(u); this.hit(u, dmg * Math.pow(0.92, i), o); u = this.other(u, 6.5, (q) => q.invuln > 0 || seen.includes(q)); } if (pts.length > 2) this.fx.push({ k: 'arc', pts, dt: o.dt }); return { x: pts[pts.length - 2], z: pts[pts.length - 1] }; }

  private slay(u: Unit, o: HitOpt) {
    if (u.dead) return; u.dead = true; const a = o.arm ?? u.arm; this.show('die', u, { y: u.y, type: u.type, r: u.r * (u.elite ? 1.2 : 1), faction: u.def?.faction ?? u.boss?.faction, elite: u.elite }); this.sfx(u.big ? 'diebig' : 'die', u, u.big ? 0.7 : 0.3); if (u.kind === 'struct') { this.dir.fell(u); return; } if (u.kind === 'boss') { this.dir.bossDown(u); return; }
    this.kills++; const c = (k: string) => this.inc(k); c('kill.' + u.type); if (u.def) c('faction.' + u.def.faction); c('dt.' + o.dt); if (u.elite) c('elite'); if (a) { a.kills++; c('kind.' + a.def.kind); for (const t of a.tags) c('tag.' + t); } if (o.ally) c('summons'); if (u.burnT > 0) c('status.burn'); if (u.chill > 0.05 || u.frozen > 0) c('status.chill'); if (u.corrode > 0) c('status.corrode'); if (this.dir.atPortal(u)) c('portal');
    this.drop('xp', u, u.xp); const R = this.rng; const luck = 1 + this.meta.kits; if (u.elite) { this.drop('kit', { x: u.x + 1, z: u.z }, 25); for (let i = 0; i < 3; i++) this.loot(u, 3); } else { if (R.next() < 0.0035 * luck * (u.big ? 6 : 1)) this.drop('kit', u, 20); if (R.next() < (u.big ? 0.3 : 0.022)) this.loot(u, 1); } if (this.magnetT <= 0) { this.magnetT = R.range(90, 130); this.drop('magnet', u, 1); }
    // What the mech makes of it
    const w = a?.cur; if (a && w) { a.fed = Math.min(1, a.fed + 0.03); if (w.refund) for (const b of this.abs) b.cd = Math.max(0, b.cd - w.refund); if (w.bang && !o.bang) { const r = 2.6 * this.area(a); this.blastQuiet(u, r, this.dmgOf(a) * (w.kind === 'turret' ? 2.2 : w.rate) * w.bang, { ...opt(a), knock: 0, bang: true }); this.show('boom', u, { r: r * 0.8, dt: w.dt }); } }
    for (const b of this.abs) if (b.tricks.has('clock')) b.cd = Math.max(0, b.cd - 0.2); const kh = this.flag('killHeal'); if (kh) this.leech((this.me.max * kh) / 100);
    const cb = this.flag('corpseBoom'); if (cb && !u.elite) this.blastQuiet(u, 2.8, u.max * cb + 4, { dt: 'bio', arm: a }); if (this.flag('shatter') && (u.chill > 0.05 || u.frozen > 0)) { this.blastQuiet(u, 3, this.level() * 5 + u.max * 0.12, { dt: 'cryo', arm: a }); this.show('boom', u, { r: 1.8, dt: 'cryo' }); } if (this.flag('wildfire') && u.burnT > 0) this.beside(u, 4, (q) => { q.burnT = 3; q.burnD = Math.max(q.burnD, u.burnD * 0.85); q.arm = a; }); if (this.flag('plague') && u.corrode > 0) this.beside(u, 4, (q) => { q.corrode = Math.max(q.corrode, u.corrode * 0.7); q.corrodeT = 5; q.arm = a; });
    const kr = this.flag('killRefund'); if (kr) for (const b of this.abs) b.cd = Math.max(0, b.cd - kr); if (this.flag('frenzy')) this.addBuff('frenzy', 5, 1, 12); const rmp = this.buff('rampage'); if (rmp) rmp.t = Math.min(rmp.max, rmp.t + 0.12);
    const rs = this.flag('raise') + (o.raise ?? 0); if (rs && !u.elite && u.def && R.next() < rs) this.raise(u, a); if (o.ally && this.flag('freeDrone') && R.next() < this.flag('freeDrone')) { let n = 0; for (const q of this.units) if (q.tag === 'free' && !q.dead) n++; if (n < 6) this.ally('drone', u, null, { dmg: 5 * this.hard.hp ** 0.6, rate: 1.7, reach: 11, life: 20, tag: 'free' }); }
    for (const f of u.affixes) { if (f === 'volatile') this.circle(u, 4.2, 1, 'therm', () => this.enemyBlast(u, 4.2, u.dmg * 1.6, 'therm')); else if (f === 'splitting') for (let i = 0; i < 4; i++) { const s = this.litter(u, 1); s.kx = R.range(-9, 9); s.kz = R.range(-9, 9); } }
    this.dir.slain(u);
  }
  private loot(at: Spot, n: number) { const m = this.rng.pick(this.def.yields); this.drop('mat', this.near(at, 1.5), n, m); }
  drop(kind: Drop['kind'], { x, z }: Spot, v: number, mat?: Mat) { if (kind === 'xp' && this.drops.length > 240) { let b: Drop | null = null, bd = 1e9; for (const d of this.drops) { if (d.kind !== 'xp') continue; const q = Math.hypot(d.x - x, d.z - z); if (q < bd) { bd = q; b = d; } } if (b) { b.v += v; return; } } this.drops.push({ kind, mat, x, z, px: x, pz: z, v, t: 0, pull: 0 }); }
  raise(u: Unit, a: Arm | null) { let n = 0; for (const q of this.units) if (q.type === 'thrall' && !q.dead && q.tag !== 'royal') n++; if (n >= 14) return; const k = 1 + this.flag('thrallPower'); this.ally('thrall', u, a, { hp: Math.max(60, u.max * 0.6) * k, dmg: (6 + u.dmg * 0.8) * this.hard.hp ** 0.5 * k, reach: 1.4, life: 24 * (1 + this.st.dur), speed: 6.5, r: 0.65, scale: u.big ? 1.35 : 1 }); this.inc('raised'); this.ring(u, 1.5, 'bio'); }
  level() { return this.draft?.level ?? 1; }

  /* ───────── being hurt ───────── */
  /** A hostile blast: hits the player, allies and buildings alike. */
  enemyBlast({ x, z }: Spot, r: number, dmg: number, dt: DmgType, from?: Unit, fx = true) { const p = { x, z, r }; if (this.gap(p, this.me) <= 0) this.hurtMe(dmg, from, true); this.allies.each({ x, z }, r + 1, (a) => { if (this.gap(p, a) <= 0) this.hurtAlly(a, dmg); }); for (const b of this.dir.buildings) if (this.gap(p, b) <= 0) this.hurtAlly(b, dmg * 0.6); if (fx) this.boom(p, r, dt, 0.7); }
  strike(from: Unit, t: Unit, dmg: number) { if (t === this.me) { if (this.hurtMe(dmg, from) && from.affixes.includes('vampiric')) from.hp = Math.min(from.max, from.hp + from.max * 0.06); } else this.hurtAlly(t, dmg); }
  hurtAlly(u: Unit, dmg: number) { if (u.dead || u.invuln > 0) return; u.hp -= dmg * (1 - u.armor / (u.armor + 70)) * (u.solid >= 0 ? SIEGE : 1); u.flash = 1; u.hurtT = 0; if (u.hp <= 0) { u.dead = true; if (u.kind === 'struct') this.dir.lostBuilding(u); else { this.show('die', u, { y: u.y, type: u.type, r: u.r, faction: 'husk' }); this.endAlly(u); } } }
  /** An ally that has gone down or run its time. */
  endAlly(u: Unit) { const a = u.arm; if (u.type === 'decoy' && a?.cur.boom) this.blast(u, (a.cur.splash ?? 4) * this.area(a), this.dmgOf(a, a.cur.boom), { dt: 'therm', arm: a, ally: u }); else if (a?.cur.kami) this.burst(u, a, a.cur.kami); else if (this.flag('droneExplode')) this.blast(u, 3, (u.dmg * 3 + 12) * (1 + this.st.summon) * (a ? a.pow * (1 + a.bonus) : 1), { dt: 'therm', arm: a, ally: u }); }
  /** A machine or a thrall blowing itself up. */
  burst(u: Unit, a: Arm, k: number) { u.dead = true; this.blast(u, (a.cur.size && a.cur.size > 1 ? 4 : 3.1) * this.area(a), this.dmgOf(a) * k * (1 + this.st.summon), { ...opt(a), blast: true, ally: u, knock: 1 }); }
  hurtMe(raw: number, from?: Unit, blast = false): boolean {
    const me = this.me, st = this.st; if (me.dead || this.over || me.invuln > 0 || this.dash?.ghost || this.buff('phase') || this.buff('seal')) return false; if (this.form === 'sky' && !blast && from && !from.flying) return false;
    if (this.rng.next() < Math.min(0.6, st.dodge)) { this.show('text', me, { text: 'Dodged', color: '#cfe8ff' }); return false; } let k = 1 - me.armor / (me.armor + 80); k *= 1 - Math.min(0.6, st.resist); if (this.buff('brace')) k *= 0.55; if (this.still > 1 && this.flag('bunker')) k *= 0.7; if (from && this.flag('clinch') && this.gap(me, from) < 5) k *= 0.85; if (this.form === 'siege') k *= 0.7; if (this.flag('lastStand') && me.hp < me.max * 0.35) k *= 0.7; if (this.dash) k *= 0.5;
    let v = raw * k; this.hurtT = 0; if (me.shield > 0) { const s = Math.min(me.shield, v); me.shield -= s; v -= s; this.inc('shielded', s); this.fx.push({ k: 'block' }); if (me.shield <= 0) { this.sfx('shieldbreak'); if (this.flag('shieldBurst')) this.blast(me, 5.5, 30 + this.level() * 14, { dt: 'arc', knock: 2 }); } }
    if (from && !blast) { if (st.thorns) this.hit(from, raw * st.thorns * (2 + this.level() * 0.25), { dt: 'kin', quiet: true }); } if (this.flag('retaliate') && this.ready('step', 0.6)) { const f = this.foesNear(me, 7); if (f) this.chain(me, f, 4, 14 + this.level() * 7, { dt: 'arc' }); }
    if (this.flag('counter') && this.ready('counter', 1)) { this.blast(me, 5 * this.area(), 40 + this.level() * 18, { dt: 'kin', knock: 2 }); } if (v <= 0.01) return true; me.hp -= v; this.hurt += v; this.inc('hurt', v); this.strain(v / me.max); me.flash = 1; this.show('hurt', { x: from?.x ?? me.x, z: from?.z ?? me.z }, { v: v / me.max }); this.show('num', me, { y: 3, v, dt: 'player' }); if (me.hp < me.max * 0.15) this.low = true;
    if (me.hp < me.max * 0.25 && this.flag('autoSeal') && !this.seal) { this.seal = 1; this.addBuff('seal', 4); this.sfx('holy'); this.ring(me, 5, 'gold'); } if (me.hp <= 0 && this.flag('phoenix') && !this.phoenix) { this.phoenix = 1; me.hp = me.max * 0.4; me.invuln = 2; this.blast(me, 9, 120 + this.level() * 40, { dt: 'therm', status: 'burn', amt: 0.4, knock: 4 }); this.banner('Phoenix core', 'That was the free one', 'info'); }
    if (me.hp <= 0) { me.hp = 0; me.dead = true; this.over ||= 'dead'; this.fx.push({ k: 'down' }); this.shake(1); this.sfx('mechdown'); } return true;
  }
  /** Once every so often: true if it has been that long since the last time. */
  private ready(k: keyof World['timers'], wait: number) { if (this.t < this.timers[k]) return false; this.timers[k] = this.t + wait; return true; }
  private struck: Arm | null = null; private struckT = 0;
  /** Whatever gets through to the hull also wears down a weapon, the same one for a while. Few weapons take more each; many share it. */
  private strain(k: number) { const up = this.arms.filter((a) => !a.broken); if (!up.length) return; if (!this.struck || this.struck.broken || this.t > this.struckT) { this.struck = this.rng.pick(up); this.struckT = this.t + 9; } const a = this.struck, was = a.hp; a.hp -= k * STRAIN(this.me.hp / this.me.max) * (1 - this.meta.wear); if (a.hp <= 0) this.wreck(a); else if (a.hp < FAILING && was >= FAILING) { this.banner(`${a.name} is failing`, 'Stand still for a moment to repair it', 'bad'); this.sfx('alarm', undefined, 0.7); } }
  /** A weapon that breaks keeps its upgrades and limps on at a quarter of its strength. */
  private wreck(a: Arm) { a.hp = 0; a.broken = true; this.inc('partbroke'); this.fx.push({ k: 'broke', slot: a.slot }); this.shake(0.8); this.sfx('shieldbreak'); this.sfx('bigboom', this.me); this.banner(`${a.name} is broken`, 'It barely works. Stand still to repair it.', 'bad'); }
  /** The weapon being repaired: whenever the mech stands still, the one in the worst shape. */
  fixing: Arm | null = null;
  private repair(dt: number) { this.fixing = this.still < SETTLE || this.dash ? null : this.arms.reduce<Arm | null>((b, a) => (a.hp < 1 && (!b || a.hp < b.hp) ? a : b), null); if (this.fixing) this.mended(this.fixing, REPAIR * dt); }
  private mended(a: Arm, v: number) { if (a.mend(v)) { this.banner(`${a.name} is working again`, undefined, 'good'); this.sfx('attach'); this.ring(this.me, 3, 'gold'); } }
  heal(v: number, quiet = false) { const me = this.me; if (me.dead) return; v *= 1 + this.st.healing; const h = Math.min(v, me.max - me.hp); if (h > 0) { me.hp += h; this.healed += h; this.inc('healed', h); if (!quiet && h >= 1) this.show('num', me, { y: 2.6, v: h, dt: 'heal' }); if (this.low && me.hp > me.max * 0.5) { this.low = false; this.inc('close'); } } if (this.flag('retribution')) { this.retri += v; } }
  guard(v: number) { const me = this.me; const cap = this.build.shield * (1 + this.st.shieldPct) + me.max * 0.5; if (me.shield < cap) me.shield = Math.min(cap, me.shield + v * (1 + this.st.shieldPct)); }

  /* ───────── moving ───────── */
  /** The spot a distance from the mech, the way it is going. */
  along(d: number): Spot { const { me, lastMove: m } = this; return { x: me.x + m.x * d, z: me.z + m.z * d }; }
  /** Straight line move the way the stick points, or last pointed. `hop` goes over everything. */
  startDash(dist: number, speed: number, o: Partial<Dash> = {}) {
    const me = this.me, m = this.lastMove; let d = dist; if (o.hop) { while (d > 1.5 && !this.obs.free(this.along(d), me.r * 0.9)) d -= 0.4; } const dur = d / speed; this.dash = { vx: m.x * speed, vz: m.z * speed, t: 0, dur, hop: 0, ghost: false, dmg: 0, r: 0.6, dt: 'kin', stun: 0, hits: new Set(), ...o }; me.face = Math.atan2(m.x, m.z); if (this.flag('dashBlast') && !o.hop) { this.dash.dmg += 30 + this.level() * 12; this.dash.r = Math.max(1.4, this.dash.r); }
  }
  private stepMe(i: Input) {
    const me = this.me; me.invuln = Math.max(0, me.invuln - DT); me.flash = Math.max(0, me.flash - DT * 5); this.hurtT += DT; if (me.dead) { me.vx = me.vz = 0; return; } const l = Math.hypot(i.mx, i.mz), g = this.build.grip; if (l > 0.15) { this.lastMove.x = i.mx / l; this.lastMove.z = i.mz / l; }
    const fly = this.form === 'sky' || !!this.dash?.hop, brace = !!this.buff('brace'); const tr = fly ? '' : terrainAt(this.map, me), bad = tr && !brace && !g.includes(tr) ? tr : ''; this.terrain = bad; const soft = this.flag('sureFooted') ? 0.5 : 1;
    let sp = me.speed * (1 + this.st.speedPct - this.build.stats.speedPct); sp *= 1 + this.boost('speed') + (this.form === 'beast' ? 0.25 : this.form === 'sky' ? 0.6 : this.form === 'siege' ? -0.5 : 0); if (bad === 'sand') sp *= 1 - 0.32 * soft; else if (bad === 'mud') sp *= 1 - 0.4 * soft; else if (bad === 'lava') { sp *= 1 - 0.1 * soft; if (Math.floor(this.t * 2) !== Math.floor((this.t - DT) * 2)) this.hurtMe(me.max * 0.022 * soft + 2, undefined, true); }
    let crowd = 0; if (!fly && !this.buff('skitter') && !this.buff('phase')) this.foes.each(me, me.r + 2.2, (u) => { if (!u.dead && !u.flying && dist(u, me) < u.r + me.r + 0.15) crowd += u.big ? 2 : 1; }); if (!this.flag('trample')) sp *= 1 - Math.min(0.45, crowd * 0.055); else if (crowd && this.still === 0 && this.ready('trample', 0.3)) { this.foes.each(me, me.r + 3, (u) => { if (!u.dead && !u.flying && dist(u, me) < u.r + me.r + 0.5) this.hit(u, (24 + this.level() * 11) * this.flag('trample') * (1 + this.st.dmg), { dt: 'kin', knock: 1.4, stun: 0.3 }); }); }
    const d = this.dash; if (d) { d.t += DT; const k = Math.min(1, d.t / d.dur); me.vx = d.vx; me.vz = d.vz; me.y = d.hop ? Math.sin(k * Math.PI) * d.hop : 0; if (d.dmg) this.foes.each(me, me.r + d.r + REACH, (u) => { if (u.dead || d.hits.has(u.id) || d.hop || dist(u, me) > u.r + me.r + d.r) return; d.hits.add(u.id); this.hit(u, d.dmg, { dt: d.dt, knock: 2.2, stun: d.stun }); }); if (d.trail && this.ready('trail', 0.07)) this.pool(me, 1.5, d.trail, null, 'therm', 3); if (k >= 1) { this.dash = null; me.y = 0; me.vx *= 0.35; me.vz *= 0.35; this.obs.resolve(me, me.r); d.land?.(); } }
    else { const slick = bad === 'ice'; const k = 1 - Math.exp(-DT * (slick ? 1.5 / soft : l > 0.05 ? 15 : 20)); me.vx += (i.mx * sp * (slick ? 1.08 : 1) - me.vx) * k; me.vz += (i.mz * sp * (slick ? 1.08 : 1) - me.vz) * k; const ty = this.form === 'sky' ? 2.6 : 0; me.y += (ty - me.y) * Math.min(1, DT * 7); if (me.y < 0.02) me.y = 0; }
    me.move(DT); if (!(fly || this.buff('phase')) ) this.obs.resolve(me, me.r); else { const m = this.map.half - me.r; me.x = clamp(me.x, -m, m); me.z = clamp(me.z, -m, m); }
    const mv = Math.hypot(me.x - me.px, me.z - me.pz); this.inc('move', mv); if (mv > DT * 1.2) { this.still = 0; if (this.flag('momentum')) this.momentum = Math.min(1, this.momentum + mv * 0.07); this.tilt = Math.min(1, this.tilt + DT / 6); } else { this.still += DT; if (this.still > 0.35) this.tilt = Math.max(0, this.tilt - DT * 2.5); } if (l > 0.15 && !d) me.face = turn(me.face, Math.atan2(i.mx, i.mz), DT * 11);
    // Upkeep
    const st = this.st; me.max = this.hullMax(); me.armor = st.armor; me.maxShield = this.build.shield * (1 + st.shieldPct - this.build.stats.shieldPct) + (st.shield - this.build.stats.shield); this.leechCap = Math.min(me.max * 0.05, this.leechCap + me.max * 0.05 * DT); if (st.repair) this.heal(st.repair * DT, true); if (this.hurtT > 4 && me.shield < me.maxShield) me.shield = Math.min(me.maxShield, me.shield + me.maxShield * 0.25 * DT); else if (me.shield > me.maxShield + 0.1 && this.hurtT > 8) me.shield -= me.maxShield * 0.02 * DT;
    this.onPad = this.gap(me, this.base) < 3.6; me.hp = Math.min(me.hp, me.max); this.magnetT -= DT; this.poised = me.shield > 0 ? this.flag('poiseAll') + this.arms.reduce((q, a) => q + (a.def.kind === 'ward' || a.def.kind === 'mender' ? a.cur.poise ?? 0 : 0), 0) : 0; if (this.painted?.dead) this.painted = null; this.repair(DT); if (this.onPad && this.hurtT > 2.5 && me.hp < me.max) this.heal(me.max * 0.05 * (1 + this.meta.pad) * DT, true); if (this.retri >= 12) { const r = this.retri; this.retri = 0; this.blastQuiet(me, 5.5, r * 1.2 + this.level() * 3, { dt: 'therm', status: 'burn', amt: 0.3 }); this.ring(me, 5.5, 'gold'); }
    if ((this.flag('trail') || this.buff('overdrive')) && mv > 0.02 && this.ready('trail', 0.28)) this.pool(me, 1.5, 8 + this.level() * 5, null, 'therm', 3);
    for (const b of this.buffs) { b.t -= DT; if (b.t <= 0 && b.id === 'phase') this.obs.resolve(me, me.r); } this.buffs = this.buffs.filter((b) => b.t > 0); if (this.form && !this.buff('form')) { this.form = ''; if (!this.obs.free(me, me.r)) { const p = this.spotNear(me, me.r); me.x = p.x; me.z = p.z; } }
    const T = this.timers, L = this.level(); if (this.flag('sealLoop') && (T.seal -= DT) <= 0) { T.seal = 20; this.addBuff('seal', 3); this.sfx('holy'); }
    if ((T.scan -= DT) <= 0) { T.scan = 0.5; const m = this.flag('autoMark'); if (m) { const u = this.least(me, 20, 0, (q) => (dist(q, me) < 20 ? -q.hp : 0)); if (u) { u.markT = Math.max(u.markT, 1); u.markA = Math.max(u.markA, m); } } let n = this.flag('escort'); if (n) { for (const u of this.units) if (u.tag === 'escort') { n--; u.dmg = 12 * this.hard.hp ** 0.62; } for (; n > 0; n--) this.ally('drone', me, null, { tag: 'escort', scale: 1.6, rate: 1.7, reach: 12, dmg: 12 * this.hard.hp ** 0.62 }); } }
    if (this.flag('autoNova') && (T.nova -= DT) <= 0) { T.nova = 8; this.blast(me, 7 * this.area(), 25 + L * 12, { dt: 'cryo', status: 'chill', amt: 0.6 }, true); this.ring(me, 7, 'cryo'); this.sfx('frost', me, 0.6); } const mt = this.flag('meteor'); if (mt && (T.meteor -= DT) <= 0) { T.meteor = 7 / mt; const f = this.randomFoe(me, 18); if (f) this.meteor(f, 3.6, 90 + L * 40); } const cs = this.flag('castStorm'); if (cs && (T.storm -= DT) <= 0) { T.storm = 3; for (let i = 0; i < cs; i++) { const f = this.randomFoe(me, 13); if (f) { this.bolt(f, 'arc', 0.6); this.hit(f, 20 + L * 10, { dt: 'arc' }); } } this.sfx('zap', me, 0.5); }
  }
  hullMax() { return this.build.hull * (1 + this.st.hullPct) / (1 + this.build.stats.hullPct); }
  private meteor({ x, z }: Spot, r: number, dmg: number) { r *= this.area(); this.circle({ x, z }, r, 0.75, 'therm', () => this.blast({ x, z }, r, dmg, { dt: 'therm', status: 'burn', amt: 0.3 }), { team: 0 }); this.lob({ x: x - 7, z: z - 6 }, { x, z }, 0.75, -1, { y: 22, dmg: 0, style: 'meteor', o: { dt: 'therm' }, team: 2 }); }

  private stepShots() {
    const flak = this.flag('flak') ? 7 : 0; for (const q of this.shots) {
      q.px = q.x; q.pz = q.z; q.py = q.y; if (this.stop > 0 && q.team === 1) continue; q.age += DT; q.life -= DT; if (q.life <= 0) { q.dead = true; continue; }
      const L = q.lob; if (L) { L.t += DT; const k = Math.min(1, L.t / L.T); q.x = L.sx + (L.tx - L.sx) * k; q.z = L.sz + (L.tz - L.sz) * k; q.y = L.h < 0 ? 22 * (1 - k) + 0.3 : 2 * (1 - k) + 0.3 + Math.sin(k * Math.PI) * L.h; if (k >= 1) { q.dead = true; if (q.team === 0) { this.blast(q, q.splash, q.dmg, q.o); this.crack(q, -1); if (q.pool) this.pool(q, q.splash * 0.85, q.dmg * q.pool, q.o.arm ?? null, q.dt); } else if (q.team === 1) this.enemyBlast(q, q.splash, q.dmg, q.dt, q.from); } continue; }
      if (q.homing || q.seek) { if (!q.homing || q.homing.dead || q.homing.vis <= 0) q.homing = q.team === 0 ? this.foesNear(q, 9) : null; const h = q.homing; if (h) { const sp = Math.hypot(q.vx, q.vz), a = turn(Math.atan2(q.vx, q.vz), toward(q, h), DT * q.turn * (1 + q.age * 1.5)); q.vx = Math.sin(a) * sp; q.vz = Math.cos(a) * sp; } }
      const nx = q.x + q.vx * DT, nz = q.z + q.vz * DT, w = q.homing || q.seek ? -1 : this.obs.blocked(nx, nz); if (w >= 0) { if (q.team === 1) { const b = this.dir.buildings.find((u) => u.solid === w && !u.dead); if (b) this.hurtAlly(b, q.dmg); } else { const b = this.dir.targets.find((u) => u.solid === w && !u.dead); if (b) this.hit(b, q.dmg, q.o); else if (q.splash) this.blast(q, q.splash, q.dmg, q.o); this.crack(q, -1); } this.show('hit', q, { y: q.y, dt: q.dt }); q.dead = true; continue; } q.x = nx; q.z = nz;
      if (q.team === 1) { // hostile
        if (flak && this.t > this.nearT && dist(q, this.me) < flak) { this.nearT = this.t + 0.16; q.dead = true; this.show('beam', this.me, { x2: q.x, z2: q.z, dt: 'kin', w: 0.1 }); this.show('hit', q, { y: q.y, dt: 'kin' }); continue; }
        const me = this.me, r = 0.22 * q.size; if (!me.dead && dist(q, me) < me.r + r && me.y < 2) { if (this.dash?.ghost || this.buff('phase')) continue; this.hurtMe(q.dmg, q.from); q.dead = true; } else this.allies.each(q, 1.5, (a) => { if (!q.dead && !a.flying && a.invuln <= 0 && dist(q, a) < a.r + r) { q.dead = true; this.hurtAlly(a, q.dmg); } }); if (q.dead) { this.show('hit', q, { y: q.y, dt: q.dt }); if (q.splash) this.enemyBlast(q, q.splash, q.dmg * 0.6, q.dt, q.from); } continue;
      }
      const r = 0.2 + 0.14 * q.size, step = Math.hypot(q.vx, q.vz) * DT; let best: Unit | null = null, bd = 1e9; const mx = (q.x + q.px) / 2, mz = (q.z + q.pz) / 2; this.foes.each({ x: mx, z: mz }, step / 2 + r + REACH, (u) => { if (u.dead || u.vis <= 0 || q.hit.includes(u.id) || u.solid >= 0 && u.team === 0) return; const dx = q.x - q.px, dz = q.z - q.pz, l2 = dx * dx + dz * dz || 1, k = clamp(((u.x - q.px) * dx + (u.z - q.pz) * dz) / l2), d = Math.hypot(q.px + dx * k - u.x, q.pz + dz * k - u.z); if (d < u.r + r && k < bd) { bd = k; best = u; } });
      const u = best as Unit | null; if (!u) continue; if (u.invuln > 0) { q.dead = true; continue; } q.hit.push(u.id); if (q.splash) this.blast(q, q.splash, q.dmg, q.o); else { this.hit(u, q.dmg, { ...q.o, kx: q.px - q.vx, kz: q.pz - q.vz }); this.show('hit', q, { y: q.y, dt: q.dt }); } if (q.pull && u.kind === 'foe') u.shove(this.me, (-q.pull * 7) / (u.big ? 3 : 1)); if (q.pool && !q.lob) this.pool(q, Math.max(1.4, q.splash * 0.8), q.dmg * q.pool, q.o.arm ?? null, q.dt); this.crack(q, u.id); if (q.pierce-- > 0) { if (q.seek) q.homing = null; } else if (!q.bounce || !this.hop(q)) q.dead = true;
    } this.shots = this.shots.filter((q) => !q.dead);
  }
  /** Breaks a shot into its fragments, at the first thing it meets. */
  private crack(q: Shot, id: number) { if (!q.split) return; const seek = q.seek; this.shards(q, q.split, q.dmg * 0.4, q.o, { hit: id < 0 ? [] : [id], splash: q.splash * 0.55, style: seek && !q.splash ? 'orb' : 'shot', ...(seek ? { seek, turn: 9, life: 0.9 } : {}) }); q.split = 0; }
  /** Sends a shot on to the next alien it has not hit yet. */
  private hop(q: Shot) { const u = this.least(q, 8, 8, (p) => (p.open && !q.hit.includes(p.id) ? dist(p, q) : 8)); if (!u) return false; const d = dist(u, q), sp = Math.max(18, Math.hypot(q.vx, q.vz)), l = d || 1; q.vx = ((u.x - q.x) / l) * sp; q.vz = ((u.z - q.z) / l) * sp; q.life = (d + 1.5) / sp; q.age = 0; q.pierce = 0; q.bounce!--; return true; }
  /** Nothing comes to a mech that keeps its distance, except when a magnet is picked up. */
  private stepDrops() {
    const me = this.me, reach = PICKUP * (1 + this.st.magnet); for (const d of this.drops) { d.px = d.x; d.pz = d.z; d.t += DT; const dx = me.x - d.x, dz = me.z - d.z, q = Math.hypot(dx, dz); if (!d.pull && !me.dead && q < (d.kind === 'kit' ? (me.hp < me.max * 0.92 || this.arms.some((a) => a.hp < 0.7) ? reach : 0) : reach)) d.pull = 6; if (d.pull) { d.pull = Math.min(34, d.pull + DT * 46); d.x += (dx / (q || 1)) * d.pull * DT; d.z += (dz / (q || 1)) * d.pull * DT; if (q < me.r + 0.5) { d.v = -d.v; this.take(d.kind, -d.v, d.mat); } } }
    this.drops = this.drops.filter((d) => d.v > 0 && (d.kind !== 'kit' || d.t < 90 || d.pull));
  }
  private take(kind: Drop['kind'], v: number, mat?: Mat) { this.fx.push({ k: 'pick', kind, mat, v }); if (kind === 'xp') { this.draft.gain(v); if (this.flag('zapPick') && this.ready('zap', 0.12)) { const f = this.randomFoe(this.me, 12); if (f) this.chain(this.me, f, 2, 24 + this.level() * 9, { dt: 'arc' }); } } else if (kind === 'mat') this.mats[mat!] = (this.mats[mat!] ?? 0) + v; else if (kind === 'kit') { this.heal(this.me.max * (v / 100)); for (const a of this.arms) this.mended(a, 0.25); this.sfx('repair'); } else for (const d of this.drops) if (d.kind === 'xp') d.pull = Math.max(d.pull, 8); }

  /* ───────── one step ───────── */
  step(i: Input) {
    this.t += DT; for (const u of this.units) { u.px = u.x; u.pz = u.z; u.py = u.y; u.pface = u.face; } const me = this.me; me.px = me.x; me.pz = me.z; me.py = me.y; me.pface = me.face; this.foes.clear(); this.allies.clear(); this.alive = 0; for (const u of this.units) { if (u.team === 1) { this.foes.add(u); if (u.kind === 'foe') this.alive++; } else if (u.kind === 'ally') this.allies.add(u); }
    if (this.over) { this.endT += DT; if (this.over !== 'won') i = idle(); } this.scaleTo(this.t); this.stepMe(i); if (!this.silent()) { for (let k = 0; k < 4; k++) if (i.ab[k]) useAbility(this, k); this.draft.input(i); } stepAbilities(this); if (!me.dead) stepWeapons(this, DT); this.stepShots();
    for (const z of this.zones) { if (this.stop > 0 && z.team === 1) continue; z.t += DT; if (z.follow) { z.x = z.follow.x; z.z = z.follow.z; } z.acc += DT; if (z.acc >= z.every && z.t <= z.dur) { z.acc -= z.every; z.fn(z); } if (z.t >= z.dur) z.end?.(z); } this.zones = this.zones.filter((z) => z.t < z.dur);
    if (this.stop > 0) this.stop -= DT; for (const q of this.teles) { if (this.stop > 0 && q.team === 1) continue; if (q.follow) { if (q.follow.dead) { q.t = 1e9; q.fn = () => { }; } q.x = q.follow.x; q.z = q.follow.z; } q.t += DT; if (q.t >= q.dur) q.fn(); } this.teles = this.teles.filter((q) => q.t < q.dur);
    if ((this.flowT -= DT) <= 0) { this.flowT = 0.2; this.nav.flow(me, this.toMe); } stepAllies(this, DT); if (this.stop <= 0) { stepFoes(this, DT); stepBoss(this, DT); } else for (const u of this.units) if (u.team === 1) u.vx = u.vz = 0; this.stepDrops(); this.dir.step(DT); this.units = this.units.filter((u) => !u.dead);
  }
}
