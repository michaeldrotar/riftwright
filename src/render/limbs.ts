import type { Geo, Opt } from './geo';

/** What every creature model is built from. All face +z, stand on y=0 and animate in the vertex shader. */
export type F = (g: Geo) => void;
export const LEG = (phase: number, w = 1): Opt['an'] => [w, phase, 0];
export const FLAP: Opt['an'] = [1, 0, 1], HIT = (w = 1): Opt['an'] => [w, 0, 2], PULSE = (w = 1, p = 0): Opt['an'] => [w, p, 3], ORB = (sp: number, p = 0): Opt['an'] => [sp, p, 4], BOBB = (w: number, p = 0): Opt['an'] => [w, p, 5];
export const GL = (e: number): [number, number, number] => [0, 0.35, e];
export const CH: [number, number, number] = [0.15, 0.38, 0], FL: [number, number, number] = [0.02, 0.55, 0], BN: [number, number, number] = [0.05, 0.45, 0], PO: [number, number, number] = [0.25, 0.22, 0], RU: [number, number, number] = [0.65, 0.55, 0];
/** One jointed leg: hip, knee, foot. Mirrored on both sides. */
export const leg = (g: Geo, hx: number, hy: number, hz: number, kx: number, ky: number, kz: number, fx: number, fz: number, r: number, k: string, k2: string, ph: number, m = CH) => {
  for (const s of [1, -1]) { const p = ph + (s < 0 ? Math.PI : 0); g.seg(s * hx, hy, hz, s * kx, ky, kz, r, r * 0.8, k, { an: LEG(p, 0.6), anY: hy + 0.05, m }).seg(s * kx, ky, kz, s * fx, 0, fz, r * 0.85, r * 0.18, k2, { an: LEG(p, 1), anY: hy + 0.05, m }); }
};
export const eyes = (g: Geo, x: number, y: number, z: number, r: number, k: string, e = 3) => g.sph(r, x, y, z, k, { m: GL(e), det: 0 }).sph(r, -x, y, z, k, { m: GL(e), det: 0 });
export const C = { shell: '#8a3b2e', shell2: '#5a2430', flesh: '#c98a5a', bone: '#e6d3a8', acid: '#c6f03c', orange: '#ff8a2a', pale: '#e9e0f5', vio: '#7a4fc0', deep: '#3a2466', glow: '#d79bff', pink: '#ff7be0', rust: '#6b4a3a', iron: '#4a4d52', dark: '#24262a', teal: '#3ff0d0' };
