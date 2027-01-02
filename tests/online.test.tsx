// @vitest-environment happy-dom
import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encode, loadSave, storeSave } from '../src/core/save';
import { STARTERS, newSave } from '../src/game/workshop';
import { App } from '../src/ui/app';
import { reach, startOnline, type Shared } from '../src/ui/online';
import { G, go, refresh } from '../src/ui/state';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));
vi.mock('../src/ui/home', () => ({ Home: () => <p>Workshop</p>, goStation: () => { } }));

/** The game as the studio's shared script sees it, and what that script tells the game. */
type Game = { read(slot: string): string | null | undefined; write(slot: string, text: string | null): boolean; idle(): boolean; describe(text: string): string; progress(text: string): string; score(text: string): number; started(text: string): unknown; choose(c: { here: string; online: string; savedAt: number }): Promise<string | undefined> };
let game: Game, tell: (s: { signedIn: boolean; status: any }) => void; const check = vi.fn(async () => { }), signIn = vi.fn(async () => { });
const shared: Shared = { available: true, ACCOUNT_PAGE: 'https://studio.test/account', openAccount: (g, f) => { game = g as Game; tell = f; return { usedBefore: () => false, left: () => left, signIn, check }; } };
let left: 'out' | 'ended' | null = null;
const wait = () => new Promise((r) => setTimeout(r, 60)); const text = () => document.body.textContent; const workshop = (name: string, slot = 1) => newSave(slot, STARTERS[0], name);
const press = async (label: string) => { const b = [...document.querySelectorAll<HTMLElement>('button')].find((e) => e.textContent!.includes(label)); expect(b, label).toBeTruthy(); b!.click(); await wait(); };

beforeEach(async () => { localStorage.clear(); check.mockClear(); await startOnline(async () => shared); G.save = null; go('title'); render(<App />, document.body); await wait(); });
/** The site answers, or nothing does. The browser only tells of it when it noticed. */
const connect = (on: boolean, noticed = true) => { vi.stubGlobal('fetch', async () => { if (!on) throw new TypeError('No connection'); return new Response(); }); if (noticed) dispatchEvent(new Event(on ? 'online' : 'offline')); };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); tell({ signedIn: false, status: null }); render(null, document.body); document.body.innerHTML = ''; });

it('offers sign-in, and says so when it can’t load', async () => {
  expect(text()).toContain('Sign in to save your workshops online'); signIn.mockRejectedValueOnce(new Error('No connection')); await press('Sign in'); expect(text()).toContain('Sign-in didn’t load');
});

it('signs in by itself when a game that started offline gets a connection, even in a battle', async () => {
  document.cookie = '__client_uat=1'; connect(false); let reached = false; const load = vi.fn(async () => { if (!reached) throw new Error('No connection'); return shared; }); await startOnline(load); await wait(); expect(text()).toContain('No connection to your account'); expect(text()).not.toContain('Sign in');
  const open = vi.spyOn(shared, 'openAccount'); storeSave(workshop('Ada')); G.save = loadSave(1); G.screen = 'battle'; reached = true; connect(true); await wait(); expect(open).toHaveBeenCalledOnce(); expect(G.screen).toBe('battle'); expect(G.save!.callsign).toBe('Ada');
  connect(true); await wait(); expect(open).toHaveBeenCalledOnce(); document.cookie = '__client_uat=0'; go('title'); tell({ signedIn: true, status: 'saved' }); await wait(); expect(text()).toContain('saved online');
});

it('keeps trying while the connection comes back unnoticed', async () => {
  vi.useFakeTimers(); try { const load = vi.fn(async () => shared).mockRejectedValueOnce(new Error('No connection')).mockRejectedValueOnce(new Error('No connection')); await startOnline(load); await vi.advanceTimersByTimeAsync(60_000); expect(load).toHaveBeenCalledTimes(3); await vi.advanceTimersByTimeAsync(3_600_000); expect(load).toHaveBeenCalledTimes(3); } finally { vi.useRealTimers(); }
});

it('only counts the script as reached when every file it imports is', async () => {
  const files: Record<string, string> = { '/a/account.js': "import { b } from './b.js'", '/a/b.js': "import { c } from '../c.js'\nimport { a } from './account.js'" }; vi.stubGlobal('fetch', async (url: string) => { const t = files[new URL(url).pathname]; return new Response(t ?? '', { status: t === undefined ? 503 : 200 }); });
  try { await expect(reach('https://studio.test/a/account.js')).rejects.toThrow('c.js'); files['/c.js'] = 'export const c = 1'; await reach('https://studio.test/a/account.js'); } finally { vi.unstubAllGlobals(); }
});

it('notices Wi-Fi without internet, and saves online once there is some', async () => {
  tell({ signedIn: true, status: 'saved' }); await wait(); expect(text()).toContain('saved online'); vi.useFakeTimers(); try {
    connect(false, false); tell({ signedIn: true, status: 'offline' }); await vi.advanceTimersByTimeAsync(100); expect(text()).toContain('No connection to your account');
    check.mockClear(); connect(true, false); await vi.advanceTimersByTimeAsync(60_000); expect(check).toHaveBeenCalled(); expect(text()).not.toContain('No connection');
    connect(false); await vi.advanceTimersByTimeAsync(100); tell({ signedIn: true, status: 'saving' }); check.mockClear(); connect(true); await vi.advanceTimersByTimeAsync(60_000); expect(check).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it('says what needs a connection instead of leaving for it', async () => {
  const follow = () => { const e = new MouseEvent('click', { bubbles: true, cancelable: true }); document.querySelector('a[href="/"]')!.dispatchEvent(e); return e; };
  connect(false); await wait(); expect(text()).toContain('you can’t sign in right now'); expect(follow().defaultPrevented).toBe(true); await wait(); expect(text()).toContain('needs an internet connection'); await press('OK');
  connect(true); await wait(); expect(text()).toContain('Sign in to save your workshops online');
});

it('keeps a damaged workshop where it is until the online one can be fetched', async () => {
  localStorage.setItem('riftwright:slot1', 'damaged'); tell({ signedIn: true, status: 'unreadable' }); connect(false); await wait(); await press('Get online copy'); expect(text()).toContain('needs an internet connection'); expect(localStorage.getItem('riftwright:slot1')).toBe('damaged');
});

it('gives and takes workshops as they are stored', async () => {
  expect(game.read('1')).toBeNull(); storeSave(workshop('Ada')); const saved = game.read('1')!; expect(game.describe(saved)).toMatch(/^Ada, 0 of \d+ fronts won/);
  expect(game.write('2', saved)).toBe(true); expect(loadSave(2)).toMatchObject({ callsign: 'Ada', slot: 2 }); await wait(); expect(text()).toContain('Ada');
  expect(game.write('2', 'nonsense')).toBe(false); expect(loadSave(2)!.callsign).toBe('Ada'); expect(game.write('2', null)).toBe(true); expect(game.read('2')).toBeNull();
  localStorage.setItem('riftwright:slot3', 'damaged'); expect(game.read('3')).toBeUndefined();
});

it('shows a damaged workshop as damaged, and gets the online one without erasing it', async () => {
  localStorage.setItem('riftwright:slot1', 'damaged'); localStorage.setItem('stay-put-account', JSON.stringify({ user: 'ada', saves: { 1: { revision: 4 }, 2: { revision: 7 } } })); refresh(); await wait();
  expect(text()).toContain('Damaged workshop'); expect(document.querySelectorAll('.sv.none').length).toBe(2);
  tell({ signedIn: true, status: 'unreadable' }); await wait(); check.mockClear(); await press('Get online copy');
  expect(game.read('1')).toBeNull(); expect(JSON.parse(localStorage.getItem('stay-put-account')!)).toEqual({ user: 'ada', saves: { 2: { revision: 7 } } }); expect(check).toHaveBeenCalled(); expect(localStorage.getItem('riftwright:slot1:damaged')).toBe('damaged');
});

it('leaves a workshop from a newer version of the game alone, even beside an older copy', async () => {
  const s = workshop('Ada'), newer = JSON.stringify({ ...s, v: 99 }); localStorage.setItem('riftwright:slot1', newer); localStorage.setItem('riftwright:slot1:bak', encode(s)); refresh(); await wait();
  expect(text()).toContain('newer version of the game'); expect(game.read('1')).toBeUndefined(); expect(loadSave(1)).toBeNull(); expect(localStorage.getItem('riftwright:slot1')).toBe(newer);
});

it('doesn’t count time spent looking as progress', () => {
  const s = workshop('Ada'), later = { ...s, playtime: 99 }, richer = { ...s, valor: 1 }; expect(game.progress(encode(later))).toBe(game.progress(encode(s))); expect(game.progress(encode(richer))).not.toBe(game.progress(encode(s)));
});

it('tells the account which workshop is further along, and which are different ones', () => {
  const s = workshop('Ada'), rich = { ...s, valor: 999, playtime: 999 }, further = { ...s, count: { ...s.count, runs: 1 } }, other = { ...s, created: s.created + 1 };
  expect(game.score(encode(rich))).toBe(game.score(encode(s))); expect(game.score(encode(further))).toBeGreaterThan(game.score(encode(s)));
  expect(game.started(encode(further))).toBe(game.started(encode(s))); expect(game.started(encode(other))).not.toBe(game.started(encode(s)));
});

it('shows what happened while the page was still starting', async () => {
  render(null, document.body); render(<App />, document.body); tell({ signedIn: true, status: 'large' }); await wait(); expect(text()).toContain('too large to save online');
});

it('says why a workshop isn’t online, also for a reason it doesn’t know', async () => {
  tell({ signedIn: true, status: 'large' }); await wait(); expect(text()).toContain('too large to save online'); tell({ signedIn: true, status: 'something new' }); await wait(); expect(text()).toContain('can’t be reached');
});

it('asks which of two versions to use, or leaves it for later', async () => {
  const clash = { here: encode({ ...workshop('Ada'), valor: 5 }), online: encode({ ...workshop('Ada'), valor: 70 }), savedAt: Date.now() };
  let answer = game.choose(clash); await wait(); expect(text()).toContain('5 Valor'); expect(text()).toContain('70 Valor'); expect(text()).toContain('played on two devices'); await press('Online'); expect(await answer).toBe('online'); expect(G.modal).toBeNull();
  tell({ signedIn: true, status: 'waiting' }); await wait(); answer = game.choose(clash); await wait(); await press('Decide later'); expect(await answer).toBeUndefined(); check.mockClear(); await wait(); expect(check).not.toHaveBeenCalled(); await press('Choose'); expect(check).toHaveBeenCalled();
});

it('says when the two are different workshops', async () => {
  const answer = game.choose({ here: encode(workshop('Ada')), online: encode({ ...workshop('Bo'), created: 1 }), savedAt: Date.now() }); await wait(); expect(text()).toContain('no empty bay for both'); await press('On this device'); expect(await answer).toBe('here');
});

it('makes room for a newer version, but not in a battle or on its results', async () => {
  storeSave(workshop('Ada')); G.save = loadSave(1); G.screen = 'battle'; tell({ signedIn: true, status: 'waiting' }); await wait(); expect(G.screen).toBe('battle'); expect(game.idle()).toBe(false);
  go('home'); await wait(); expect([G.screen, G.save]).toEqual(['title', null]); expect(game.idle()).toBe(true); expect(check).toHaveBeenCalled();
});

it('says where the workshops of someone who isn’t signed in are', async () => {
  left = 'out'; refresh(); await wait(); expect(text()).toContain('You’re signed out. Your workshops are safe here.'); left = 'ended'; refresh(); await wait(); expect(text()).toContain('You’re not signed in. Your workshops are only being saved here.'); left = null;
});

it('keeps no copy of someone’s workshop under one of somebody else', () => {
  const ada = encode({ ...workshop('Ada'), created: 1 }), bo = encode({ ...workshop('Bo'), created: 2 }); game.write('1', ada); game.write('1', bo); localStorage.setItem('riftwright:slot1', 'damaged'); expect(game.read('1')).toBeUndefined();
});
