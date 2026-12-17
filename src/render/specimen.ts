import type { Ctx } from './draw'
import { dart } from './entities'
import { angler, crab, eel, jelly } from './fauna'
import { crownedHead } from './leviathan'

export function drawSpecimen(c: Ctx, id: 'dart' | 'crab' | 'angler' | 'eel' | 'jelly' | 'boss') {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  if (id === 'boss') {
    c.translate(103, 50)
    c.scale(0.356, 0.356)
    crownedHead(c, 1.73, 1, 0.67, 0.05)
  } else if (id === 'jelly') {
    c.translate(80, 34)
    c.scale(1.08, 1.08)
    jelly(c, { x: 0, y: 0, glow: 0 }, 0.2)
  } else if (id === 'eel') {
    const points = Array.from({ length: 10 }, (_, i) => ({
      x: 126 - 10.85 * i,
      y: 50 + Math.sin(i * 0.75) * 14,
    }))
    eel(c, points, -0.17, 0.35, 0.3)
  } else if (id === 'angler') {
    c.translate(90, 58)
    c.scale(1.17, 1.17)
    angler(c, 0.42, 0.65)
  } else if (id === 'crab') {
    c.translate(70, 50)
    c.scale(1.17, 1.17)
    crab(c, 1.51, true, 0.24)
  } else {
    c.translate(92, 54)
    c.scale(1.89, 1.89)
    dart(
      c,
      {
        alert: 0,
        state: 'patrol',
        timer: 0,
        home: { x: 0, y: 0 },
        glow: 1,
        flight: 0,
        weak: 0,
        targetId: null,
      },
      { x: 0, y: 0, angle: -0.17 },
      0.12,
    )
  }
  c.restore()
}
