import { clamp, TAU } from '../engine/math'
import type { Motion } from '../engine/interpolation'
import type { Enemy, Medusa, Point } from '../game/types'
import { dimmed, dot, halo, label, line, oval, path, ring, stops, type Ctx } from './draw'
import { dart } from './entities'
import { frames, ribbon } from './spine'
import type { Lamp } from './visibility'

const gold = '#fff4b3',
  ice = '#b7fff9'

/** Translucent bell with four radial canals and a diffracting marginal frill. */
export function jelly(c: Ctx, p: Pick<Medusa, 'x' | 'y' | 'glow'>, t: number) {
  const breathe = 0.5 + Math.cos(2.7 * t + p.x) * 0.5
  c.save()
  c.translate(p.x, p.y + 3.2 * Math.sin(2.3 * t + p.x))
  c.rotate(0.13 * Math.sin(t + p.y))
  halo(c, 0, 0, 82 + 20 * breathe, '#9b62fd', 0.42 + p.glow * 0.37)
  halo(c, 0, 3, 39, '#e59eff', 0.37 + breathe * 0.19)
  for (let i = -5; i <= 5; i++) {
    const spread = i * 4.5
    const h = 28 + Math.sin(i * 3.43) * 15 + 20 * Math.cos(i * 0.29)
    const seed = t * 1.83 + i * 2.3
    c.beginPath()
    for (let j = 0; j <= 20; j++) {
      const u = j / 20
      const bend =
        spread * (1 - u * 0.33) +
        u * (4 + Math.abs(i) * 2) * Math.sin(u * 6 + seed) +
        Math.sin(u * 10 + t * 2) * 4
      c.lineTo(bend, h * u + 3)
    }
    c.strokeStyle = stops(
      c.createLinearGradient(0, 0, 0, h + 4),
      '#fff5ff',
      i % 2 ? '#f88affc0' : '#ce9bfff2',
      '#9750ed15',
    )
    c.lineWidth = i % 3 === 0 ? 2.7 : 1
    c.stroke()
  }
  c.scale(0.98 + 0.06 * breathe, 1.07 - 0.16 * breathe)
  oval(c, 0, 5, 24, 8, '#7940a594', '#bdaaff', 1.55)
  const glass = stops(
    c.createRadialGradient(-6, -20, 0, 0, -1, 32),
    '#fffffbdf',
    '#b39bff8a',
    '#593b9d7d',
    '#cc74ffea',
  )
  path(
    c,
    'M-26 6 C-27 -32 8 -31 21 -12 Q26 -5 26 7 Q19 2 15 6 Q11 2 6 5 Q0 1 -6 5 Q-11 1 -16 6 Q-21 1 -26 6Z',
    glass,
    '#f2c6ff',
    1.43,
  )
  path(c, 'M-21 -7 Q-10 -25 5 -20 M-24 -2L-23 -4', undefined, '#ffe9ff', 2.1)
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    path(c, 'M2 -22 Q13 -15 8 3 M1 -22 Q21 -14 18 5', undefined, '#f5ccffbf', 1.1)
    path(c, 'M2 0Q-3 -9 6 -12 Q18 -6 2 0Z', '#febbe785', '#ffe5fb', 0.9)
    c.restore()
  }
  for (let i = -4; i <= 4; i++) dot(c, 6 * i, 6 + i * i * 0.18, i % 2 ? 1.3 : 1.77, i % 2 ? '#ffc5ff' : ice)
  halo(c, 0, -5, 14, '#fef5ff', 0.94)
  dot(c, 0, -5, 2.6, '#ffffff')
  if (p.glow) {
    for (const sign of [-1, 1]) {
      const a = 2.4 * t + (sign === 1 ? 0 : Math.PI)
      ring(c, 0, 0, 33, '#f2aaff', 1.44, a, a + 1.95)
    }
  }
  c.restore()
}

/** Viewed from above so both claws and the split back armour are readable. */
export function crab(c: Ctx, t: number, armored: boolean, power: number) {
  const amber = armored ? '#ff9c63' : '#ff7abf'
  const metal = stops(c.createLinearGradient(-18, 0, 20, 0), '#54273d', '#f88343', '#b73836', '#6d1d37')
  halo(c, 0, 0, 76, '#ff3939', 0.33 + power * 0.36)
  // Four jointed walking legs per side. A travelling phase moves the feet.
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    for (let k = 0; k < 4; k++) {
      c.save()
      c.translate(-17 + k * 7, 11)
      c.rotate(0.73 - k * 0.3 + Math.sin(t * 5.2 + k * 1.3 + side) * 0.21)
      path(c, 'M-2 -6L-5 9L-1 15L4 9L3 0Z', '#a33435', amber, 1.18)
      path(c, 'M-2 10Q-16 17 -13 27 Q-9 19 2 15L5 11Z', '#6d2337', amber, 1.07)
      dot(c, 0, 12, 2.1, '#ffe3a5')
      c.restore()
    }
    c.save()
    c.translate(7, 15)
    c.rotate(0.11 * Math.sin(t * 3.64 + side) - power * 0.38)
    path(c, 'M-4 -3 Q5 19 16 17 L23 10 Q8 -2 4 -8 Z', metal, amber, 1.5)
    c.translate(17, 11)
    c.rotate(-0.27 + Math.sin(t * 4.4) * 0.08)
    path(c, 'M-7 3 C-2 17 21 14 27 0 Q16 5 8 0 L2 -7 Q-7 -4 -7 3 Z', metal, '#ffc072', 1.6)
    path(c, 'M0 9Q9 11 18 6M-4 4L2 0', undefined, '#ffada1', 1.3)
    c.rotate(0.17 * Math.sin(t * 2.8) - power * 0.45)
    path(c, 'M-1 -1 Q9 -19 25 -8 Q15 -12 10 -2 L6 1Z', '#b83e37', '#ffb977', 1.3)
    dot(c, 1, 1, 1.8, '#ffeeb3')
    c.restore()
    c.restore()
  }
  const skin = stops(c.createRadialGradient(3, -4, 1, 0, 0, 24), '#ffe3c9', '#f593bc', '#c62b68', '#421b46')
  oval(c, -1, 0, 22, 20, skin, '#ff9dab', 1.5)
  if (armored) {
    for (const s of [-1, 1]) {
      c.save()
      c.scale(1, s)
      path(
        c,
        'M-24 0L-28 12L-22 10 L-21 21 L-16 16 Q-9 25 3 24 L1 19 L10 22 L8 18 Q21 19 23 10 L16 6L20 0Z',
        metal,
        '#ffab62',
        1.53,
      )
      path(c, 'M-22 3L-11 11L1 14L17 10L11 7L-6 6Z', '#76263d', '#ffb067', 1.14)
      path(c, 'M-18 14L-11 16L-3 21M-6 1L-12 9M7 5L2 12L-2 17', undefined, '#ffde884e', 1.68)
      c.restore()
    }
    line(c, -23, 0, 16, 0, '#471a29', 3.9)
    line(c, -19, 0, 13, 0, '#ffd080', 1.1)
    path(c, 'M-10 -5L-4 -8L2 -5L1 3L-4 8L-10 3Z', '#4d2c39', '#ffd98c', 1.6)
    line(c, -4, -4, -4, 3, '#ffe1a1', 2.3)
  } else {
    for (let i = -3; i <= 3; i++)
      oval(c, -6 + i * 3, 0, 4, 14 - Math.abs(i) * 1.83, undefined, '#ffb4d589', 1.4)
    halo(c, 0, 0, 24, '#ffe0ae', 0.86)
  }
  for (const side of [-1, 1]) {
    line(c, 13, side * 10, 22, side * 8, '#78293a', 6.2)
    dot(c, 22, side * 8, 5.3, '#451a32')
    dot(c, 22, side * 8, 3.72, gold)
    dot(c, 23, side * 8, 1.8, '#981034')
  }
  path(c, 'M16 -4L23 -2L26 0L23 2L16 4', '#37152c', '#ffa161', 1)
}

function lurePoint(t: number) {
  return { x: 33 + Math.cos(1.87 * t) * 6, y: -36 + Math.sin(2.7 * t) * 5 }
}
function lure(c: Ctx, t: number, strength: number) {
  const p = lurePoint(t)
  c.save()
  c.globalAlpha *= strength
  halo(c, p.x, p.y, 27 + 6 * Math.sin(t * 2), '#ffc64a', 0.93)
  dot(c, p.x, p.y, 4.1, '#fffba3')
  dot(c, p.x - 0.8, p.y - 0.5, 2.4, '#fffffb')
  c.restore()
}

export function angler(c: Ctx, t: number, power: number) {
  const beat = Math.sin(t * 3.5)
  const edge = '#ec5081'
  halo(c, 1, 0, 89, '#db2661', 0.35 + power * 0.34)
  c.save()
  c.translate(-27, 0)
  c.rotate(Math.cos(4.8 * t) * 0.39)
  path(c, 'M-3 0 Q-24 -17 -38 -15 Q-29 0 -40 14 Q-13 12 -3 0', '#5c2244', edge, 1.3)
  path(c, 'M-6 0L-33 -11M-9 0L-27 -3M-6 0L-31 8', undefined, '#ff959980', 1.13)
  c.restore()
  path(c, 'M0 -24 L-24 -40 L-22 -29 L-37 -35 L-32 -23 L-46 -23 L-34 -9Z', '#532044', edge, 1.45)
  path(c, 'M-8 19L-20 30L-19 23L-38 26L-29 17L-42 16L-33 6Z', '#4d234b', edge, 1.2)
  const back = stops(
    c.createLinearGradient(0, -31, 0, 26),
    '#db3260',
    '#682048',
    '#291638',
    '#190f2b',
    '#ce5771',
  )
  path(c, 'M-43 4C-31 -46 25 -35 34 -14L14 5L30 17C8 35 -22 29 -43 4Z', back, edge, 1.57)
  path(c, 'M-37 -5Q-14 -32 7 -24L-4 -21L-12 -15L-21 -11Z', '#ff6e906e')
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate(-6 - 6 * i, i * 1.4)
    path(c, 'M0 -8 Q-8 1 0 9', undefined, '#f85486', 1.5)
    c.restore()
  }
  c.save()
  c.translate(-11, 3)
  c.rotate(-0.16 + 0.17 * beat)
  path(c, 'M2 1 Q-9 -3 -26 15 L-18 15L-23 20 Q-6 22 2 1Z', '#76254f', '#ff739b', 1.3)
  path(c, 'M0 2L-17 13M-2 7L-11 16', undefined, '#ffbfae81', 1.1)
  c.restore()
  for (let i = 0; i < 8; i++) {
    const x = -37 + 4.54 * i,
      y = -2 - 12 * Math.sin(i * 0.29)
    dot(c, x, y, 1.33 + i * 0.053, i % 2 ? gold : '#f38496')
    if (power > 0.07) halo(c, x, y, 14, '#ff483c', power * 0.7)
  }
  const p = lurePoint(t)
  c.beginPath()
  c.moveTo(-4, -25)
  c.bezierCurveTo(6, -61 + beat * 4, p.x + 3, p.y - 15, p.x, p.y)
  c.lineWidth = 2.25
  c.strokeStyle = '#ff95a6'
  c.stroke()
  lure(c, t, 1)
  // The lower jaw hinges progressively wider through the wind-up.
  const gape = 0.13 + 0.06 * beat + power * 0.35
  c.save()
  c.translate(3, 4)
  path(c, 'M0 0Q1 -13 29 -17Q24 -9 19 -1Q28 4 33 14 Q5 24 0 0Z', '#0f0921')
  path(c, 'M3 -2L11 -12L32 -19L27 -13L13 -6L4 1Z', '#9a2751', '#ff8496', 1.26)
  for (let i = 0; i < 5; i++) {
    c.save()
    c.translate(8 + 4.5 * i, -6 - i * 2)
    c.scale(1, i % 2 === 0 ? 1 : 0.57)
    path(c, 'M0 0L3 -1L0 12Z', gold, '#ffd291', 0.6)
    c.restore()
  }
  c.rotate(gape)
  path(c, 'M-5 3L19 0L34 1C29 18 7 25 -5 3', '#56132f')
  path(c, 'M-4 6 Q13 16 35 0 Q34 11 24 14 Q8 20 -4 6Z', '#ce3f65', '#ff9ca0', 1.25)
  for (let i = 0; i < 5; i++) {
    c.save()
    c.translate(10 + 4.6 * i, 9 - i * 1.45)
    c.scale(1, i % 2 ? 0.77 : 1.25)
    path(c, 'M0 0L3 -1L-2 -11Z', gold, '#ffca88', 0.6)
    c.restore()
  }
  c.restore()
  dot(c, 5, -14, 8, '#240c27')
  ring(c, 5, -14, 7, '#ff626b', 1.25)
  dot(c, 5, -14, 4.9, '#ffb448')
  oval(c, 6, -14, 1.72, 4, '#4b102c')
  dot(c, 4, -16, 1.6, '#fffff4')
}

const eelWidths = [12, 12, 11, 10.6, 9.1, 7.1, 6.3, 5.4, 3.8, 1.9]
export function eel(c: Ctx, points: Point[], angle: number, t: number, power: number, current = 0) {
  const vertebrae = frames(points, eelWidths)
  ribbon(c, vertebrae, -1.64, -0.65, '#257eca80', '#6af6ffb3')
  ribbon(c, vertebrae, 1.41, 0.73, '#59309192', '#5dceffbb')
  ribbon(c, vertebrae, -1, 1, '#061c43', '#4ad7ff', 1.64)
  ribbon(c, vertebrae, -0.83, -0.3, '#1c599c')
  ribbon(c, vertebrae, 0.32, 0.64, '#1d5179')
  for (let i = vertebrae.length - 1; i > 0; i--) {
    const { x, y, r, angle } = vertebrae[i]
    const pulse = 0.5 + 0.5 * Math.sin(i * 1.6 + t * 9)
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(1, r / 11)
    path(c, 'M1 -8L-3 -13L-5 -18M1 -8L-3 -5L2 4L-2 7', undefined, '#85ddff', 1.28)
    if (i === vertebrae.length - 1) {
      path(c, 'M6 0Q-2 -16 -25 -27 Q-21 -9 -10 0Q-19 7 -24 22Q-2 21 6 0', '#254793', '#86fdff', 2)
    }
    c.restore()
    halo(c, x, y, 24, '#3c9eff', 0.32 + 0.42 * pulse)
    dot(c, x, y, 2.12 + 0.8 * pulse, ice)
  }
  c.save()
  c.translate(points[0].x, points[0].y)
  c.rotate(angle)
  if (Math.cos(angle) < 0) c.scale(1, -1)
  halo(c, 0, 0, 62, '#237bff', 0.51 + power * 0.23)
  path(c, 'M-12 -9L-3 -17L-6 -25L3 -15Q14 -15 25 -3L14 0L24 6L14 8L3 13L-12 10Z', '#10285e', '#7aeaff', 1.51)
  path(c, 'M-6 -12Q12 -16 22 -4L8 -6L1 -3L-9 -8Z', '#427ac8')
  path(c, 'M4 1L12 -3L24 -3M4 1L13 5L22 6M-9 -6L-3 0L-8 6', undefined, '#93fffe', 1.5)
  path(c, 'M13 -2L16 -2L15 2ZM11 4L15 4L14 0Z', gold)
  dot(c, 8, -7, 4.6, '#0c163c')
  dot(c, 9, -7, 3, '#fff57a')
  dot(c, 10, -7, 1.33, '#2b144a')
  c.save()
  c.rotate(Math.cos(4.8 * t) * 0.23)
  path(c, 'M-1 3L-16 7L-28 18L-6 12Z', '#4a509f', '#7ff8ff', 1.25)
  c.restore()
  if (current) {
    halo(c, -8, 0, 31 * current, '#168dff', current)
    path(c, 'M-10 -11L-4 0L-10 11', undefined, '#78efff', 2.3)
    for (const y of [-11, 11]) {
      halo(c, -10, y, 15, '#52eaff', current)
      dot(c, -10, y, 3.1 * current, '#f5ffff')
    }
  }
  c.restore()
}

function aimLine(c: Ctx, e: Enemy, p: Lamp, power: number) {
  c.save()
  c.translate(p.x, p.y)
  c.rotate(p.angle)
  const crab = e.species === 'crab'
  const reach = crab ? 275 : e.species === 'angler' ? 530 : 300
  const a = crab ? Math.PI * 0.41 : e.radius / reach
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, reach, -a, a)
  c.closePath()
  c.fillStyle = stops(c.createLinearGradient(22, 0, reach, 0), '#ff275848', '#ff396913')
  c.fill()
  c.strokeStyle = '#ff4b64bc'
  c.lineWidth = 1.37 + power
  c.setLineDash([6, 4])
  c.stroke()
  if (!crab) {
    c.setLineDash([9, 4])
    line(c, 31, 0, reach, 0, '#ff677d', 2.36)
  }
  c.restore()
}

function alertIcon(c: Ctx, e: Enemy, p: Lamp, t: number, power: number) {
  const y = p.y - e.radius - 19
  c.save()
  if (e.state === 'stunned') {
    oval(c, p.x, y, 14, 4, undefined, '#79ffffba', 1)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + t * 4.7
      dot(c, p.x + 14 * Math.cos(a), y + 4 * Math.sin(a), 2.3, ice)
    }
  } else if (e.alert && !e.flight && e.state !== 'tethered') {
    const lured = e.targetId && e.targetId !== 'player'
    halo(c, p.x, y, 16, lured ? '#ca72ff' : '#ff2a4e', 0.67)
    label(c, '!', p.x, y, '#fff7d3', 17, 'center', true)
    if (lured) ring(c, p.x, y, 10, '#dda1ff', 1.43)
    if (power) ring(c, p.x, p.y, e.radius + 12, '#ff5974', 2, -Math.PI * 0.5, TAU * power - Math.PI * 0.5)
  }
  c.restore()
}

/** State telegraphs are generated before painting the animal. An unlit
 * angler only advertises its lure until the side line begins to resonate. */
export function predator(
  c: Ctx,
  e: Enemy,
  p: Lamp,
  t: number,
  light: number,
  motion: Motion,
  alpha: number,
  current: number,
) {
  const warn = e.state === 'telegraph'
  const duration = { dart: 0.58, crab: 0.8, eel: 0.62, angler: 0.64 }[e.species]
  const power = warn ? clamp(1 - e.timer / duration) : e.state === 'attack' ? 1 : 0
  const phase = t + e.home.x * 0.19
  if (e.species !== 'dart' && warn) aimLine(c, e, p, power)
  const r = { dart: 84, crab: 86, angler: 107, eel: 135 }[e.species]
  dimmed(c, light, p.x, p.y, r, (g) => {
    if (e.species === 'dart') dart(g, e, p, t)
    else if (e.species === 'eel')
      eel(g, [p, ...e.segments.map((x) => motion.at(x, alpha))], p.angle, phase, power, current)
    else {
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.angle)
      if (Math.cos(p.angle) < 0) g.scale(1, -1)
      if (e.species === 'crab') crab(g, phase, e.armor, power)
      else angler(g, phase, Math.max(power, e.alert ? 0.19 : 0.02))
      g.restore()
    }
    if (e.weak && e.species !== 'dart' && !e.armor) {
      ring(g, p.x, p.y, 8, ice, 1.55)
      dot(g, p.x, p.y, 2.8, ice)
    }
  })
  if (e.species === 'angler' && light < 1) {
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.angle)
    if (Math.cos(p.angle) < 0) c.scale(1, -1)
    lure(c, phase, (1 - light) * 0.63)
    c.restore()
  }
  if (e.species !== 'dart') alertIcon(c, e, p, t, warn ? power : 0)
  if (e.harmonic) {
    for (let i = 0; i < 3; i++) {
      const a = t * 2.7 + (i * TAU) / 3
      const r = e.radius + 7 + Math.cos(t * 5)
      ring(c, p.x, p.y, r, '#e7a9ff', 1.69, a, a + 1.46)
      dot(c, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 2.8, '#fff4ff')
    }
  }
}
