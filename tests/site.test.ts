// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BOSSES } from '../src/data/bosses'
import { MAPS } from '../src/data/maps'
import { CHASSIS, CHASSIS_LIST, PARTS, PART_LIST } from '../src/data/parts'
import { SAMPLES } from '../src/dev/builds'
import { CREW, GARAGE, MOUNTS, SHELF, WELD, first, shelf } from '../src/site/shown'
import { ICONS } from '../src/ui/icons.gen'

const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8').replace(/<link rel="stylesheet".*>/, ''), 'text/html')
const text = page.body.textContent!
const $ = (id: string) => page.getElementById(id)!
const has = (path: string) => existsSync('public' + path)

it('has a picture of every mech it shows', () => {
  const all = GARAGE.map((m) => `/media/home/garage/${m.id}.webp`)
  expect(all.filter((p) => !has(p))).toEqual([])
  expect(Array.from({ length: WELD + 1 }, (_, i) => `/media/home/weld/${i}.webp`).filter((p) => !has(p))).toEqual([])
  expect([...page.querySelectorAll('img')].map((i) => i.getAttribute('src')!).filter((p) => !has(p))).toEqual([])
})
it('says what is true of the game', () => {
  expect(text).toContain(`one of ${CHASSIS_LIST.length} frames and fill it from ${PART_LIST.length} parts`)
  expect([...page.querySelectorAll('.fronts h4')].map((e) => e.textContent)).toEqual(MAPS.map((m) => m.name))
  const warnings = Object.values(BOSSES).map((b) => `“${b.warn.text}”`)
  expect([...page.querySelectorAll('.fronts p')].map((e) => e.textContent!).filter((t) => !warnings.includes(t))).toEqual([])
  expect(GARAGE.filter((m) => SAMPLES.find((s) => s.id === m.id)?.name !== m.name)).toEqual([])
  expect([...page.querySelectorAll('.crew h3')].map((e) => e.textContent)).toEqual(CREW.map((id) => SAMPLES.find((s) => s.id === id)!.name))
  expect($('built').textContent).toBe(`${GARAGE[0].name} ${GARAGE[0].text}`)
})
it('counts every full mech once, whatever order its mods are in', () => {
  const kinds = (type: string) => BigInt(PART_LIST.filter((p) => p.slot === type).length)
  const mechs = CHASSIS_LIST.map(({ slots }) => {
    const mods = slots.filter((s) => s.type === 'mod').length
    const mounts = slots.filter((s) => s.type !== 'mod').reduce((n, s) => n * kinds(s.type), 1n)
    return Array.from({ length: mods }, (_, i) => BigInt(i + 1)).reduce((n, i) => (n * (kinds('mod') + i - 1n)) / i, mounts)
  })
  expect(page.querySelector('.count b')!.textContent).toBe(mechs.reduce((a, b) => a + b).toLocaleString('en-US'))
})
it('lets visitors put a part of the right kind on every mount, and starts pairs out different', () => {
  for (const { key, type } of SHELF.frame.flatMap((f) => CHASSIS[f].slots).filter((s) => s.type !== 'mod')) expect(shelf(key).map((id) => PARTS[id]?.slot), key).toEqual(shelf(key).map(() => type))
  for (const f of SHELF.frame) for (const kind of ['head', 'arm', 'sho', 'back']) { const parts = CHASSIS[f].slots.filter((s) => s.key.startsWith(kind)).map((s) => first(s.key)); expect(new Set(parts).size, f + kind).toBe(parts.length); expect(parts).not.toContain(undefined) }
})
it('has a button for every mount its frames have between them', () => {
  const used = SHELF.frame.flatMap((f) => CHASSIS[f].slots).filter((s) => s.type !== 'mod').map((s) => s.key)
  expect([...MOUNTS].sort()).toEqual([...new Set(used)].sort())
})
it('leads to the game', () => {
  expect([...page.querySelectorAll('a.play')].map((a) => a.getAttribute('href'))).toEqual(['/play', '/play', '/play'])
})
it('credits every icon in the notices it links to', () => {
  const path = page.querySelector('.end a[href$=".txt"]')!.getAttribute('href')!
  const credits = readFileSync('public' + path, 'utf8').split('Icons made by these artists:')[1].split('The full license:')[0]
  const listed = credits.match(/^ {2}.*/gm)!.join(' ').split(/[\s,]+/).filter(Boolean)
  expect(listed.sort()).toEqual(Object.keys(ICONS).sort())
})
