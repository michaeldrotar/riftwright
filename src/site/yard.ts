import * as THREE from 'three'
import { CHASSIS, PARTS } from '../data/parts'
import { PAINTS } from '../data/projects'
import { skyEnv } from '../render/env'
import { MechView } from '../render/mech'
import { SHELF, first, shelf } from './shown'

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
  const order = Object.keys(SHELF), place = ({ key, label }: { key: string; label: string }) => order.findIndex((k) => key.startsWith(k)) * 10 + +(key.match(/\d/)?.[0] ?? 1) + (/right/i.test(label) ? 0.5 : 0)
  /** The frame's mounts from top to bottom and left to right. Modules don't show. */
  const mounts = () => CHASSIS[frame].slots.filter((s) => s.type !== 'mod').sort((a, b) => place(a) - place(b))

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
    mech = new MechView({ chassis: frame, paint, parts: Object.fromEntries(mounts().map(({ key }) => [key, picked[key] ?? first(key)])) })
    const color = new Set<THREE.Object3D>()
    for (const k in mech.parts) if (picked[k]) mech.parts[k].group.traverse((o) => color.add(o))
    const parts = new Set<THREE.Object3D>(); for (const k in mech.parts) mech.parts[k].group.traverse((o) => parts.add(o))
    mech.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(parts.has(o) ? color.has(o) : painted)) (o as THREE.Mesh).material = SHADOW })
    table.add(mech.root); table.rotation.y = 0; table.scale.setScalar(1); mech.update(0.016, 0, 0, 0, 0, 0); table.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(mech.root), wide = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), tan = Math.tan(cam.fov * Math.PI / 360)
    to.y = (b.min.y + b.max.y) / 2; to.d = Math.max((b.max.y - b.min.y) / 2, wide / cam.aspect) / tan * 1.06 + wide * 0.6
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

  // The buttons, one for each mount this frame has
  const list = $('mounts'), said = $('fitted')
  const button = (label: string, press: () => void) => {
    const b = document.createElement('button'), what = document.createElement('small'), now = document.createElement('span')
    b.type = 'button'; what.textContent = label; b.append(what, ' ', now); b.addEventListener('click', press)
    return Object.assign(b, { now })
  }
  const frames = button('Frame', () => { frame = painted ? after(SHELF.frame, frame) : frame; painted = true; stock(); fit(); say(CHASSIS[frame]) })
  const paints = button('Paint', () => { paint = painted ? after(PAINTS, paint) : paint; painted = true; label(); fit(); said.textContent = `${paint.name}.` })
  const chance = button('Everything', () => {
    frame = any(SHELF.frame.filter((f) => f !== frame)); paint = any(PAINTS); painted = true
    for (const { key } of mounts()) picked[key] = any(shelf(key))
    stock(); goal = 0.5; fit(); said.textContent = `${CHASSIS[frame].name} frame, ${mounts().length} parts, no plan.`
  })
  let slots: { key: string; b: ReturnType<typeof button> }[] = []
  const say = ({ name, desc }: { name: string; desc: string }) => { said.textContent = `${name}. ${desc}` }
  function label() {
    frames.now.textContent = painted ? CHASSIS[frame].name : 'Pick one'; paints.now.textContent = painted ? paint.name : 'Open a can'; chance.now.textContent = 'Surprise me'
    for (const { key, b } of slots) b.now.textContent = picked[key] ? PARTS[picked[key]].name : 'Add one'
  }
  /** Keeps the buttons that stay, so the one that was just pressed keeps its focus. */
  function stock() {
    for (const { b } of slots) b.remove()
    slots = mounts().map(({ key, label: name }) => ({ key, b: button(name, () => { picked[key] = picked[key] ? after(shelf(key), picked[key]) : first(key); say(PARTS[picked[key]]); fit(key); label() }) }))
    paints.before(...slots.map((s) => s.b)); label()
  }
  list.append(frames, paints, chance); stock()

  // Turning it around
  const turn = document.createElement('button')
  turn.type = 'button'; turn.className = 'turn'; turn.textContent = 'Turn'
  turn.addEventListener('click', () => { goal += Math.PI / 2; wake() }); box.after(turn)
  let from: number | null = null
  box.addEventListener('pointerdown', (e) => { from = e.clientX; box.setPointerCapture(e.pointerId) })
  box.addEventListener('pointermove', (e) => { if (from === null) return; goal += (e.clientX - from) * 0.012; from = e.clientX; wake(500) })
  for (const end of ['pointerup', 'pointercancel']) box.addEventListener(end, () => { from = null })
}
