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

it('puts them in place once', () => {
  const { all, storage } = box()
  settle(saves, storage, () => false)
  expect(all.get('riftwright:slot0')).toBe(saves['riftwright:slot0'])
  all.set('riftwright:slot0', 'played on')
  settle(saves, storage, () => true)
  expect(all.get('riftwright:slot0')).toBe('played on')
})

it('asks before it replaces a save', () => {
  for (const yes of [true, false]) {
    const { all, storage } = box({ 'riftwright:slot0': 'here' })
    settle(saves, storage, () => yes)
    expect(all.get('riftwright:slot0')).toBe(yes ? saves['riftwright:slot0'] : 'here')
  }
})
