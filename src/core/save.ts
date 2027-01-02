import type { Quality } from '../render/gfx';
import { SAVE_VERSION, type Save } from '../game/model';
import { migrate } from '../game/migrate';
import { RETIRED, SKILLS } from '../data/skills';

const KEY = 'riftwright';
export interface Settings { master: number; sfx: number; music: number; muted: boolean; backgroundSound: boolean; quality: Quality | 'auto'; full: boolean; backgroundLimit: boolean; shake: number; scale: number; numbers: boolean; reduced: boolean; tips: boolean }
export const DEFAULTS: Settings = { master: 0.8, sfx: 0.8, music: 0.5, muted: false, backgroundSound: false, quality: 'auto', full: false, backgroundLimit: false, shake: 1, scale: 1, numbers: true, reduced: false, tips: true };
const read = (k: string) => { try { return localStorage.getItem(`${KEY}:${k}`); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(`${KEY}:${k}`, v); return true; } catch { return false; } };

export const loadSettings = (): Settings => { try { const s = JSON.parse(read('settings') ?? '{}'); return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, typeof s[k] === typeof v ? s[k] : v])) as unknown as Settings; } catch { return { ...DEFAULTS }; } };
export const storeSettings = (s: Settings) => write('settings', JSON.stringify(s));
/** Training the workshop no longer offers is paid back in full. */
function refund(s: Save): Save { for (const id in s.skills) { const r = RETIRED[id]; if (r) for (let k = 0; k < s.skills[id]; k++) s[r.purse] += r.cost * (k + 1); if (r || !SKILLS.some((n) => n.id === id)) delete s.skills[id]; } return s; }
/** A mastery point is a quarter of what it was in version 2, so those saves get four for each and keep their levels. */
function update(s: Save): Save { if (s.v === 2) for (const t in s.mastery) s.mastery[t as keyof Save['mastery']] *= 4; s.v = SAVE_VERSION; return refund(s); }
export const encode = (s: Save) => JSON.stringify(s);
export function decode(t: string): Save | null { try { const s = JSON.parse(t); if (!s || typeof s !== 'object' || !Array.isArray(s.mechs) || !s.mechs.length || !s.mats || !Array.isArray(s.inv)) return null; return s.v === SAVE_VERSION || s.v === 2 ? update(s as Save) : s.v < 2 ? migrate(s) : null; } catch { return null; } }
/** What a workshop's slot held when this tab last read or stored it. */
const held = new WeakMap<Save, string | null>();
/** The previous good copy is kept, so an interrupted write never costs a workshop. */
export const storeSave = (s: Save) => { const k = `slot${s.slot}`, prev = read(k), text = encode(s); const ok = write(k, text); if (ok) { held.set(s, text); if (prev) write(k + ':bak', prev); } return ok; };
/** Stored by a newer version of the game than this one. */
const newer = (t: string | null) => { try { return JSON.parse(t!).v > SAVE_VERSION; } catch { return false; } };
export const loadSave = (slot: number): Save | null => { const text = read(`slot${slot}`), s = newer(text) ? null : decode(text ?? '') ?? decode(read(`slot${slot}:bak`) ?? ''); if (s) held.set(s, text); return s; };
/** Whether something else, such as another tab, has changed the slot since. Storing this workshop would undo that. */
export const outdated = (s: Save) => held.has(s) && held.get(s) !== read(`slot${s.slot}`);
/** A slot just as it is stored: null when it is empty, undefined when this version of the game can't read it. */
export const slotText = (slot: number): string | null | undefined => { const both = [read(`slot${slot}`), read(`slot${slot}:bak`)]; return newer(both[0]) ? undefined : both.find((t) => t && decode(t)) ?? (both.some(Boolean) ? undefined : null); };
/** Why a slot that isn't empty can't be opened. */
export const trouble = (slot: number) => slotText(slot) !== undefined ? null : [read(`slot${slot}`), read(`slot${slot}:bak`)].some(newer) ? 'newer' : 'damaged';
/** Empties a damaged slot. What was in it is kept under another key. */
export const setAside = (slot: number) => { const ok = write(`slot${slot}:damaged`, read(`slot${slot}`) ?? read(`slot${slot}:bak`) ?? ''); if (ok) eraseSave(slot); return ok; };
/** Lets go of the copy of a workshop that another one took the place of. */
export const dropBackup = (slot: number) => { try { localStorage.removeItem(`${KEY}:slot${slot}:bak`); } catch { /* storage unavailable */ } };
export const eraseSave = (slot: number) => { try { localStorage.removeItem(`${KEY}:slot${slot}`); localStorage.removeItem(`${KEY}:slot${slot}:bak`); } catch { /* storage unavailable */ } };
export const exportCode = (s: Save) => 'RW1.' + btoa(unescape(encodeURIComponent(encode(s))));
export const importCode = (t: string): Save | null => { try { const b = t.trim(); return b.startsWith('RW1.') ? decode(decodeURIComponent(escape(atob(b.slice(4))))) : null; } catch { return null; } };
