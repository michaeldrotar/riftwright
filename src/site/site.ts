import '../moved'
import { ARMS, HEADS, LEGS, WELD } from './shown'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const move = (el: Element, frames: Keyframe[], duration: number) => { if (!calm.matches) el.animate(frames, { duration, easing: 'cubic-bezier(.3,1.6,.5,1)' }) }

/** Sparks from a point in a box, given in percent. */
function sparks(box: HTMLElement, x: number, y: number) {
  if (calm.matches) return
  for (let i = 0; i < 16; i++) {
    const s = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 130
    s.className = 'spark'; s.style.left = `${x}%`; s.style.top = `${y}%`; box.append(s)
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d
    s.animate([{ transform: `rotate(${a}rad)` }, { transform: `translate(${dx}px,${dy - 30}px) rotate(${a}rad)`, offset: 0.5 }, { transform: `translate(${dx * 1.4}px,${dy + 90}px) rotate(${a}rad) scale(0)` }], { duration: 350 + Math.random() * 300, easing: 'ease-out' }).onfinish = () => s.remove()
  }
}
const load = (src: string) => { const i = new Image(); i.src = src; return i.decode().then(() => src) }
/** Shows the latest picture asked for once it has loaded, so the old one never leaves a hole. */
function screen(img: HTMLImageElement) {
  let last = ''
  return (src: string, then: () => void) => { last = src; load(src).then(() => { if (last === src) { img.src = src; then() } }, () => { }) }
}

if ([1, 2, 3].some((n) => { try { return localStorage.getItem(`riftwright:slot${n}`) } catch { return false } })) $('note').textContent = 'Your workshop is right where you left it.'

// The builder: every mech it can make is a picture of its own.
const SHELF = { head: HEADS, arms: ARMS, legs: LEGS }, SPOT = { head: [47, 25], arms: [38, 52], legs: [48, 74] }
type Slot = keyof typeof SHELF
const on: Record<Slot, number> = { head: 1, arms: 0, legs: 0 }
const picture = (o: typeof on) => `/media/home/builder/${HEADS[o.head].id}-${ARMS[o.arms].id}-${LEGS[o.legs].id}.webp`
const after = (slot: Slot) => ({ ...on, [slot]: (on[slot] + 1) % SHELF[slot].length })
const mech = $<HTMLImageElement>('mech'), show = screen(mech)
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-swap]')) {
  const slot = b.dataset.swap as Slot, ready = () => void load(picture(after(slot))).catch(() => { })
  b.addEventListener('pointerenter', ready); b.addEventListener('focus', ready)
  b.addEventListener('click', () => {
    Object.assign(on, after(slot))
    const part = SHELF[slot][on[slot]], [name, text] = $('fitted').children
    name.textContent = part.name; text.textContent = part.text
    show(picture(on), () => {
      sparks(mech.parentElement!, 41.25 + SPOT[slot][0] / 2, SPOT[slot][1])
      move($('stage'), slot === 'arms' ? [{ translate: '-10px' }, { translate: '6px' }, { translate: '0' }] : [{ translate: `0 ${slot === 'head' ? 8 : -12}px` }, { translate: '0' }], 260)
      ready()
    })
  })
}

// The clip plays while it is pointed at, while its button has focus, or in the middle of a touch screen.
const clip = $<HTMLVideoElement>('clip'), roll = $('roll'), reel = $('reel')
const say = () => { reel.classList.toggle('on', !clip.paused); roll.lastElementChild!.textContent = clip.paused ? 'Play clip' : 'Pause clip' }
clip.addEventListener('play', say); clip.addEventListener('pause', say)
/** What the button was last used for. It wins until the clip is left alone. */
let choice: 'play' | 'pause' | null = null
const start = () => { if (!calm.matches && choice !== 'pause') clip.play().catch(() => { }) }, stop = () => { if (choice !== 'play') clip.pause() }
reel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') start() })
reel.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { stop(); if (choice === 'pause') choice = null } })
roll.addEventListener('focus', () => { if (roll.matches(':focus-visible')) start() })
roll.addEventListener('blur', () => { if (!reel.matches(':hover')) stop() })
roll.addEventListener('click', () => { if (clip.paused) { choice = 'play'; clip.play().catch(() => { }) } else { choice = 'pause'; clip.pause() } })
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) clip.pause()
  else if (matchMedia('(hover: none)').matches) start()
}, { rootMargin: '-35% 0px' }).observe(clip)

// The wreck: one part at a time until it is whole, then out it goes again.
const FIXED = ['Legs: fine. Everything else: gone.', 'One arm on. It’s a fist the size of a fridge.', 'Two arms. The harpoon still works.', 'Now it has a horn. The neighbors will love that.', 'Ram skull on. Good as new, more or less.']
const NEXT = ['Weld an arm on', 'Weld the other arm on', 'Weld the horn on', 'Weld the head on', 'Send it back out'], AT = [[63, 48], [40, 50], [40, 24], [50, 28]]
const wreck = $<HTMLImageElement>('wreck'), torch = $('torch'), put = screen(wreck), frame = (n: number) => `/media/home/weld/${n}.webp`
let welded = 0
const warm = () => void load(frame((welded + 1) % (WELD + 1))).catch(() => { })
torch.addEventListener('pointerenter', warm); torch.addEventListener('focus', warm)
torch.addEventListener('click', () => {
  welded = (welded + 1) % (WELD + 1); const n = welded
  $('state').textContent = n ? FIXED[n] : `That went badly. ${FIXED[0]}`
  torch.lastElementChild!.textContent = NEXT[n]
  put(frame(n), () => {
    if (n) { sparks(wreck.parentElement!, AT[n - 1][0], AT[n - 1][1]); move(wreck, [{ translate: '0 -8px' }, { translate: '0' }], 220) }
    else move(wreck, [{ translate: '105%' }, { translate: '0' }], 420)
    warm()
  })
})
