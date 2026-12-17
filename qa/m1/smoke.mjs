// Run pnpm.cmd build first. --dev uses the local source server during development.
// Gameplay automation reads the public snapshot and uses real keyboard and mouse events.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const local = join(root, '.local')
const shots = join(root, 'qa', 'm1', 'screens')
await mkdir(local, { recursive: true })
await mkdir(shots, { recursive: true })
const scratch = await mkdtemp(join(local, 'dive-qa-'))
process.env.TMP = process.env.TEMP = process.env.TMPDIR = scratch
const dev = process.argv.includes('--dev')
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
const shot = async (name) => page.screenshot({ path: join(shots, name + '.png'), animations: 'disabled' })
const fresh = async () => {
  assert.equal(await page.evaluate(() => window.__ABYSSAL_DEBUG__.loadDepth(1)), true)
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.04)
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
    const candidates = document.querySelectorAll('button, .pane, h1, h2, .detail, kbd, label, nav, .topbar')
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
    if (b && bar && b.top < bar.bottom && b.right > bar.left) a.push('topbar overlap')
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
  await page.keyboard.press('Escape')
  await click('depths')
  assert.equal(await page.locator('.maplist button[disabled]').count(), 4)
  assert.equal(await page.evaluate(() => window.__ABYSSAL_DEBUG__.loadDepth(2)), false)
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
  await click('depths')
  await click('start')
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
  await click('close')
  await shot('09-pause-zh')
  await click('restart')
  await scene('playing')
  await page.keyboard.press('Escape')
  await click('home')
  await click('start')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.15)
  await shot('10-launch')
  console.log('Menus, layout, depth lock, audio graph, mute and persistence OK')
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
  await wait(() => window.__ABYSSAL_DEBUG__.getState().player.charge >= 0.999)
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

async function runDive() {
  // Never load another scene until all 3 cores have been physically recovered.
  await fresh()
  const started = Date.now()
  let previous = 0,
    lastLatch = -1,
    gateShot = false,
    mid = false
  const collected = []
  while (Date.now() - started < 48000) {
    const s = await state()
    if (s.scene !== 'playing') break
    if (s.collected > previous) {
      previous = s.collected
      assert.equal(s.gate.open, s.collected === 3)
      const remaining = s.cores.filter((c) => c.collected).map((c) => c.id)
      collected.push(remaining.find((id) => !collected.includes(id)))
      console.log('Recovered', collected.at(-1), 'at', s.time.toFixed(2), 's, hull', s.player.hp)
      await steer([])
      await shot('20-core-' + previous)
      continue
    }
    const p = s.player,
      target = s.objective
    const distance = Math.hypot(target.x - p.x, target.y - p.y)
    if (s.gate.open && !gateShot && distance < 223) {
      gateShot = true
      await steer([])
      await wait(() => {
        const { gate, camera } = window.__ABYSSAL_DEBUG__.getState()
        return gate.y + gate.radius - camera.y < camera.h - 96
      })
      await shot('22-gate')
      continue
    }
    if (!mid && s.collected === 2 && s.time > 4.8) {
      mid = true
      await shot('21-crossing')
    }
    if (!s.gate.open && distance < s.hookRange - 18 && s.time - lastLatch > 0.32 && !s.tether) {
      await aimAt(target, s)
      const current = await state()
      if (current.target === target.id) {
        await steer([])
        lastLatch = s.time
        await page.mouse.down({ button: 'right' })
        await page.mouse.up({ button: 'right' })
        continue
      }
    }
    if (s.tether?.target.kind === 'core') {
      await steer([])
      await page.waitForTimeout(32)
      continue
    }
    const dx = s.waypoint.x - p.x,
      dy = s.waypoint.y - p.y
    const k = Math.max(8, Math.hypot(dx, dy) * 0.24)
    const presses = []
    if (Math.abs(dx) > k) presses.push(dx > 0 ? 'd' : 'a')
    if (Math.abs(dy) > k) presses.push(dy > 0 ? 's' : 'w')
    await steer(presses)
    await page.waitForTimeout(46)
  }
  await steer([])
  const result = await state()
  assert.equal(
    result.scene,
    'upgrade',
    'Expected gate entry, got ' +
      result.scene +
      ' at ' +
      JSON.stringify([result.player.x, result.player.y, result.waypoint]),
  )
  assert.equal(result.collected, 3)
  assert.ok(result.player.hp > 0)
  assert.equal(result.gate.open, true)
  assert.equal(result.events.gate, 1)
  assert.equal(result.events.core, 3)
  assert.equal(new Set(result.upgradeOptions).size, 3)
  assert.ok((await audio()).events.gate >= 1)
  await layout()
  await shot('23-upgrade')
  await click('lang')
  await layout()
  await shot('24-upgrade-en')
  const chosen = result.upgradeOptions[0]
  await click('upgrade-' + chosen)
  await scene('complete')
  await layout()
  await shot('25-complete')
  await click('lang')
  await shot('25-complete-zh')
  await click('lang')
  await click('repeat')
  await scene('playing')
  assert.deepEqual((await state()).upgrades, [chosen])
  assert.equal((await state()).collected, 0)
  console.log(
    'Full input-only route',
    collected,
    'gate at',
    result.time.toFixed(2),
    's, hull',
    result.player.hp,
    'retrofit',
    chosen,
  )
}

async function displays() {
  await page.setViewportSize({ width: 2560, height: 1440 })
  await page.waitForTimeout(320)
  await shot('26-dive-1440p')
  await page.keyboard.press('p')
  await scene('paused')
  await layout()
  await click('home')
  await page.waitForTimeout(510)
  await layout()
  await shot('27-title-1440p')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.setLanguage('zh'))
  await layout()
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.openUpgradeBay())
  await scene('upgrade')
  await layout()
  await shot('28-upgrade-shortcut')
  await page.keyboard.press('2')
  await scene('complete')
  await click('repeat')
  await page.evaluate(() => window.__ABYSSAL_DEBUG__.triggerGameOver())
  await scene('gameover')
  await layout()
  await shot('29-loss')
  await click('restart')
  await scene('playing')
  await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.08)
  await page.keyboard.down('Shift')
  await event('dash')
  await page.keyboard.up('Shift')
  await page.keyboard.press('p')
  await click('resume')
  await scene('playing')
  const status = await audio()
  assert.equal(status.error, null)
  console.log('1440p, 1366×768, QA scene hooks, replay, defeat, restart and Shift dash OK')
}

// Each test goes through the actual upgrade cards and the standard replay button.
// The QA shortcut merely avoids playing six extra dives to reach the random offers.
async function retrofits() {
  await page.setViewportSize({ width: 1280, height: 720 })
  const ids = ['winch', 'thermal', 'whisper', 'titanium', 'nova', 'siren']
  for (const id of ids) {
    await fresh()
    await page.evaluate((wanted) => {
      const qa = window.__ABYSSAL_DEBUG__
      for (let draw = 0; draw < 40; draw++) {
        qa.openUpgradeBay()
        if (qa.getState().upgradeOptions.includes(wanted)) return
      }
      throw new Error('Missing offer ' + wanted)
    }, id)
    await click('upgrade-' + id)
    await click('repeat')
    await wait(() => window.__ABYSSAL_DEBUG__.getState().time > 0.1)
    const a = await state()
    assert.deepEqual(a.upgrades, [id])
    if (id === 'winch') {
      assert.equal(a.hookRange, 559)
      await aimAt(a.anchors[0], a)
      await page.keyboard.down('e')
      await event('latch')
      await page.waitForTimeout(142)
      await shot('30-' + id)
      await page.keyboard.up('e')
      await event('whip')
      assert.ok((await state()).player.invulnerable > 0)
      continue
    }
    if (id === 'thermal') {
      await aimAt(a.enemies[0], a)
      await page.mouse.down({ button: 'right' })
      await event('latch')
      await page.waitForTimeout(262)
      await shot('30-heated-cable')
      await page.mouse.move(580, 5)
      await page.mouse.up({ button: 'right' })
      await event('thermal')
      assert.ok((await state()).events.slam >= 1)
    }
    if (id === 'whisper') {
      await wait(() => window.__ABYSSAL_DEBUG__.getState().player.ghostReady)
      await page.mouse.click(810, 255)
      await event('ping')
      await wait(() => window.__ABYSSAL_DEBUG__.getState().enemies[0].weak > 0)
      const g = await state()
      assert.equal(g.alert, 0)
      assert.equal(g.waves[0].kind, 'ghost')
    }
    if (id === 'titanium') assert.equal(a.player.hp, 135)
    if (id === 'nova') {
      await page.mouse.move(810, 343)
      await page.keyboard.press('Space')
      await event('nova')
    }
    if (id === 'siren') {
      assert.equal(a.player.decoys, 3)
      await page.mouse.move(686, 320)
      await page.keyboard.press('q')
      await event('pulse')
      assert.ok((await state()).player.decoyCooldown <= 8.25)
    }
    await page.waitForTimeout(106)
    await shot('30-' + id)
  }
  console.log('All six retrofit cards, replay loadouts and gameplay effects OK')
}

try {
  const { chromium } = await import('playwright-core')
  const vite = await import('vite')
  if (dev) {
    server = await vite.createServer({
      server: { port: 5193, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
    })
    await server.listen()
  } else server = await vite.preview({ preview: { port: 5193, host: '127.0.0.1' } })
  const origin = server.resolvedUrls.local[0]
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
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) errors.push('Unexpected URL ' + r.url())
  })
  await page.goto(origin)
  console.log(await page.evaluate(() => navigator.userAgent), dev ? 'dev' : 'production')
  await menus()
  await actions()
  await runDive()
  await displays()
  await retrofits()
  assert.deepEqual(errors, [])
  console.log('PASS. 0 page/console/network errors. Warnings:', warnings)
} catch (error) {
  console.error('Browser errors', errors, 'warnings', warnings)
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
