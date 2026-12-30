import { openPads, type Pads } from 'stubworks/pad';
import { sharedKey } from 'stubworks/keys';

/** One place that reads the keyboard, mouse, gamepad and touch, so menus and battles only see actions. */
export type Device = 'mouse' | 'keys' | 'pad' | 'touch';
export type Action = 'ab0' | 'ab1' | 'ab2' | 'ab3' | 'pick0' | 'pick1' | 'pick2' | 'reroll' | 'map' | 'pause' | 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'menu' | 'prev' | 'next';
type Layer = 'menu' | 'battle';

const KEYS: Record<Layer, Record<string, Action>> = {
  battle: { Space: 'ab0', KeyQ: 'ab1', KeyE: 'ab2', KeyR: 'ab3', Digit1: 'pick0', Digit2: 'pick1', Digit3: 'pick2', Digit4: 'reroll', Tab: 'map', Escape: 'pause' },
  menu: { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'menu', KeyQ: 'prev', KeyE: 'next' },
};
/** Standard gamepad layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 12-15 D-pad. */
const PAD: Record<Layer, Record<number, Action>> = {
  battle: { 2: 'ab0', 0: 'ab1', 1: 'ab2', 3: 'ab3', 7: 'ab0', 14: 'pick0', 12: 'pick1', 15: 'pick2', 13: 'reroll', 8: 'map', 9: 'pause' },
  menu: { 0: 'ok', 1: 'back', 4: 'prev', 5: 'next', 9: 'menu' },
};
const GLYPH: Record<'keys' | 'pad', Partial<Record<Action, string>>> = {
  keys: { ab0: 'Space', ab1: 'Q', ab2: 'E', ab3: 'R', pick0: '1', pick1: '2', pick2: '3', reroll: '4', map: 'Tab', pause: 'Esc', ok: 'Enter', back: 'Esc', prev: 'Q', next: 'E' },
  pad: { ab0: 'X', ab1: 'A', ab2: 'B', ab3: 'Y', pick0: '◀', pick1: '▲', pick2: '▶', reroll: '▼', map: 'View', pause: 'Menu', ok: 'A', back: 'B', prev: 'LB', next: 'RB' },
};
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const typing = (e: Event) => /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? '') && !/range|checkbox/.test((e.target as HTMLInputElement).type);

class Input {
  device: Device = matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse';
  layer: Layer = 'menu';
  /** Called for every press; the menus and the battle screen take turns owning it. */
  onAction: (a: Action) => void = () => { };
  onDevice: () => void = () => { };
  /** M, on every screen. */ onMute: () => void = () => { };
  private pads!: Pads; private down = new Set<string>(); private stick = { x: 0, z: 0 };
  /** Set by the battle screen: the touch stick, and the way from the mech to a held mouse button. */
  touch = { x: 0, z: 0 }; mouse: { x: number; z: number } | null = null;

  /** A gamepad is connected. It only answers when polled. */
  get pad() { return this.pads.connected; }

  start() {
    this.pads = openPads();
    addEventListener('keydown', (e) => {
      if (sharedKey(e) === 'mute') this.onMute(); if (e.code === 'KeyM' || e.metaKey || e.ctrlKey || e.altKey || (typing(e) && e.code !== 'Escape')) return; this.use('keys'); if (MOVE[e.code]) this.down.add(e.code);
      const a = KEYS[this.layer][e.code]; if (!a) return; if (this.layer === 'battle' || /^Arrow/.test(e.code)) e.preventDefault(); if (e.repeat && !/up|down|left|right/.test(a)) return; this.onAction(a);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => this.clear());
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use('mouse'); }); addEventListener('pointerdown', (e) => this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true);
    document.documentElement.dataset.device = this.device;
  }
  use(d: Device) { if (d === this.device) return; this.device = d; document.documentElement.dataset.device = d; this.onDevice(); }
  clear() { this.down.clear(); this.mouse = null; this.touch.x = this.touch.z = 0; }
  setLayer(l: Layer) { this.layer = l; this.clear(); if (l === 'menu') this.pads.settle(); }
  /** Once a frame. Browsers only report gamepads when asked. */
  poll(now: number) {
    const p = this.pads.read(now), layer = this.layer; if (!p) { this.stick.x = this.stick.z = 0; return; }
    let { x, y: z } = p; const m = Math.hypot(x, z), dead = 0.2; if (m < dead) x = z = 0; else { const k = Math.min(1, (m - dead) / (0.92 - dead)) / m; x *= k; z *= k; } if (p.acts || m >= 0.35) this.use('pad'); this.stick.x = x; this.stick.z = z;
    p.pressed.forEach((on, i) => { const a = on && PAD[this.layer][i]; if (a) this.onAction(a); }); if (p.moved && layer === 'menu' && this.layer === 'menu') this.onAction(p.moved);
  }
  /** Which way to walk, at most one unit long. */
  move(out: { x: number; z: number }) {
    let x = this.stick.x + this.touch.x, z = this.stick.z + this.touch.z; for (const k of this.down) { x += MOVE[k][0]; z += MOVE[k][1]; } if (!x && !z && this.mouse) { x = this.mouse.x; z = this.mouse.z; } const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } out.x = x; out.z = z;
  }
  /** What to print on a button for the device in use; empty for touch and mouse, unless a key does the job. */
  glyph(a: Action): string { return this.device === 'touch' ? '' : (GLYPH[this.device === 'pad' ? 'pad' : 'keys'][a] ?? ''); }
  rumble(strong: number, ms: number) { if (this.device !== 'pad') return; for (const g of navigator.getGamepads?.() ?? []) void g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => { }); }
}
export const input = new Input();
