import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Tag as Family } from '../data/types';
import { FAMILIES } from '../data/families';
import { Icon } from '../ui/kit';
import { photo, portrait } from './shots';
import type { Sample } from './builds';

/** True from the moment something comes close to the screen. */
export function useSeen() { const ref = useRef<HTMLDivElement>(null), [seen, set] = useState(false); useEffect(() => { const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { set(true); o.disconnect(); } }, { rootMargin: '500px' }); o.observe(ref.current!); return () => o.disconnect(); }, []); return [ref, seen] as const; }
export function Lazy({ make, class: c, icon, alt }: { make: () => Promise<string>; class: string; icon: string; alt: string }) { const [ref, seen] = useSeen(), [url, set] = useState(''); useEffect(() => { let on = true; if (seen) make().then((u) => on && set(u)); return () => { on = false; }; }, [seen]); return <span class={'pic ' + c} ref={ref}>{url ? <img src={url} alt={alt} /> : <Icon n={icon} />}</span>; }
export const Portrait = ({ k, icon, alt = '', class: c = '' }: { k: string; icon: string; alt?: string; class?: string }) => <Lazy key={k} make={() => portrait(k)} class={c} icon={icon} alt={alt} />;
export const Photo = ({ s }: { s: Sample }) => <Lazy make={() => photo(s)} class="x-photo" icon="battle-mech" alt={s.name} />;

/** A link to another entry on the page. */
export const Ref = ({ to, icon, children, note }: { to: string; icon?: string; children: ComponentChildren; note?: ComponentChildren }) => <a class="x-ref" href={'#' + to}>{icon && <Icon n={icon} />}<span>{children}</span>{note && <small>{note}</small>}</a>;
export const Refs = ({ children }: { children: ComponentChildren }) => <div class="x-refs">{children}</div>;
export const FamilyRef = ({ t }: { t: Family }) => <a class="tag" href={'#family-' + t} style={{ color: FAMILIES[t].color }}><Icon n={FAMILIES[t].icon} />{FAMILIES[t].name}</a>;
/** One entry. The search box hides the ones that do not contain what is typed. */
export const Card = ({ id, class: c, children }: { id?: string; class?: string; children: ComponentChildren }) => <article id={id} class={'x-card ' + (c ?? '')} data-card>{children}</article>;
export const Facts = ({ of }: { of: [string, ComponentChildren][] }) => <dl class="x-facts">{of.filter(([, v]) => v !== '' && v !== undefined && v !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const Part = ({ title, children, note }: { title: string; children: ComponentChildren; note?: string }) => <section class="x-part"><h4>{title}{note && <small>{note}</small>}</h4>{children}</section>;
/** An upgrade, power or synergy in one line. */
export const Perk = ({ icon, name, text, color, id }: { icon: string; name: string; text: ComponentChildren; color?: string; id?: string }) => <li class="x-perk" id={id}><Icon n={icon} c={color} /><span><b>{name}</b>{text && <span> {text}</span>}</span></li>;
export const Section = ({ id, title, count, lead, grid, children }: { id: string; title: string; count?: number; lead?: ComponentChildren; grid?: string; children: ComponentChildren }) => <section class="x-section" id={id}><header><h2>{title}{count !== undefined && <em>{count}</em>}</h2>{lead && <p>{lead}</p>}</header><div class={grid ?? 'x-grid'}>{children}</div></section>;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const pc = (v: number) => `${Math.round(v * 100)}%`;
export const n1 = (v: number) => String(Math.round(v * 10) / 10);
