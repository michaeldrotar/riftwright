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
import { h, render } from 'preact';
import { audio } from './audio/audio';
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
import { G, applySettings, pace, persist, refresh, setSettings } from './ui/state';

const view = document.getElementById('view') as HTMLCanvasElement;
async function boot() {
  await Promise.all(["800 40px 'Big Shoulders Stencil Variable'", "500 16px 'Barlow'", "600 16px 'Barlow Condensed'"].map((f) => document.fonts.load(f))).catch(() => { });
  G.gfx = new Gfx(view); G.hangar = new HangarView(G.gfx); G.thumbs = new Thumbs(G.gfx); G.startBattle = startBattle; let queued = false; G.thumbs.onReady = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; refresh(); }, 60); };
  applySettings(); addEventListener('resize', applySettings); audio.mood = 'title'; input.start(); input.onAction = menuAction; input.onDevice = refresh; input.onMute = () => setSettings({ muted: !G.settings.muted }); render(h(App, {}), document.getElementById('ui')!);
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => audio.unlock(), { capture: true });
  // Turning the mech on its table
  let drag = false; view.addEventListener('pointerdown', (e) => { if (G.screen === 'home' && e.button === 0) { drag = true; view.setPointerCapture(e.pointerId); } }); view.addEventListener('pointermove', (e) => { if (drag) G.hangar.drag(e.movementX, e.movementY); }); for (const e of ['pointerup', 'pointercancel'] as const) view.addEventListener(e, () => { drag = false; }); view.addEventListener('wheel', (e) => { if (G.screen === 'home') G.hangar.wheel(e.deltaY); }, { passive: true }); addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault(); });
  let last = performance.now(), saveT = 0, timer = 0;
  const frame = (now: number) => {
    const s = clamp((now - last) / 1000, 0, 0.3), b = battle; last = now; input.poll(now); if (G.save && !document.hidden) { G.save.playtime += s; saveT += s; if (saveT > 30) { saveT = 0; persist(); } }
    pace.slow = G.settings.backgroundLimit && !document.hasFocus(); const dt = pace.step(now, !battle?.paused); if (dt !== null) G.gfx.work(!!b);
    if (dt === null) { /* the last picture still stands */ } else if (b) { b.frame(dt); if (!pace.slow) G.gfx.pace(dt * 1000); if (battle === b) G.gfx.render(b.v.scene, b.v.cam); } else { G.hangar.update(dt, drag); G.gfx.render(G.hangar.scene, G.hangar.cam); }
    if (!b) G.thumbs.tick(1);
  };
  const loop = (now: number) => {
    timer = 0; try { frame(now); } finally {
      // A paused battle only needs a look now and then. Gamepads don't report anything by themselves, so they are asked on every frame.
      if (pace.still && !input.pad) timer = window.setTimeout(() => loop(performance.now()), 250); else requestAnimationFrame(loop);
    }
  };
  pace.onStir = () => { if (!timer) return; clearTimeout(timer); timer = 0; requestAnimationFrame(loop); };
  const stir = () => pace.stir(performance.now()); addEventListener('resize', stir); document.addEventListener('visibilitychange', stir); view.addEventListener('webglcontextrestored', stir);
  countLeaving(); requestAnimationFrame(loop); addEventListener('pagehide', persist); document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); }); startOnline(); (window as unknown as { game: unknown }).game = { G, get battle() { return battle; } };
}
boot().catch((e) => { report('game_error', { error: 'Could not start' }); console.error(e); document.getElementById('ui')!.innerHTML = '<div style="padding:4rem;font:18px sans-serif"><h1>Riftwright could not start</h1><p>It needs a browser with WebGL 2 and hardware acceleration turned on.</p></div>'; });
