import { useEffect } from 'preact/hooks';
import { decode, eraseSave, setAside, slotText, storeSave } from '../core/save';
import { G, click, go, modal, refresh, useG } from './state';
import { Btn } from './kit';
import { checkOpen } from './tabs';
import { progress } from './title';

/* Keeps the workshops in the player's Stay Put Games account. The game saves in the browser as always, and the
   studio's shared script does the rest: https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account */
const SCRIPT = import.meta.env.VITE_ACCOUNT ?? 'https://www.stayputgames.com/account/account.js';

/** Where that script notes what the account holds. */
const NOTES = 'stay-put-account';

type Status = 'saving' | 'saved' | 'offline' | 'waiting' | 'outdated' | 'unreadable' | 'large' | null;
type Account = { usedBefore(): boolean; signIn(): Promise<void>; check(): Promise<void> };
type Clash = { here: string; online: string; savedAt: number };
export type Shared = { available: boolean; ACCOUNT_PAGE: string; openAccount(game: object, onChange: (s: { signedIn: boolean; status: Status }) => void): Account };

let account: Account | null = null, page = '', later = false;
export const online = { signedIn: false, status: null as Status, failed: false, /** Sends a change now, because it matters too much to wait for the script's timer. */ changed: () => { if (online.signedIn) account?.check(); },
  /** Empties a damaged slot, so that the account's copy comes back. Without the script's note about the slot, that doesn't count as erasing it. */
  recover: (slot: number) => { if (!setAside(slot)) return; try { const notes = JSON.parse(localStorage.getItem(NOTES)!); delete notes.saves[slot]; localStorage.setItem(NOTES, JSON.stringify(notes)); } catch { /* No account was used here. */ } refresh(); online.changed(); } };
const idle = () => G.screen === 'title' && !G.modal;

export async function startOnline(load: () => Promise<Shared> = () => import(/* @vite-ignore */ SCRIPT)) {
  try {
    const shared = await load(); if (!shared.available) return; page = shared.ACCOUNT_PAGE;
    account = shared.openAccount({
      id: 'riftwright', version: 3, idle, choose, adopt,
      read: (slot: string) => slotText(+slot),
      write: (slot: string, text: string | null) => { if (text === null) { eraseSave(+slot); checkOpen(); refresh(); return true; } const s = decode(text); if (!s) return false; s.slot = +slot; const ok = storeSave(s); checkOpen(); refresh(); return ok; },
      describe, /** Time spent looking at the workshop is not worth asking about. */ progress: (text: string) => JSON.stringify({ ...JSON.parse(text), playtime: 0 }),
      // The account keeps a copy of a workshop when one with fewer runs, or another workshop, takes its place.
      score: (text: string) => decode(text)?.count.runs ?? 0, started: (text: string) => decode(text)?.created,
    }, (s) => { Object.assign(online, s); refresh(); });
    refresh();
  } catch (e) { console.warn('Online saves are off:', e); }
}
const describe = (text: string) => { const s = decode(text); return s ? `${s.callsign}, ${progress(s)}` : 'A workshop'; };

/** Asks in the game's own dialog. Closing it answers with undefined. */
function ask<T>(body: (answer: (a: T) => void) => preact.JSX.Element) {
  return new Promise<T | undefined>((done) => { const Ask = () => { useEffect(() => () => done(undefined), []); return body((a) => { done(a); modal(null); }); }; modal(() => <Ask />); });
}
const Version = ({ title, text, first, pick }: { title: string; text: string; first?: boolean; pick: () => void }) => { const s = decode(text); return <button type="button" data-first={first || undefined} onClick={() => { click('attach'); pick(); }}><b>{title}</b>{s && <><span>{s.callsign}</span><small>{progress(s)}</small><small>{s.mechs.length} {s.mechs.length > 1 ? 'mechs' : 'mech'}, {s.valor} Valor, {s.insight} Insight</small></>}</button>; };
async function choose({ here, online, savedAt }: Clash) {
  const when = new Date(savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const pick = await ask<'here' | 'online'>((answer) => <div class="ask"><h2>Which workshop do you want to use?</h2><p>This one was played on two devices. The other one is kept in your account, where you can restore it.</p><div class="versions"><Version first title="On this device" text={here} pick={() => answer('here')} /><Version title="Online" text={online} pick={() => answer('online')} /></div><p>The online one was saved {when}.</p><Btn onClick={() => modal(null)}>Decide later</Btn></div>);
  if (!pick) later = true; return pick;
}
const adopt = async (texts: string[]) => !!await ask<boolean>((answer) => <div class="ask"><h2>Copy these workshops to your account?</h2><p>They were saved here with another account:</p><ul>{texts.map((t) => <li key={t}>{describe(t)}</li>)}</ul><p>If you don’t, they come back when that account signs in here again.</p><div class="row"><Btn first onClick={() => answer(false)}>Leave them</Btn><Btn onClick={() => answer(true)}>Copy them</Btn></div></div>);

/** Another device was further along. Everything here is stored, so an open workshop closes to make room, but never in a battle or on its results. */
export function OnlineWatch() {
  useG(); useEffect(() => { if (online.status !== 'waiting' || later) return; if (G.screen === 'home' && !G.modal) { G.save = null; go('title'); } else if (idle()) account?.check(); });
  return null;
}

const SAYS: Record<Exclude<Status, null>, string> = {
  saving: 'Saving online…', saved: 'Your workshops are saved online.', offline: 'Your account can’t be reached. Your workshops are still saved here.', waiting: 'A workshop has two versions.',
  outdated: 'An online workshop needs a newer version of the game. Reload the page.', unreadable: 'A workshop can’t be opened, so it was left as it is.', large: 'A workshop is too large to save online. It is still saved here.',
};
export function Online() {
  if (!account) return null; const { signedIn, status, failed } = online;
  const signIn = () => { online.failed = false; account!.signIn().catch(() => { online.failed = true; refresh(); }); };
  if (!signedIn) return <div class="online"><p role="status">{failed ? 'Sign-in didn’t load. Your workshops are still saved here.' : account.usedBefore() ? 'You’re signed out. Your workshops are only being saved here.' : 'Sign in to save your workshops online and play on any device.'}</p><Btn onClick={signIn}>Sign in</Btn></div>;
  return <div class="online"><p role="status">{status && (SAYS[status] ?? SAYS.offline)}</p>{status === 'waiting' && <Btn onClick={() => { later = false; account!.check(); }}>Choose</Btn>}<a class="btn" href={page} onMouseOver={() => click('hover')}><span>Account</span></a></div>;
}
