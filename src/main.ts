import './moved';
import '@fontsource-variable/big-shoulders-stencil/wght.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './ui/style.css';
import './ui/battle.css';
import { openLoop } from 'stubworks/loop';
import { h, render } from 'preact';
import { audio } from './audio/audio';
import { clock } from './core/clock';
import { input } from './core/input';
import { report } from './core/report';
import { clamp } from './core/util';
import { Gfx } from './render/gfx';
import { HangarView } from './render/hangar';
import { Thumbs } from './render/thumbs';
import { App } from './ui/app';
import { battle, startBattle } from './ui/battle';
import { countLeaving } from './ui/counts';
import { menuAction } from './ui/nav';
import { startOnline } from './ui/online';
import { G, applySettings, persist, refresh, setSettings } from './ui/state';
import { watchTabs } from './ui/tabs';

const view = document.getElementById('view') as HTMLCanvasElement;
async function boot() {
  await Promise.all(["800 40px 'Big Shoulders Stencil Variable'", "500 16px 'Barlow'", "600 16px 'Barlow Condensed'"].map((f) => document.fonts.load(f))).catch(() => { });
  G.gfx = new Gfx(view); G.hangar = new HangarView(G.gfx); G.thumbs = new Thumbs(G.gfx); G.startBattle = startBattle; watchTabs(); let queued = false; G.thumbs.onReady = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; refresh(); }, 60); };
  applySettings(); addEventListener('resize', applySettings); audio.mood = 'title'; input.start(); input.onAction = menuAction; input.onDevice = refresh; input.onMute = () => setSettings({ muted: !G.settings.muted }); render(h(App, {}), document.getElementById('ui')!);
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => audio.unlock(), { capture: true });
  // Turning the mech on its table
  let drag = false; view.addEventListener('pointerdown', (e) => { if (G.screen === 'home' && e.button === 0) { drag = true; view.setPointerCapture(e.pointerId); } }); view.addEventListener('pointermove', (e) => { if (drag) G.hangar.drag(e.movementX, e.movementY); }); for (const e of ['pointerup', 'pointercancel'] as const) view.addEventListener(e, () => { drag = false; }); view.addEventListener('wheel', (e) => { if (G.screen === 'home') G.hangar.wheel(e.deltaY); }, { passive: true }); addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault(); });
  let ran = performance.now(), drew = ran, saveT = 0, changed = true, still = true;
  const loop = openLoop((now, draws) => {
    const s = clamp((now - ran) / 1000, 0, 0.3); ran = now; input.poll(now); if (G.save && !document.hidden) { G.save.playtime += s; saveT += s; if (saveT > 30) { saveT = 0; persist(); } }
    const b = battle; if (draws && (changed || !b?.paused)) {
      changed = false; const dt = still ? 1 / 60 : clamp((now - drew) / 1000, 0, 0.1); drew = now; G.gfx.work(!!b);
      if (b) { b.frame(dt); if (!G.settings.backgroundLimit || document.hasFocus()) G.gfx.pace(dt * 1000); if (battle === b) G.gfx.render(b.v.scene, b.v.cam); } else { G.hangar.update(dt, drag); G.gfx.render(G.hangar.scene, G.hangar.cam); }
      still = !!battle?.paused && !changed;
    }
    if (!b) G.thumbs.tick(G.settings.full ? 1 : 2);
    // A paused battle only needs a look now and then. Gamepads don't report anything by themselves, so they are asked on every frame.
    return still && !changed && !input.pad ? 250 : 0;
  }, { full: () => G.settings.full, limit: () => G.settings.backgroundLimit });
  // A hidden page gets no frames, so a battle goes on by the clock there. It makes up for beats that come late, but not for the time that the computer or the page was asleep.
  let stop: (() => void) | null = null; const rest = () => { stop?.(); stop = null; };
  document.addEventListener('visibilitychange', () => { rest(); if (document.hidden && battle) stop = clock(() => { if (!battle || battle.paused) return rest(); const now = performance.now(), dt = Math.max(0, now - drew) / 1000; drew = now; if (dt < 10) battle.skip(dt); }, 50); });
  G.wake = () => { changed = true; loop.wake(); }; addEventListener('resize', G.wake); document.addEventListener('visibilitychange', G.wake); view.addEventListener('webglcontextrestored', () => { G.hangar.restore(); G.thumbs.rest(); battle?.v.scenery.bake(); G.wake(); });
  countLeaving(); loop.wake(); addEventListener('pagehide', persist); document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); }); startOnline(); (window as unknown as { game: unknown }).game = { G, get battle() { return battle; } };
}
boot().catch((e) => { report('game_error', { error: 'Could not start' }); console.error(e); document.getElementById('ui')!.innerHTML = '<div style="padding:4rem;font:18px sans-serif"><h1>Riftwright could not start</h1><p>It needs a browser with WebGL 2 and hardware acceleration turned on.</p></div>'; });
