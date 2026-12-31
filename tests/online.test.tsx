// @vitest-environment happy-dom
import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encode, loadSave, storeSave } from '../src/core/save';
import { STARTERS, newSave } from '../src/game/workshop';
import { App } from '../src/ui/app';
import { startOnline, type Shared } from '../src/ui/online';
import { G, go, refresh } from '../src/ui/state';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));
vi.mock('../src/ui/home', () => ({ Home: () => <p>Workshop</p>, goStation: () => { } }));

/** The game as the studio's shared script sees it, and what that script tells the game. */
type Game = { read(slot: string): string | null | undefined; write(slot: string, text: string | null): boolean; idle(): boolean; describe(text: string): string; progress(text: string): string; score(text: string): number; started(text: string): unknown; choose(c: { here: string; online: string; savedAt: number }): Promise<string | undefined>; adopt(texts: string[]): Promise<boolean> };
let game: Game, tell: (s: { signedIn: boolean; status: any }) => void; const check = vi.fn(async () => { }), signIn = vi.fn(async () => { });
const shared: Shared = { available: true, ACCOUNT_PAGE: 'https://studio.test/account', openAccount: (g, f) => { game = g as Game; tell = f; return { usedBefore: () => false, signIn, check }; } };
const wait = () => new Promise((r) => setTimeout(r, 60)); const text = () => document.body.textContent; const workshop = (name: string, slot = 1) => newSave(slot, STARTERS[0], name);
const press = async (label: string) => { const b = [...document.querySelectorAll<HTMLElement>('button')].find((e) => e.textContent!.includes(label)); expect(b, label).toBeTruthy(); b!.click(); await wait(); };

beforeEach(async () => { localStorage.clear(); check.mockClear(); await startOnline(async () => shared); G.save = null; go('title'); render(<App />, document.body); await wait(); });
afterEach(() => { tell({ signedIn: false, status: null }); render(null, document.body); document.body.innerHTML = ''; });

it('offers sign-in, and says so when it can’t load', async () => {
  expect(text()).toContain('Sign in to save your workshops online'); signIn.mockRejectedValueOnce(new Error('No connection')); await press('Sign in'); expect(text()).toContain('Sign-in didn’t load');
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

it('says why a workshop isn’t online, also for a reason it doesn’t know', async () => {
  tell({ signedIn: true, status: 'large' }); await wait(); expect(text()).toContain('too large to save online'); tell({ signedIn: true, status: 'something new' }); await wait(); expect(text()).toContain('can’t be reached');
});

it('asks which of two versions to use, or leaves it for later', async () => {
  const clash = { here: encode({ ...workshop('Ada'), valor: 5 }), online: encode({ ...workshop('Ada'), valor: 70 }), savedAt: Date.now() };
  let answer = game.choose(clash); await wait(); expect(text()).toContain('5 Valor'); expect(text()).toContain('70 Valor'); await press('Online'); expect(await answer).toBe('online'); expect(G.modal).toBeNull();
  tell({ signedIn: true, status: 'waiting' }); await wait(); answer = game.choose(clash); await wait(); await press('Decide later'); expect(await answer).toBeUndefined(); check.mockClear(); await wait(); expect(check).not.toHaveBeenCalled(); await press('Choose'); expect(check).toHaveBeenCalled();
});

it('makes room for a newer version, but not in a battle or on its results', async () => {
  storeSave(workshop('Ada')); G.save = loadSave(1); G.screen = 'battle'; tell({ signedIn: true, status: 'waiting' }); await wait(); expect(G.screen).toBe('battle'); expect(game.idle()).toBe(false);
  go('home'); await wait(); expect([G.screen, G.save]).toEqual(['title', null]); expect(game.idle()).toBe(true); expect(check).toHaveBeenCalled();
});

it('only copies another player’s workshops when asked to', async () => {
  const texts = [encode(workshop('Ada'))]; let answer = game.adopt(texts); await wait(); await press('Leave them'); expect(await answer).toBe(false); answer = game.adopt(texts); await wait(); await press('Copy them'); expect(await answer).toBe(true);
});
