/**
 * Riftwright used to live at michaeldrotar.com/riftwright. Browsers keep saves per address, so
 * the old address sends them along in the link, and they are put in place here before
 * the game reads them.
 */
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

/** Put them in place once. `replace` decides if this browser already has other saves here. */
export function settle(saves: Record<string, string>, box: Storage, replace: () => boolean) {
  if (box.getItem(DONE)) return
  const entries = Object.entries(saves)
  const taken = entries.some(([k, v]) => ![null, v].includes(box.getItem(k)))
  if (!taken || replace()) for (const [k, v] of entries) box.setItem(k, v)
  box.setItem(DONE, '1')
}

if (typeof location !== 'undefined' && location.hash.startsWith(HEAD)) {
  const { hash } = location
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const saves = sent(hash, document.referrer, () => !localStorage.getItem(DONE) && confirm('Bring your Riftwright save here from michaeldrotar.com?'))
    if (saves) settle(saves, localStorage, () => confirm('Riftwright has moved here from michaeldrotar.com. You have a save from there and another one here. Replace the one here with the one from michaeldrotar.com?'))
  } catch { /* Without storage there is nothing to keep. */ }
}
