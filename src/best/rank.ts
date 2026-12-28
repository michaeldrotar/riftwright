import { decode } from '../core/save'
import { MAP } from '../data/maps'
import { CHASSIS, PARTS } from '../data/parts'
import type { BestRun, Paint } from '../game/model'
import { feat } from '../game/workshop'

export interface Entry { id: string; name: string; builder: string; chassis: string; paint: Paint; best: BestRun; runs: number; kills: number }
const n = (v: unknown) => Math.max(0, Number(v) || 0)

/** Every mech in these saves that has been out, the one that got the furthest first. Players' browsers wrote the saves, so nothing in them is taken for granted. */
export function rank(saves: string[]): Entry[] {
  return saves.flatMap((text, i) => {
    const s = decode(text)
    return (s?.mechs ?? []).flatMap((m, k): Entry[] => {
      const b = m?.best
      if (!b || !CHASSIS[m.chassis] || !MAP[b.map]) return []
      const slots = CHASSIS[m.chassis].slots.filter(({ key, type }) => PARTS[b.parts?.[key]]?.slot === type)
      return [{
        id: `${i}-${k}`, name: String(m.name), builder: String(s!.callsign), chassis: m.chassis, paint: m.paint, runs: n(m.runs), kills: n(m.kills),
        best: { map: b.map, threat: Math.max(1, n(b.threat)), won: !!b.won, time: n(b.time), kills: n(b.kills), level: n(b.level), rating: n(b.rating), parts: Object.fromEntries(slots.map(({ key }) => [key, b.parts[key]])) },
      }]
    })
  }).sort((a, b) => feat(b.best) - feat(a.best) || b.best.kills - a.best.kills)
}
