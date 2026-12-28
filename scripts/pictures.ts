/**
 * Takes the homepage's pictures with the game's own renderer.
 *   npm i --no-save playwright ffmpeg-static
 *   npm run pictures                 writes public/media/home
 *   npm run pictures -- fronts       only these: garage, crew, weld or fronts
 * Starts its own server and uses the installed Chrome.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAPS } from '../src/data/maps'
import { PAINTS } from '../src/data/projects'
import { SAMPLES } from '../src/dev/builds'
import { CREW, CROP, GARAGE, STAGE, WELD, YOURS } from '../src/site/shown'

type Look = { chassis: string; paint: number; parts: Record<string, string> }
const sample = (id: string): Look => { const s = SAMPLES.find((x) => x.id === id)!; return { chassis: s.chassis, paint: SAMPLES.indexOf(s) % PAINTS.length, parts: s.parts } }
const full: Record<string, string> = { legs: 'raptor', armL: 'pilefist', armR: 'harpoon', shoR: 'warhorn', head: 'ramskull' }

const JOBS: Record<string, () => Promise<void>> = {
  garage: async () => {
    await take([{ name: 'garage/empty', look: null }], { ...STAGE, crop: null, x: 0.66 })
    await take(GARAGE.map(({ id }) => ({ name: `garage/${id}`, look: sample(id) })), { ...STAGE, crop: CROP, x: 0.66 })
  },
  weld: () => take(Array.from({ length: WELD + 1 }, (_, i) => ({ name: `weld/${i}`, look: { chassis: 'pugil', paint: 3, parts: Object.fromEntries(Object.entries(full).slice(0, i + 1)) } })), { w: 1120, h: 840, crop: null, x: 0.5 }),
  crew: async () => {
    const page = await open()
    for (const [name, id] of [...CREW.map((id) => [id, id]), ['yours', YOURS]]) save(`crew/${name}`, await page.evaluate(async ({ id, dark }) => {
      const load = (path: string): Promise<any> => import(path)
      const [{ SAMPLES }, { sampleMech }, { lookOf }] = await Promise.all([load('/src/dev/builds.ts'), load('/src/dev/mechs.ts'), load('/src/render/mech.ts')])
      const img = new Image(); img.src = (window as any).game.G.thumbs.mech(lookOf(sampleMech(SAMPLES.find((s: any) => s.id === id)))); await img.decode()
      // The game's portraits are lit for dark menus. The homepage shows them on yellow.
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = c.getContext('2d')!; g.filter = dark ? 'brightness(0)' : 'brightness(.72) contrast(1.35) saturate(1.5)'; g.drawImage(img, 0, 0)
      return c.toDataURL('image/webp', 0.86)
    }, { id, dark: name === 'yours' }))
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

/** Photographs mechs on the turntable. Everything but the mech is the same in each picture, so a crop of one fits exactly over another. */
async function take(shots: { name: string; look: Look | null }[], at: { w: number; h: number; x: number; crop: number[] | null }) {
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
      const h = innerHeight * 0.9; hangar.frame = { x: innerWidth * at.x - h * 0.6, y: innerHeight * 0.03, w: h * 1.2, h }
    }
    hangar.setMech(null); if (look) hangar.setMech(make(look)); hangar.pulse.clear()
    hangar.update(0, true); gfx.render(hangar.scene, hangar.cam, 0)
    const [x, y, cw, ch] = at.crop ?? [0, 0, at.w, at.h], c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), g = c.getContext('2d')!, k = gfx.canvas.width / at.w
    g.imageSmoothingQuality = 'high'; g.drawImage(gfx.canvas, x * k, y * k, cw * k, ch * k, 0, 0, cw, ch)
    return c.toDataURL('image/webp', 0.8)
  }, { look, at, tall: look?.chassis === 'pugil' ? { ...look, parts: full } : sample('four-hands') }))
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
async function open(size = { w: 960, h: 540 }) {
  const page = await browser.newPage({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 2 })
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
