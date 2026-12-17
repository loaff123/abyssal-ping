import type { Lesson, WorldState } from '../game/types'

export const lessons: Lesson[] = ['move', 'ping', 'hook', 'dash', 'decoy']
export const tips: Record<Lesson, [string, string, string]> = {
  move: ['W A S D', '推进，松键静默滑行', 'Thrust, release to drift'],
  ping: ['LMB', '点按声呐，长按后松开强扫', 'Tap to ping, hold for a sweep'],
  hook: ['RMB / E', '钩取金色遗物，甩击镖鱼', 'Reel in cores or fling darts'],
  dash: ['SPACE', '冲刺躲避攻击', 'Dash to dodge attacks'],
  decoy: ['Q', '投放诱饵引开猎手', 'Lure hunters away'],
}

/** Lessons advance on action or on a timer. No tutorial locks or stolen input. */
export class Training {
  active: Lesson | null = 'move'
  age = 0
  doneAt = -1
  private index = 0
  tick({ tutorial }: Pick<WorldState, 'tutorial'>, dt: number) {
    this.age += dt
    if (!this.active) return
    if (tutorial[this.active] && this.doneAt < 0) this.doneAt = this.age
    if (this.doneAt >= 0 ? this.age - this.doneAt > 0.83 : this.age > 3.3) {
      do {
        this.index++
      } while (this.index < lessons.length && tutorial[lessons[this.index]])
      this.active = lessons[this.index] ?? null
      this.age = 0
      this.doneAt = -1
    }
  }
}
