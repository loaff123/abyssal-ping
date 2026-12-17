// Run with node qa/m1/audio.mjs. Tests the actual Web Audio graph, no device
// capture, test doubles, downloaded browser or pre-existing server required.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const local = join(root, '.local')
await mkdir(local, { recursive: true })
const scratch = await mkdtemp(join(local, 'audio-qa-'))
process.env.TEMP = process.env.TMP = process.env.TMPDIR = scratch
let browser, server
try {
  const { chromium } = await import('playwright-core')
  const { createServer } = await import('vite')
  server = await createServer({
    configFile: false,
    root,
    logLevel: 'error',
    cacheDir: join(scratch, 'vite'),
    server: { host: '127.0.0.1', port: 5197, hmr: false, watch: null, fs: { allow: [root] } },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()
  browser = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--disable-background-networking', '--no-first-run'],
  })
  const origin = server.resolvedUrls.local[0]
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) errors.push(msg.text())
  })
  await page.route(origin + 'audio-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="data:,"><button>Unlock</button>',
    }),
  )
  await page.goto(origin + 'audio-test')
  const initial = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/audio/AudioEngine.ts')
    const engine = new AudioEngine()
    document.querySelector('button').onclick = () => {
      engine.unlock()
      engine.play({ type: 'launch' })
    }
    window.audio = engine
    return engine.getStatus()
  })
  assert.equal(initial.state, 'locked')
  await page.click('button')
  await page.waitForFunction(() => window.audio.getStatus().rms > 0.001, null, { timeout: 8000 })
  const live = await page.evaluate(() => {
    const result = window.audio.getStatus()
    window.audio.dispose()
    return result
  })
  assert.equal(live.state, 'running')
  assert.equal(live.error, null)

  const result = await page.evaluate(async () => {
    const { SoundStage } = await import('/src/audio/AudioEngine.ts')
    const full = { master: 1, music: 1, sfx: 1, muted: false }
    const solo = { ...full, music: 0 }
    const events = [
      'ping',
      'over',
      'echo',
      'fire',
      'latch',
      'whip',
      'slam',
      'dash',
      'throw',
      'pulse',
      'core',
      'gate',
      'upgrade',
      'hit',
      'alarm',
      'alert',
      'attack',
      'crystal',
      'explosion',
      'hover',
      'click',
      'defeat',
      'launch',
      'thermal',
      'nova',
      'siren',
      'titanium',
    ]

    // Suspend at known sample offsets to exercise real gain ramps, avoiding any
    // dependence on browser frame rate or a timer racing the offline renderer.
    async function render(seconds, settings, actions, rate = 48000) {
      const ctx = new OfflineAudioContext(2, Math.round(seconds * rate), rate)
      const stage = new SoundStage(ctx, settings)
      const ticks = actions.map(([at, act]) => {
        if (at === 0) return act(stage)
        return ctx.suspend(at).then(() => {
          act(stage)
          return ctx.resume()
        })
      })
      const [buffer] = await Promise.all([ctx.startRendering(), ...ticks])
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1)
      return (from = 0, to = seconds) => {
        const start = Math.round(from * rate),
          end = Math.round(to * rate)
        let peak = 0,
          l2 = 0,
          r2 = 0,
          first = end
        for (let i = start; i < end; i++) {
          const value = Math.max(Math.abs(left[i]), Math.abs(right[i]))
          if (value > 1e-5 && i < first) first = i
          peak = Math.max(value, peak)
          l2 += left[i] ** 2
          r2 += right[i] ** 2
        }
        return {
          peak,
          onsetMs: (first * 1000) / rate,
          left: Math.sqrt(l2 / (end - start)),
          right: Math.sqrt(r2 / (end - start)),
        }
      }
    }

    const single = async (event) => (await render(0.85, solo, [[0, (stage) => stage.play(event)]]))()
    const foley = {}
    for (const type of events) foley[type] = await single({ type, combo: 5 })
    const echoes = []
    for (const distance of [0, 0.5, 1]) {
      for (const pan of [-0.85, 0.85]) {
        const hit = await single({ type: 'echo', target: 'core', distance, pan })
        // Subtract fixed output latency measured on the direct ping.
        const ratio = pan < 0 ? hit.left / hit.right : hit.right / hit.left
        echoes.push({ distance, pan, delayMs: hit.onsetMs - foley.ping.onsetMs, ratio })
      }
    }
    const stress = []
    for (const rate of [44100, 48000, 96000]) {
      const burst = (stage) => events.forEach((type) => stage.play({ type, combo: 5 }))
      const scan = await render(
        1.9,
        full,
        [
          [0, burst],
          [0.25, burst],
          [0.6, (stage) => stage.mix({ ...full, muted: true })],
          [1.1, (stage) => stage.mix(full)],
        ],
        rate,
      )
      stress.push({
        rate,
        peak: scan(0, 0.6).peak,
        muted: scan(0.67, 1.08).peak,
        restored: scan(1.16, 1.9).peak,
      })
    }
    const hunt = {}
    const music = await render(
      3,
      { ...full, sfx: 0 },
      Array.from({ length: 30 }, (_, i) => [
        i / 10,
        (stage) => {
          if (i === 14) hunt.afterRise = stage.status().stems.hunt
          if (i === 26) hunt.afterFall = stage.status().stems.hunt
          stage.update({
            scene: 'dive',
            paused: false,
            speed: 0,
            thrust: 0,
            charge: 0,
            tension: 0,
            alert: Number(i >= 2 && i < 14),
          })
        },
      ]),
    )
    return { foley, echoes, stress, hunt, musicPeak: music().peak }
  })

  for (const [type, { peak }] of Object.entries(result.foley)) {
    assert.ok(peak > 0.001 && peak <= 0.901, type + ' peak ' + peak)
  }
  for (const cue of result.echoes) {
    assert.ok(Math.abs(cue.delayMs - (60 + cue.distance * 160)) < 1, JSON.stringify(cue))
    assert.ok(cue.ratio > 3 && Number.isFinite(cue.ratio), JSON.stringify(cue))
  }
  for (const test of result.stress) {
    assert.ok(test.peak > 0.1 && test.peak <= 0.901, JSON.stringify(test))
    assert.equal(test.muted, 0)
    assert.ok(test.restored > 0.01 && test.restored <= 0.901, JSON.stringify(test))
  }
  assert.ok(result.musicPeak > 0.01 && result.musicPeak <= 0.901)
  assert.ok(result.hunt.afterRise > 0.97 && result.hunt.afterFall < 0.03)
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify(
      {
        state: live.state,
        sampleRate: live.sampleRate,
        foleyCount: Object.keys(result.foley).length,
        echoes: result.echoes,
        stress: result.stress,
        musicPeak: result.musicPeak,
        hunt: result.hunt,
        errors,
      },
      null,
      2,
    ),
  )
} finally {
  try {
    await browser?.close()
  } finally {
    await server?.close()
    const target = await realpath(scratch)
    assert.equal(dirname(target), await realpath(local))
    assert.ok(basename(target).startsWith('audio-qa-'))
    await rm(target, { recursive: true, force: true, maxRetries: 3 })
  }
}
