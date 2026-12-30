import { clamp } from './util';

/** How long a still picture goes on being drawn after a change, in ms, so the change has settled. */
const SETTLE = 200;

/** Decides which of the display's frames are drawn. A still picture stays on screen without being drawn again. */
export class Pace {
  private last = -1e9; private until = 0; private asleep = true;
  /** Called when something has to be drawn, to start looking at frames again. */ onStir: () => void = () => { };
  /** Something changed that has to be drawn. */
  stir(now: number) { this.until = now + SETTLE; this.onStir(); }
  /** Seconds to move on by before drawing this frame, or null to leave the picture as it is. */
  step(now: number, moving: boolean): number | null {
    const dt = this.asleep ? 1 / 60 : clamp((now - this.last) / 1000, 0, 0.1); this.asleep = !moving && now >= this.until; if (this.asleep) return null;
    this.last = now; return dt;
  }
  get still() { return this.asleep; }
}
