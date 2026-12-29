import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BOSSES } from '../data/bosses';
import { ENEMY_LIST } from '../data/enemies';
import { TAGS } from '../data/families';
import { MAPS } from '../data/maps';
import { CHASSIS_LIST, PART_LIST } from '../data/parts';
import { PROJECTS } from '../data/projects';
import { SKILLS } from '../data/skills';
import { Icon } from '../ui/kit';
import { SAMPLES } from './builds';
import { Families, Frames, Parts, SLOTS, SampleBuilds, Training, Unlocks, Upgrades } from './workshop';
import { Aliens, Bosses, Fronts, Quests, Run } from './world';
import { QUESTS } from './words';

const NAV: [title: string, items: [id: string, name: string, count?: number][]][] = [
  ['The war', [['run', 'How a run works'], ['fronts', 'Fronts', MAPS.length], ['aliens', 'Aliens', ENEMY_LIST.length], ['bosses', 'Bosses', Object.keys(BOSSES).length], ['quests', 'Quests', Object.keys(QUESTS).length]]],
  ['The bay', [['builds', 'Sample builds', SAMPLES.length], ['frames', 'Frames', CHASSIS_LIST.length], ...SLOTS.map(([s, name]) => ['slot-' + s, name, PART_LIST.filter((p) => p.slot === s).length] as [string, string, number])]],
  ['Growing', [['upgrades', 'Upgrades'], ['families', 'Families', TAGS.length], ['training', 'Training', SKILLS.length], ['unlocks', 'Unlocks', PROJECTS.length]]],
];
const Body = () => <><Run /><Fronts /><Aliens /><Bosses /><Quests /><SampleBuilds /><Frames />{SLOTS.map(([s, title, lead]) => <Parts key={s} slot={s} title={title} lead={lead} />)}<Upgrades /><Families /><Training /><Unlocks /></>;

export function Page() {
  const [q, set] = useState(''), [hits, count] = useState<number | null>(null), [here, at] = useState('run'), main = useRef<HTMLElement>(null), body = useMemo(() => <Body />, []);
  // The cards stay as they are; the search only decides which ones show
  useEffect(() => { const t = q.trim().toLowerCase().split(/\s+/).filter(Boolean); let n = 0; for (const e of main.current!.querySelectorAll<HTMLElement>('[data-card]')) { const text = e.textContent!.toLowerCase(); e.hidden = !t.every((x) => text.includes(x)); if (!e.hidden) n++; } count(t.length ? n : null); }, [q]);
  // Links go to entries the search may have hidden
  useEffect(() => { const go = () => { const id = decodeURIComponent(location.hash.slice(1)), e = id && document.getElementById(id); if (!e) return; if (!e.checkVisibility()) set(''); requestAnimationFrame(() => requestAnimationFrame(() => e.scrollIntoView({ block: 'start' }))); }; go(); addEventListener('hashchange', go); return () => removeEventListener('hashchange', go); }, []);
  useEffect(() => { const o = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) at(e.target.id); }, { rootMargin: '-20% 0px -75%' }); for (const e of main.current!.querySelectorAll('.x-section')) o.observe(e); return () => o.disconnect(); }, []);
  // On a phone the sections are a strip that follows along
  const strip = useRef<HTMLDivElement>(null); useEffect(() => { const s = strip.current!, on = s.querySelector<HTMLElement>('.on'); if (on && s.scrollWidth > s.clientWidth) s.scrollTo({ left: on.offsetLeft - s.offsetLeft - s.clientWidth / 3 }); }, [here]);
  return <div class="x-page"><nav class="x-nav"><a class="x-logo" href="/admin">Admin</a><label class="x-find"><Icon n="magnifying-glass" /><input type="search" value={q} placeholder="Search everything" aria-label="Search everything" onInput={(e) => set(e.currentTarget.value)} /></label>
    <div class="x-links" ref={strip}>{NAV.map(([t, items]) => <div key={t}><h4>{t}</h4>{items.map(([id, name, n]) => <a key={id} href={'#' + id} class={here === id ? 'on' : ''} aria-current={here === id || undefined}>{name}{n !== undefined && <em>{n}</em>}</a>)}</div>)}</div></nav>
    <main ref={main}>{hits !== null && <p class="x-hits" role="status">{hits ? `${hits} ${hits === 1 ? 'entry mentions' : 'entries mention'} “${q.trim()}”` : `Nothing mentions “${q.trim()}”`} <button type="button" onClick={() => set('')}>Show everything</button></p>}{body}</main></div>;
}
