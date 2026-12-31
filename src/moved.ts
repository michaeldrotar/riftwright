/**
 * Riftwright used to live at michaeldrotar.com/riftwright. Browsers keep saves per address, so
 * the old address sends them along in the link, and they are put in place here before
 * the game reads them.
 */
import { clock } from './core/util'

const OLD = 'https://www.michaeldrotar.com'
const HEAD = '#moved='
const DONE = 'riftwright.moved'

/**
 * What the old address sent, or null. Anybody could write a link, so when a browser hides
 * where it came from, `trust` asks the player.
 */
export function sent(hash: string, referrer: string, trust: () => boolean): Record<string, string> | null {
  if (!hash.startsWith(HEAD) || !(referrer ? referrer.startsWith(`${OLD}/`) : trust())) return null
  try {
    const bytes = Uint8Array.from(atob(hash.slice(HEAD.length)), (c) => c.charCodeAt(0))
    const all = Object.entries(JSON.parse(new TextDecoder().decode(bytes)))
    return Object.fromEntries(all.filter((e): e is [string, string] => /^riftwright\b/.test(e[0]) && typeof e[1] === 'string'))
  } catch {
    return null
  }
}

const BAYS = ['1', '2', '3'].map((n) => `riftwright:slot${n}`)
const describe = (text: string) => {
  try {
    const { callsign, playtime } = JSON.parse(text)
    return `${callsign}, ${clock(playtime / 60)} hours`
  } catch {
    return null
  }
}

/**
 * Put them in place once. What is here stays: a workshop whose bay is taken goes to an empty one.
 * Only when there is none, `replace` decides between the two.
 */
export function settle(saves: Record<string, string>, box: Storage, replace: (bay: string, here: string, there: string) => boolean) {
  if (box.getItem(DONE)) return
  const empty = (k: string) => box.getItem(k) === null && box.getItem(`${k}:bak`) === null
  const clashes: [string, string][] = []
  for (const [k, text] of Object.entries(saves)) {
    if (empty(k)) box.setItem(k, text)
    else if (BAYS.includes(k) && box.getItem(k) !== text && describe(text)) clashes.push([k, text])
  }
  for (const [k, text] of clashes) {
    const free = BAYS.find(empty), bay = k.slice(-1)
    if (free) box.setItem(free, JSON.stringify({ ...JSON.parse(text), slot: +free.slice(-1) }))
    else if (replace(bay, describe(box.getItem(k) ?? '') ?? 'a damaged workshop', describe(text)!)) box.setItem(k, text)
  }
  box.setItem(DONE, '1')
}

if (typeof location !== 'undefined' && location.hash.startsWith(HEAD)) {
  const { hash } = location
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const saves = sent(hash, document.referrer, () => !localStorage.getItem(DONE) && confirm('Bring your Riftwright save here from michaeldrotar.com?'))
    if (saves) settle(saves, localStorage, (bay, here, there) => confirm(`Riftwright has moved here from michaeldrotar.com. Bay ${bay} has a different workshop in each place, and no bay is empty.

Here: ${here}
From michaeldrotar.com: ${there}

Choose OK to use the one from michaeldrotar.com. It replaces the one here, and in your Stay Put Games account if you have one. Choose Cancel to keep the one here.`))
  } catch { /* Without storage there is nothing to keep. */ }
}
