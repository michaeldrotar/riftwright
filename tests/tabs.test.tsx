// @vitest-environment happy-dom
import { render } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encode, loadSave, storeSave } from '../src/core/save';
import { STARTERS, newSave } from '../src/game/workshop';
import { App } from '../src/ui/app';
import { G, act, go, persist } from '../src/ui/state';
import { watchTabs } from '../src/ui/tabs';

vi.mock('../src/audio/audio', () => ({ audio: { play: () => { }, apply: () => { }, vol: {}, mood: '' } }));
vi.mock('../src/ui/home', () => ({ Home: () => <p>Workshop</p>, goStation: () => { } }));

const KEY = 'riftwright:slot1', wait = () => new Promise((r) => setTimeout(r, 60)), text = () => document.body.textContent;
/** What another tab does to a slot, which the browser then tells this one. */
const elsewhere = (saved: string | null, tell = true) => { if (saved === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, saved); if (tell) dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: saved })); };
const played = () => encode({ ...loadSave(1)!, valor: 500 });
const press = async (label: string) => { const b = [...document.querySelectorAll<HTMLElement>('button')].find((e) => e.textContent!.includes(label)); expect(b, label).toBeTruthy(); b!.click(); await wait(); };

watchTabs();
beforeEach(async () => { localStorage.clear(); storeSave(newSave(1, STARTERS[0], 'Ada')); go('title'); render(<App />, document.body); await wait(); await press('Ada'); expect(G.screen).toBe('home'); });
afterEach(() => { G.save = null; G.modal = null; render(null, document.body); document.body.innerHTML = ''; });

it('goes on storing the workshop while nothing else changes it', () => {
  for (const valor of [20, 30]) { act(() => { G.save!.valor = valor; }); expect(loadSave(1)!.valor).toBe(valor); }
  expect(G.screen).toBe('home');
});

it('never stores an old workshop over a newer one, and says why it closed', async () => {
  elsewhere(played(), false); expect(persist()).toBe(false); await wait();
  expect(loadSave(1)!.valor).toBe(500); expect([G.screen, G.save]).toEqual(['title', null]); expect(text()).toContain('changed somewhere else');
  await press('OK'); await press('Ada'); expect(G.save!.valor).toBe(500);
});

it('closes an old workshop as soon as another tab changes or erases it', async () => {
  elsewhere(played()); await wait(); expect(G.save).toBeNull(); expect(text()).toContain('changed somewhere else');
  await press('OK'); await press('Ada'); elsewhere(null); await wait(); expect(G.save).toBeNull(); expect(text()).toContain('erased somewhere else'); expect(loadSave(1)).toBeNull();
});

it('says where a workshop went when its player signed out in another tab', async () => {
  localStorage.setItem('stay-put-account', JSON.stringify({ user: 'guest', saves: {}, aside: { ada: { saves: {}, data: { 1: played() } } } })); elsewhere(null); await wait(); expect(G.save).toBeNull(); expect(text()).toContain('Ada’s workshop is put away');
});

it('doesn’t start a new workshop over one that another tab just made', async () => {
  const saved = played(); G.save = null; elsewhere(null); go('title'); await wait(); await press('New workshop');
  elsewhere(saved); await press('Open the workshop'); expect(loadSave(1)!.valor).toBe(500); expect(G.screen).toBe('title'); expect(text()).toContain('already has a workshop');
});
