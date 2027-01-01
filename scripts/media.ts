/**
 * Records the demo video by playing the game: sample builds from /admin/dev on real fronts, joined partway through a run.
 *   npm i --no-save playwright ffmpeg-static
 *   npm run media                   writes public/media/demo.mp4 and demo.jpg
 *   npm run media -- bay boss       only these shots, one file each, in the system's temp folder
 *   npm run media -- find boss 3    plays seed 3 of a shot without pictures and lists its busiest moments
 * Starts its own server and uses the installed Chrome. A shot is a seed and a moment in that run, so a change to
 * the simulation moves it: look through the video, and use `find` to pick a new `seed` and `after`.
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** `minute` is where the run is joined, `after` how many seconds are played from there before the camera rolls, `near` how close the mech keeps to the crowd. */
interface Fight { name: string; secs: number; build: string; paint: number; map: string; minute: number; seed: number; after: number; near: number; zoom: number; boss?: string }
interface Bay { name: string; secs: number; build: string; paint: number }
type Shot = Fight | Bay
const SHOTS: Shot[] = [
  { name: 'open', secs: 2.1, build: 'broadside', paint: 0, map: 'glass', minute: 11, seed: 2, after: 46.13, near: 7, zoom: 1.5 },
  { name: 'bay', secs: 2.4, build: 'night-shift', paint: 3 },
  { name: 'farm', secs: 2.1, build: 'night-shift', paint: 3, map: 'farm', minute: 7, seed: 1, after: 20, near: 6, zoom: 1.7 },
  { name: 'snow', secs: 2, build: 'long-reach', paint: 1, map: 'tundra', minute: 9, seed: 1, after: 22.8, near: 8, zoom: 1.7 },
  { name: 'station', secs: 2, build: 'loose-wire', paint: 0, map: 'station', minute: 9, seed: 1, after: 39.6, near: 5, zoom: 2 },
  { name: 'hollow', secs: 2.1, build: 'guiding-star', paint: 4, map: 'hollow', minute: 10, seed: 1, after: 42.9, near: 8, zoom: 2 },
  { name: 'boss', secs: 2.6, build: 'good-word', paint: 2, map: 'mesa', boss: 'gorehorn', minute: 11, seed: 2, after: 23.9, near: 4, zoom: 1.6 },
]
const FPS = 30, W = 960, H = 540
const SOURCES = ['sim/world', 'sim/bot', 'dev/builds', 'dev/mechs', 'game/workshop', 'data/projects', 'render/battle', 'render/mech']

/** Joins a run and hands back a way to play it on. Used by `find` and, copied into the page, by the recording. */
function enter(s: Fight, { World, Bot, SAMPLES, sampleMech, newSave, STARTERS, PAINTS }: any) {
  const { a, b, c } = PAINTS[s.paint], mech = { ...sampleMech(SAMPLES.find((x: any) => x.id === s.build)), paint: { a, b, c } }
  const run = new World(mech, newSave(0, STARTERS[0], ''), { map: s.map, threat: 1, seed: s.seed, boss: s.boss }), D = run.dir
  // The clock and the upgrades a mech has by then. The boss comes early when the shot is about it, otherwise not at all.
  run.t = s.minute * 60 + 1; D.bossAt = s.boss ? run.t + 20 : 1e9; D.warned = !s.boss; run.draft.gain(s.minute ** 2 * 60 + 300)
  // The bot takes the upgrades and presses the buttons. The stick is steered for the camera: round the crowd in wide curves, over open ground, clear of rifts and walls.
  const bot = new Bot(run), me = run.me, on = { x: 0, z: 1 }, go = { x: 0, z: 1 }; let wait = 0
  const steer = () => {
    let cx = 0, cz = 0, n = 0; const boss = D.boss && !D.boss.dead ? D.boss : null
    if (boss) { cx = boss.x; cz = boss.z; n = 1 } else for (const u of run.units) if (u.team === 1 && !u.dead && u.kind === 'foe') { const d = Math.hypot(u.x - me.x, u.z - me.z), k = 1 / (4 + d); if (d < 45) { cx += u.x * k; cz += u.z * k; n += k } }
    if (n) { cx /= n; cz /= n } else { cx = run.base.x; cz = run.base.z }
    const want = s.near + (boss ? boss.r : 0), dist = Math.hypot(cx - me.x, cz - me.z) || 1, pull = Math.max(-1.6, Math.min(1.6, (dist - want) * 0.5)); let best = -1e9, bx = 0, bz = 0
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); let v = (x * on.x + z * on.z) * 1.5 + ((x * (cx - me.x) + z * (cz - me.z)) / dist) * pull
      for (const [d, k2] of [[1.6, 6], [3.5, 3], [6, 1.5], [9, 0.7]]) if (!run.obs.free({ x: me.x + x * d, z: me.z + z * d }, me.r + 0.7)) v -= k2
      if (!run.obs.free({ x: me.x + x * 3, z: me.z + z * 3 + 3.5 }, me.r)) v -= 0.8 // walls just south hide the mech
      for (const p of D.portals) { const d = Math.hypot(p.x - me.x - x * 3.5, p.z - me.z - z * 3.5); if (d < 10) v -= (10 - d) * 0.5 }
      let press = 0; run.foes.each({ x: me.x + x * 2.8, z: me.z + z * 2.8 }, 4, (u: any) => { const d = Math.hypot(u.x - me.x - x * 2.8, u.z - me.z - z * 2.8) - u.r - me.r; if (!u.dead && d < 1.4) press += u.big ? 1.2 : 0.3 }); v -= Math.min(4, press)
      if (v > best) { best = v; bx = x; bz = z }
    }
    go.x = bx; go.z = bz
  }
  const play = () => {
    me.hp = me.max; const i = bot.think(); if ((wait -= 1 / 60) <= 0) { wait = 0.1; steer() }
    on.x += (go.x - on.x) * 0.1; on.z += (go.z - on.z) * 0.1; const l = Math.hypot(on.x, on.z) || 1; i.mx = on.x / l; i.mz = on.z / l; run.step(i)
  }
  return { run, play }
}

/** Plays a shot's front without pictures and lists the moments with the most going on around a mech that can be seen. */
async function find(s: Fight) {
  const lib = Object.assign({}, ...(await Promise.all(SOURCES.slice(0, 6).map((f) => import(`../src/${f}.ts`)))))
  const { run, play } = enter(s, lib), me = run.me, t0 = run.t, log: number[][] = [], near = (o: any) => Math.abs(o.x - me.x) < 16 && Math.abs(o.z - me.z) < 9
  while (run.t < t0 + 50 && !run.over) {
    play(); const boss = run.dir.boss
    log.push([me.x, me.z, run.units.filter((u: any) => u.team === 1 && !u.dead && u.vis > 0 && near(u)).length, run.fx.filter((f: any) => f.k === 'die' && near(f)).length, run.fx.filter((f: any) => f.k === 'hurt').length,
      run.dir.portals.some((p: any) => Math.hypot(p.x - me.x, p.z - me.z) < 7) || !run.obs.free({ x: me.x, z: me.z + 3.5 }, me.r) ? 1 : 0, Math.hypot(me.vx, me.vz) < 2.5 ? 1 : 0, boss && !boss.dead && boss.vis > 0 && near(boss) ? 1 : 0]); run.fx.length = 0
  }
  const len = Math.round(s.secs * 60), at: { after: number; score: number; say: string }[] = []
  for (let i = 20 * 60; i + len < log.length; i += 15) {
    const cut = log.slice(i, i + len), sum = (k: number) => cut.reduce((q, r) => q + r[k], 0), foes = sum(2) / len, dies = sum(3), net = Math.hypot(cut[len - 1][0] - cut[0][0], cut[len - 1][1] - cut[0][1]), boss = sum(7) / len
    at.push({ after: i / 60, score: Math.min(foes, 50) + Math.min(dies, 60) + net * 2 - sum(4) * 0.5 - sum(5) * 0.6 - sum(6) + (s.boss ? boss * 60 : 0), say: `${foes.toFixed(0)} aliens, ${dies} killed, walks ${net.toFixed(0)} m, hurt ${sum(4)}, hidden ${sum(5)}, slow ${sum(6)}${s.boss ? `, boss ${(boss * 100).toFixed(0)}%` : ''}` })
  }
  at.sort((p, q) => q.score - p.score)
  for (const p of at.filter((p, i) => !at.slice(0, i).some((q) => Math.abs(q.after - p.after) < 3)).slice(0, 2)) console.log(`${s.name} seed ${s.seed} after ${p.after}: ${p.score.toFixed(0)} (${p.say})`)
}

async function record(want: string[]) {
  // @ts-ignore Installed only when recording.
  const { chromium } = await import('playwright')
  // @ts-ignore
  const ffmpeg: string = (await import('ffmpeg-static')).default
  const { createServer } = await import('vite')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const server = await createServer({ root, logLevel: 'error', server: { port: 5390, hmr: false, watch: null } })
  await server.listen()
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
  try {
    const encode = (file: string) => {
      const p = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'hqdn3d=2:1.5:4:4,scale=out_range=tv:out_color_matrix=bt709', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '34', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', file], { stdio: ['pipe', 'inherit', 'inherit'] })
      return { in: p.stdin, done: new Promise<void>((ok, no) => p.on('close', (code) => (code ? no(new Error(`ffmpeg ${code}`)) : ok()))) }
    }
    const roll = async (s: Shot, to: NodeJS.WritableStream, still?: string) => {
      // A new page for every shot: the simulation numbers its aliens from the moment the page opens, and the numbers matter.
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
      page.on('pageerror', (e: Error) => console.log(e.message))
      await page.addInitScript(`window.__name = (f) => f; window.enter = ${enter}`) // tsx names functions with a helper the page lacks
      // Time stands still until the camera rolls, so that every recording of the same game is the same.
      await page.addInitScript(() => { const next = requestAnimationFrame.bind(window); performance.now = () => 0; window.requestAnimationFrame = (f) => next(() => f(0)) })
      await page.goto(server.resolvedUrls!.local[0] + 'play')
      await page.waitForFunction('window.game?.G.hangar')
      await page.evaluate(prepare, { W, H, FPS, SOURCES })
      await page.evaluate((x: Shot) => (window as any).cue(x), s)
      for (let left = Math.round(s.secs * FPS); left > 0; left -= 10) {
        const frames: string[] = await page.evaluate((n: number) => Array.from({ length: n }, () => (window as any).frame()), Math.min(10, left))
        for (const f of frames) {
          const input = Buffer.from(f.split(',')[1], 'base64'); to.write(input)
          if (still) spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'mjpeg', '-i', '-', '-frames:v', '1', '-q:v', '3', still], { input, stdio: ['pipe', 'inherit', 'inherit'] })
          still = undefined
        }
      }
      await page.close()
      console.log(s.name)
    }

    if (want.length) for (const s of SHOTS.filter((x) => want.includes(x.name))) {
      const file = join(tmpdir(), `riftwright-${s.name}.mp4`), v = encode(file)
      await roll(s, v.in); v.in.end(); await v.done; console.log(file)
    } else {
      const out = join(root, 'public', 'media'); mkdirSync(out, { recursive: true }); const v = encode(join(out, 'demo.mp4'))
      for (const s of SHOTS) await roll(s, v.in, s === SHOTS[0] ? join(out, 'demo.jpg') : undefined)
      v.in.end(); await v.done
    }
  } finally {
    await browser.close()
    await server.close()
  }
}

/** Runs in the page. Stops the game's own loop and leaves behind cue and frame, which play a shot one frame at a time. */
async function prepare({ W, H, FPS, SOURCES }: { W: number; H: number; FPS: number; SOURCES: string[] }) {
  const load = (path: string): Promise<any> => import(path), lib = Object.assign({}, ...(await Promise.all(SOURCES.map((f) => load(`/src/${f}.ts`)))))
  const w = window as any, { gfx, hangar } = w.game.G, DT = 1 / 60
  w.requestAnimationFrame = () => 0
  await new Promise((ok) => setTimeout(ok, 100))
  const out = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = out.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  let step = () => { }, scene: any, cam: any

  /** A mech goes together on the turntable, one part at a time. */
  function bay(s: Bay) {
    const look = (id: string, paint: number) => { const { a, b, c } = lib.PAINTS[paint]; return { ...lib.lookOf(lib.sampleMech(lib.SAMPLES.find((x: any) => x.id === id))), paint: { a, b, c } } }
    const full = look(s.build, s.paint), parts: Record<string, string | null> = Object.fromEntries(Object.keys(full.parts).map((k) => [k, null]))
    const rank = (k: string) => ['legs', 'arm', 'back', 'sho', 'head'].findIndex((x) => k.startsWith(x)), order = Object.keys(full.parts).filter((k) => rank(k) >= 0 && full.parts[k]).sort((a, b) => rank(a) - rank(b))
    const parked = ['guiding-star', 'doorman'].map((id, i) => ({ key: id, look: look(id, [4, 5][i]) }))
    const show = () => hangar.setMech({ ...full, parts: { ...parts } }, parked), fit = () => { const k = order[n++]; parts[k] = full.parts[k]; show() }
    let t = 0, n = 0; const gap = (s.secs - 0.9) / (order.length - 1)
    gfx.work(false); Object.assign(hangar, { shot: 'bay', frame: null, userZoom: 0.86, userYaw: 1.1, calm: true }); hangar.setMech(full, parked)
    hangar.measure = () => { }; fit() // framed for the finished mech from the start
    for (let i = 0; i < 90; i++) hangar.update(DT, true)
    step = () => { t += DT; hangar.userYaw -= DT * 0.55; if (n < order.length && t >= 0.15 + (n - 1) * gap) fit(); hangar.update(DT, true) }
    scene = hangar.scene; cam = hangar.cam
  }
  /** The real run seen by the real camera, only closer, because the video is watched small. */
  function fight(s: Fight) {
    const { run, play } = w.enter(s, lib), from = run.t; while (run.t < from + s.after - 2) { play(); run.fx.length = 0 }
    gfx.work(true); const v = new lib.BattleView(run, gfx); v.intro = 0; v.shakeAmt = 0.5
    v.frame = () => { }; v.cam.clearViewOffset(); v.cam.aspect = W / H; v.cam.zoom = s.zoom; v.cam.updateProjectionMatrix()
    step = () => { play(); v.update(DT, 1) }
    for (let i = 0; i < 120; i++) step()
    scene = v.scene; cam = v.cam
  }

  w.cue = (s: Shot) => {
    let r = 7; Math.random = () => { r = (r + 0x6d2b79f5) | 0; let q = Math.imul(r ^ (r >>> 15), 1 | r); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296 } // the same sparks every time
    if ('map' in s) fight(s); else bay(s)
  }
  w.frame = () => {
    for (let i = 0; i < 60 / FPS; i++) step()
    gfx.render(scene, cam); g.drawImage(gfx.canvas, 0, 0, W, H)
    return out.toDataURL('image/jpeg', 0.97)
  }
}

const [mode, name, seed] = process.argv.slice(2)
if (mode === 'find') find({ ...(SHOTS.find((s) => s.name === name) as Fight), seed: +seed })
else record(process.argv.slice(2))
