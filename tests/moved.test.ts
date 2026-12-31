import { expect, it } from 'vitest'
import { sent, settle } from '../src/moved'

const saves = { 'riftwright:slot0': '{"name":"Zoë"}' }
const link = (o: object) => '#moved=' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))))
const OLD = 'https://www.michaeldrotar.com/'
function box(start: Record<string, string> = {}) {
  const all = new Map(Object.entries(start))
  return { all, storage: { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v) } as Storage }
}

it('reads saves that the old address sends, and nobody else', () => {
  const yes = () => true, no = () => false
  expect(sent(link(saves), OLD, no)).toEqual(saves)
  expect(sent(link(saves), 'https://example.com/', yes)).toBeNull()
  expect(sent('#moved=broken', OLD, yes)).toBeNull()
  expect(sent(link({ ...saves, other: 'x' }), OLD, no)).toEqual(saves)
})

it('asks the player when the browser hides where a link came from', () => {
  expect(sent(link(saves), '', () => true)).toEqual(saves)
  expect(sent(link(saves), '', () => false)).toBeNull()
})

const shop = (callsign: string, slot = 1) => JSON.stringify({ callsign, slot, playtime: 7200 })
const never = () => { throw new Error('Asked for nothing') }

it('puts them in place once', () => {
  const { all, storage } = box()
  settle({ 'riftwright:slot1': shop('Ada') }, storage, never)
  expect(all.get('riftwright:slot1')).toBe(shop('Ada'))
  all.set('riftwright:slot1', 'played on')
  settle({ 'riftwright:slot1': shop('Ada'), 'riftwright:slot2': shop('Ada', 2) }, storage, never)
  expect(all.get('riftwright:slot1')).toBe('played on')
  expect(all.has('riftwright:slot2')).toBe(false)
})

it('keeps what is here and brings the rest, without asking while a bay is empty', () => {
  const { all, storage } = box({ 'riftwright:slot1': shop('Ada'), 'riftwright:settings': 'mine' })
  settle({ 'riftwright:settings': 'theirs', 'riftwright:slot1': shop('Ben'), 'riftwright:slot2': shop('Cy', 2) }, storage, never)
  settle({ 'riftwright:slot1': 'damaged' }, box({ 'riftwright:slot1': shop('Ada') }).storage, never)
  expect(Object.fromEntries(all)).toMatchObject({ 'riftwright:settings': 'mine', 'riftwright:slot1': shop('Ada'), 'riftwright:slot2': shop('Cy', 2), 'riftwright:slot3': shop('Ben', 3) })
})

it('asks about each workshop that has no room, and only replaces those the player says', () => {
  const { all, storage } = box({ 'riftwright:slot1': shop('Ada'), 'riftwright:slot2': shop('Bo', 2), 'riftwright:slot3': shop('Cy', 3) }), asked: string[][] = []
  settle({ 'riftwright:slot1': shop('Dee'), 'riftwright:slot2': shop('Bo', 2), 'riftwright:slot3': shop('Eve', 3) }, storage, (...question) => { asked.push(question); return question[0] === '3' })
  expect(asked).toEqual([['1', 'Ada, 2:00 hours', 'Dee, 2:00 hours'], ['3', 'Cy, 2:00 hours', 'Eve, 2:00 hours']])
  expect([1, 2, 3].map((n) => all.get(`riftwright:slot${n}`))).toEqual([shop('Ada'), shop('Bo', 2), shop('Eve', 3)])
})
