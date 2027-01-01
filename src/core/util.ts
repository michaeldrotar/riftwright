export class RNG {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  weighted<T>(a: readonly T[], w: (t: T) => number): T {
    let sum = 0;
    for (const x of a) sum += Math.max(0, w(x));
    let r = this.next() * sum;
    for (const x of a) { r -= Math.max(0, w(x)); if (r <= 0) return x; }
    return a[a.length - 1];
  }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  sample<T>(a: readonly T[], n: number): T[] { return this.shuffle([...a]).slice(0, n); }
}

export const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const angDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const turn = (a: number, b: number, max: number) => a + clamp(angDiff(a, b), -max, max);
export type Spot = { x: number; z: number };
export const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** The direction from one spot to another. */
export const toward = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, to.z - from.z);
/** The same as a step of length one. */
export const course = (from: Spot, to: Spot): Spot => { const l = dist(from, to) || 1; return { x: (to.x - from.x) / l, z: (to.z - from.z) / l }; };
/** How far along a line from a spot something is, and how far to the side of it. */
export const along = (from: Spot, ang: number, to: Spot): [number, number] => { const s = Math.sin(ang), c = Math.cos(ang), dx = to.x - from.x, dz = to.z - from.z; return [dx * s + dz * c, Math.abs(dx * c - dz * s)]; };
/** Does a fan from a spot touch something round? */
export const inFan = (from: Spot, ang: number, arc: number, len: number, to: Spot & { r: number }) => { const d = dist(to, from); return d - to.r <= len && (arc >= 6.2 || Math.abs(angDiff(ang, toward(from, to))) < arc / 2 + Math.atan2(to.r, d)); };
/** The spot a distance away from another in a direction. */
export const ahead = (from: Spot, ang: number, d: number): Spot => ({ x: from.x + Math.sin(ang) * d, z: from.z + Math.cos(ang) * d });
export const fmt = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return +(n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
  if (a >= 1e4) return +(n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k';
  return String(Math.round(n));
};
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const uid = () => Math.random().toString(36).slice(2, 10);
export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
export const roman = (n: number) => ROMAN[n] ?? String(n);
