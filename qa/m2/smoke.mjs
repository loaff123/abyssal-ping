// Run pnpm.cmd build first. --dev uses the local source server during development.
// Gameplay automation reads the public snapshot and uses real keyboard and mouse events.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const local = join(root, '.local')
const dev = process.argv.includes('--dev')
const shots = dev ? join(local, 'm2-dev') : join(root, 'qa', 'm2', 'screens')
await mkdir(local, { recursive: true })
await mkdir(shots, { recursive: true })
const scratch = await mkdtemp(join(local, 'dive-qa-'))
process.env.TMP = process.env.TEMP = process.env.TMPDIR = scratch
const errors = []
const warnings = []
let browser, server, page
const click = (name) =>
  page
    .locator('[data-action="' + name + '"]')
    .first()
    .click()
const state = () => page.evaluate(() => window.__ABYSSAL_DEBUG__.getState())
const audio = () => page.evaluate(() => window.__ABYSSAL_DEBUG__.getAudioStatus())
const wait = async (predicate, arg = null, timeout = 4500) => {
  const result = await page.waitForFunction(predicate, arg, { timeout })
  await result.dispose()
}
const event = (name, count = 1) =>
  wait(([key, n]) => window.__ABYSSAL_DEBUG__.getState().events[key] >= n, [name, count])
const scene = (name) => wait((value) => window.__ABYSSAL_DEBUG__.getState().scene === value, name)
const screenshots = []
const shot = async (name) => {
  await page.screenshot({ path: join(shots, name + '.png'), animations: 'disabled' })
  screenshots.push(name)
}
const fresh = async (depth = 1) => {
  await steer([])
  assert.equal(await page.evaluate((n) => window.__ABYSSAL_DEBUG__.loadDepth(n), depth), true)
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.04)
  assert.equal((await state()).depth, depth)
  assert.equal((await state()).upgrades.length, depth - 1)
}
const keys = new Set()
async function steer(direction) {
  for (const key of keys)
    if (!direction.includes(key)) {
      await page.keyboard.up(key)
      keys.delete(key)
    }
  for (const key of direction)
    if (!keys.has(key)) {
      await page.keyboard.down(key)
      keys.add(key)
    }
}
async function aimAt(point, data) {
  const { x, y, scale } = data.camera
  await page.mouse.move((point.x - x) * scale, (point.y - y) * scale)
}
async function layout() {
  const problems = await page.evaluate(() => {
    const a = []
    const candidates = document.querySelectorAll(
      'button, .pane, h1, h2, .detail, kbd, label, nav, .topbar, .sample, .fitted, .stats, .origin',
    )
    for (const el of candidates) {
      const r = el.getBoundingClientRect()
      if (
        r.left < -0.5 ||
        r.top < -0.5 ||
        r.right > innerWidth + 0.5 ||
        r.bottom > innerHeight + 0.5 ||
        el.scrollWidth > el.clientWidth + 2 ||
        el.scrollHeight > el.clientHeight + 2
      )
        a.push([el.className, el.textContent.trim().slice(0, 24), r.toJSON(), el.scrollWidth, el.clientWidth])
    }
    const box = (selector) => document.querySelector(selector)?.getBoundingClientRect()
    const b = box('.pane'),
      bar = box('.topbar')
    if (b && bar && b.top < bar.bottom && b.right > bar.left)
      a.push(['topbar overlap', b.toJSON(), bar.toJSON()])
    if (bar && innerWidth / innerHeight > 0.8) {
      const mute = box('.topbar .tool'),
        lang = box('.topbar .language')
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
      if (
        !mute ||
        !lang ||
        Math.abs(mute.top - lang.top) > 0.5 ||
        Math.abs(lang.left - mute.right - 12 * rem) > 0.5 ||
        Math.abs(bar.right - innerWidth * 0.9575) > 0.5 ||
        Math.abs(bar.top - innerHeight * 0.054) > 0.5
      )
        a.push(['toolbar position, order or gap', mute?.toJSON(), lang?.toJSON()])
    }
    if (document.body.scrollHeight > innerHeight || document.body.scrollWidth > innerWidth) a.push('overflow')
    return a
  })
  assert.deepEqual(problems, [])
}
async function menus() {
  await scene('title')
  assert.equal((await state()).language, 'zh')
  assert.equal((await audio()).state, 'locked')
  await page.waitForTimeout(540)
  await layout()
  await shot('01-title-zh')
  await click('lang')
  assert.equal((await state()).language, 'en')
  await layout()
  await shot('02-title-en')
  await click('controls')
  await layout()
  await shot('03-controls-en')
  await click('codex')
  await layout()
  assert.equal(await page.locator('.sample canvas').count(), 6)
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll('.sample canvas')].every((c) => {
        const rgba = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let n = 0
        for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 20) n++
        return n > 1300
      }),
    ),
  )
  await shot('03-codex-en')
  await page.keyboard.press('Escape')
  await click('depths')
  assert.equal(await page.locator('.maplist button:enabled').count(), 5)
  assert.equal(await page.evaluate(() => window.__ABYSSAL_DEBUG__.loadDepth(6)), false)
  await layout()
  await shot('04-depths')
  await click('close')
  await click('audio')
  await layout()
  for (const [id, value] of [
    ['master', 72],
    ['music', 51],
    ['sfx', 84],
  ]) {
    const slider = page.locator('[data-level="' + id + '"]')
    await slider.focus()
    await slider.press('Home')
    const box = await slider.boundingBox()
    await page.mouse.click(box.x + 6.5 + ((box.width - 13) * value) / 100, box.y + box.height * 0.5)
    assert.ok(Math.abs((await audio()).settings[id] - value / 100) < 0.025)
  }
  await click('mute')
  const saved = (await audio()).settings
  assert.equal(saved.muted, true)
  await wait(() => window.__ABYSSAL_DEBUG__.getAudioStatus().peak < 1e-5)
  await shot('05-audio')
  await page.reload()
  await scene('title')
  assert.deepEqual((await audio()).settings, saved)
  assert.equal((await state()).language, 'en')
  await click('mute')
  await wait(() => window.__ABYSSAL_DEBUG__.getAudioStatus().rms > 0.0002)
  const a = await audio()
  assert.ok(a.running && a.nodes.convolver && a.nodes.stereoPanner && a.nodes.compressor && a.nodes.limiter)
  assert.equal(a.nodes.impulseSeconds, 2.4)
  for (const d of [5, 4, 3, 2, 1]) {
    await click('depths')
    await click('depth-' + d)
    await scene('playing')
    const w = await state()
    assert.equal(w.mode, 'direct')
    assert.equal(w.depthId, d)
    assert.equal(w.upgrades.length, d - 1)
    if (d === 1) break
    await page.keyboard.press('p')
    await click('home')
  }
  await scene('playing')
  await page.waitForTimeout(240)
  await shot('06-start-en')
  await page.keyboard.press('p')
  await scene('paused')
  const before = (await state()).time
  await layout()
  await shot('07-pause-en')
  await page.waitForTimeout(120)
  assert.equal((await state()).time, before)
  await click('lang')
  await click('controls')
  await layout()
  await shot('08-controls-zh')
  await click('codex')
  await layout()
  await shot('08-codex-zh')
  await click('close')
  await shot('09-pause-zh')
  await click('restart')
  await scene('playing')
  await page.keyboard.press('Escape')
  await click('home')
  await click('start')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.15)
  await shot('10-launch')
  console.log('Menus, layout, all five presets, audio graph, mute and persistence OK')
}

async function actions() {
  const start = await state()
  await page.keyboard.down('d')
  await wait((x) => window.__ABYSSAL_DEBUG__.getState().player.x > x + 34, start.player.x)
  await page.keyboard.up('d')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.noise < 0.1)
  const drift = await state()
  assert.ok(drift.player.vx > 0 && drift.tutorial.move)
  await page.keyboard.down('ArrowUp')
  await wait((y) => window.__ABYSSAL_DEBUG__.getState().player.y < y - 25, drift.player.y)
  await page.keyboard.up('ArrowUp')
  await fresh()
  await page.mouse.click(820, 240)
  await event('ping')
  const wave = (await state()).waves[0]
  assert.equal(wave.kind, 'ping')
  assert.ok(Math.abs((wave.halfAngle * 360) / Math.PI - 70) < 0.01)
  await event('alert')
  await shot('11-focused-ping')
  await fresh()
  await page.mouse.move(790, 302)
  await page.mouse.down()
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.charge >= 1)
  await shot('12-charge')
  await page.mouse.up()
  await event('over')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().waves[0]?.radius > 435)
  const ring = await state()
  assert.ok(ring.enemies.some((e) => e.weak > 0 && e.stun > 0 && e.alert > 0))
  assert.equal(ring.waves[0].afterglow, 4.5)
  assert.equal(ring.waves[0].halfAngle, Math.PI)
  await shot('13-over-ping')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().waves[0]?.age > 1.27)
  await shot('14-afterglow')
  assert.ok((await audio()).stems.hunt > 0.05)
  await page.mouse.move(766, 412)
  await page.keyboard.press('q')
  await event('pulse')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().enemies.some((e) => e.targetId?.startsWith('buoy')))
  await shot('15-decoy')
  await fresh()
  await page.mouse.move(770, 329)
  await page.keyboard.press('Space')
  await event('dash')
  const dash = (await state()).player
  assert.ok(dash.dashTime > 0 && dash.invulnerable > 0)
  await page.waitForTimeout(73)
  await shot('16-dash')
  await fresh()
  await page.mouse.move(560, 161)
  await page.keyboard.down('e')
  await event('latch')
  await page.waitForTimeout(175)
  const swing = await state()
  assert.equal(swing.tether?.target.kind, 'anchor')
  assert.ok(Math.hypot(swing.player.vx, swing.player.vy) > 40)
  await shot('17-anchor')
  await page.keyboard.press('Space')
  await event('whip')
  await page.keyboard.up('e')
  assert.equal((await state()).tether, null)
  await fresh()
  let s = await state()
  await aimAt(s.enemies[0], s)
  await page.mouse.down({ button: 'right' })
  await event('latch')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().tether?.age > 0.46)
  s = await state()
  assert.equal(s.tether.target.kind, 'enemy')
  await shot('18-tether')
  await aimAt(s.mines[0], s)
  await page.mouse.up({ button: 'right' })
  await event('slam')
  const slammed = await state()
  assert.ok(!slammed.enemies[0].alive && !slammed.mines[0].alive)
  assert.equal(slammed.events.explosion, 1)
  assert.equal(slammed.combo, 1)
  assert.equal(slammed.report.tactics, 1)
  assert.ok(slammed.score >= 240)
  await page.waitForTimeout(118)
  await shot('19-slam')
  const stats = await audio()
  for (const name of ['ping', 'over', 'echo', 'fire', 'whip', 'dash', 'pulse', 'slam', 'explosion'])
    assert.ok(stats.events[name] >= 1, 'Missing sound ' + name)
  console.log(
    'Thrust/drift, sonar, alert/stun, lure, dash, anchor launch, dart into mine OK. Hitstop sampled',
    slammed.hitstop,
  )
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const right = { button: 'right' }
const language = (lang) => page.evaluate((value) => window.__ABYSSAL_DEBUG__.setLanguage(value), lang)
async function sweep() {
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.pingCooldown <= 0)
  const n = (await state()).events.over ?? 0
  await page.mouse.down()
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.charge >= 1)
  await page.mouse.up()
  await event('over', n + 1)
}
async function dark() {
  const s = await state()
  await aimAt({ x: s.player.x - 201, y: s.player.y - 72 }, s)
  await wait(() => Math.cos(window.__ABYSSAL_DEBUG__.getState().player.angle) < -0.7)
}
async function biomes() {
  for (const d of [1, 2, 3, 4]) {
    await fresh(d)
    await dark()
    const a = await state()
    assert.equal(a.cores.length, d <= 2 ? 3 : 4)
    assert.equal(a.enemies[0].glow, 0)
    assert.ok(a.mines.every((m) => m.glow === 0))
    assert.equal((await audio()).stems.depthId, d)
    await shot('2' + d + '-d' + d + '-dark')
    await sweep()
    await wait(() =>
      window.__ABYSSAL_DEBUG__.getState().waves.some((w) => w.kind === 'over' && w.radius > 510),
    )
    const lit = await state()
    assert.ok(lit.enemies.some((e) => e.glow > 0.75))
    assert.ok(lit.events.echo >= 1)
    await shot('2' + d + '-d' + d + '-sweep')
    if (d === 2) {
      await event('refract')
      assert.ok(lit.waves.some((w) => w.kind === 'refract'))
      await aimAt(lit.medusae[0], lit)
      await page.mouse.click(...screenPoint(lit.medusae[0], lit), right)
      await event('heal')
      assert.equal((await state()).medusae[0].alive, false)
      await shot('22-medusa')
    }
    if (d === 3) {
      await event('ventWarning')
      await event('eruption')
      await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 2.35)
      assert.equal((await state()).vents[0].state, 'erupting')
      await shot('23-eruption')
    }
    if (d === 4) {
      await fresh(4)
      await wait(() => window.__ABYSSAL_DEBUG__.getState().arcs.some((a) => a.b.battery))
      const a = await state(),
        cell = a.arcs.find((k) => k.b.battery).b
      await aimAt(cell, a)
      await page.mouse.down(right)
      await event('latch')
      await wait(() => window.__ABYSSAL_DEBUG__.getState().tether?.age > 0.17)
      await shot('24-battery')
      await page.mouse.up(right)
      await event('overload')
      assert.ok((await state()).report.tactics >= 1)
      await shot('24-overload')
    }
  }
  await fresh(2)
  let a = await state()
  await aimAt(a.enemies[0], a)
  await page.mouse.down(right)
  await wait(() => window.__ABYSSAL_DEBUG__.getState().tether?.peeling === true)
  await shot('22-crab')
  await event('armorBreak')
  assert.equal((await state()).enemies[0].armor, false)
  assert.equal((await state()).report.tactics, 1)
  await page.mouse.up(right)
  await fresh(2)
  await page.keyboard.down('d')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().inKelp)
  assert.ok((await state()).player.noise < 0.23)
  await page.keyboard.up('d')
  await fresh(3)
  a = await state()
  await page.mouse.click(...screenPoint(a.enemies[0], a))
  await event('growl')
  await shot('23-angler')
  // Use the real vent's timing and the direct-dive buoy. No damage or position overrides.
  await fresh(3)
  a = await state()
  await aimAt({ x: 646, y: 391 }, a)
  await page.keyboard.press('q')
  await wait(() => {
    const s = window.__ABYSSAL_DEBUG__.getState()
    return s.decoys.length && s.enemies[0].targetId === s.decoys[0].id && s.enemies[0].state === 'telegraph'
  })
  await shot('23-lure')
  await event('eruption')
  await wait(() => !window.__ABYSSAL_DEBUG__.getState().enemies[0].alive)
  const trap = await state()
  assert.equal(trap.player.hp, 100)
  assert.equal(trap.vents[0].state, 'erupting')
  assert.ok(trap.report.tactics > 0)
  assert.equal(trap.report.tactics, trap.enemies.filter((e) => !e.alive).length)
  await shot('23-vent-kill')
  await fresh(4)
  await page.keyboard.down('d')
  await event('sirenLight')
  await page.keyboard.up('d')
  await shot('24-searchlight')
  console.log(
    'Visibility pairs, kelp, medusa, crab tear, hot vents, angler ambush, searchlight and short circuit OK',
  )
}

function screenPoint(pos, s) {
  const c = s.camera
  return [(pos.x - c.x) * c.scale, (pos.y - c.y) * c.scale]
}

async function install(id) {
  await fresh()
  await page.evaluate((wanted) => {
    const qa = window.__ABYSSAL_DEBUG__
    for (let i = 0; i < 80; i++) {
      qa.openUpgradeBay()
      if (qa.getState().upgradeOptions.includes(wanted)) return
    }
    throw new Error('No offer for ' + wanted)
  }, id)
  await click('upgrade-' + id)
  await scene('playing')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.08)
  const a = await state()
  assert.deepEqual(a.upgrades, [id])
  assert.equal(a.depthId, 2)
  return a
}

// These offers deliberately enter via the QA bay. Verify the chosen effect through the live controls.
async function retrofits() {
  let a = await install('winch')
  assert.equal(a.hookRange, 559)
  await aimAt(a.anchors[0], a)
  await page.keyboard.down('e')
  await event('latch')
  await page.waitForTimeout(105)
  await shot('30-winch')
  await page.keyboard.up('e')
  await event('whip')
  assert.ok((await state()).player.invulnerable > 0)
  for (const id of ['thermal', 'siphon']) {
    a = await install(id)
    await aimAt(a.enemies[2], a)
    await page.mouse.down(right)
    await wait(() => window.__ABYSSAL_DEBUG__.getState().tether?.age > 0.38)
    assert.equal((await state()).tether.target.species, 'dart')
    if (id === 'thermal') await shot('30-thermal')
    await page.mouse.move(48, 300)
    await page.mouse.up(right)
    await event('slam')
    await event(id)
    if (id === 'siphon') await shot('30-siphon')
  }
  a = await install('harmonic')
  await page.mouse.click(...screenPoint(a.enemies[2], a))
  await event('harmonic')
  assert.ok((await state()).enemies[2].harmonic > 0)
  await shot('30-harmonic')
  await install('ricochet')
  await page.mouse.click(330, 56)
  await event('ricochet')
  await wait(() =>
    window.__ABYSSAL_DEBUG__.getState().waves.some((w) => w.kind === 'ricochet' && w.radius > 205),
  )
  await shot('30-ricochet')
  await install('whisper')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.ghostReady)
  await page.mouse.click(317, 671)
  await event('ping')
  assert.equal((await state()).waves[0].kind, 'ghost')
  await page.waitForTimeout(136)
  await shot('30-whisper')
  a = await install('titanium')
  assert.equal(a.player.hp, 135)
  await shot('30-titanium')
  await install('nova')
  await page.keyboard.press('Space')
  await event('nova')
  await page.waitForTimeout(80)
  await shot('30-nova')
  a = await install('siren')
  assert.equal(a.player.decoys, 3)
  await page.keyboard.press('q')
  await event('pulse')
  assert.ok((await state()).player.decoyCooldown <= 8.25)
  await page.waitForTimeout(184)
  await shot('30-siren')
  a = await install('capacitor')
  assert.ok(Math.abs(a.chargeTime - 0.2925) < 0.001)
  await sweep()
  await event('armorBreak')
  await event('explosion')
  await shot('30-capacitor')
  console.log('All ten fitted modules and gameplay effects OK')
}

async function desktopLayout(captureBay = false) {
  for (const [width, height] of [
    [1280, 720],
    [2560, 1440],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await layout()
    if (captureBay) await shot('34-bay-' + width)
  }
}

async function displays() {
  await page.setViewportSize({ width: 2560, height: 1440 })
  await fresh(4)
  await sweep()
  await wait(() => window.__ABYSSAL_DEBUG__.getState().waves[0]?.radius > 458)
  await shot('34-d4-1440p')
  await page.keyboard.press('p')
  await desktopLayout()
  await click('home')
  await desktopLayout()
  await language('en')
  for (const pane of ['depths', 'audio']) {
    await click(pane)
    await desktopLayout()
    await click('close')
  }
  await click('controls')
  await desktopLayout()
  await click('codex')
  await desktopLayout()
  await click('close')
  await fresh(4)
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.openUpgradeBay())
  await scene('upgrade')
  assert.equal(await page.locator('.fitted span').count(), 3)
  await desktopLayout(true)
  await page.keyboard.press('2')
  await scene('playing')
  const before = await state()
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.triggerGameOver())
  await scene('gameover')
  await desktopLayout()
  await shot('35-breach-en')
  await click('restart')
  await scene('playing')
  assert.deepEqual((await state()).upgrades, before.upgrades)
  await page.keyboard.press('Shift')
  await event('dash')
  await page.keyboard.press('p')
  await click('resume')
  await scene('playing')
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.triggerVictory())
  await scene('victory')
  await desktopLayout()
  assert.deepEqual((await state()).records, before.records)
  await click('home')
  // Long English names wrap in a fully equipped endless supply bay.
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.startEndless())
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => window.__ABYSSAL_DEBUG__.openUpgradeBay())
    await page.keyboard.press('1')
    await scene('playing')
  }
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.openUpgradeBay())
  assert.equal(await page.locator('.fitted span').count(), 10)
  await desktopLayout()
  await shot('34-full-bay-en')
  await page.keyboard.press('1')
  await scene('playing')
  await page.keyboard.press('p')
  await desktopLayout()
  await click('home')
  await page.setViewportSize({ width: 1280, height: 720 })
  await language('zh')
  console.log(
    'Title + 8 panels at 1280x720, 1366x768 and 2560x1440: toolbar, bounds, restart and score isolation OK',
  )
}

async function enterFromTitle(action) {
  const s = await state()
  if (s.scene === 'playing') await page.keyboard.press('p')
  if ((await state()).scene !== 'title') await click('home')
  await click(action)
  await scene('playing')
}

function direction(dx, dy) {
  const k = Math.max(6, Math.hypot(dx, dy) * 0.19)
  const result = []
  if (Math.abs(dx) > k) result.push(dx > 0 ? 'd' : 'a')
  if (Math.abs(dy) > k) result.push(dy > 0 ? 's' : 'w')
  return result
}

async function endless() {
  await enterFromTitle('endless')
  assert.equal((await state()).mode, 'endless')
  await sweep()
  await wait(() => window.__ABYSSAL_DEBUG__.getState().waves[0]?.radius > 361)
  await shot('36-endless')
  for (let i = 0; i < 150; i++) {
    const a = await state()
    if (a.scene !== 'playing') break
    assert.equal(a.wave, 1)
    const enemy = a.objective
    if (distance(a.player, enemy) > a.hookRange - 28) {
      await steer(direction(enemy.x - a.player.x, enemy.y - a.player.y))
    } else {
      await steer([])
      if (!a.player.hookCooldown && !enemy.flight) {
        await aimAt(enemy, a)
        await page.mouse.down(right)
        await page.waitForTimeout(115)
        await page.mouse.up(right)
      }
    }
    await page.waitForTimeout(45)
  }
  await steer([])
  await scene('upgrade')
  const cleared = await state()
  assert.ok(cleared.score > 0)
  assert.equal(cleared.enemies.filter((e) => e.alive).length, 0)
  await shot('36-wave-cleared')
  await page.keyboard.press('1')
  await scene('playing')
  const wave2 = await state()
  assert.equal(wave2.wave, 2)
  assert.equal(wave2.upgrades.length, 1)
  assert.ok(wave2.enemies.length > cleared.enemies.length)
  assert.ok(wave2.score >= cleared.score)
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.triggerGameOver())
  await scene('gameover')
  await shot('36-high-score')
  await page.reload()
  await scene('title')
  assert.ok((await state()).records.endless.score >= cleared.score)
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.startEndless())
  await wait(() => window.__ABYSSAL_DEBUG__.getState().wave === 1)
  assert.equal((await state()).score, 0)
  console.log('Endless wave 1 cleared, upgrade, new spawns and saved high score', cleared.score)
}

async function openPhase(n) {
  assert.equal(await page.evaluate((id) => window.__ABYSSAL_DEBUG__.setBossPhase(id), n), true)
  await wait((id) => {
    const b = window.__ABYSSAL_DEBUG__.getState().boss
    return id === 'finisher' ? b.state === id : b.phase === id
  }, n)
}

// Check the three painted markers on a small copy of the HUD. No reads from the main canvas context.
async function checkSpines() {
  const states = await page.evaluate(() => {
    const { boss, camera } = window.__ABYSSAL_DEBUG__.getState()
    const canvas = document.querySelector('#ocean')
    const scale = canvas.width / camera.w
    const strip = document.createElement('canvas')
    strip.width = 75
    strip.height = 26
    const ctx = strip.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(canvas, canvas.width - 115 * scale, 73 * scale, 75 * scale, 26 * scale, 0, 0, 75, 26)
    return boss.nodes.map((n, i) => {
      const pixels = ctx.getImageData(i * 25, 0, 25, 26).data
      let gold = 0,
        violet = 0,
        crack = 0
      for (let j = 0; j < pixels.length; j += 4) {
        const r = pixels[j],
          g = pixels[j + 1],
          b = pixels[j + 2]
        if (r > 190 && g > 140 && b < 185) gold++
        if (r > 125 && r > g + 10 && b > r + 28) violet++
        if (r > 90 && r < 160 && r < g && b > g && b < r + 45) crack++
      }
      const expected = n.broken ? 'cracked' : n.active ? 'gold' : 'dormant'
      const painted = gold > 30 ? 'gold' : violet > 5 ? 'dormant' : crack > 4 ? 'cracked' : 'missing'
      return { expected, painted }
    })
  })
  for (const { painted, expected } of states) assert.equal(painted, expected)
}

async function bossChecks() {
  await fresh(5)
  await dark()
  let a = await state()
  assert.equal(a.boss.segments.length, 10)
  assert.equal(a.boss.nodes.length, 3)
  assert.equal(a.anchors.length, 6)
  assert.equal(a.vents.length, 4)
  assert.equal(a.boss.glow, 0)
  assert.ok(a.boss.nodes.every((n) => !n.active && !n.broken))
  await shot('40-throne-dark')
  await checkSpines()
  await openPhase(1)
  await sweep()
  await wait(() => window.__ABYSSAL_DEBUG__.getState().boss.nodes.every((n) => n.active))
  await page.waitForTimeout(125)
  await shot('40-phase1-sonar')
  await checkSpines()
  a = await state()
  await aimAt(a.boss.nodes[0], a)
  await page.mouse.down(right)
  await event('nodeBreak')
  await page.mouse.up(right)
  assert.ok((await state()).boss.hp < 1000)
  assert.equal((await state()).boss.nodes.filter((n) => n.broken && !n.active).length, 1)
  assert.equal((await state()).report.tactics, 1)
  await shot('40-node-tear')
  await checkSpines()
  await fresh(5)
  await openPhase(2)
  await event('chant')
  await page.waitForTimeout(288)
  assert.equal((await audio()).stems.bossPhase, 2)
  await shot('41-phase2-chant')
  await checkSpines()
  await sweep()
  await event('interrupt')
  a = await state()
  assert.equal(a.boss.state, 'stunned')
  assert.equal(a.report.tactics, 1)
  assert.ok(a.boss.timer > 2.5 && a.boss.heart.active)
  assert.ok(a.enemies.length >= 2)
  await page.waitForTimeout(152)
  await shot('41-counter')
  await openPhase(3)
  await page.waitForTimeout(380)
  assert.equal((await audio()).stems.bossPhase, 3)
  await shot('42-phase3-storm')
  await checkSpines()
  await language('en')
  await shot('42-phase3-en')
  await language('zh')
  await event('roar', 2)
  // Capture the locked return path after the head has turned back towards the player.
  await wait(() => {
    const b = window.__ABYSSAL_DEBUG__.getState().boss
    return b.state === 'telegraph' && b.timer <= 0.28
  })
  await shot('42-return-charge')
  await fresh(5)
  await openPhase('finisher')
  await event('finisher')
  a = await state()
  await aimAt(a.boss.heart, a)
  await page.waitForTimeout(168)
  await shot('43-heart')
  await page.mouse.down(right)
  await event('heartRip')
  await page.mouse.up(right)
  const pulled = await state()
  assert.equal(pulled.boss.state, 'dissolving')
  assert.equal(pulled.boss.hp, 0)
  await page.waitForTimeout(240)
  await shot('43-flash')
  await event('dissolve', 5)
  await shot('43-dissolve')
  await scene('victory')
  await layout()
  assert.equal((await state()).events.dissolve, 11)
  assert.ok((await audio()).stems.victory)
  assert.deepEqual((await state()).records, a.records)
  await click('home')
  console.log('Boss nodes, phase tracks, real counter, second charge, heart extraction and 11 dissolves OK')
}

// Read-only piloting. No scene jumps, state writes or time manipulation from New Dive to victory.
async function crossDepth(depth, attempt = 1) {
  const started = Date.now()
  let previous = 0,
    lastLatch = -1,
    gateShot = false
  const collected = []
  let lastProgress = 0,
    prevPos,
    lastChange = 0
  while (Date.now() - started < 65000) {
    const s = await state()
    if (s.scene !== 'playing') break
    const p = s.player,
      target = s.objective,
      range = distance(target, p)
    assert.equal(s.depth, depth)
    if (s.collected > previous) {
      previous = s.collected
      assert.equal(s.gate.open, s.collected === s.cores.length)
      collected.push(s.cores.filter((x) => x.collected).find((x) => !collected.includes(x.id))?.id)
      if (depth === 1 && s.collected === 1) await shot('50-recovery')
      lastProgress = s.time
    }
    if (s.gate.open && !gateShot && range < 259) {
      gateShot = true
      if (depth === 1) {
        await steer([])
        await shot('50-gate')
        continue
      }
    }
    if (s.tether?.target.kind === 'core') {
      await steer([])
      await page.waitForTimeout(29)
      continue
    }
    if (!s.gate.open && range < s.hookRange - 13 && s.time - lastLatch > 0.28 && !s.tether) {
      await aimAt(target, s)
      if ((await state()).target === target.id) {
        await steer([])
        lastLatch = s.time
        await page.mouse.down(right)
        await page.mouse.up(right)
        continue
      }
    }
    const dx = s.waypoint.x - p.x,
      dy = s.waypoint.y - p.y
    const directionKeys = direction(dx, dy)
    if (!prevPos || distance(p, prevPos) > 39) {
      prevPos = p
      lastChange = s.time
    }
    if (s.time - lastChange > 0.52) {
      // Back away from an acute corner so the navigation graph can pick a different tangent.
      const side = Math.floor((s.time - lastProgress) * 0.81) % 2 ? 1 : -1
      await steer(direction(-side * dy, side * dx))
      await page.waitForTimeout(235)
      lastChange = s.time
    } else await steer(directionKeys)
    if (depth > 1 && !p.invulnerable && !p.dashCooldown && directionKeys.length) {
      const danger =
        s.mines.some((m) => m.alive && distance(m, p) < 98) ||
        s.enemies.some((e) => e.alive && !e.stun && distance(e, p) < 115 && e.state !== 'patrol') ||
        s.vents.some(
          (v) =>
            (v.state === 'erupting' || (v.state === 'warning' && v.timer < 0.35)) &&
            Math.abs(v.x - p.x) < 115 &&
            v.y > p.y - 45 &&
            v.y < p.y + v.height + 45,
        )
      if (danger) await page.keyboard.press('Space')
    }
    if (depth >= 2 && s.alert && p.decoys > 0 && !s.decoys.length) {
      const d = Math.max(1, Math.hypot(dx, dy))
      await aimAt({ x: p.x - (dx / d) * 170, y: p.y - (dy / d) * 170 }, s)
      await page.keyboard.press('q')
    }
    await page.waitForTimeout(39)
  }
  await steer([])
  const clear = await state()
  if (clear.scene === 'gameover' && attempt < 3) {
    console.log(
      'Pilot lost hull on D' + depth + ' at',
      clear.time.toFixed(2),
      's. Retrying the checkpoint via the menu.',
    )
    await click('restart')
    await scene('playing')
    const retry = await state()
    assert.equal(retry.depth, depth)
    assert.deepEqual(retry.upgrades, clear.upgrades)
    assert.equal(retry.collected, 0)
    return crossDepth(depth, attempt + 1)
  }
  assert.equal(
    clear.scene,
    'upgrade',
    'Failed gate D' +
      depth +
      ' ' +
      JSON.stringify([clear.player.x, clear.player.y, clear.waypoint, clear.player.hp]),
  )
  assert.equal(clear.collected, depth < 3 ? 3 : 4)
  assert.ok(clear.player.hp > 0)
  assert.equal(clear.gate.open, true)
  assert.equal(clear.events.gate, 1)
  assert.equal(clear.events.core, clear.collected)
  assert.equal(new Set(clear.upgradeOptions).size, 3)
  assert.ok((await audio()).events.gate >= 1)
  assert.ok(clear.upgradeOptions.every((k) => !clear.upgrades.includes(k)))
  assert.ok(clear.records.depths[depth])
  await layout()
  await shot('5' + depth + '-bay')
  if (depth === 3) {
    await click('lang')
    await layout()
    await shot('53-bay-en')
    await click('lang')
  }
  const priority = [
    'winch',
    'titanium',
    'nova',
    'siren',
    'whisper',
    'thermal',
    'siphon',
    'harmonic',
    'ricochet',
    'capacitor',
  ]
  const chosen = priority.find((id) => clear.upgradeOptions.includes(id))
  await click('upgrade-' + chosen)
  await scene('playing')
  const next = await state()
  assert.deepEqual(next.upgrades, [...clear.upgrades, chosen])
  assert.equal(next.collected, 0)
  assert.equal(next.score, clear.score)
  assert.equal(next.depth, depth + 1)
  assert.equal(next.mode, 'campaign')
  if (depth === 4) {
    await page.keyboard.press('p')
    assert.equal(await page.locator('.fitted span').count(), 4)
    await layout()
    await shot('54-full-loadout')
    await click('resume')
  }
  console.log(
    'Depth',
    depth,
    collected,
    'gate',
    clear.time.toFixed(2),
    's, hull',
    clear.player.hp,
    'score',
    clear.score,
    chosen,
  )
}

async function fight(attempt = 1) {
  const start = Date.now()
  let held = false,
    last = -1
  const history = new Set()
  while (Date.now() - start < 80000) {
    const a = await state(),
      p = a.player,
      b = a.boss
    if (a.scene !== 'playing') break
    if (!history.has(b.phase) || b.hp !== last) {
      console.log('Leviathan', a.time.toFixed(2), 'phase', b.phase, b.state, 'HP', b.hp, 'hull', p.hp)
      history.add(b.phase)
      last = b.hp
    }
    if (held && !a.tether) {
      await page.mouse.up(right)
      held = false
    }
    if (b.state === 'dissolving') {
      await steer([])
      await scene('victory')
      break
    }
    const visible = b.nodes.filter((n) => n.active)
    const catchable = b.heart.active ? b.heart : visible.sort((q, r) => distance(q, p) - distance(r, p))[0]
    const target = catchable ?? b
    const pointRange = distance(target, p)
    if (a.tether) {
      await steer([])
      await page.waitForTimeout(35)
      continue
    }
    if (b.state === 'chant' && !p.pingCooldown) {
      await steer([])
      if (p.decoys > 0) {
        await aimAt({ x: p.x - 245, y: p.y + 114 }, a)
        await page.keyboard.press('q')
      }
      await aimAt(b, a)
      await sweep()
      continue
    }
    if (b.phase === 1 && !catchable && !p.pingCooldown) {
      await aimAt(b, a)
      await page.mouse.down()
      await page.mouse.up()
      await page.waitForTimeout(85)
      continue
    }
    if (catchable && pointRange < a.hookRange - 8) {
      await steer([])
      if (!p.hookCooldown) {
        await aimAt(catchable, a)
        await page.mouse.down(right)
        held = true
      }
      await page.waitForTimeout(40)
      continue
    }
    const attacking = b.state === 'charge' || (b.state === 'telegraph' && b.timer < 0.18)
    if (attacking && pointRange < 330) {
      await steer([p.y > 840 ? 'w' : 's'])
      if (!p.dashCooldown) await page.keyboard.press('Space')
    } else if (!attacking && pointRange > a.hookRange - 75)
      await steer(direction(target.x - p.x, target.y - p.y))
    else await steer([])
    await page.waitForTimeout(34)
  }
  await steer([])
  if (held) await page.mouse.up(right)
  const final = await state()
  if (final.scene === 'gameover' && attempt < 3) {
    console.log('Retrying the throne from the breach screen')
    await click('restart')
    await scene('playing')
    return fight(attempt + 1)
  }
  assert.equal(final.scene, 'victory')
  assert.deepEqual([...history], [1, 2, 3])
  assert.ok(final.events.interrupt >= 1)
  assert.equal(final.events.nodeBreak, 3)
  assert.equal(final.events.heartRip, 1)
  assert.equal(final.events.victory, 1)
}

async function campaign() {
  await enterFromTitle('start')
  for (let d = 1; d <= 4; d++) await crossDepth(d)
  await fight()
  const final = await state()
  assert.equal(final.report.collected, 14)
  assert.equal(final.report.required, 14)
  assert.equal(final.report.heart, true)
  assert.ok(final.report.tactics >= final.report.slams + 4)
  assert.ok(final.report.peakCombo >= 1 && final.report.peakCombo <= final.report.tactics)
  if (final.report.time <= final.report.par && final.report.hull >= 0.76) assert.equal(final.grade, 'S')
  assert.match(await page.locator('.stats').innerText(), /战术动作[\s\S]*最高连击/)
  assert.equal(final.records.campaign.rank, final.grade)
  assert.equal(Object.keys(final.records.depths).length, 5)
  await layout()
  await shot('55-victory')
  await click('lang')
  assert.match(await page.locator('.stats').innerText(), /Tactical actions[\s\S]*Best combo/i)
  await layout()
  await shot('55-victory-en')
  await click('home')
  await page.reload()
  await scene('title')
  assert.deepEqual((await state()).records, final.records)
  await click('lang')
  await layout()
  await shot('56-title-records')
  await click('depths')
  await layout()
  await shot('56-depth-records')
  console.log('Input-only campaign PASS', final.grade, final.report, 'saved records', final.records)
}

try {
  const { chromium } = await import('playwright-core')
  let origin
  if (dev) {
    const vite = await import('vite')
    server = await vite.createServer({
      server: { port: 5193, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
    })
    await server.listen()
    origin = server.resolvedUrls.local[0]
  } else {
    const { serve } = await import('../../scripts/serve.mjs')
    server = await serve(0)
    origin = server.url
    assert.equal((await fetch(origin + 'src/main.ts')).status, 404)
    assert.equal((await fetch(origin + 'index.html', { method: 'HEAD' })).status, 200)
  }
  browser = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    headless: true,
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--disable-background-networking', '--no-first-run'],
    viewport: { width: 1280, height: 720 },
  })
  page = browser.pages()[0]
  page.setDefaultTimeout(6500)
  page.on('pageerror', (e) => errors.push('pageerror ' + e.stack))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console.error ' + msg.text())
    if (msg.type() === 'warning') warnings.push(msg.text())
  })
  page.on('requestfailed', (r) => errors.push(r.url() + ' ' + r.failure()?.errorText))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) errors.push('Unexpected URL ' + r.url())
  })
  await page.goto(origin)
  console.log(await page.evaluate(() => navigator.userAgent), dev ? 'dev' : 'production')
  const only = process.argv
    .find((a) => a.startsWith('--only='))
    ?.slice(7)
    .split(',')
  for (const check of [menus, actions, biomes, retrofits, endless, displays, bossChecks, campaign]) {
    if (only && !only.includes(check.name)) continue
    if (only && check !== menus) await page.keyboard.press('F8')
    console.log('Running', check.name)
    await check()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
  const a = await audio()
  assert.equal(a.error, null)
  assert.equal(a.running, true)
  console.log(
    'PASS.',
    screenshots.length,
    'screens. No page errors, console errors, failed requests or warnings.',
  )
} catch (error) {
  console.error('Browser errors', errors, 'warnings', warnings)
  if (page) {
    const info = await state().catch(() => null)
    if (info)
      console.error(
        JSON.stringify({
          scene: info.scene,
          depth: info.depthId,
          t: info.time,
          hp: info.player.hp,
          events: info.events,
          player: [info.player.x, info.player.y],
          target: info.target,
          objective: info.objective,
          waypoint: info.waypoint,
          boss: info.boss && [info.boss.state, info.boss.phase, info.boss.hp, info.boss.x, info.boss.y],
        }),
      )
  }
  if (page) await page.screenshot({ path: join(local, 'last-failure.png') }).catch(() => {})
  throw error
} finally {
  await browser?.close()
  await server?.close()
  const path = await realpath(scratch)
  if (dirname(path) === (await realpath(local)) && basename(path).startsWith('dive-qa-')) {
    await rm(path, { recursive: true, force: true, maxRetries: 4 })
  }
}
