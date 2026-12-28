import { ABILITIES } from '../data/abilities';
import { PARTS } from '../data/parts';
import { SYNERGIES, SYNERGY_NEED, type Trait } from '../data/synergies';
import { FRAME_POWERS, type FramePower } from '../data/frames';
import { ABILITY_TRICKS, ABILITY_UPS, KIND_UPS, ODDS, POWER_COLOR, ABILITY_TUNES, RARITY, SPECIAL_AT, SPECIAL_COLOR, STAT_UPS, SYNERGY_COLOR, TUNE_COLOR, WEAPON_UPS, abilityTricks, abilityUpValue, nextStop, sharedSpecials, statValue, tunings, upName, weaponUpValue, type AbilityTrick, type AbilityUpKey, type Rarity, type WeaponUpKey } from '../data/upgrades';
import { describe, statText } from '../data/flags';
import type { Flags, Special, StatKey } from '../data/types';
import type { Slotted } from './abilities';
import type { Input, World } from './world';
import type { Arm } from './weapons';

/** An upgrade on offer. `icon` is the part or stat it improves, `mark` the kind of improvement. */
export interface Card {
  key: string; type: 'stat' | 'weapon' | 'ability' | 'synergy' | 'special' | 'tune' | 'power'; rarity: Rarity; color: string; tag: string; title: string; line: string; icon: string; mark?: string; slot?: string;
  /** Progress toward what the part gets next: levels it has, and where its major upgrades are. */
  pips?: { have: number; add: number; stops: number[] }; next?: string; apply: (w: World) => void;
}
/** level: one upgrade for one part or stat. special: how a part works. tune: a smaller extra for a part that holds all the major upgrades it can. power: a quest reward, for the mech itself. */
export type Ask = { kind: 'level' } | { kind: 'power' } | { kind: 'special' | 'tune'; slot: string };
export interface Offer { ask: Ask; cards: Card[]; /** The part a major upgrade or tuning is for. */ name?: string }
const pc = (v: number) => `${Math.round(v * 100)}%`;
const PLURAL: Record<string, string> = { gun: 'shot', lob: 'shell', homing: 'missile', turret: 'turret', mines: 'mine', orbit: 'blade', beam: 'beam', strike: 'strike' };
export const xpNeed = (lv: number) => 3 + lv * 8 + lv * lv * 1.15;
/** Turns kills into choices. Offers wait in a queue; nothing pauses. */
export class Draft {
  level = 1; xp = 0; need = xpNeed(1); queue: Ask[] = []; offer: Offer | null = null; rerolls: number; active: string[] = []; powers: FramePower[] = []; picks = new Map<string, { name: string; icon: string; color: string; n: number }>(); lastPick = -9; shown = 0;
  /** Levels at which a part takes a major upgrade, for as many as the builder can fit. */
  stops: number[];
  constructor(private w: World) { this.rerolls = 3 + w.meta.rerolls; this.stops = SPECIAL_AT.slice(0, 1 + w.meta.fittings); for (let i = 0; i < w.meta.startPicks; i++) this.queue.push({ kind: 'level' }); }
  gain(v: number) { const w = this.w; this.xp += v; while (this.xp >= this.need) { this.xp -= this.need; this.level++; this.need = xpNeed(this.level); this.queue.push({ kind: 'level' }); w.fx.push({ k: 'level', n: this.level }); w.sfx('levelup'); } }
  /** A quest reward goes ahead of any level still waiting. */
  power() { this.queue.unshift({ kind: 'power' }); if (this.offer?.ask.kind === 'level') { this.queue.splice(1, 0, this.offer.ask); this.offer = null; } }
  input(i: Input) {
    const w = this.w; if (!this.offer && this.queue.length && w.t - this.lastPick > 0.25) this.open(this.queue.shift()!); if (!this.offer) return;
    if (i.reroll && this.canReroll) { this.rerolls--; w.sfx('reroll'); this.open(this.offer.ask, this.offer.cards.map((c) => c.key)); return; } const c = this.offer.cards[i.pick]; if (c && w.t - this.shown >= 0.15) this.take(c);
  }
  private open(ask: Ask, avoid: string[] = []) { const w = this.w, cards = this.deal(ask, avoid); if (!cards.length) return; this.offer = { ask, cards, name: 'slot' in ask ? cards[0].tag : undefined }; this.shown = w.t; }
  take(c: Card) { const w = this.w; this.offer = null; this.lastPick = w.t; c.apply(w); const name = c.type === 'weapon' || c.type === 'ability' ? c.tag : c.title, p = this.picks.get(name); if (p) p.n++; else this.picks.set(name, { name, icon: c.icon, color: c.type === 'weapon' || c.type === 'ability' || c.type === 'stat' ? '#e9e0c9' : c.color, n: 1 }); w.sfx(c.rarity >= 2 ? 'boon' : 'attach'); w.fx.push({ k: 'ring', x: w.me.x, z: w.me.z, r: 2.6, dt: 'gold' }); }
  get canReroll() { return this.rerolls > 0 && !!this.offer && !('slot' in this.offer.ask); }
  /** One more level in a part. Reaching a stop brings up its major upgrades next, or its tuning once it can hold no more of them. */
  grow(p: Arm | Slotted) { if (p.n === 15) this.w.inc('mastered'); const s = nextStop(p.n - 1, this.stops); if (p.n === s.at) this.queue.unshift({ kind: s.tune ? 'tune' : 'special', slot: p.slot }); }
  /** Common more often than rare, rare more often than epic; a good eye and a long run both help. */
  private rarity(): Rarity { const w = this.w, k = 1 + w.meta.luck + w.t / 2400; return w.rng.weighted([0, 1, 2, 3] as const, (r) => ODDS[r] * (r ? k : 1)); }
  private deal(ask: Ask, avoid: string[] = []): Card[] {
    const w = this.w; if (ask.kind === 'special') { const a = w.arms.find((x) => x.slot === ask.slot); if (a) return armSpecials(w, a).map((s) => specialCard(a, s)); const b = w.abs.find((x) => x.slot === ask.slot); return b ? abilityTricks(b.def).filter((t) => !b.tricks.has(t)).slice(0, 3).map((t) => trickCard(b, t)) : []; }
    if (ask.kind === 'tune') { const a = w.arms.find((x) => x.slot === ask.slot); if (a) return w.rng.shuffle([...tunings(a.def)]).slice(0, 3).map((s) => tuneCard(a, s)); const b = w.abs.find((x) => x.slot === ask.slot); return b ? ABILITY_TUNES.filter((t) => !t.add.power || b.def.scaled.some(Boolean)).map((t) => abilityTuneCard(b, t)) : []; }
    if (ask.kind === 'power') { const fresh = (p: FramePower) => !this.powers.includes(p) && !avoid.includes('p:' + p.id), own = w.rng.shuffle(FRAME_POWERS.filter((p) => p.for === w.mech.chassis && fresh(p))), rest = w.rng.shuffle(FRAME_POWERS.filter((p) => !p.for && fresh(p))); return w.rng.shuffle([...own.slice(0, 1), ...rest].slice(0, 3)).map(powerCard); }
    const syn = this.synergies(), out: Card[] = []; if (syn.length && w.rng.chance(0.5)) out.push(synergyCard(w.rng.pick(syn))); out.push(...this.levels(3 - out.length, avoid)); return w.rng.shuffle(out);
  }
  private levels(n: number, avoid: string[]): Card[] {
    const w = this.w, out: Card[] = [], seen = new Set<string>(), own = w.abs.filter((a) => !a.arm); for (let i = 0; i < 60 && out.length < n; i++) {
      const src: { w: number; make: (r: Rarity) => Card | null }[] = [{ w: 3.4, make: (r) => statCard(w.rng.pick(STAT_UPS).k, r) }]; for (const a of w.arms) { const cast = w.abs.find((x) => x.arm === a); src.push({ w: 1.5 * (a.n ? 1.25 : 1), make: (r) => weaponCard(a, w.rng.pick(cast ? [...KIND_UPS[a.def.kind], 'cast' as const] : KIND_UPS[a.def.kind]), r, this.stops) }); } for (const a of own) src.push({ w: 0.55 * (a.n ? 1.25 : 1), make: (r) => abilityCard(a, w.rng.chance(0.5) ? 'haste' : 'power', r, this.stops) });
      const c = w.rng.weighted(src, (s) => s.w).make(this.rarity()); if (!c || seen.has(c.key) || (i < 40 && avoid.includes(c.key))) continue; seen.add(c.key); out.push(c);
    } return out;
  }
  /** Synergies the builder knows, whose two parts have both had enough put into them. */
  private synergies() { const w = this.w, have = new Map<Trait, Set<string>>(); const put = (t: Trait, id: string) => { let s = have.get(t); if (!s) have.set(t, (s = new Set())); s.add(id); }; for (const a of w.arms) if (a.n >= SYNERGY_NEED) for (const t of armTraits(a)) put(t, a.slot); for (const a of w.abs) if (a.n >= SYNERGY_NEED) for (const t of abilityTraits(a)) put(t, a.slot); return SYNERGIES.filter((s) => { if (this.active.includes(s.id) || !w.pilot.synergies.includes(s.id)) return false; const A = have.get(s.a), B = have.get(s.b); return !!A && !!B && [...A].some((x) => [...B].some((y) => x !== y)); }); }
}
export const armTraits = (a: Pick<Arm, 'cur' | 'def'>): Trait[] => { const c = a.cur, t: Trait[] = []; if (c.dt === 'therm' || c.status === 'burn') t.push('burn'); if (c.dt === 'cryo' || c.status === 'chill') t.push('chill'); if (c.dt === 'arc' || c.status === 'shock') t.push('arc'); if (c.dt === 'bio' || c.status === 'corrode') t.push('corrode'); if (c.dt === 'void') t.push('void'); if (c.splash || c.kind === 'nova' || c.boom) t.push('blast'); if (c.kind === 'gun') t.push('gun'); if (c.kind === 'melee' || c.kind === 'orbit') t.push('melee'); if (c.kind === 'beam') t.push('beam'); if (c.kind === 'drone' || c.kind === 'turret') t.push('drones'); if (c.raise) t.push('raise'); if (c.kind === 'ward' || c.shield) t.push('shield'); if (c.kind === 'mender' || c.heal) t.push('heal'); if (c.kind === 'mines') t.push('mines'); return t; };
const HEAL = ['selfrepair', 'nanitecloud', 'divineseal', 'siphon'], RAISE = ['armydead', 'dominate'], BOOM = ['barrage', 'novaburst', 'leap', 'quake'];
export const abilityTraits = (a: Pick<Slotted, 'def' | 'id'>): Trait[] => { const t: Trait[] = []; if (a.def.kind === 'mobility') t.push('dash'); if (a.def.kind === 'form') t.push('form'); if (HEAL.includes(a.id)) t.push('heal'); if (RAISE.includes(a.id)) t.push('raise'); if (a.id === 'golem' || a.id === 'rally') t.push('drones'); if (BOOM.includes(a.id)) t.push('blast'); if (a.def.dt === 'therm') t.push('burn'); if (a.def.dt === 'arc') t.push('arc'); if (a.def.dt === 'void') t.push('void'); if (a.id === 'divineseal') t.push('shield'); return t; };

function statCard(k: StatKey, r: Rarity): Card { const u = STAT_UPS.find((x) => x.k === k)!, v = statValue(u, r); return { key: 'stat:' + k, type: 'stat', rarity: r, color: RARITY[r].color, tag: 'Whole mech', title: u.name, line: statText(k, v), icon: u.icon, apply: (w) => { const me = w.me, before = w.hullMax(); w.st[k] += v; if (k === 'hullPct') { me.max = w.hullMax(); me.hp += me.max - before; } } }; }
const pips = (n: number, stops: number[]) => { const { at, tune } = nextStop(n, stops); return { pips: { have: n, add: 1, stops }, next: n + 1 === at ? (tune ? 'Then choose a tuning' : 'Then choose a major upgrade') : `${tune ? 'Tuning' : 'Major upgrade'} in ${at - n - 1} more` }; };
function weaponCard(a: Arm, k: WeaponUpKey, r: Rarity, stops: number[]): Card | null {
  const u = WEAPON_UPS[k]; if (r < (u.min ?? 0) || (k === 'count' && a.cur.count! < 3)) return null; const v = weaponUpValue(k, r), one = PLURAL[a.def.kind]; const line = k === 'count' ? `+${v} ${one}${v > 1 ? 's' : ''}` : u.whole ? `+${v} ${u.name}` : `+${pc(v)} ${upName(a.def.kind, k)}`;
  return { key: `w:${a.slot}:${k}`, type: 'weapon', rarity: r, color: RARITY[r].color, tag: a.name, title: a.name, line, icon: a.icon, mark: u.icon, slot: a.slot, ...pips(a.n, stops), apply: (w) => { a.add(k, v); w.draft.grow(a); } };
}
function abilityCard(a: Slotted, k: AbilityUpKey, r: Rarity, stops: number[]): Card { if (k === 'power' && !a.def.scaled.some(Boolean)) k = 'haste'; const v = abilityUpValue(k, r); return { key: `a:${a.slot}:${k}`, type: 'ability', rarity: r, color: RARITY[r].color, tag: a.def.name, title: a.def.name, line: `+${pc(v)} ${ABILITY_UPS[k].name}`, icon: a.def.icon, mark: ABILITY_UPS[k].icon, slot: a.slot, ...pips(a.n, stops), apply: (w) => { a[k] += v; a.n++; w.draft.grow(a); } }; }
/** A weapon's own three come first. Later choices mix what is left of them with ones that suit any weapon. */
export function armSpecials(w: World, a: Arm): Special[] { const has = new Set(a.taken.map((s) => s.name)), own = (PARTS[a.part].specials ?? []).filter((s) => !has.has(s.name)); return a.taken.length ? [...own, ...w.rng.shuffle(sharedSpecials(a.def).filter((s) => !has.has(s.name)))].slice(0, 3) : own; }
const special = (key: string, name: string, icon: string, text: string, tag: string, slot: string, apply: (w: World) => void): Card => ({ key, type: 'special', rarity: 3, color: SPECIAL_COLOR, tag, title: name, line: text, icon, slot, apply: (w) => { apply(w); w.inc('milestone'); w.fx.push({ k: 'milestone', slot, name, text }); w.sfx('milestone'); } });
const tune = (tag: string, slot: string, t: { name: string; icon: string; text: string }, apply: () => void): Card => ({ key: `t:${slot}:${t.name}`, type: 'tune', rarity: 1, color: TUNE_COLOR, tag, title: t.name, line: t.text, icon: t.icon, slot, apply });
const tuneCard = (a: Arm, s: Special): Card => tune(a.name, a.slot, s, () => a.tune(s));
const abilityTuneCard = (a: Slotted, t: (typeof ABILITY_TUNES)[number]): Card => tune(a.def.name, a.slot, t, () => { a.haste += t.add.haste ?? 0; a.power += t.add.power ?? 0; });
const addFlags = (w: World, f: Flags = {}) => { for (const k in f) w.addFlag(k as keyof Flags, f[k as keyof Flags]!); };
const specialCard = (a: Arm, s: Special): Card => special(`x:${a.slot}:${s.name}`, s.name, s.icon, s.text, a.name, a.slot, (w) => { a.take(s); addFlags(w, s.flags); });
const trickCard = (a: Slotted, t: AbilityTrick): Card => { const d = ABILITY_TRICKS[t]; return special(`x:${a.slot}:${t}`, d.name, d.icon, d.text, a.def.name, a.slot, () => { a.tricks.add(t); }); };
const powerCard = (p: FramePower): Card => ({ key: 'p:' + p.id, type: 'power', rarity: 3, color: POWER_COLOR, tag: 'Whole mech', title: p.name, line: describe(p.stats, p.flags).join('. '), icon: p.icon, apply: (w) => { for (const k in p.stats) w.st[k as StatKey] += p.stats[k as StatKey]!; addFlags(w, p.flags); w.draft.powers.push(p); w.fx.push({ k: 'milestone', slot: '', name: p.name, text: describe(p.stats, p.flags).join('. ') }); w.sfx('milestone'); } });
function synergyCard(s: (typeof SYNERGIES)[number]): Card { return { key: 's:' + s.id, type: 'synergy', rarity: 3, color: SYNERGY_COLOR, tag: 'Synergy', title: s.name, line: describe(undefined, s.flags as Flags).join('. '), icon: s.icon, apply: (w) => { addFlags(w, s.flags); w.draft.active.push(s.id); w.inc('synergy'); } }; }
