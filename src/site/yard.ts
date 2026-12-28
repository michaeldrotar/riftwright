import * as THREE from 'three'
import { CHASSIS, PARTS, SLOT_NAME } from '../data/parts'
import { PAINTS } from '../data/projects'
import { skyEnv } from '../render/env'
import { MechView } from '../render/mech'
import { MOUNTS, SHELF, first, shelf } from './shown'

type Sparks = (box: HTMLElement, x: number, y: number) => void
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const SHADOW = new THREE.MeshBasicMaterial({ color: '#12110e' })
const after = <T>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/** Lets a visitor put a mech together. Whatever they haven't picked yet stands there as an outline. */
export function openYard({ calm, sparks }: { calm: MediaQueryList; sparks: Sparks }) {
  // What is on the turntable
  let frame = SHELF.frame[0], paint = PAINTS[1], painted = false
  const picked: Record<string, string> = {}
  const mounts = () => MOUNTS.filter((key) => CHASSIS[frame].slots.some((s) => s.key === key))

  // Drawing it
  const box = $('show'), r = new THREE.WebGLRenderer({ alpha: true, antialias: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100), table = new THREE.Group()
  r.toneMapping = THREE.ACESFilmicToneMapping
  scene.environment = skyEnv(new THREE.PMREMGenerator(r), '#c8b8a0', '#3a342e', '#fff0d0'); scene.environmentIntensity = 0.6
  const key = new THREE.DirectionalLight('#ffe6c0', 2.4), rim = new THREE.DirectionalLight('#8fc0ff', 1.3)
  key.position.set(4, 6, 5); rim.position.set(-5, 3, -4); scene.add(key, rim, new THREE.AmbientLight('#8a8078', 0.5), table)
  r.domElement.setAttribute('aria-hidden', 'true'); box.append(r.domElement)

  let mech: MechView, yaw = 0.5, goal = 0.5, pop = 0, popped: { group: THREE.Object3D; size: THREE.Vector3 } | null = null
  const at = { y: 2, d: 12 }, to = { y: 2, d: 12 }
  function assemble() {
    if (mech) { table.remove(mech.root); mech.dispose() }
    mech = new MechView({ chassis: frame, paint, parts: Object.fromEntries(mounts().map((key) => [key, picked[key] ?? first(key)])) })
    const color = new Set<THREE.Object3D>()
    for (const k in mech.parts) if (picked[k]) mech.parts[k].group.traverse((o) => color.add(o))
    const parts = new Set<THREE.Object3D>(); for (const k in mech.parts) mech.parts[k].group.traverse((o) => parts.add(o))
    mech.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(parts.has(o) ? color.has(o) : painted)) (o as THREE.Mesh).material = SHADOW })
    table.add(mech.root); table.rotation.y = 0; table.scale.setScalar(1); mech.update(0.016, 0, 0, 0, 0, 0); table.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(mech.root), wide = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), tan = Math.tan(cam.fov * Math.PI / 360)
    to.y = (b.min.y + b.max.y) / 2; to.d = Math.max((b.max.y - b.min.y) / 2, wide / cam.aspect) / tan * 1.12 + wide * 0.6
  }
  function draw(dt: number) {
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 9)
    yaw += (goal - yaw) * k; at.y += (to.y - at.y) * k; at.d += (to.d - at.d) * k; pop = calm.matches ? 0 : Math.max(0, pop - dt * 3)
    popped?.group.scale.copy(popped.size).multiplyScalar(1 + Math.sin(pop * Math.PI * 1.5) * pop * -0.35)
    mech.update(calm.matches ? 0 : dt, 0, 0, 0, 0, 0); table.rotation.y = yaw
    cam.position.set(0, at.y + at.d * 0.24, at.d * 0.97); cam.lookAt(0, at.y, 0); r.render(scene, cam)
  }
  // It only moves for a moment after something was done to it.
  let until = 0, last = 0, running = false
  function wake(ms = 1400) {
    until = performance.now() + (calm.matches ? 0 : ms); if (running) return
    running = true; last = performance.now()
    requestAnimationFrame(function step(now) { draw(Math.min(0.05, Math.max(0, now - last) / 1000)); last = now; running = now < until; if (running) requestAnimationFrame(step) })
  }
  new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); assemble(); Object.assign(at, to); draw(0)
  }).observe(box)

  /** Puts the new part where it can be seen, with a jolt and some sparks. */
  function fit(key?: string) {
    assemble()
    const p = key ? mech.parts[key] : null, v = new THREE.Vector3()
    popped = { group: p?.group ?? table, size: (p?.group ?? table).scale.clone() }; pop = 1
    if (key) { mech.slotPos(key, v); goal = key.startsWith('back') ? Math.PI - 0.6 : key === 'legs' ? 0.5 : v.x < -0.05 ? 0.45 : v.x > 0.05 ? -0.45 : 0.35 }
    wake()
    const spot = key ? v.applyAxisAngle(new THREE.Vector3(0, 1, 0), goal) : v.set(0, to.y, 0)
    cam.position.set(0, to.y + to.d * 0.24, to.d * 0.97); cam.lookAt(0, to.y, 0); cam.updateMatrixWorld(); spot.project(cam)
    sparks(box, (spot.x + 1) * 50, (1 - spot.y) * 50)
  }

  // The buttons. Every mount any frame has is always there, so nothing moves when the frame changes.
  const list = $('mounts'), said = $('fitted')
  const button = (label: string, spot: string, press: () => void) => {
    const b = document.createElement('button'), what = document.createElement('small'), now = document.createElement('span')
    b.type = 'button'; b.dataset.at = b.style.gridArea = spot; what.textContent = label; b.append(what, ' ', now); b.addEventListener('click', () => { clearTimeout(rolling); press(); relabel() })
    list.append(b); return Object.assign(b, { now })
  }
  const say = ({ name, desc }: { name: string; desc: string }) => { said.textContent = `${name}. ${desc}` }
  const frames = button('Frame', 'frame', () => { frame = painted ? after(SHELF.frame, frame) : frame; painted = true; fit(); say(CHASSIS[frame]) })
  const paints = button('Paint', 'paint', () => { paint = painted ? after(PAINTS, paint) : paint; painted = true; fit(); said.textContent = `${paint.name}.` })
  const slots = MOUNTS.map((key) => ({ key, b: button(SLOT_NAME[key], key, () => { picked[key] = picked[key] ? after(shelf(key), picked[key]) : first(key); say(PARTS[picked[key]]); fit(key) }) }))
  const has = document.createElement('i'), cans = document.createElement('i')
  frames.append(' ', has); paints.append(cans); cans.append(...'abc'.split('').map(() => document.createElement('b')))
  function relabel() {
    const here = mounts(), count = (kind: string, name: string) => { const n = here.filter((k) => k.startsWith(kind)).length; return n ? [`${n} ${name}${n > 1 ? 's' : ''}`] : [] }
    frames.now.textContent = painted ? CHASSIS[frame].name : 'Pick one'; has.textContent = [...count('head', 'head'), ...count('arm', 'arm'), ...count('sho', 'shoulder')].join(', ')
    paints.now.textContent = painted ? paint.name : 'Open a can'; [paint.a, paint.b, paint.c].forEach((c, i) => { (cans.children[i] as HTMLElement).style.background = painted ? c : '' })
    for (const { key, b } of slots) { b.disabled = !here.includes(key); b.now.textContent = b.disabled ? 'No mount' : picked[key] ? PARTS[picked[key]].name : 'Add one' }
  }

  // The die. It lands on a random mech after rattling through a few others.
  let rolling = 0
  const dice = document.createElement('button')
  dice.type = 'button'; dice.className = 'dice'
  dice.innerHTML = `<svg viewBox="-52 -60 104 120" aria-hidden="true">${['.866 .5 -.866 .5 0 -58', '.866 .5 0 1 -50.2 -29', '.866 -.5 0 1 0 0'].map((m) => `<g transform="matrix(${m})"><path d="M1 1h56v56H1z"/><g></g></g>`).join('')}</svg>Randomize`
  const cube = dice.querySelector('svg')!, sides = [...cube.querySelectorAll('g g')]
  const PIPS = ['4', '26', '246', '0268', '02468', '012678'], nut = 'M-7.5 0l3.75-6.5h7.5L7.5 0l-3.75 6.5h-7.5zM3 0a3 3 0 1 0-6 0a3 3 0 1 0 6 0z'
  const turnUp = () => { const n = [1, 2, 3, 4, 5, 6].sort(() => Math.random() - 0.5); sides.forEach((s, i) => { s.innerHTML = [...PIPS[n[i] - 1]].map((p) => `<path fill-rule="evenodd" transform="translate(${13 + (+p % 3) * 16} ${13 + Math.floor(+p / 3) * 16})" d="${nut}"/>`).join('') }) }
  function roll(left: number) {
    frame = any(SHELF.frame.filter((f) => f !== frame)); paint = any(PAINTS); painted = true
    for (const key of mounts()) picked[key] = any(shelf(key))
    goal = 0.5; turnUp(); relabel()
    if (left) { assemble(); wake(); rolling = window.setTimeout(() => roll(left - 1), 170); return }
    fit(); said.textContent = `${CHASSIS[frame].name} frame, ${mounts().length} parts, no plan.`
  }
  dice.addEventListener('click', () => {
    clearTimeout(rolling); if (calm.matches) return roll(0)
    cube.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-55%) rotate(200deg) scale(1.12)', easing: 'ease-in' }, { transform: 'translateY(0) rotate(360deg) scale(1.1, .82)', offset: 0.75 }, { transform: 'translateY(-10%) rotate(360deg)', offset: 0.88 }, { transform: 'rotate(360deg)' }], 680)
    roll(3)
  })
  turnUp(); relabel()

  // Turning it around
  const turn = document.createElement('button')
  turn.type = 'button'; turn.className = 'turn'; turn.textContent = 'Turn'
  turn.addEventListener('click', () => { goal += Math.PI / 2; wake() }); box.after(dice, turn)
  let from: number | null = null
  box.addEventListener('pointerdown', (e) => { from = e.clientX; box.setPointerCapture(e.pointerId) })
  box.addEventListener('pointermove', (e) => { if (from === null) return; goal += (e.clientX - from) * 0.012; from = e.clientX; wake(500) })
  for (const end of ['pointerup', 'pointercancel']) box.addEventListener(end, () => { from = null })
}
