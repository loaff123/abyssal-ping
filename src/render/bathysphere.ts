import { clamp, rng, TAU } from '../engine/math'
import { buffer, dot, halo, label, line, oval, path, stops } from './draw'
import type { Ctx, Paint } from './draw'
import type { Point } from '../game/types'
import { raycast } from '../game/geometry'
import { LAMP, type Lamp } from './visibility'

const ink = '#041928'
const pearl = '#d7fcff'

/** The bathysphere is painted once at poster resolution and mipmapped for the playable scale. */
function paintHull(c: Ctx, armored: boolean, twin: boolean) {
  c.lineJoin = c.lineCap = 'round'
  const rand = rng(12041)
  const brass = (y: number, h: number) =>
    stops(
      c.createLinearGradient(0, y, 0, y + h),
      '#fff7c5',
      [0.08, '#f2cb73'],
      [0.25, '#aa6734'],
      [0.45, '#ffd772'],
      [0.68, '#92522d'],
      [0.88, '#402c2b'],
      '#947040',
    )
  const steel = (y: number, h: number) =>
    stops(
      c.createLinearGradient(0, y, 0, y + h),
      '#9ce6eb',
      [0.09, '#426f83'],
      [0.23, '#1d3a50'],
      [0.59, '#0b1929'],
      [0.89, '#07111c'],
      '#38728b',
    )
  const pipe = (svg: string, width: number, fill: Paint) => {
    path(c, svg, undefined, ink, width + 3)
    path(c, svg, undefined, fill, width)
    c.save()
    c.translate(0, -width * 0.28)
    path(c, svg, undefined, '#b1dcd67d', Math.max(width * 0.16, 0.7))
    c.restore()
  }
  const bolt = (x: number, y: number, size: number) => {
    dot(c, x, y + 0.5, size + 1, ink)
    dot(c, x, y, size, '#ac8e63')
    dot(c, x - 0.25 * size, y - 0.38 * size, size * 0.63, '#ffefb1')
    line(c, x - size * 0.52, y + size * 0.18, x + size * 0.52, y - size * 0.18, '#604530', 0.66)
  }
  // External ballast cages and folded landing runners, behind the pressure hull.
  pipe('M-92 77H-56L-32 56M-63 64L-56 76M-38 80H83Q95 80 100 67', 6, steel(71, 13))
  pipe('M-93 50L-80 90Q-78 96 -70 96H62Q78 96 82 83M-44 62L-35 96M47 66L43 96', 6, brass(64, 36))
  path(c, 'M-83 98Q-77 102 -58 102H48Q67 102 77 92H-80Z', steel(90, 14), ink, 2)
  line(c, -66, 95, 56, 95, '#83ced9', 1.6)
  pipe('M-92 46C-124 40 -119 -22 -119 -43Q-120 -65 -95 -66H-46Q-33 -66 -23 -83', 5, brass(-66, 120))
  pipe('M-95 36L-109 60L-95 53M-98 -67L-88 -85L-72 -81', 4, brass(-90, 160))
  for (const y of [-49, 26]) {
    c.save()
    c.translate(-74, y)
    c.rotate(y < 0 ? 0.12 : -0.12)
    path(c, 'M-23 -17H25Q40 -15 40 0T25 17H-23Q-40 14 -40 0T-23 -17', brass(-17, 34), ink, 3)
    for (const x of [-20, -11, 17]) {
      c.fillStyle = steel(-17, 34)
      c.fillRect(x, -18, 6, 36)
      line(c, x, -12, x + 1, 9, '#b8d7cf79')
    }
    c.restore()
  }
  // Dorsal transmitter, lifting eyes, aerial, suspension cables.
  pipe(
    'M-56 -55V-72Q-56 -81 -46 -81H-34Q-21 -81 -20 -68M23 -62V-83Q22 -89 32 -89H39Q47 -89 47 -82V-58',
    4,
    brass(-90, 30),
  )
  pipe('M-59 -76L-67 -111M-66 -93L-81 -99', 2, '#e4be71')
  dot(c, -67, -111, 3.1, ink)
  dot(c, -67, -111, 2, '#ff9b57')
  path(c, 'M-24 -69L-18 -91H7L16 -70Z', steel(-91, 24), ink, 2.4)
  oval(c, -6, -90, 17, 5.5, brass(-97, 14), ink, 2.3)
  oval(c, -6, -95, 14, 5, '#22404e', '#88fcea', 1.3)
  oval(c, -6, -96, 7, 2.2, '#c1ffff')
  line(c, -19, -84, 10, -84, '#56e4e4', 1.7)
  // Watertight double shell with a blue rim and burnished gold enamel plates.
  oval(c, -4, 0, 88, 80, steel(-80, 164), ink, 3)
  oval(
    c,
    -2,
    -3,
    85,
    77,
    stops(
      c.createRadialGradient(20, -54, 4, -3, 0, 85),
      '#d0fbfe',
      '#477589',
      '#193c55',
      '#071728',
      '#010f20',
    ),
    '#8cc4cb',
    1.4,
  )
  const enamel = stops(
    c.createRadialGradient(28, -57, 4, 1, 0, 84),
    '#fff5b3',
    [0.21, '#fcd270'],
    [0.48, '#c88639'],
    [0.67, '#87613d'],
    [0.85, '#42362f'],
    '#0c1a26',
  )
  path(c, 'M-66 -16C-59 -66 0 -103 58 -53Q87 -31 82 -12L48 -8Q27 -24 7 -17L-17 -10Z', enamel, ink, 2)
  path(c, 'M-65 23C-48 73 -9 89 37 71Q69 55 78 22L39 10L-2 23Z', enamel, ink, 2)
  path(c, 'M-44 -55C-18 -85 37 -85 65 -44M-41 -51C-16 -77 19 -78 45 -62', undefined, '#fff0a6ad', 1.8)
  path(
    c,
    'M-70 -17Q-28 -9 -3 -17M-69 20Q-29 29 -5 21M-35 -64L-30 -32L-34 -15M-33 25L-37 42L-31 58M-14 -73L-12 -58',
    undefined,
    '#102333',
    1.9,
  )
  path(c, 'M-75 -40Q-95 -6 -73 39L-54 45Q-70 -2 -53 -45Z', steel(-48, 94), ink, 2)
  pipe('M-59 -50Q-85 1 -51 55', 5, brass(-50, 105))
  path(c, 'M-35 -13H12V21H-30L-38 14V-6Z', steel(-20, 42), ink, 2)
  label(c, '01', -26, 4, '#f2d38c', 13, 'center', true, true)
  for (let i = 0; i < 4; i++) {
    const x = -50 + i * 5
    line(c, x, -37, x + 1, -25, ink, 2.5)
    line(c, x + 1, -37, x + 2, -25, '#fce5a388', 0.9)
  }
  for (let i = 0; i < 440; i++) {
    const a = TAU * rand(),
      r = Math.sqrt(rand())
    const x = -4 + 80 * r * Math.cos(a),
      y = 73 * r * Math.sin(a)
    line(c, x, y, x + rand() * 2.8, y - 0.5, rand() > 0.45 ? '#fffae134' : '#03172344', 0.2 + rand() * 0.7)
  }
  for (const [x, y] of [
    [-32, -18],
    [-48, -17],
    [-32, 28],
    [-45, 26],
    [-13, -67],
    [-65, -26],
    [-63, 25],
    [-31, 45],
  ])
    bolt(x, y, 1.65)
  // Glass dome in a deep stepped bezel. Offset ovals give the housing a 3/4 view.
  const metal = stops(
    c.createLinearGradient(17, -61, 41, 62),
    '#cae8e7',
    '#5e8893',
    '#132638',
    '#020e1b',
    '#223645',
  )
  const trim = stops(
    c.createLinearGradient(30, -55, 54, 47),
    '#fff1ac',
    '#a46538',
    '#592f20',
    '#e4983b',
    '#673517',
  )
  oval(c, 34, -2, 55, 60, metal, ink, 2.5)
  oval(c, 38, -2, 52, 58, trim, '#161f2a', 2)
  oval(c, 40, -2, 47, 53, metal, ink, 1.7)
  oval(c, 42, -2, 40, 46, '#241c17', '#e8ad56', 2.6)
  for (let i = 0; i < 18; i++) {
    const a = (i * TAU) / 18
    bolt(40 + 43.7 * Math.cos(a), -2 + 49.6 * Math.sin(a), 1.54)
  }
  c.save()
  oval(c, 44, -2, 36.8, 42)
  c.clip()
  c.fillStyle = stops(
    c.createRadialGradient(53, 9, 0, 43, -3, 44),
    '#ffffdc',
    [0.31, '#fff4a6'],
    [0.67, '#ffae37'],
    [0.87, '#bd511a'],
    '#492916',
  )
  c.fillRect(3, -48, 80, 92)
  // Glimpses of cabin rails, louvers and light refracted by thick glass.
  path(c, 'M5 24Q17 14 24 23L34 25L37 36L50 33L73 15L83 28V47H11Z', '#6737158a')
  path(c, 'M23 28Q17 -11 24 -34M57 35Q79 -11 61 -36M9 -15Q51 -9 81 -24', undefined, '#a9551985', 2)
  path(c, 'M7 -16C19 -54 76 -59 77 -18C60 -35 34 -38 7 -3Z', '#fff7c2ab')
  path(c, 'M9 -17Q20 -43 43 -40Q20 -33 19 -13L18 10Q9 8 9 -17', '#ffffee72')
  path(c, 'M26 -28Q40 -38 50 -33M18 -18L21 -22', undefined, '#fffee9', 3)
  path(c, 'M27 29Q53 42 70 11', undefined, '#fff19c', 1.7)
  c.restore()
  oval(c, 44, -2, 36.8, 42, undefined, '#ffcb5e', 1.3)
  halo(c, 46, -5, 61, '#ffd277', 0.2)
  // Independent canted water jets, heat shrouds and curled service leads.
  for (const side of [-1, 1]) {
    c.save()
    c.translate(-85, side * 20)
    c.rotate(-side * 0.106)
    path(c, 'M-33 -13L4 -15L24 -8L28 6L6 14H-33Z', steel(-15, 30), ink, 2.2)
    for (const x of [-31, -25, -17, 2]) {
      c.fillStyle = brass(-14, 28)
      c.fillRect(x, -14, 4, 28)
    }
    oval(c, -33, 0, 6.5, 15, steel(-16, 32), ink, 1.6)
    oval(c, -35, 0, 4, 11, '#35bbc1', '#82fff4', 1.5)
    oval(c, -35, 0, 2.2, 7.6, pearl)
    line(c, -9, -8, -1, -8, '#f9df93', 1.4)
    c.restore()
  }
  pipe('M-97 36Q-92 64 -59 58T-27 45M-103 -35Q-103 -55 -81 -55H-59', 3, brass(-60, 116))
  // Forward harpoon housings, pressure light and protective bumpers.
  pipe('M50 54Q82 87 99 40L102 14M70 -46Q96 -50 99 -17', 3, brass(-50, 115))
  for (const side of twin ? [-1, 1] : [1]) {
    c.save()
    c.scale(1, side)
    c.translate(63, 48)
    path(c, 'M-21 -10H19L28 -6V6L15 10H-19Z', steel(-10, 20), ink, 1.6)
    line(c, 16, 0, 35, 0, '#a4d8dd', 3)
    path(c, 'M32 -4L43 0L32 4L34 0Z', twin ? '#72fff3' : '#dda765', ink, 1)
    for (const x of [-13, 8, 13]) {
      c.fillStyle = brass(-10, 20)
      c.fillRect(x, -10, 3, 20)
    }
    c.restore()
  }
  path(c, 'M80 -10L95 -14H106V14H95L80 10Z', brass(-14, 28), ink, 2)
  oval(c, 106, 0, 6, 15, steel(-15, 30), ink, 1.5)
  oval(c, 108, 0, 5, 12, '#fff7bf', '#ffca62', 2)
  if (armored) {
    path(
      c,
      'M-57 -66Q-7 -97 56 -69L68 -50L23 -63L-11 -65L-58 -51ZM-59 63L-10 60L28 63L55 54L43 73L-10 83L-51 74Z',
      '#9ccadc',
      '#cfedff',
      2,
    )
    path(c, 'M-36 -66Q5 -75 39 -66M-29 71L8 72', undefined, '#314b66', 4)
  }
}

const hulls = new Map<string, HTMLCanvasElement>()
function hull(large: boolean, armor: boolean, twin: boolean) {
  const id = [large, armor, twin].join('')
  let image = hulls.get(id)
  if (!image) {
    const scale = large ? 3 : 0.65
    const { surface, ctx } = buffer(280 * scale, 240 * scale)
    ctx.scale(scale, scale)
    ctx.translate(140, 120)
    paintHull(ctx, armor, twin)
    hulls.set(id, (image = surface))
  }
  return image
}

let projection: HTMLCanvasElement
function lamp() {
  if (!projection) {
    const { surface, ctx: c } = buffer(800, 640)
    // Integrate the diffusion profile just once. Stacking hundreds of faint
    // transparent triangles produces visible quantisation on 8-bit surfaces.
    const pixels = c.createImageData(800, 640)
    const p = pixels.data
    for (let x = 0; x < 800; x++) {
      const range = 1 - x / 800,
        radius = 12 + x * LAMP.slope
      for (let y = Math.floor(320 - radius); y < 320 + radius; y++) {
        const i = (800 * y + x) * 4,
          u = (y - 320) / radius
        const rays = 0.94 + 0.033 * Math.sin(32 * u) + 0.025 * Math.sin(51 * u)
        const fade = clamp(1 - u * u)
        p[i] = 255
        p[i + 1] = 211 + range * 30
        p[i + 2] = 100 + range * 67
        p[i + 3] = 255 * range ** 1.7 * fade ** 1.28 * rays
      }
    }
    c.putImageData(pixels, 0, 0)
    projection = surface
  }
  return projection
}

export function beam(c: Ctx, x: number, y: number, a: number, reach: number, t: number, title = false) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= title ? 0.73 : 0.56
  c.drawImage(lamp(), 0, -reach * 0.4, reach, reach * 0.8)
  const r = rng(158)
  for (let i = 0; i < (title ? 128 : 47); i++) {
    const d = (r() + t * (0.009 + r() * 0.016)) % 1
    const py = ((r() - 0.5) * 0.5 + Math.cos(i + t * 0.62) * 0.026) * d * reach
    c.globalAlpha = 0.85 * (1 - d) * (0.65 + 0.35 * Math.sin(i + t * 1.6))
    dot(c, d * reach, py, (title ? 1.6 : 1) * (0.35 + r() * 0.6), '#fff4ba')
  }
  c.restore()
}

/** Cut the lamp projection off at the first reef face, in world coordinates.
 * Cast from the pilot's centre in case the lamp itself overhangs an edge. */
export function searchBeam(c: Ctx, ship: Lamp, t: number, rocks: Point[][]) {
  const dx = Math.cos(ship.angle),
    dy = Math.sin(ship.angle)
  const end = LAMP.tip + LAMP.reach
  c.save()
  c.beginPath()
  c.moveTo(ship.x, ship.y)
  for (let i = -22; i <= 22; i++) {
    const y = (i / 22) * LAMP.reach * 0.4
    const far = { x: ship.x + dx * end - dy * y, y: ship.y + dy * end + dx * y }
    const edge = raycast(rocks, ship, far) ?? far
    c.lineTo(edge.x, edge.y)
  }
  c.clip()
  beam(c, ship.x + dx * LAMP.tip, ship.y + dy * LAMP.tip, ship.angle, LAMP.reach, t)
  c.restore()
}

export type SubOptions = {
  title?: boolean
  thrust?: number
  armor?: boolean
  twin?: boolean
  charge?: number
  ghost?: boolean
}
export function sub(
  c: Ctx,
  x: number,
  y: number,
  a: number,
  scale: number,
  t: number,
  options: SubOptions = {},
) {
  const { title = false, thrust = 0, armor = false, twin = false, charge = 0, ghost = false } = options
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.scale(scale, Math.cos(a) < 0 ? -scale : scale)
  if (ghost) c.globalAlpha *= 0.74
  c.drawImage(hull(title, armor, twin), -140, -120, 280, 240)
  c.globalCompositeOperation = 'lighter'
  for (const sign of [-1, 1]) {
    const y0 = sign * 24
    const power = thrust + 0.15 * Math.sin(t * 22 + sign)
    halo(c, -124, y0, 48 + power * 25, '#20e5ff', 0.66, 23)
    halo(c, -129 - power * 23, y0, 26 + power * 80, '#a6ffff', 0.78, 6 + power * 4)
    if (title) {
      for (let i = 0; i < 39; i++) {
        const u = (i * 0.631 + t * (0.25 + (i % 5) * 0.023)) % 1
        const xx = -126 - u * 225,
          yy = y0 + Math.sin(7 * u + i * 42) * (8 + 22 * u) - u * u * 23
        c.globalAlpha = (1 - u) * 0.78
        oval(c, xx, yy, 1.1 + (i % 4) * 0.45, 1 + (i % 5) * 0.51, undefined, '#7febe7', 0.6)
        dot(c, xx - 0.8, yy - 0.6, 0.65, pearl)
      }
      c.globalAlpha = 1
    }
  }
  const f = 0.5 + 0.5 * Math.cos(t * 3)
  halo(c, -67, -111, 16, '#ff6428', f)
  halo(c, -6, -94, 30 + 16 * charge, '#16f4ed', 0.75)
  oval(c, -6, -96, 17 + 6 * f + charge * 11, 5 + f * 2 + charge * 5, undefined, '#acfdf6', 1.3)
  if (title || charge > 0) {
    const v = title ? (t * 0.63) % 1 : charge
    c.globalAlpha *= title ? 1 - v : 0.45 + 0.55 * v
    oval(c, -6, -96 - 24 * v, 20 + 29 * v, 7 + 10 * v, undefined, '#73effb', 1.25)
  }
  c.restore()
  c.save()
  c.globalCompositeOperation = 'lighter'
  const lx = x + 108 * scale * Math.cos(a),
    ly = y + 108 * scale * Math.sin(a)
  halo(c, lx, ly, scale * 73, '#ffb936', 0.81)
  halo(c, lx, ly, scale * 33, '#fff6b0', 1)
  halo(c, lx, ly, scale * 102, '#fff8c8', clamp(0.5 + 0.1 * f), scale * 2)
  c.restore()
}
