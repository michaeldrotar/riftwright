/**
 * Takes the homepage's pictures, and the video of its garage, with the game's own renderer.
 *   npm i --no-save playwright ffmpeg-static
 *   npm run pictures                 writes public/media/home
 *   npm run pictures -- fronts       only these: garage, crew, weld or fronts
 * Starts its own server and uses the installed Chrome.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAPS } from '../src/data/maps'
import { PAINTS } from '../src/data/projects'
import { CREW, WELD } from '../src/site/shown'

const SCREEN = [1920, 1080]
type Look = { chassis: string; paint: number; parts: Record<string, string> }
const full: Record<string, string> = { legs: 'raptor', armL: 'pilefist', armR: 'harpoon', shoR: 'warhorn', head: 'ramskull' }

const JOBS: Record<string, () => Promise<void>> = {
  /** Three mechs in the workshop. The video is one turn of the turntable with everything else standing still, so it starts over without a jump. */
  garage: async () => {
    const [w, h] = SCREEN, page = await open({ w, h }, 1)
    await page.evaluate(async ({ w, h }) => {
      const load = (path: string): Promise<any> => import(path), win = window as any, { gfx, hangar } = win.game.G
      const [{ newMech, makePart }, { lookOf }, { SAMPLES }] = await Promise.all([load('/src/game/workshop.ts'), load('/src/render/mech.ts'), load('/src/dev/builds.ts')])
      const look = (id: string, paint: number) => { const s = SAMPLES.find((x: any) => x.id === id), m = newMech(s.chassis, '', paint); for (const k in m.parts) m.parts[k] = s.parts[k] ? makePart(s.parts[k]) : null; return lookOf(m) }
      win.requestAnimationFrame = () => 0; await new Promise((ok) => setTimeout(ok, 100))
      Math.random = () => 0.99; Object.assign(hangar, { shot: 'title', calm: true, userYaw: 0, spinV: 0, sparkT: 1e9 })
      const tall = h * 0.75; hangar.frame = { x: w * 0.69 - tall * 0.6, y: h * 0.11, w: tall * 1.2, h: tall }
      const parked = [{ id: 'long-reach', paint: 7, x: -5.1, z: -2.4, yaw: 0.4 }, { id: 'night-shift', paint: 3, x: 5.2, z: -3.6, yaw: -0.5 }]
      hangar.setMech(look('four-hands', 1), parked.map((p) => ({ key: p.id, look: look(p.id, p.paint) }))); hangar.measure = () => { }
      parked.forEach(({ x, z, yaw }, i) => {
        const o = hangar.others[i], light = hangar.key.clone(); o.yaw = o.v.yaw = yaw; o.v.root.position.set(x, 0, z)
        light.castShadow = false; light.intensity = 95; light.target = hangar.key.target.clone(); light.position.set(x * 0.75, 9, z + 6); light.target.position.set(x, 2, z); hangar.scene.add(light, light.target)
      })
      for (let i = 0; i < 240; i++) hangar.update(1 / 60, true) // sparks, dust and joints settle
      hangar.pulse.clear(); hangar.key.intensity = 115
      win.shoot = (turn: number, type: string) => { hangar.userYaw = turn * Math.PI * 2; hangar.update(0, true); gfx.render(hangar.scene, hangar.cam, 0); return gfx.canvas.toDataURL(type, type === 'image/webp' ? 0.82 : 0.97) }
    }, { w, h })
    save('garage', await page.evaluate(() => (window as any).shoot(0, 'image/webp')))
    // @ts-ignore Installed only when taking pictures.
    const ffmpeg: string = (await import('ffmpeg-static')).default, tag = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']
    const film = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_range=tv:out_color_matrix=bt709', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '29', '-pix_fmt', 'yuv420p', ...tag, '-movflags', '+faststart', join(root, 'public/media/home/garage.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((ok) => film.on('close', ok)), frames = 30 * 24
    for (let i = 0; i < frames; i += 10) for (const f of await page.evaluate(({ i, frames }) => Array.from({ length: 10 }, (_, k) => (window as any).shoot((i + k) / frames, 'image/jpeg')), { i, frames })) film.stdin.write(Buffer.from(f.split(',')[1], 'base64'))
    film.stdin.end(); if (await done) throw new Error('The garage video failed.'); console.log('garage video'); await page.close()
  },
  weld: () => take(Array.from({ length: WELD + 1 }, (_, i) => ({ name: `weld/${i}`, look: { chassis: 'pugil', paint: 3, parts: Object.fromEntries(Object.entries(full).slice(0, i + 1)) } })), { w: 1120, h: 840 }),
  crew: async () => {
    const page = await open()
    for (const id of CREW) save(`crew/${id}`, await page.evaluate(async (id: string) => {
      const load = (path: string): Promise<any> => import(path)
      const [{ SAMPLES }, { sampleMech }, { lookOf }] = await Promise.all([load('/src/dev/builds.ts'), load('/src/dev/mechs.ts'), load('/src/render/mech.ts')])
      const img = new Image(); img.src = (window as any).game.G.thumbs.mech(lookOf(sampleMech(SAMPLES.find((s: any) => s.id === id)))); await img.decode()
      // The game's portraits are lit for dark menus. The homepage shows them on yellow.
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = c.getContext('2d')!; g.filter = 'brightness(.72) contrast(1.35) saturate(1.5)'; g.drawImage(img, 0, 0)
      return c.toDataURL('image/webp', 0.86)
    }, id))
    await page.close()
  },
  fronts: async () => {
    await Promise.all([0, 1].map(async (k) => {
      const page = await open()
      for (const { id } of MAPS.filter((_, i) => i % 2 === k)) save(`fronts/${id}`, await page.evaluate(async (id: string) => { const load = (path: string): Promise<any> => import(path); return (await load('/src/dev/shots.ts')).scene(id, 1) }, id))
      await page.close()
    }))
  },
}

/** Photographs one mech on the turntable. Everything but the mech is the same in each picture. */
async function take(shots: { name: string; look: Look }[], at: { w: number; h: number }) {
  const page = await open(at)
  for (const { name, look } of shots) save(name, await page.evaluate(async ({ look, at, tall }: any) => {
    const load = (path: string): Promise<any> => import(path), w = window as any, { gfx, hangar } = w.game.G
    const [{ newMech, makePart }, { lookOf }] = await Promise.all([load('/src/game/workshop.ts'), load('/src/render/mech.ts')])
    const make = (l: any) => { const m = newMech(l.chassis, '', l.paint); for (const k in m.parts) m.parts[k] = l.parts[k] ? makePart(l.parts[k]) : null; return lookOf(m) }
    if (!w.ready) {
      w.ready = true; w.requestAnimationFrame = () => 0; await new Promise((ok) => setTimeout(ok, 100))
      Math.random = () => 0.99; Object.assign(hangar, { shot: 'title', calm: true, userYaw: 0, spinV: 0, sparkT: 1e9 })
      for (let i = 0; i < 240; i++) hangar.update(1 / 60, true) // sparks and dust settle
      hangar.setMech(null); hangar.setMech(make(tall)); hangar.measure = () => { } // framed once, for the largest mech
      const h = innerHeight * 0.9; hangar.frame = { x: innerWidth * 0.5 - h * 0.6, y: innerHeight * 0.03, w: h * 1.2, h }
    }
    hangar.setMech(null); hangar.setMech(make(look)); hangar.pulse.clear()
    hangar.update(0, true); gfx.render(hangar.scene, hangar.cam, 0)
    const c = Object.assign(document.createElement('canvas'), { width: at.w, height: at.h }), g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'; g.drawImage(gfx.canvas, 0, 0, at.w, at.h)
    return c.toDataURL('image/webp', 0.8)
  }, { look, at, tall: { ...look, parts: full } }))
  await page.close()
}

const root = fileURLToPath(new URL('..', import.meta.url))
function save(name: string, url: string) {
  const file = join(root, 'public/media/home', `${name}.webp`), bytes = Buffer.from(url.split(',')[1], 'base64')
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, bytes); console.log(name, `${Math.round(bytes.length / 1024)} KB`)
}
// @ts-ignore Installed only when taking pictures.
const { chromium } = await import('playwright')
const { createServer } = await import('vite')
const server = await createServer({ root, logLevel: 'error', server: { port: 5391, hmr: false, watch: null } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
async function open(size = { w: 960, h: 540 }, scale = 2) {
  const page = await browser.newPage({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: scale })
  page.on('pageerror', (e: Error) => console.log(e.message))
  await page.addInitScript('window.__name = (f) => f') // tsx names functions with a helper the page lacks
  await page.goto(server.resolvedUrls!.local[0] + 'play')
  await page.waitForFunction('window.game?.G.hangar')
  return page
}
try {
  const want = process.argv.slice(2)
  await Promise.all(Object.entries(JOBS).filter(([k]) => !want.length || want.includes(k)).map(([, job]) => job()))
} finally {
  await browser.close()
  await server.close()
}
