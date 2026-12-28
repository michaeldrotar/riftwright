import { useEffect, useState } from 'preact/hooks';
import { BOSSES, bossesOf, type BossPattern } from '../data/bosses';
import { AFFIXES, ENEMIES, ENEMY_LIST } from '../data/enemies';
import { MAP, MAPS, MAX_THREAT, payOf, type MapDef, type QuestType } from '../data/maps';
import { MATS } from '../data/materials';
import { PARTS } from '../data/parts';
import { FRONTS, SPEAKERS, type Line } from '../data/story';
import type { EnemyDef, Faction } from '../data/types';
import { BOSS_HULL, QUEST_AT, RUN, SURGE_AT } from '../sim/director';
import { CHAMPIONS, QUEST_TIME, mainFaction, summoned } from '../sim/quests';
import { REPAIR, SETTLE, STRAIN, hardness } from '../sim/world';
import { LIMP, WORKING } from '../sim/weapons';
import { SPECIAL_AT, TUNE_EVERY, nextStop, tunings } from '../data/upgrades';
import { DMG, Icon, MatIcon, count } from '../ui/kit';
import { QUEST_ICON } from '../ui/minimap';
import { Card, Facts, Part, Perk, Portrait, Ref, Refs, Section, clock, n1, pc, useSeen } from './bits';
import { crowd, frontsOf } from './links';
import { scene, survey, type Survey } from './shots';
import { HABITS, PATTERNS, QUESTS } from './words';

const FACTION: Record<Faction, string> = { brood: 'The Brood', husk: 'The Husk', choir: 'The Choir' };
const KINDS = Object.keys(QUESTS) as QuestType[];
const from = (m: number) => (m ? `from ${clock(m * 60)}` : 'from the start');

/* ───────── a run ───────── */
function Ladder({ slots }: { slots: number }) {
  const stops = SPECIAL_AT.slice(0, slots); return <li><b>{slots === 1 ? 'At first' : `${slots - 1} rank${slots > 2 ? 's' : ''} of Second Fitting`}</b><span class="x-ladder">{Array.from({ length: 32 }, (_, i) => { const s = nextStop(i, stops), hit = s.at === i + 1; return <i key={i} class={hit ? (s.tune ? 'tune' : 'major') : ''}>{hit ? i + 1 : ''}</i>; })}</span></li>;
}
export function Run() {
  const at = (s: number) => ({ left: `${(s / RUN) * 100}%` }), mins = [0, 5, 10, 15, 20];
  return <Section id="run" title="How a run works" grid="x-stack">
    <Card><h3>Twenty minutes</h3><div class="x-time"><div class="x-line" />{QUEST_AT.map((q, i) => <span key={q} class="quest" style={at(q)}><Icon n="scroll-unfurled" /><b>Quest {i + 1}</b>{clock(q)}</span>)}{SURGE_AT.map((q) => <span key={q} class="surge" style={at(q)}><b>Surge</b>{clock(q)}</span>)}<span class="last" style={at(RUN)}><Icon n="horned-skull" /><b>Boss</b>{clock(RUN)}</span></div>
      <p>Each run draws four of the front's quests. The farm always opens with Defend. A surge more than doubles the stream for 24 s.</p></Card>
    <Card><h3>What a part gets as it levels</h3><p>Every upgrade you take is one level in that part. The number of major upgrades it can hold starts at one, and Workshop training raises it to {SPECIAL_AT.length}. After the last one, every {TUNE_EVERY}th level brings a smaller tuning, for as long as you keep investing.</p>
      <ul class="x-ladders">{[1, 2, 3].map((n) => <Ladder key={n} slots={n} />)}</ul><p class="x-key"><i class="major" /> Major upgrade: changes how the part works <i class="tune" /> Tuning: for example “{tunings(PARTS.rivetgun.weapon!)[0].text}”</p></Card>
    <Card><h3>Damage and repair</h3><Facts of={[['Wear', `Hits wear down one weapon at a time, ${Math.round(STRAIN(0) / STRAIN(1))} times faster once the hull is below 60%`], ['Broken', `Keeps its upgrades and its ability, but works at ${pc(LIMP)} speed for ${pc(LIMP)} damage`], ['Repair', `Stand still. After ${SETTLE} s the mech repairs its most worn weapon, ${pc(REPAIR)} each second`], ['Back to work', `${n1(WORKING / REPAIR)} s for a broken weapon to work properly again, ${n1(1 / REPAIR)} s until it is sound`], ['Canisters', 'Repair canisters mend weapons too. The base only repairs the hull']]} /></Card>
    <Card><h3>How hard each front gets</h3><div class="x-scroll"><table><thead><tr><th>Alien hull, next to the farm at 0:00</th>{mins.map((m) => <th key={m}>{clock(m * 60)}</th>)}<th>Damage at 20:00</th><th>Pay</th></tr></thead><tbody>{MAPS.map((d) => <tr key={d.id}><th><Ref to={'front-' + d.id}>{d.name}</Ref></th>{mins.map((m) => <td key={m}>×{n1(hardness(d, 1, m * 60).hp)}</td>)}<td>×{n1(hardness(d, 1, RUN).dmg)}</td><td>×{payOf(d, 1).toFixed(2)}</td></tr>)}</tbody></table></div>
      <p>That is threat 1. By the end of a run, threat {MAX_THREAT} multiplies alien hull by about {n1(hardness(MAPS[7], MAX_THREAT, RUN).hp / hardness(MAPS[7], 1, RUN).hp)}, damage by {n1(hardness(MAPS[0], MAX_THREAT, RUN).dmg / hardness(MAPS[0], 1, RUN).dmg)} and pay by {n1(payOf(MAPS[0], MAX_THREAT))}.</p></Card>
  </Section>;
}

/* ───────── fronts ───────── */
const Say = ({ l }: { l: Line }) => <p class="x-say"><b style={{ color: SPEAKERS[l.who]?.color }}>{SPEAKERS[l.who]?.name ?? l.who}</b> {l.text}</p>;
function Views({ d }: { d: MapDef }) {
  const [ref, seen] = useSeen(), [seed, reseed] = useState(7), [v, set] = useState<Survey | null>(null), [play, live] = useState(''), [bad, fail] = useState(false); useEffect(() => { let on = true; const no = (e: unknown) => { console.error(e); fail(true); }; if (seen) { survey(d.id, seed).then((x) => on && set(x), no); scene(d.id, seed).then((x) => on && live(x), no); } return () => { on = false; }; }, [seen, seed]);
  const at = (p: { x: number; z: number }) => ({ left: `${((p.x + v!.half) / (v!.half * 2)) * 100}%`, top: `${((p.z + v!.half) / (v!.half * 2)) * 100}%` });
  const wait = <span class="x-wait">{bad ? 'This picture could not be drawn' : 'Drawing the map'}</span>;
  return <div class="x-views" ref={ref}>
    <figure class="x-plan">{v ? <><img src={v.plan} alt={`${d.name} from above`} />{v.portals.map((p, i) => <i key={'p' + i} class="portal" style={at(p)} />)}{v.sites.map((p, i) => <i key={'s' + i} class="site" style={at(p)} />)}<i class="base" style={at(v.base)}><Icon n="house" /></i></> : wait}</figure>
    <figure>{v ? <img src={v.wide} alt={`${d.name} from the south`} /> : wait}</figure><figure>{play ? <img src={play} alt={`A fight at ${d.name}`} /> : wait}</figure>
    <p class="x-key"><i class="base" /> {d.base} <i class="portal" /> Where portals can open <i class="site" /> Where quests can take place {v && <span class="dim">{v.half * 2} m across</span>}{d.id === 'farm' ? <span class="dim">The farm is always laid out like this.</span> : <button type="button" class="btn plain" onClick={() => reseed((s) => s + 1)}><Icon n="card-random" /><span>Deal another layout</span></button>}</p>
  </div>;
}
function Front({ d }: { d: MapDef }) {
  const t = FRONTS[d.id], all = crowd(d), H = hardness(d, 1, RUN), main = mainFaction(d);
  return <Card id={'front-' + d.id} class="x-front"><header><h3>{d.name}</h3><p>{t.tagline}</p></header><Views d={d} />
    <Facts of={[['Difficulty', `${d.difficulty} of ${MAPS.length}`], ['Your job', d.stance === 'defend' ? `Defend the ${d.base.toLowerCase()}` : 'Assault: four anchors stand on the field, and each one you break weakens the boss'], ['Opens', d.needs ? <>After a win at <Ref to={'front-' + d.needs}>{MAP[d.needs].name}</Ref></> : 'From the start'], ['Aliens', Object.keys(d.factions).map((f) => FACTION[f as Faction]).join(', ')], ['Difficult ground', d.terrain.join(', ') || 'None'], ['Portals', d.portals[0] === d.portals[1] ? `${d.portals[0]} at a time` : `${d.portals[0]} at a time, ${d.portals[1]} by the end`], ['Base radar', d.radar > 900 ? 'Sees everything' : `${d.radar} m`], ['Good for', <>{d.yields.map((m) => <span key={m} class="x-mat"><MatIcon m={m} />{MATS[m].name}</span>)}</>], ['Pay', `×${payOf(d, 1).toFixed(2)} Valor and Insight`]]} />
    <div class="x-cols"><Part title="Aliens" note="share of what comes, by the end"><ul class="x-crowd">{[false, true].map((big) => <li key={String(big)} class="x-group"><h5>{big ? 'Big ones, one at a time' : 'The stream'}</h5><ul>{all.filter((x) => x.big === big).map((x) => <li key={x.id}><Portrait k={'alien:' + x.id} icon="alien-bug" /><Ref to={'alien-' + x.id}>{x.def.name}</Ref><small>{from(x.from)}</small><span class="x-bar"><i style={{ width: pc(x.share) }} /></span><em>{x.share < 0.01 ? '<1%' : pc(x.share)}</em></li>)}</ul></li>)}</ul></Part>
      <div><Part title="Quests" note="four in each run"><ul class="x-quests">{d.quests.map((q) => { const x = t.quests[q]!; return <li key={q}><Icon n={QUEST_ICON[q]} /><div><b>{x.name}</b> <Ref to={'quest-' + q}>{QUESTS[q].name}</Ref><p>{x.goal}</p>{q === 'champion' && <p class="dim">The champion is a {CHAMPIONS[main].map((c, i) => <>{i > 0 && ' or a '}<Ref to={'alien-' + c}>{ENEMIES[c].name}</Ref></>)}.</p>}{q === 'ritual' && <p class="dim">Fail, and an elite <Ref to={'alien-' + summoned(d)}>{ENEMIES[summoned(d)].name}</Ref> steps out.</p>}</div></li>; })}</ul></Part>
        <Part title="Bosses" note="the first until you beat it, then any but the last one you met"><ul class="x-bosses">{bossesOf(d.id).map((b) => <li key={b.id}><Portrait k={'alien:' + b.id} icon="horned-skull" /><div><Ref to={'boss-' + b.id}>{b.name}</Ref><small>{b.title}</small><small>{count(BOSS_HULL * H.hp)} hull</small></div></li>)}</ul></Part></div></div>
    <details><summary>What you hear on the radio</summary><p>{t.brief}</p><Say l={t.open} />{d.quests.map((q) => { const x = t.quests[q]!; return <div key={q}><h5>{x.name}</h5><Say l={x.start} /><Say l={x.win} /><Say l={x.fail} /></div>; })}</details></Card>;
}
export const Fronts = () => <Section id="fronts" title="Fronts" count={MAPS.length} grid="x-stack" lead="Every map, with the aliens, quests and bosses that belong to it. Pictures are drawn by the game itself.">{MAPS.map((d) => <Front key={d.id} d={d} />)}</Section>;

/* ───────── aliens ───────── */
const Marks = ({ e }: { e: Pick<EnemyDef, 'weak' | 'tough'> }) => <p class="marks">{e.weak && <span class="up"><Icon n="broken-shield" />Weak to {DMG[e.weak]}</span>}{e.tough && <span class="bad"><Icon n="checked-shield" />Resists {DMG[e.tough]}</span>}</p>;
/** Every place a quest puts an alien, apart from the usual stream. */
const roles = (id: string): [QuestType, string, MapDef[]][] => { const on = (q: QuestType, f: (d: MapDef) => boolean) => MAPS.filter((d) => d.quests.includes(q) && f(d)); return ([['champion', 'The champion', on('champion', (d) => CHAMPIONS[mainFaction(d)].includes(id))], ['ritual', 'The five singers', on('ritual', () => id === 'acolyte')], ['ritual', 'Comes out of a failed ritual', on('ritual', (d) => summoned(d) === id)], ['runner', 'The runner', on('runner', () => id === 'runner')]] as [QuestType, string, MapDef[]][]).filter((x) => x[2].length); };
const Alien = ({ e }: { e: EnemyDef }) => { const at = frontsOf(e.id), jobs = roles(e.id), led = Object.values(BOSSES).filter((b) => b.minions.includes(e.id)); return <Card id={'alien-' + e.id}><div class="x-head"><Portrait k={'alien:' + e.id} icon="alien-bug" class="big" alt={e.name} /><div><h3>{e.name}</h3><p class="dim">{FACTION[e.faction]}{e.big && ', big'}{e.flying && ', flies'}</p><p>{e.desc}</p><Marks e={e} /></div></div>
  <Facts of={[['Behavior', HABITS[e.ai]], ['Hull', e.hp], ['Damage', e.dmg ? `${e.dmg} ${DMG[e.dt]}` : 'None'], ['Speed', `${e.speed} m/s`], ['Reach', e.range ? `${e.range} m` : ''], ['Attacks every', e.dmg ? `${e.atkCd} s, with ${e.windup} s of warning` : ''], ['Armor', e.armor ?? ''], ['Front shield', e.frontShield ? `Stops ${pc(e.frontShield)} from the front` : '']]} />
  {at.length > 0 && <Part title="Fronts"><Refs>{at.map((x) => <Ref key={x.map.id} to={'front-' + x.map.id} note={from(x.from)}>{x.map.name}</Ref>)}</Refs></Part>}
  {jobs.length > 0 && <Part title="In quests">{jobs.map(([q, text, maps]) => <p key={text} class="x-role">{text}: <Ref to={'quest-' + q} icon={QUEST_ICON[q]}>{QUESTS[q].name}</Ref> {maps.map((d) => <Ref key={d.id} to={'front-' + d.id}>{d.name}</Ref>)}</p>)}</Part>}
  {led.length > 0 && <Part title="Called by"><Refs>{led.map((b) => <Ref key={b.id} to={'boss-' + b.id}>{b.name}</Ref>)}</Refs></Part>}</Card>; };
export const Aliens = () => <Section id="aliens" title="Aliens" count={ENEMY_LIST.length} lead="Numbers are for the farm at 0:00. Ordinary aliens in the stream have about a third less hull.">{ENEMY_LIST.map((e) => <Alien key={e.id} e={e} />)}
  <Card class="wide"><h3>Elites</h3><p>Any alien can come as an elite: bigger, with nine times the hull (four for big ones), 35% more damage and one of these.</p><ul class="x-perks">{AFFIXES.map((a) => <Perk key={a.id} icon="crowned-skull" color={a.color} name={a.name} text={a.desc} />)}</ul></Card></Section>;

/* ───────── bosses ───────── */
const ENTER = { rift: 'Steps out of a rift', dig: 'Breaks out of the ground', drop: 'Falls from the sky' };
const Moves = ({ of }: { of: BossPattern[] }) => <Refs>{of.map((p, i) => <a key={p + i} class="x-ref" href={'#pattern-' + p} title={PATTERNS[p][1]}><span>{PATTERNS[p][0]}</span></a>)}</Refs>;
export const Bosses = () => <Section id="bosses" title="Bosses" count={Object.keys(BOSSES).length} lead="Three for each front. A boss changes its attacks at two thirds and at one third of its hull.">{Object.values(BOSSES).map((b) => { const d = MAP[b.front], H = hardness(d, 1, RUN); return <Card key={b.id} id={'boss-' + b.id}><div class="x-head"><Portrait k={'alien:' + b.id} icon="horned-skull" class="big" alt={b.name} /><div><h3>{b.name}</h3><p class="dim">{b.title}</p><p><Ref to={'front-' + b.front}>{d.name}</Ref></p><Marks e={b} /></div></div>
  <Facts of={[['Hull', count(BOSS_HULL * H.hp)], ['Damage', `${Math.round(b.dmg * H.dmg)} ${DMG[b.dt]}`], ['Armor', b.armor], ['Speed', `${n1(b.speed * 1.25)} m/s${b.flying ? ', flying' : ''}`], ['Arrives', ENTER[b.enter]]]} />
  <Part title="Attacks"><ol class="x-phases">{b.phases.map((p, i) => <li key={i}><b>{i + 1}</b><Moves of={p} /></li>)}</ol></Part><Part title="Calls"><Refs>{b.minions.map((m) => <Ref key={m} to={'alien-' + m}>{ENEMIES[m].name}</Ref>)}</Refs></Part>
  <details><summary>What you hear on the radio</summary>{[b.warn, b.intro, b.phase2, b.phase3, b.down].map((l, i) => <Say key={i} l={l} />)}</details></Card>; })}
  <Card class="wide"><h3>Boss attacks</h3><ul class="x-perks">{(Object.keys(PATTERNS) as BossPattern[]).map((p) => { const by = Object.values(BOSSES).filter((b) => b.phases.some((x) => x.includes(p))); return <Perk key={p} id={'pattern-' + p} icon="earth-crack" name={PATTERNS[p][0]} text={<>{PATTERNS[p][1]} <span class="dim">{by.length ? by.map((b) => b.name).join(', ') : 'Not used by any boss'}</span></>} />; })}</ul></Card></Section>;

/* ───────── quests ───────── */
export const Quests = () => <Section id="quests" title="Quests" count={KINDS.length} lead="A won quest pays with a power for the whole mech. A quest has its own name and story on each front.">{KINDS.map((q) => { const x = QUESTS[q], at = MAPS.filter((d) => d.quests.includes(q)); return <Card key={q} id={'quest-' + q}><div class="x-head"><span class="pic big"><Icon n={QUEST_ICON[q]} /></span><div><h3>{x.name}</h3><p>{x.rule}</p>{x.fail && <p class="dim">Failed: {x.fail}</p>}</div></div><Facts of={[['Time', clock(QUEST_TIME[q])]]} />
  <Part title="Fronts"><ul class="x-where">{at.map((d) => <li key={d.id}><Ref to={'front-' + d.id}>{d.name}</Ref><b>{FRONTS[d.id].quests[q]!.name}</b><span>{FRONTS[d.id].quests[q]!.goal}</span></li>)}</ul></Part></Card>; })}</Section>;
