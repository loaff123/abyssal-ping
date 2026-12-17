import './ui/style.css'
import { AudioEngine } from './audio/AudioEngine'
import { Camera, fitCanvas } from './engine/camera'
import { FixedClock } from './engine/clock'
import { snapshot } from './engine/debug'
import type { Debug } from './engine/debug'
import { Effects } from './engine/effects'
import { Controls } from './engine/input'
import { Motion } from './engine/interpolation'
import { clamp } from './engine/math'
import { offers, Run, validDepth } from './game/run'
import { loadProfile, recordRun } from './game/profile'
import type { GameEvent } from './game/types'
import { Renderer } from './render/renderer'
import { bindMenu, showMenu } from './ui/menu'
import type { MenuModel, Page, Scene } from './ui/menu'
import { loadPreferences, savePreferences } from './ui/preferences'
import { Training } from './ui/tutorial'

const canvas = document.querySelector<HTMLCanvasElement>('#ocean')!
const panel = document.querySelector<HTMLElement>('#panel')!
const renderer = new Renderer(canvas.getContext('2d', { alpha: false })!)
const audio = new AudioEngine()
const camera = new Camera()
const clock = new FixedClock()
let motion = new Motion()
let fx = new Effects()
let training = new Training()
let view = fitCanvas(canvas)
let eventCounts: Partial<Record<GameEvent['type'], number>> = {}
const menu: MenuModel = {
  scene: 'title',
  page: 'main',
  run: new Run(),
  profile: loadProfile(),
  options: [],
  ...loadPreferences(),
}
let world = menu.run.world
camera.reset(world.player, world.width, world.height, view)
let frame = camera.frame(view, 1)
const input = new Controls(
  canvas,
  () => view,
  () => menu.scene === 'playing',
  () => scene('paused'),
)
let posterTime = 0
let dirty = true

function refresh() {
  dirty = true
  showMenu(panel, menu)
}

function sync() {
  audio.setSettings(menu.audio)
  savePreferences(menu.audio, menu.lang)
}

function scene(next: Scene, page: Page = 'main') {
  if (menu.scene === 'playing' && next !== 'playing') world.cancelInput()
  menu.scene = next
  menu.page = page
  input.clear()
  clock.reset()
  if (next === 'title') posterTime = 0
  refresh()
}

function dive(next: Run) {
  menu.run = next
  world = next.world
  motion = new Motion()
  fx = new Effects()
  training = new Training()
  eventCounts = {}
  menu.selected = undefined
  menu.options = []
  camera.reset(world.player, world.width, world.height, view)
  frame = camera.frame(view, 1)
  input.cursor.x = world.player.x + 209 - frame.x
  input.cursor.y = world.player.y + 58 - frame.y
  renderer.prepare(world)
  scene('playing')
  if (next.mode === 'endless') recordRun(menu.profile, next)
  audio.play({ type: 'launch' })
}

function upgrade() {
  world.status = 'upgrade'
  menu.options = offers(world.upgrades)
  scene('upgrade')
}

function act(name: string) {
  audio.play({ type: 'click' })
  if (name.startsWith('depth-')) {
    const depth = Number(name.slice(6))
    if (validDepth(depth)) dive(new Run('direct', depth))
    return
  }
  switch (name) {
    case 'start':
      dive(new Run())
      break
    case 'endless':
      dive(new Run('endless'))
      break
    case 'restart':
      menu.run.retry()
      dive(menu.run)
      break
    case 'home':
      scene('title')
      break
    case 'resume':
      scene('playing')
      break
    case 'close':
      menu.page = 'main'
      refresh()
      break
    case 'controls':
    case 'codex':
    case 'depths':
    case 'audio':
      menu.page = name
      refresh()
      break
    case 'lang':
      menu.lang = menu.lang === 'zh' ? 'en' : 'zh'
      sync()
      refresh()
      break
    case 'mute':
      menu.audio.muted = !menu.audio.muted
      sync()
      refresh()
      break
    default: {
      const selected = menu.options.find((k) => 'upgrade-' + k === name)
      if (!selected || menu.scene !== 'upgrade' || !menu.run.advance(selected)) return
      dive(menu.run)
      menu.selected = selected
      audio.play({ type: 'upgrade' })
    }
  }
}

function handleEvent(e: GameEvent) {
  menu.run.count(e)
  eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1
  const x = e.x - world.player.x,
    y = e.y - world.player.y
  audio.play({
    type: e.type,
    pan: clamp(x / (view.w * 0.46), -1, 1),
    distance: clamp(Math.hypot(x, y) / 1090),
    target: e.target,
    amount: e.amount,
    combo: e.combo,
  })
  fx.emit(e)
  if (e.type === 'heartRip') {
    clock.freeze(0.12)
    camera.kick(e.angle, 23)
  } else if (e.type === 'nodeBreak' || e.type === 'interrupt' || e.type === 'overload') {
    camera.kick(e.angle, 12)
  } else if (e.type === 'slam') {
    clock.freeze(0.045)
    camera.kick(e.angle, 17)
  } else if (e.type === 'hit' || e.type === 'explosion') camera.kick(e.angle, 9)
  else if (e.type === 'dash' || e.type === 'over' || e.type === 'whip') camera.kick(e.angle, 3.8)
}

function tick(dt: number) {
  if (menu.scene !== 'playing') return
  motion.capture(world)
  const controls = input.sample(frame)
  world.step(controls, dt)
  training.tick(world, dt)
  camera.tick(
    dt,
    world.player,
    { x: controls.aimX, y: controls.aimY },
    view,
    world.gate.open ? world.gate : world.boss?.heart.active ? world.boss.heart : undefined,
  )
  fx.tick(world, dt)
  for (const e of world.consumeEvents()) handleEvent(e)
  if (world.wave || world.status === 'upgrade' || world.status === 'victory')
    recordRun(menu.profile, menu.run)
  if (world.status === 'upgrade') upgrade()
  if (world.status === 'victory') scene('victory')
  if (world.status === 'gameover') scene('gameover')
}

function render(now: number) {
  const { dt, alpha } = clock.frame(now, tick, world.boss?.state === 'finisher' ? 0.42 : 1)
  const boss = menu.scene === 'title' ? null : world.boss
  const playing = menu.scene === 'playing'
  const p = world.player
  audio.update({
    speed: playing ? clamp(Math.hypot(p.vx, p.vy) / 330) : 0,
    thrust: playing ? p.thrust : 0,
    charge: playing ? p.charge : 0,
    tension: playing ? (world.tether?.tension ?? 0) : 0,
    alert: playing ? world.alert : 0,
    paused: menu.scene === 'paused',
    depthId: menu.scene === 'title' ? 1 : world.depthId,
    bossPhase: boss?.state === 'finisher' || boss?.state === 'dissolving' ? boss.state : (boss?.phase ?? 0),
    scene: menu.scene === 'playing' || menu.scene === 'paused' ? 'dive' : menu.scene,
  })
  if (menu.scene === 'title') {
    posterTime += dt
    renderer.title(view, posterTime)
  } else if (playing || dirty) {
    frame = camera.frame(view, playing ? alpha : 1)
    renderer.dive({
      world,
      view: frame,
      motion,
      fx,
      training,
      lang: menu.lang,
      cursor: playing ? input.cursor : null,
      alpha: playing ? alpha : 1,
    })
  }
  dirty = false
  requestAnimationFrame(render)
}

window.addEventListener('resize', () => {
  const old = view
  view = fitCanvas(canvas)
  input.cursor.x *= view.w / old.w
  input.cursor.y *= view.h / old.h
  camera.reset(world.player, world.width, world.height, view)
  frame = camera.frame(view, 1)
  dirty = true
})
window.addEventListener('pointerdown', () => audio.unlock(), true)
window.addEventListener(
  'keydown',
  (e) => {
    audio.unlock()
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      if (menu.page !== 'main') act('close')
      else if (menu.scene === 'playing') scene('paused')
      else if (menu.scene === 'paused') act('resume')
    } else if (menu.scene === 'upgrade' && /^Digit[123]$/.test(e.code)) {
      act('upgrade-' + menu.options[Number(e.code[5]) - 1])
    } else if (
      e.code === 'Enter' &&
      menu.scene === 'title' &&
      menu.page === 'main' &&
      e.target === document.body
    ) {
      e.preventDefault()
      act('start')
    }
  },
  true,
)

bindMenu(
  panel,
  act,
  (level, value) => {
    menu.audio[level] = value
    sync()
  },
  () => audio.play({ type: 'hover' }),
)
audio.setSettings(menu.audio)
refresh()

const debug: Debug = {
  getState: () =>
    snapshot({ menu, world, frame, fx, cursor: input.cursor, hitstop: clock.hitstop, eventCounts }),
  getAudioStatus: () => audio.getStatus(),
  loadDepth(n) {
    if (!validDepth(n)) return false
    dive(new Run('direct', n))
    return true
  },
  setLanguage(lang) {
    if (lang !== 'zh' && lang !== 'en') return false
    menu.lang = lang
    sync()
    refresh()
    return true
  },
  startEndless() {
    dive(new Run('endless'))
  },
  openUpgradeBay() {
    if (menu.scene === 'title' || menu.scene === 'gameover' || menu.scene === 'victory' || world.boss)
      dive(new Run('direct', world.boss ? 4 : 1))
    menu.run.assisted = true
    upgrade()
  },
  setBossPhase(phase) {
    if (![1, 2, 3, 'finisher'].includes(phase)) return false
    if (menu.scene !== 'playing' || !world.boss) dive(new Run('direct', 5))
    menu.run.assisted = true
    motion = new Motion()
    fx = new Effects()
    eventCounts = {}
    world.cancelInput()
    input.clear()
    clock.reset()
    const changed = world.setBossPhase(phase)
    camera.reset(world.player, world.width, world.height, view)
    frame = camera.frame(view, 1)
    return changed
  },
  triggerVictory() {
    if (!world.boss || menu.scene === 'title' || menu.scene === 'gameover') dive(new Run('direct', 5))
    menu.run.assisted = true
    world.status = 'victory'
    if (world.boss) {
      world.boss.hp = 0
      world.boss.state = 'dissolving'
      world.boss.timer = 0
      world.boss.heart.active = false
      world.boss.heart.glow = 0
      for (const node of world.boss.nodes) node.active = false
    }
    audio.play({ type: 'victory' })
    scene('victory')
  },
  triggerGameOver() {
    if (menu.scene !== 'playing') dive(new Run())
    menu.run.assisted = true
    if (world.boss?.ending) world.setBossPhase(3)
    world.player.invulnerable = world.player.dashTime = 0
    world.damage(world.player.hp, 0)
    for (const event of world.consumeEvents()) handleEvent(event)
    scene('gameover')
  },
}
window.__ABYSSAL_DEBUG__ = Object.freeze(debug)
requestAnimationFrame(render)
