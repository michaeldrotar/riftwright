import { useEffect } from 'preact/hooks';
import { decode, dropBackup, eraseSave, setAside, slotText, storeSave } from '../core/save';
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
type Account = { usedBefore(): boolean; /** Why nobody is signed in: 'out' hid the workshops, and 'ended' left them here. */ left?(): 'out' | 'ended' | null; signIn(): Promise<void>; check(): Promise<void> };
type Clash = { here: string; online: string; savedAt: number };
export type Shared = { available: boolean; ACCOUNT_PAGE: string; openAccount(game: object, onChange: (s: { signedIn: boolean; status: Status }) => void): Account };

let account: Account | null = null, page = '', later = false, /** The script couldn't be loaded, and is tried again. */ unreached = false;
/** Whether the site answered when it was last asked, which finds Wi-Fi without internet too. The copy of the game never answers this. */
let net = true;
const probe = async () => { const now = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5_000) }).then(() => true, () => false); if (now !== net) { net = now; if (now) { online.failed = false; /* A second check would repeat a question that was put off. */ if (online.status !== 'saving' && online.status !== 'waiting') account?.check(); } refresh(); } return now; };
/** Looks for the script and the connection, and goes on until both are there. */
let look = async () => { };
/** The studio's sign-in leaves this cookie while someone is signed in, so that is known without the script too. */
const maySignedIn = () => /(^|; )__client_uat\w*=[1-9]/.test(document.cookie);
export const online = { signedIn: false, status: null as Status, failed: false, /** Sends a change now, because it matters too much to wait for the script's timer. */ changed: () => { if (online.signedIn) account?.check(); },
  /** Empties a damaged slot, so that the account's copy comes back. Without the script's note about the slot, that doesn't count as erasing it. */
  recover: (slot: number) => { if (!setAside(slot)) return; try { const notes = JSON.parse(localStorage.getItem(NOTES)!); delete notes.saves[slot]; localStorage.setItem(NOTES, JSON.stringify(notes)); } catch { /* No account was used here. */ } refresh(); online.changed(); } };
const idle = () => G.screen === 'title' && !G.modal;

/** Fails unless a script and everything it imports can be reached. Safari never loads a script again once one of its files has failed, so this comes first. */
export const reach = async (url: string, seen = new Set<string>()): Promise<void> => { if (seen.has(url)) return; seen.add(url); const r = await fetch(url, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`${url}: ${r.status}`); await Promise.all(Array.from((await r.text()).matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g), (m) => reach(new URL(m[1], url).href, seen))); };
/** Loads the script. What fails is tried again when the connection or the page is back, and now and then. */
export async function startOnline(load: () => Promise<Shared> = async () => { await reach(SCRIPT); return import(/* @vite-ignore */ SCRIPT); }) {
  let done = false, failed = 0, timer = 0, looking: Promise<void> | null = null; online.signedIn = maySignedIn();
  const once = async () => {
    clearTimeout(timer); const probed = probe();
    if (!done) try { openWith(await load()); done = true; unreached = false; refresh(); } catch (e) { console.warn('Online saves are off for now:', e); if (!unreached) { unreached = true; refresh(); } }
    await probed; if (done && net) failed = 0; else timer = window.setTimeout(look, Math.min(60_000, 5_000 * 2 ** failed++));
  };
  look = () => looking ??= once().finally(() => { looking = null; });
  const back = () => { if (!document.hidden) { failed = 0; look(); } };
  for (const e of ['online', 'offline']) addEventListener(e, back); document.addEventListener('visibilitychange', back);
  // A page that can't load would take the place of the game. Other tabs open at once, because browsers block those that come late.
  document.addEventListener('click', async (e) => { const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || (a.target && net)) return; e.preventDefault(); if (await connected('This page') && !a.target) location.assign(a.href); });
  await look();
}
/** Says that something needs a connection when there is none. */
export const connected = async (what: string) => { if (await probe()) return true; look(); modal(() => <div class="ask"><h2>You’re offline</h2><p>{what} needs an internet connection. You can keep playing without one.</p><Btn first onClick={() => modal(null)}>OK</Btn></div>); return false; };
function openWith(shared: Shared) {
  if (!shared.available) return; page = shared.ACCOUNT_PAGE;
  account = shared.openAccount({
    id: 'riftwright', version: 3, idle, choose, /** Only an older copy of the script asks this. */ adopt: async () => false,
    read: (slot: string) => slotText(+slot),
    write: (slot: string, text: string | null) => { if (text === null) { eraseSave(+slot); checkOpen(); refresh(); return true; } const s = decode(text); if (!s) return false; s.slot = +slot; const other = slotText(+slot), ok = storeSave(s); if (ok && other && decode(other)?.created !== s.created) dropBackup(+slot); checkOpen(); refresh(); return ok; },
    describe, /** Time spent looking at the workshop is not worth asking about. */ progress: (text: string) => JSON.stringify({ ...JSON.parse(text), playtime: 0 }),
    // The account keeps a copy of a workshop when one with fewer runs, or another workshop, takes its place.
    score: (text: string) => decode(text)?.count.runs ?? 0, started: (text: string) => decode(text)?.created,
  }, (s) => { Object.assign(online, s); refresh(); if (s.status === 'offline') look(); });
}
const describe = (text: string) => { const s = decode(text); return s ? `${s.callsign}, ${progress(s)}` : 'A workshop'; };

/** Asks in the game's own dialog. Closing it answers with undefined. */
function ask<T>(body: (answer: (a: T) => void) => preact.JSX.Element) {
  return new Promise<T | undefined>((done) => { const Ask = () => { useEffect(() => () => done(undefined), []); return body((a) => { done(a); modal(null); }); }; modal(() => <Ask />); });
}
const Version = ({ title, text, first, pick }: { title: string; text: string; first?: boolean; pick: () => void }) => { const s = decode(text); return <button type="button" data-first={first || undefined} onClick={() => { click('attach'); pick(); }}><b>{title}</b>{s && <><span>{s.callsign}</span><small>{progress(s)}</small><small>{s.count.runs ?? 0} {s.count.runs === 1 ? 'run' : 'runs'}, {s.mechs.length} {s.mechs.length > 1 ? 'mechs' : 'mech'}, {s.valor} Valor, {s.insight} Insight</small></>}</button>; };
async function choose({ here, online, savedAt }: Clash) {
  const when = new Date(savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const same = decode(here)?.created === decode(online)?.created;
  const pick = await ask<'here' | 'online'>((answer) => <div class="ask"><h2>Which workshop do you want to use?</h2><p>{same ? 'This one was played on two devices.' : 'There is one on this device and another in your account, and no empty bay for both.'} The one you don’t pick is kept on your account page, under earlier copies, and you can restore it there.</p><div class="versions"><Version first title="On this device" text={here} pick={() => answer('here')} /><Version title="Online" text={online} pick={() => answer('online')} /></div><p>The online one was saved {when}.</p><Btn onClick={() => modal(null)}>Decide later</Btn></div>);
  if (!pick) later = true; return pick;
}

/** Another device was further along, or whoever signed in or out has other workshops. Everything here is stored, so an open workshop closes to make room, but never in a battle or on its results. */
export function OnlineWatch() {
  useG(); useEffect(() => { if (online.status !== 'waiting' || later) return; if (G.screen === 'home' && !G.modal) { G.save = null; go('title'); } else if (idle()) account?.check(); });
  return null;
}

const SAYS: Record<Exclude<Status, null>, string> = {
  saving: 'Saving online…', saved: 'Your workshops are saved online.', offline: 'Your account can’t be reached. Your workshops are still saved here.', waiting: 'A workshop has two versions.',
  outdated: 'An online workshop needs a newer version of the game. Reload the page.', unreadable: 'A workshop can’t be opened, so it was left as it is.', large: 'A workshop is too large to save online. It is still saved here.',
};
const LEFT = { out: 'You’re signed out. Your workshops are safe here. Sign in to carry on.', ended: 'You’re not signed in. Your workshops are only being saved here. Sign in to save them online too.' };
export function Online() {
  useEffect(() => { look(); }, []);
  if (!account && !unreached && net) return null; const { signedIn, status, failed } = online;
  if (!account || !net) return <div class="online"><p role="status">{signedIn ? 'No connection to your account. Your workshops are saved here, and go online by themselves once it’s back.' : 'No connection, so you can’t sign in right now. Your workshops are saved here.'}</p></div>;
  const signIn = async () => { if (!await connected('Signing in')) return; online.failed = false; account!.signIn().catch(() => { online.failed = true; refresh(); }); };
  const left = account.left ? account.left() : account.usedBefore() ? 'ended' : null;
  if (!signedIn) return <div class="online"><p role="status">{failed ? 'Sign-in didn’t load. Your workshops are still saved here.' : left ? LEFT[left] : 'Sign in to save your workshops online and play on any device.'}</p><Btn onClick={signIn}>Sign in</Btn></div>;
  return <div class="online"><p role="status">{status && (SAYS[status] ?? SAYS.offline)}</p>{status === 'waiting' && <Btn onClick={() => { later = false; account!.check(); }}>Choose</Btn>}<a class="btn" href={page} onMouseOver={() => click('hover')}><span>Account</span></a></div>;
}
