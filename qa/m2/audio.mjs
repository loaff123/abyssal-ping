// Run with node qa/m2/audio.mjs. Tests the actual Web Audio graph, no device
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
  assert.ok(live.nodes.compressor && live.nodes.limiter && live.nodes.convolver && live.nodes.stereoPanner)
  assert.equal(live.nodes.impulseSeconds, 2.4)
  assert.equal(live.events.launch, 1)

  const result = await page.evaluate(async () => {
    const { SoundStage } = await import('/src/audio/AudioEngine.ts')
    const { deepCues } = await import('/src/audio/deep.ts')
    const full = { master: 1, music: 1, sfx: 1, muted: false }
    const solo = { ...full, music: 0 }
    const onlyMusic = { ...full, sfx: 0 }
    const frame = {
      scene: 'dive',
      depthId: 1,
      bossPhase: 0,
      alert: 0,
      thrust: 0,
      speed: 0,
      charge: 0,
      tension: 0,
      paused: false,
    }
    const frames = (seconds, act) =>
      Array.from({ length: seconds * 10 }, (_, i) => [i / 10, (stage) => act(stage, i)])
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
      ...Object.keys(deepCues),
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
      // A Hann-windowed complex projection checks the pitch in rendered PCM.
      // A fader moving over an unconnected instrument cannot pass this test.
      return (from = 0, to = seconds, hz = 0) => {
        const start = Math.round(from * rate),
          end = Math.round(to * rate)
        let peak = 0,
          l2 = 0,
          r2 = 0,
          first = end,
          real = 0,
          imag = 0,
          nearCeiling = 0
        for (let i = start; i < end; i++) {
          const value = Math.max(Math.abs(left[i]), Math.abs(right[i]))
          if (value > 1e-5 && i < first) first = i
          peak = Math.max(value, peak)
          l2 += left[i] ** 2
          r2 += right[i] ** 2
          if (value > 0.895) nearCeiling++
          if (hz) {
            const phase = (i * 2 * Math.PI * hz) / rate
            const sample = (left[i] + right[i]) * (1 - Math.cos((2 * Math.PI * (i - start)) / (end - start)))
            real += sample * Math.cos(phase)
            imag += sample * Math.sin(phase)
          }
        }
        return {
          peak,
          onsetMs: (first * 1000) / rate,
          left: Math.sqrt(l2 / (end - start)),
          right: Math.sqrt(r2 / (end - start)),
          tone: Math.hypot(real, imag) / (end - start),
          nearCeiling: nearCeiling / (end - start),
        }
      }
    }

    const single = async (event) => (await render(0.95, solo, [[0, (stage) => stage.play(event)]]))()
    const foley = {}
    for (const type of events) foley[type] = await single({ type, combo: 5 })
    const effects = {}
    for (const key of ['thrust', 'tension', 'charge', 'speed']) {
      const scan = await render(2.8, solo, [
        [0, (stage) => stage.update({ ...frame, [key]: 1 })],
        [0.6, (stage) => stage.update({ ...frame, [key]: 1, paused: true })],
      ])
      effects[key] = { peak: scan(0, 0.6).peak, paused: scan(2.45).peak }
    }
    const silence = (
      await render(1, { ...full, music: 0, sfx: 0 }, [
        [
          0,
          (stage) => {
            stage.play({ type: 'heartRip' })
            stage.update({ ...frame, depthId: 5, bossPhase: 3, alert: 1, thrust: 1 })
          },
        ],
      ])
    )().peak

    const chant = [0, (stage) => stage.play({ type: 'chant' })]
    const charging = await render(2.8, solo, [chant])
    const broken = await render(2.8, solo, [chant, [0.43, (stage) => stage.play({ type: 'interrupt' })]])
    const warning = await render(1.6, solo, [[0, (stage) => stage.play({ type: 'ventWarning' })]])
    const rip = await render(1, solo, [[0, (stage) => stage.play({ type: 'heartRip' })]])
    const cues = {
      charge: charging(2.45, 2.69).left,
      interrupted: broken(2.45, 2.69).left,
      warning: [warning(0, 0.39).left, warning(1.1, 1.47).left],
      release: [rip(0.083, 0.115).left, rip(0.139, 0.23).left],
    }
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
          [
            0,
            (stage) => {
              stage.update({ ...frame, depthId: 5, bossPhase: 3, alert: 1, thrust: 1, tension: 1, charge: 1 })
              burst(stage)
            },
          ],
          [0.25, burst],
          [
            0.6,
            (stage) => {
              stage.mix({ ...full, muted: true })
              stage.update({ ...frame, depthId: 5, bossPhase: 3, alert: 1 })
            },
          ],
          [
            1.1,
            (stage) => {
              stage.mix(full)
              stage.update({ ...frame, depthId: 5, bossPhase: 'dissolving' })
            },
          ],
        ],
        rate,
      )
      stress.push({
        rate,
        peak: scan(0, 0.6).peak,
        nearCeiling: scan(0, 0.6).nearCeiling,
        muted: scan(0.67, 1.08).peak,
        restored: scan(1.16, 1.9).peak,
      })
    }
    const hunt = {}
    const music = await render(
      3,
      onlyMusic,
      frames(3, (stage, i) => {
        if (i === 14) hunt.afterRise = stage.status().stems.hunt
        if (i === 26) hunt.afterFall = stage.status().stems.hunt
        stage.update({ ...frame, alert: Number(i >= 2 && i < 14) })
      }),
    )
    const depths = []
    // The five sub pedals descend D1, Db1, C1, B0, Bb0. Compare the target
    // bin against both semitone neighbours, then measure the horn's third.
    const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
    const brassHz = 3 * hz(34)
    let withoutBoss = 0
    for (let depthId = 1; depthId <= 5; depthId++) {
      const score = await render(
        3,
        onlyMusic,
        frames(3, (stage) => stage.update({ ...frame, depthId, alert: Number(depthId === 5) })),
      )
      if (depthId === 5) withoutBoss = score(1.2, 2.7, brassHz).tone
      const pickup = await render(0.9, solo, [
        [
          0,
          (stage) => {
            stage.update({ ...frame, depthId })
            stage.play({ type: 'core' })
          },
        ],
      ])
      const root = 27 - depthId
      depths.push({
        depthId,
        subHz: hz(root),
        level: score(1.35, 3, hz(root)).tone,
        neighbour: Math.max(score(1.35, 3, hz(root - 1)).tone, score(1.35, 3, hz(root + 1)).tone),
        pickup: pickup(0.035, 0.51, hz(root + 12)).tone,
      })
    }
    const sections = [1, 2, 3, 'finisher', 'dissolving', 'victory', 'title']
    const levels = {}
    const boss = await render(
      21,
      onlyMusic,
      frames(21, (stage, i) => {
        const phase = sections[Math.floor(i / 30)]
        const scene = phase === 'title' || phase === 'victory' ? phase : 'dive'
        stage.update({ ...frame, depthId: 5, scene, bossPhase: scene === 'dive' ? phase : 0, alert: 1 })
        if (i % 30 === 29) {
          const stems = stage.status().stems
          levels[phase] = { brass: stems.leviathan, hunt: stems.hunt, victory: stems.victory }
        }
      }),
    )
    const theme = {
      brass: boss(1.2, 2.7, brassHz).tone,
      withoutBoss,
      majorThird: boss(14, 17, hz(50)).tone,
      minorThird: boss(14, 17, hz(49)).tone,
      peak: boss().peak,
      quietest: Math.min(...Array.from({ length: 205 }, (_, i) => boss(0.5 + i / 10, 0.6 + i / 10).left)),
      levels,
    }
    // Let scheduled sources run out after a burst. Only the permanent tide
    // and propulsion/charging modulators should remain between dives.
    const sources = {}
    await render(13, full, [
      [
        0,
        (stage) => {
          stage.update({ ...frame, depthId: 5, bossPhase: 3, alert: 1 })
          events.forEach((type) => stage.play({ type, combo: 4 }))
          sources.burst = stage.status().activeSources
        },
      ],
      [0.3, (stage) => stage.update({ ...frame, depthId: 5, bossPhase: 3 })],
      [
        12.4,
        (stage) => {
          sources.settled = stage.status().activeSources
        },
      ],
    ])
    return {
      foley,
      effects,
      silence,
      cues,
      echoes,
      stress,
      hunt,
      musicPeak: music().peak,
      depths,
      theme,
      sources,
    }
  })

  assert.equal(Object.keys(result.foley).length, 53)
  assert.equal(result.silence, 0)
  for (const [type, { peak }] of Object.entries(result.foley)) {
    assert.ok(peak > 0.001 && peak <= 0.901, type + ' peak ' + peak)
  }
  for (const [type, { peak, paused }] of Object.entries(result.effects)) {
    assert.ok(peak > 0.01 && paused < peak * 0.02, type + ' continuous envelope')
  }
  const { charge, interrupted, warning, release } = result.cues
  assert.ok(charge > 0.05 && interrupted < charge * 0.05, 'chant cancelled by interrupt')
  assert.ok(warning[1] > 2 * warning[0], 'vent accelerando')
  assert.ok(release[1] > 4 * release[0], 'pressure blast after 120 ms hitstop')
  for (const cue of result.echoes) {
    assert.ok(Math.abs(cue.delayMs - (60 + cue.distance * 160)) < 1, JSON.stringify(cue))
    assert.ok(cue.ratio > 3 && Number.isFinite(cue.ratio), JSON.stringify(cue))
  }
  for (const test of result.stress) {
    assert.ok(test.peak > 0.1 && test.peak <= 0.901, JSON.stringify(test))
    assert.ok(test.nearCeiling < 0.0005, 'too many near-limit samples at ' + test.rate)
    assert.equal(test.muted, 0)
    assert.ok(test.restored > 0.01 && test.restored <= 0.901, JSON.stringify(test))
  }
  assert.ok(result.musicPeak > 0.01 && result.musicPeak <= 0.901)
  assert.ok(result.hunt.afterRise > 0.97 && result.hunt.afterFall < 0.03)
  for (const depth of result.depths) {
    assert.ok(depth.level > 0.01 && depth.level > 6 * depth.neighbour, JSON.stringify(depth))
    assert.ok(depth.pickup > 0.035, 'pickup chord did not follow depth ' + depth.depthId)
  }
  assert.ok(result.sources.settled < 24 && result.sources.burst > 100, JSON.stringify(result.sources))
  const { theme } = result
  const { levels } = theme
  assert.ok(theme.peak < 0.9 && theme.quietest > 0.005, 'gaps or excessive music level')
  assert.ok(theme.brass > 2 * theme.withoutBoss, 'missing fourth-stem horn harmonic')
  assert.ok(theme.majorThird > 10 * theme.minorThird, 'coda did not resolve to major')
  assert.ok(levels[1].brass > 0.4 && levels[2].brass > levels[1].brass)
  assert.ok(levels[3].brass > levels[2].brass && levels[3].brass > 0.97)
  assert.ok(levels.finisher.brass < levels[1].brass && levels.finisher.hunt < 0.01)
  for (const section of ['dissolving', 'victory', 'title']) {
    assert.ok(levels[section].brass < 0.01 && levels[section].hunt < 0.01)
    assert.equal(levels[section].victory, section !== 'title')
  }
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify(
      {
        state: live.state,
        sampleRate: live.sampleRate,
        foleyCount: Object.keys(result.foley).length,
        effects: result.effects,
        cues: result.cues,
        echoes: result.echoes,
        stress: result.stress,
        musicPeak: result.musicPeak,
        hunt: result.hunt,
        depths: result.depths,
        theme: result.theme,
        sources: result.sources,
        errors,
      },
      (_, value) => (typeof value === 'number' ? Number(value.toFixed(6)) : value),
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
