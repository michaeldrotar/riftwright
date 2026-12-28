import { ABILITIES, describeAbility, weaponAbility } from '../data/abilities';
import { FAMILIES, MASTERY_NEED, TAGS } from '../data/families';
import { describe } from '../data/flags';
import { FRAME_POWERS } from '../data/frames';
import { MATS, MAT_IDS } from '../data/materials';
import { CHASSIS, CHASSIS_LIST, PARTS, PART_LIST, SLOT_LABEL, SLOT_NAME, slotType } from '../data/parts';
import { PAINTS, PROJECTS } from '../data/projects';
import { GROUPS, SKILLS, skillCost, type Tree } from '../data/skills';
import { SYNERGIES, SYNERGY_NEED, TRAIT, type Trait } from '../data/synergies';
import type { ChassisDef, PartDef, SlotType, Special, Tag, WeaponDef, WeaponKind } from '../data/types';
import { ABILITY_TRICKS, ABILITY_TUNES, ABILITY_UPS, KIND_UPS, ODDS, POWER_COLOR, RARITY, SHARED, SOFT, SPECIAL_AT, SPECIAL_COLOR, STAT_UPS, SYNERGY_COLOR, TUNE_COLOR, TUNE_EVERY, WEAPON_UPS, abilityTricks, abilityUpValue, statValue, tunings, upName, weaponUpValue, type AbilityTrick, type AbilityUpKey, type Rarity, type WeaponUpKey } from '../data/upgrades';
import { FOCUS, computeBuild, markPower } from '../game/build';
import { MAX_MARK } from '../game/model';
import { markCost, newMech } from '../game/workshop';
import { CostList, Icon, MatIcon, SLOT_ICON, count, kindOf, nameOf, taskOf, teacher, weaponLine, weaponRate } from '../ui/kit';
import { Card, Facts, FamilyRef, Part, Perk, Photo, Portrait, Ref, Refs, Section, n1, pc } from './bits';
import { SAMPLES, type Sample } from './builds';
import { FRESH, buildOf, buildsOn, buildsWith, synergiesOf, wiredOn } from './links';

const RARITIES = [0, 1, 2, 3] as Rarity[], sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const learned = (id: string) => { const t = teacher(FRESH, id); return t ? t.text : 'Known from the start'; };
const Tier = ({ n }: { n: number }) => <span class={'x-tier t' + n}>Tier {n}</span>;
const Specials = ({ of, color = SPECIAL_COLOR }: { of: readonly { name: string; icon: string; text: string }[]; color?: string }) => <ul class="x-perks">{of.map((s) => <Perk key={s.name} icon={s.icon} color={color} name={s.name} text={s.text} />)}</ul>;
const Builds = ({ of }: { of: Sample[] }) => <Refs>{of.map((s) => <Ref key={s.id} to={'build-' + s.id} note={CHASSIS[s.chassis].name}>{s.name}</Ref>)}</Refs>;
const upText = (kind: WeaponKind, k: WeaponUpKey, r: Rarity) => { const v = weaponUpValue(k, r); return WEAPON_UPS[k].whole ? `+${v}` : `+${pc(v)}`; };
const partTo = (id: string) => (id.startsWith('c:') ? 'frame-' + id.slice(2) : id.startsWith('s:') ? 'synergy-' + id.slice(2) : id.startsWith('p:') ? 'paints' : 'part-' + id);

/* ───────── frames ───────── */
function Frame({ c }: { c: ChassisDef }) {
  const b = computeBuild({ chassis: c.id, parts: newMech(c.id, '').parts }, FRESH), own = FRAME_POWERS.filter((p) => p.for === c.id), kinds = SLOTS.map(([t]) => [t, c.slots.filter((s) => s.type === t).length] as const).filter(([, n]) => n);
  return <Card id={'frame-' + c.id}><div class="x-head"><Portrait k={'chassis:' + c.id} icon="battle-mech" class="big" alt={c.name} /><div><h3>{c.name}</h3><p class="dim">{c.role} <Tier n={c.tier} /></p><p>{c.desc}</p><FamilyRef t={c.tag} /></div></div>
    <p class="x-trait">{c.trait}</p><Facts of={[['Hull', Math.round(b.hull)], ['Armor', n1(b.stats.armor)], ['Shield', b.shield ? Math.round(b.shield) : ''], ['Carries', `${b.carry}, and what its legs add`], ['Mounts', kinds.map(([t, n]) => `${n} ${SLOT_LABEL[t].toLowerCase()}${n > 1 ? 's' : ''}`).join(', ')], ['Costs', <CostList c={c.cost} />], ['Learned', learned('c:' + c.id)]]} />
    <Part title="Buttons" note="only these mounts can use their ability"><ol class="x-buttons">{c.live.map((k, i) => <li key={k}><kbd>{i + 1}</kbd>{k === 'chassis' ? <><b>{ABILITIES[c.ability!].name}</b> {describeAbility(ABILITIES[c.ability!])}</> : SLOT_NAME[k]}</li>)}</ol></Part>
    <Part title="Its own quest powers"><Specials color={POWER_COLOR} of={own.map((p) => ({ ...p, text: describe(p.stats, p.flags).join('. ') }))} /></Part><Part title="Sample builds"><Builds of={buildsOn(c.id)} /></Part></Card>;
}
export const Frames = () => <Section id="frames" title="Frames" count={CHASSIS_LIST.length} lead={<>The chassis everything is mounted on. Every weapon mount left empty makes the other weapons {pc(FOCUS)} stronger.</>}>{CHASSIS_LIST.map((c) => <Frame key={c.id} c={c} />)}</Section>;

/* ───────── sample builds ───────── */
function Build({ s }: { s: Sample }) {
  const c = CHASSIS[s.chassis], b = buildOf(s), syn = synergiesOf(s), all = Object.values(s.parts).flatMap((id) => (PARTS[id].specials ?? []).map((x) => ({ x, id })));
  return <Card id={'build-' + s.id} class="x-build"><div><Photo s={s} /><Facts of={[['Frame', <Ref to={'frame-' + c.id}>{c.name}</Ref>], ['Hull', Math.round(b.hull)], ['Shield', b.shield ? Math.round(b.shield) : ''], ['Speed', `${n1(b.speed)} m/s`], ['Damage', `about ${count(b.dps)} per second`], ['Weight', `${b.weight} of ${Math.round(b.carry)}`]]} /></div>
    <div><header><h3>{s.name}</h3><p class="dim">{c.role}, {b.title}</p></header><p>{s.idea}</p>
      <ul class="x-mounts">{c.slots.map((m) => { const p = PARTS[s.parts[m.key]], i = c.live.indexOf(m.key); return <li key={m.key}><small>{m.label}</small>{p.slot === 'mod' ? <span class="pic"><Icon n={p.icon} /></span> : <Portrait k={`${p.slot}:${p.id}`} icon={SLOT_ICON[p.slot]} />}<Ref to={'part-' + p.id}>{p.name}</Ref>{i >= 0 && (p.ability || p.weapon) && <kbd title="On a button">{i + 1}</kbd>}</li>; })}</ul>
      <Part title="Major upgrades to look for"><ul class="x-perks">{s.chase.map((n) => { const f = all.find((q) => q.x.name === n)!; return <Perk key={n} icon={f.x.icon} color={SPECIAL_COLOR} name={n} text={<>{f.x.text} <span class="dim">{PARTS[f.id].name}</span></>} />; })}</ul></Part>
      <Part title="Buttons"><ol class="x-buttons">{b.abilities.map((a) => <li key={a.slot}><kbd>{c.live.indexOf(a.slot) + 1}</kbd><span><b>{ABILITIES[a.id].name}</b> {describeAbility(ABILITIES[a.id], a.pow * (1 + b.stats.power))}</span></li>)}</ol></Part>
      {b.sets.some((x) => x.tier) && <Part title="Family bonuses"><ul class="x-perks">{b.sets.filter((x) => x.tier).map((x) => <Perk key={x.id} icon={FAMILIES[x.id].icon} color={FAMILIES[x.id].color} name={`${FAMILIES[x.id].name} ×${x.count}`} text={FAMILIES[x.id].sets.slice(0, x.tier).flatMap((q) => describe(q.stats, q.flags)).join('. ')} />)}</ul></Part>}
      {syn.length > 0 && <Part title="Synergies within reach"><Refs>{syn.map((x) => <Ref key={x.id} to={'synergy-' + x.id} icon={x.icon}>{x.name}</Ref>)}</Refs></Part>}</div></Card>;
}
export const SampleBuilds = () => <Section id="builds" title="Sample builds" count={SAMPLES.length} grid="x-wide" lead="Between them they use every part and every frame. Numbers are for a new builder: no training, no mastery, every design at Mk 1.">{SAMPLES.map((s) => <Build key={s.id} s={s} />)}</Section>;

/* ───────── parts ───────── */
const NUMBERS: [keyof WeaponDef, string, (v: number) => string][] = [['dmg', 'Damage', n1], ['rate', 'Per second', (v) => String(Math.round(v * 100) / 100)], ['range', 'Reach', (v) => `${n1(v)} m`], ['count', 'At once', n1], ['splash', 'Blast', (v) => `${n1(v)} m`], ['pierce', 'Pierces', (v) => (v > 20 ? 'everything' : n1(v))], ['chain', 'Jumps', n1], ['arc', 'Arc', (v) => `${Math.round(v * 57.3)}°`], ['make', 'Built per second', (v) => String(Math.round(v * 100) / 100)], ['dur', 'Lasts', (v) => `${n1(v)} s`], ['heal', 'Repairs', n1], ['shield', 'Shields', n1], ['boom', 'Explosion', n1], ['raise', 'Raises', pc]];
const Weapon = ({ w }: { w: WeaponDef }) => <><p>{weaponLine(w)} {weaponRate(w)}.</p><Facts of={NUMBERS.filter(([k]) => typeof w[k] === 'number' && w[k] !== 0 && !(k === 'count' && w.count === 1)).map(([k, t, f]) => [t, f(w[k] as number)])} /></>;
function Ability({ id, slot }: { id: string; slot: SlotType }) { const a = ABILITIES[id], on = wiredOn(slot); return <Part title={a.name} note={`ability, ${a.cd} s`}><p>{describeAbility(a)}</p><p class="dim">On a button in {on.length === CHASSIS_LIST.length ? 'every frame' : on.map((c) => c.name).join(', ')}.</p><p class="dim">Major upgrades: {abilityTricks(a).map((t) => ABILITY_TRICKS[t].name).join(', ')}.</p></Part>; }
function PartCard({ d }: { d: PartDef }) {
  const w = d.weapon, ab = d.ability ?? (w && weaponAbility(w)), say = describe(d.stats, d.flags);
  return <Card id={'part-' + d.id}><div class="x-head">{d.slot === 'mod' ? <span class="pic big"><Icon n={d.icon} /></span> : <Portrait k={`${d.slot}:${d.id}`} icon={SLOT_ICON[d.slot]} class="big" alt={d.name} />}<div><h3>{d.name}</h3><p>{d.tags.map((t) => <FamilyRef key={t} t={t} />)}<Tier n={d.tier} /></p><p>{d.desc}</p></div></div>
    {say.length > 0 && <p class="x-trait">{say.join('. ')}</p>}{d.grip && <p>Not slowed by {d.grip.join(', ')}.</p>}{w && <Weapon w={w} />}{ab && <Ability id={ab} slot={d.slot} />}
    {w && <><Part title="Upgrades" note="common to legendary"><ul class="x-ups">{KIND_UPS[w.kind].filter((k) => k !== 'count' || (w.count ?? 0) >= 3).map((k) => <li key={k}><Icon n={WEAPON_UPS[k].icon} />{upName(w.kind, k)} <b>{upText(w.kind, k, WEAPON_UPS[k].min ?? 0)} to {upText(w.kind, k, 3)}</b></li>)}</ul></Part>
      <Part title="Major upgrades" note={`level ${SPECIAL_AT.join(', ')}`}><Specials of={d.specials ?? []} /></Part><Part title="Tunings" note={`every ${TUNE_EVERY} levels after`}><ul class="x-ups">{tunings(w).map((t) => <li key={t.name}><Icon n={t.icon} c={TUNE_COLOR} />{t.name} <span class="dim">{t.text}</span></li>)}</ul></Part></>}
    <Facts of={[['Weight', d.weight], ['Costs', <CostList c={d.cost} />], ['Learned', learned(d.id)]]} /><Part title="Sample builds"><Builds of={buildsWith(d.id)} /></Part></Card>;
}
export const SLOTS: [SlotType, string, string][] = [['arm', 'Arms', 'Main weapons. Most of the damage starts here.'], ['shoulder', 'Shoulders', 'Second weapons: launchers, drones, turrets, mines, shields.'], ['head', 'Heads', 'Senses and command.'], ['back', 'Backs', 'Power, repair and the big abilities.'], ['legs', 'Legs', 'How fast it goes, how much it carries, which ground slows it.'], ['mod', 'Modules', 'Small and light. They work all the time.']];
export const Parts = ({ slot, title, lead }: { slot: SlotType; title: string; lead: string }) => { const all = PART_LIST.filter((p) => p.slot === slot); return <Section id={'slot-' + slot} title={title} count={all.length} lead={lead}>{all.map((d) => <PartCard key={d.id} d={d} />)}</Section>; };

/* ───────── upgrades ───────── */
const Head = () => <tr><th />{RARITIES.map((r) => <th key={r} style={{ color: RARITY[r].color }}>{RARITY[r].name}</th>)}</tr>;
const KIND_NAME: Record<WeaponKind, string> = { gun: 'Guns', melee: 'Melee', cone: 'Sprayers', beam: 'Beams', lob: 'Launchers', homing: 'Homing', chain: 'Lightning', drone: 'Drones', turret: 'Turrets', mines: 'Mines', orbit: 'Orbiting blades', nova: 'Bursts', strike: 'Strikes', well: 'Gravity wells', mender: 'Menders', ward: 'Shields' };
const WHOLE = new Set(['armor', 'shield', 'repair']);
export function Upgrades() {
  const kinds = Object.keys(KIND_UPS) as WeaponKind[], total = sum(ODDS), powers = FRAME_POWERS.filter((p) => !p.for);
  return <Section id="upgrades" title="Upgrades" grid="x-wide" lead="What a run offers you. Major upgrades that belong to one part are listed with the part.">
    <Card id="up-whole"><h3>For the whole mech</h3><div class="x-scroll"><table><thead><Head /></thead><tbody>{STAT_UPS.map((u) => <tr key={u.k}><th><Icon n={u.icon} />{u.name}<small>{describe({ [u.k]: u.v })[0].replace(/^\S+ /, '')}</small></th>{RARITIES.map((r) => <td key={r}>+{WHOLE.has(u.k) ? n1(statValue(u, r)) : pc(statValue(u, r))}</td>)}</tr>)}</tbody></table></div><p class="dim">At the start of a run {ODDS.map((o, i) => `${pc(o / total)} are ${RARITY[i].name.toLowerCase()}`).join(', ')}. Better ones turn up more often as the run goes on.</p></Card>
    <Card id="up-weapon"><h3>For one weapon</h3><div class="x-scroll"><table><thead><Head /></thead><tbody>{(Object.keys(WEAPON_UPS) as WeaponUpKey[]).map((k) => { const u = WEAPON_UPS[k]; return <tr key={k}><th><Icon n={u.icon} />{k === 'count' ? 'more shots, blades, mines' : u.name}<small>{k === 'cast' ? 'any weapon on a button' : kinds.filter((x) => KIND_UPS[x].includes(k)).map((x) => KIND_NAME[x]).join(', ')}</small></th>{RARITIES.map((r) => <td key={r}>{r < (u.min ?? 0) ? 'Never' : upText('gun', k, r)}</td>)}</tr>; })}{(Object.keys(ABILITY_UPS) as AbilityUpKey[]).map((k) => <tr key={k}><th><Icon n={ABILITY_UPS[k].icon} />ability {ABILITY_UPS[k].name}<small>Abilities of legs, heads, backs and frames</small></th>{RARITIES.map((r) => <td key={r}>+{pc(abilityUpValue(k, r))}</td>)}</tr>)}</tbody></table></div></Card>
    <Card id="up-special"><h3>Major upgrades any part can take</h3><p>Offered once a part has used up some of its own three.</p><Part title="Any weapon that does damage"><Specials of={SHARED} /></Part><Part title="Menders and shields"><Specials of={SOFT} /></Part><Part title="Abilities"><Specials of={(Object.keys(ABILITY_TRICKS) as AbilityTrick[]).map((t) => ABILITY_TRICKS[t])} /></Part></Card>
    <Card id="up-tune"><h3>Tunings</h3><p>Every {TUNE_EVERY} levels once a part holds all the major upgrades it can. The same one can be taken again.</p><Specials color={TUNE_COLOR} of={[...new Map<string, Special>(PART_LIST.flatMap((p) => (p.weapon ? tunings(p.weapon) : [])).map((t) => [t.name, t])).values(), ...ABILITY_TUNES.map((t) => ({ ...t, name: `${t.name} (abilities)` }))]} /></Card>
    <Card id="up-quest"><h3>Quest rewards</h3><p>A won quest offers three powers. One of them always belongs to your frame, as long as it has one left.</p><Part title="Any frame"><Specials color={POWER_COLOR} of={powers.map((p) => ({ ...p, text: describe(p.stats, p.flags).join('. ') }))} /></Part>
      <Part title="One frame only"><ul class="x-perks">{FRAME_POWERS.filter((p) => p.for).map((p) => <Perk key={p.id} icon={p.icon} color={POWER_COLOR} name={p.name} text={<>{describe(p.stats, p.flags).join('. ')} <a href={'#frame-' + p.for}>{CHASSIS[p.for!].name}</a></>} />)}</ul></Part></Card>
    <Card id="up-synergy"><h3>Synergies</h3><p>Give {SYNERGY_NEED} levels to each of two parts that match a pair, and the synergy can turn up as an upgrade.</p><ul class="x-perks">{SYNERGIES.map((x) => <Perk key={x.id} id={'synergy-' + x.id} icon={x.icon} color={SYNERGY_COLOR} name={x.name} text={<><T t={x.a} /> + <T t={x.b} />. {describe(undefined, x.flags).join('. ')}. <span class="dim">{learned('s:' + x.id)}</span></>} />)}</ul></Card>
    <Card id="up-mark"><h3>In the workshop: better designs</h3><p>Every frame and part design can be improved up to Mk {MAX_MARK}. Each step makes its weapons and abilities {pc(markPower(2) - 1)} stronger and adds 12% to its other numbers.</p><div class="x-scroll"><table><thead><tr><th />{Array.from({ length: MAX_MARK - 1 }, (_, i) => <th key={i}>Mk {i + 2}</th>)}</tr></thead><tbody>{[1, 2, 3, 4].flatMap((t) => [PART_LIST.find((p) => p.tier === t && p.slot === 'arm')!.id, 'c:' + CHASSIS_LIST.filter((c) => c.tier === t).pop()!.id].map((id) => <tr key={id}><th>Tier {t} {id.startsWith('c:') ? 'frame' : 'part'}<small>such as {nameOf(id)}</small></th>{Array.from({ length: MAX_MARK - 1 }, (_, i) => <td key={i}><CostList c={markCost({ ...FRESH, marks: { [id]: i + 1 } }, id)!} /></td>)}</tr>))}</tbody></table></div></Card>
  </Section>;
}
const T = ({ t }: { t: Trait }) => <span class="x-t"><Icon n={TRAIT[t].icon} />{TRAIT[t].name}</span>;

/* ───────── growth ───────── */
const Family = ({ t }: { t: Tag }) => { const f = FAMILIES[t], parts = PART_LIST.filter((p) => p.tags.includes(t)); return <Card id={'family-' + t}><div class="x-head"><span class="pic big"><Icon n={f.icon} c={f.color} /></span><div><h3 style={{ color: f.color }}>{f.name}</h3><p>{f.blurb}</p></div></div>
  <Part title="Mounted together"><Facts of={f.sets.map((x) => [`${x.need} parts`, describe(x.stats, x.flags).join('. ')])} /></Part>
  <Part title="Mastery"><ol class="x-steps">{f.mastery.map((m, i) => { const id = m.bp ?? (m.synergy ? 's:' + m.synergy : null); return <li key={i}><b>{i + 1}</b>{id ? <>{kindOf(id)}: <Ref to={partTo(id)}>{nameOf(id)}</Ref></> : m.family ? `${f.name} parts ${pc(m.family)} stronger` : `Every mech: ${describe(m.stats).join(', ')}`}<small>{MASTERY_NEED[i]} points</small></li>; })}</ol></Part>
  <Part title="Parts" note={String(parts.length)}><Refs>{parts.map((p) => <Ref key={p.id} to={'part-' + p.id}>{p.name}</Ref>)}</Refs></Part><Part title="Frames"><Refs>{CHASSIS_LIST.filter((c) => c.tag === t).map((c) => <Ref key={c.id} to={'frame-' + c.id}>{c.name}</Ref>)}</Refs></Part></Card>; };
export const Families = () => <Section id="families" title="Families" count={TAGS.length} lead="Parts of one family help each other. Each part earns its families a point of mastery for every minute it fights.">{TAGS.map((t) => <Family key={t} t={t} />)}</Section>;

const PURSE: Record<Tree, string> = { combat: 'Combat training, paid with Valor', workshop: 'Workshop training, paid with Insight' };
const rank = (n: number) => Array.from({ length: n }, (_, i) => i);
export const Training = () => <Section id="training" title="Training" count={SKILLS.length} grid="x-wide" lead="Bought between runs and kept for good.">{(Object.keys(GROUPS) as Tree[]).map((t) => <Card key={t}><h3>{PURSE[t]}</h3>{GROUPS[t].map((g) => <Part key={g.id} title={g.name} note={g.blurb}><ul class="x-perks">{SKILLS.filter((s) => s.tree === t && s.group === g.id).map((s) => <Perk key={s.id} icon={s.icon} name={s.name} text={<>{s.text.replace('{1}', rank(s.max).map((i) => n1(s.per * (i + 1))).join(' / '))}. <span class="dim">{rank(s.max).map((i) => skillCost(s, i)).join(', ')}{s.req && `, after ${SKILLS.find((x) => x.id === s.req)!.name}`}</span></>} />)}</ul></Part>)}</Card>)}</Section>;

export const Unlocks = () => <Section id="unlocks" title="Unlocks" count={PROJECTS.length} grid="x-wide" lead="Long-term goals. Each one teaches a design, a synergy or a paint, and pays Insight.">
  {[15, 30, 50, 80].map((v, i) => <Card key={v}><h3>Tier {i + 1}<small>{v} Insight each</small></h3><ul class="x-goals">{PROJECTS.filter((p) => p.insight === v).map((p) => <li key={p.id}><Ref to={partTo(p.teaches)}>{nameOf(p.teaches)}</Ref><small>{kindOf(p.teaches)}</small><span>{taskOf(p.id)}</span></li>)}</ul></Card>)}
  <Card><h3>Materials</h3><ul class="x-perks">{MAT_IDS.map((m) => <li key={m} class="x-perk"><MatIcon m={m} /><span><b>{MATS[m].name}</b> {MATS[m].source}</span></li>)}</ul></Card>
  <Card id="paints"><h3>Paints</h3><ul class="x-paints">{PAINTS.map((p) => <li key={p.id}><span>{[p.a, p.b, p.c].map((c) => <i key={c} style={{ background: c }} />)}</span><b>{p.name}</b><small>{learned('p:' + p.id)}</small></li>)}</ul></Card></Section>;
