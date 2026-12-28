// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BOSSES } from '../src/data/bosses'
import { MAPS } from '../src/data/maps'
import { CHASSIS_LIST, PARTS, PART_LIST } from '../src/data/parts'
import { ARMS, HEADS, LEGS, WELD } from '../src/site/shown'
import { ICONS } from '../src/ui/icons.gen'

const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8').replace(/<link rel="stylesheet".*>/, ''), 'text/html')
const text = page.body.textContent!
const has = (path: string) => existsSync('public' + path)

it('has a picture of every mech the homepage can build', () => {
  const all = HEADS.flatMap((h) => ARMS.flatMap((a) => LEGS.map((l) => `/media/home/builder/${h.id}-${a.id}-${l.id}.webp`)))
  expect(all.filter((p) => !has(p))).toEqual([])
  expect(Array.from({ length: WELD + 1 }, (_, i) => `/media/home/weld/${i}.webp`).filter((p) => !has(p))).toEqual([])
  expect([...page.querySelectorAll('img')].map((i) => i.getAttribute('src')!).filter((p) => !has(p))).toEqual([])
})
it('says what is true of the game', () => {
  expect(text).toContain(`${PART_LIST.length} parts and ${CHASSIS_LIST.length} frames`)
  expect([...page.querySelectorAll('.fronts h4')].map((e) => e.textContent)).toEqual(MAPS.map((m) => m.name))
  const warnings = Object.values(BOSSES).map((b) => `“${b.warn.text}”`)
  expect([...page.querySelectorAll('.fronts p')].map((e) => e.textContent!).filter((t) => !warnings.includes(t))).toEqual([])
  expect([...HEADS, ...LEGS].filter((p) => PARTS[p.id]?.name !== p.name)).toEqual([])
  expect(ARMS.filter((p) => !PARTS[p.id])).toEqual([])
})
it('leads to the game', () => {
  expect([...page.querySelectorAll('a.play')].map((a) => a.getAttribute('href'))).toEqual(['/play', '/play'])
})
it('credits every icon in the notices it links to', () => {
  const path = page.querySelector('.end a[href$=".txt"]')!.getAttribute('href')!
  const credits = readFileSync('public' + path, 'utf8').split('Icons made by these artists:')[1].split('The full license:')[0]
  const listed = credits.match(/^ {2}.*/gm)!.join(' ').split(/[\s,]+/).filter(Boolean)
  expect(listed.sort()).toEqual(Object.keys(ICONS).sort())
})
