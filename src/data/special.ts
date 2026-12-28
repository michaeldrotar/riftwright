import type { Flag, Special } from './types';

/** "Name|icon|What it does|count+2 dmg*1.3 status=burn @retaliate+1". An @ switches on something for the whole mech. */
export const special = (t: string): Special => {
  const [name, icon, text, ops] = t.split('|'), m: Special = { name, icon, text };
  for (const o of ops.split(' ')) { const r = /^(@?)([a-z]+)([+*=])(.+)$/i.exec(o); if (!r) throw new Error('bad special ' + t); const v = Number(r[4]); if (r[1]) (m.flags ??= {})[r[2] as Flag] = v; else ((m[r[3] === '+' ? 'add' : r[3] === '*' ? 'mul' : 'set'] ??= {}) as Record<string, unknown>)[r[2]] = Number.isNaN(v) ? r[4] : v; }
  return m;
};
