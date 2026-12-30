import { clamp } from './util';

/** Shortest wait between two frames, in ms, unless the player asks for all of them: every frame up to 100 a second, every other one on faster displays. */
const GAP = 9.5;
/** The same while slowed down, for about 30 frames a second on every display. */
const SLOW_GAP = 29;
/** How long a still picture goes on being drawn after a change, in ms, so the change has settled. */
const SETTLE = 200;

/** Decides which of the display's frames are drawn. A still picture stays on screen without being drawn again. */
export class Pace {
  private last = -1e9; private until = 0; private asleep = true;
  /** Draw every frame the display offers. */ full = false;
  /** Draw about 30 frames a second, even if `full` is set. */ slow = false;
  /** Called when something has to be drawn, to start looking at frames again. */ onStir: () => void = () => { };
  /** Something changed that has to be drawn. */
  stir(now: number) { this.until = now + SETTLE; this.onStir(); }
  /** Seconds to move on by before drawing this frame, or null to leave the picture as it is. */
  step(now: number, moving: boolean): number | null {
    const ms = now - this.last; if (!this.asleep && ms < (this.slow ? SLOW_GAP : this.full ? 0 : GAP)) return null;
    const dt = this.asleep ? 1 / 60 : clamp(ms / 1000, 0, 0.1); this.asleep = !moving && now >= this.until; if (this.asleep) return null;
    this.last = now; return dt;
  }
  get still() { return this.asleep; }
}
