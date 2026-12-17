import type { GameInput, Point } from '../game/types'
import type { Frame, View } from './camera'

const keys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'KeyQ',
  'KeyE',
  'Space',
  'ShiftLeft',
  'ShiftRight',
])

/** Preserve down/up edges even if a quick click falls entirely between two ticks. */
export class Controls {
  readonly cursor: Point = { x: 0, y: 0 }
  private down = new Set<string>()
  private edge: Partial<GameInput> = {}
  private pressedAt = 0

  constructor(canvas: HTMLCanvasElement, getView: () => View, playing: () => boolean, pause: () => void) {
    const position = (e: PointerEvent) => {
      const { scale } = getView()
      this.cursor.x = e.clientX / scale
      this.cursor.y = e.clientY / scale
    }
    window.addEventListener('pointermove', (e) => {
      if (playing()) position(e)
    })
    // Mouse events keep the individual left/right edges even when chording buttons.
    canvas.addEventListener('mousedown', (e) => {
      if (!playing()) return
      e.preventDefault()
      this.cursor.x = e.clientX / getView().scale
      this.cursor.y = e.clientY / getView().scale
      if (e.button === 0) {
        this.down.add('ping')
        this.pressedAt = e.timeStamp
        this.edge.pingPressed = true
      } else if (e.button === 2) {
        this.hook('right', true)
      }
    })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    window.addEventListener('mouseup', (e) => {
      if (!playing()) return
      if (e.button === 0 && this.down.delete('ping')) {
        this.edge.pingReleased = true
        this.edge.pingDuration = Math.max(0, (e.timeStamp - this.pressedAt) / 1000)
      } else if (e.button === 2) {
        this.hook('right', false)
      }
    })
    window.addEventListener('keydown', (e) => {
      if (!playing() || !keys.has(e.code) || e.ctrlKey || e.altKey || e.metaKey) return
      e.preventDefault()
      if (e.repeat) return
      if (e.code === 'KeyE') this.hook('KeyE', true)
      else this.down.add(e.code)
      if (e.code === 'KeyQ') this.edge.decoy = true
      if (e.code === 'Space' || e.code.startsWith('Shift')) this.edge.dash = true
    })
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyE') this.hook('KeyE', false)
      else this.down.delete(e.code)
    })
    const loseFocus = () => {
      if (playing()) pause()
      this.clear()
    }
    window.addEventListener('blur', loseFocus)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) loseFocus()
    })
  }
  clear() {
    this.edge = {}
    this.down.clear()
  }
  private get hooked() {
    return this.down.has('KeyE') || this.down.has('right')
  }
  private hook(key: string, held: boolean) {
    const before = this.hooked
    if (held) this.down.add(key)
    else this.down.delete(key)
    if (before !== this.hooked) {
      if (held) this.edge.hookPressed = true
      else this.edge.hookReleased = true
    }
  }
  aim(camera: Point) {
    return { x: this.cursor.x + camera.x, y: this.cursor.y + camera.y }
  }
  sample(camera: Frame): GameInput {
    const { x, y } = this.aim(camera)
    const has = (a: string, b: string) => Number(this.down.has(a) || this.down.has(b))
    const input: GameInput = {
      moveX: has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'),
      moveY: has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp'),
      aimX: x,
      aimY: y,
      pingHeld: this.down.has('ping'),
      // The cursor gauge and release use the same uninterrupted press, even
      // when one animation frame consumes several fixed simulation steps.
      pingDuration: this.down.has('ping')
        ? Math.max(0, (performance.now() - this.pressedAt) / 1000)
        : undefined,
      hookHeld: this.hooked,
      dash: false,
      decoy: false,
      ...this.edge,
    }
    this.edge = {}
    return input
  }
}
