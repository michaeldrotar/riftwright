import { expect, it } from 'vitest'
import { rank } from '../src/best/rank'
import { encode } from '../src/core/save'
import type { BestRun } from '../src/game/model'
import { STARTERS, newSave } from '../src/game/workshop'

const run = (o: Partial<BestRun>): BestRun => ({ map: 'farm', threat: 1, won: false, time: 600, kills: 500, level: 20, rating: 90, parts: { armL: 'buzzsaw' }, ...o })
const workshop = (mech: string, best?: BestRun) => { const s = newSave(1, STARTERS[0], 'Ada'); Object.assign(s.mechs[0], { name: mech, best }); return encode(s) }

it('puts the mech that got the furthest first, and leaves out those that never went', () => {
  const saves = [workshop('Early', run({ time: 200 })), workshop('Home'), workshop('Winner', run({ won: true, time: 1300 })), workshop('Late', run({ time: 1100 })), workshop('Deadlier', run({ time: 200, kills: 900 })), workshop('Hero', run({ map: 'hollow', threat: 5, won: true }))]
  expect(rank(saves).map((e) => e.name)).toEqual(['Hero', 'Winner', 'Late', 'Deadlier', 'Early'])
  expect(rank(saves)[0]).toMatchObject({ builder: 'Ada', chassis: 'rivet', best: { parts: { armL: 'buzzsaw' } } })
})
it('gets past damaged and made-up saves', () => {
  const odd = workshop('Odd', { ...run({}), kills: 'lots' as unknown as number, parts: { armL: 'strider', head: 'nothing', legs: 'treads' } })
  expect(rank(['nonsense', '{}', workshop('Nowhere', run({ map: 'moon' })), odd])).toMatchObject([{ name: 'Odd', best: { kills: 0, parts: { legs: 'treads' } } }])
})
