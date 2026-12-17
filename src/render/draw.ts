import { TAU } from '../engine/math'

export type Ctx = CanvasRenderingContext2D
export type Paint = string | CanvasGradient | CanvasPattern
type Stop = [number, string]

export function buffer(w: number, h: number) {
  const surface = document.createElement('canvas')
  surface.width = Math.ceil(w)
  surface.height = Math.ceil(h)
  const ctx = surface.getContext('2d')!
  return { surface, ctx }
}

let stamp: ReturnType<typeof buffer> | undefined
let mural: ReturnType<typeof buffer> | undefined
/** Dim a contact as a whole. Applying alpha per primitive would make dense
 * details (eyes, spikes and layered highlights) shine through the veil. */
export function dimmed(c: Ctx, light: number, x: number, y: number, r: number, paint: (ctx: Ctx) => void) {
  if (light >= 0.997) return paint(c)
  const { ctx, surface } = r > 170 ? (mural ??= buffer(1152, 1152)) : (stamp ??= buffer(384, 384))
  const d = r * 2
  const z = Math.min(1.5, surface.width / d)
  const cleared = Math.ceil(d * z) + 1
  ctx.clearRect(0, 0, cleared, cleared)
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.scale(z, z)
  ctx.translate(r - x, r - y)
  paint(ctx)
  ctx.restore()
  c.save()
  c.globalAlpha *= light
  c.drawImage(surface, 0, 0, d * z, d * z, x - r, y - r, d, d)
  c.restore()
}
export function stops(gradient: CanvasGradient, ...colors: (string | Stop)[]) {
  for (let i = 0; i < colors.length; i++) {
    const s = colors[i]
    if (typeof s === 'string') gradient.addColorStop(i / (colors.length - 1), s)
    else gradient.addColorStop(s[0], s[1])
  }
  return gradient
}
export function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, color: Paint, width = 1) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.stroke()
}

export function oval(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill?: Paint,
  edge?: Paint,
  width = 1,
) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, TAU)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (edge) {
    c.lineWidth = width
    c.strokeStyle = edge
    c.stroke()
  }
}

export function ring(c: Ctx, x: number, y: number, radius: number, color: Paint, width = 1, a = 0, b = TAU) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.arc(x, y, radius, a, b)
  c.stroke()
}

export function dot(c: Ctx, x: number, y: number, r: number, color: Paint) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}

const paths = new Map<string, Path2D>()
/** Only authored, immutable SVG paths belong in the cache. */
export function path(c: Ctx, svg: string, fill?: Paint, stroke?: Paint, width = 1) {
  let shape = paths.get(svg)
  if (!shape) paths.set(svg, (shape = new Path2D(svg)))
  if (fill) {
    c.fillStyle = fill
    c.fill(shape)
  }
  if (stroke) {
    c.lineWidth = width
    c.strokeStyle = stroke
    c.stroke(shape)
  }
}

const glows = new Map<string, HTMLCanvasElement>()
/** A soft bloom with a short bright core and long underwater scatter. */
export function halo(c: Ctx, x: number, y: number, size: number, rgb: string, opacity = 1, height = size) {
  if (opacity <= 0 || size <= 0 || height <= 0) return
  let image = glows.get(rgb)
  if (!image) {
    const { surface, ctx } = buffer(192, 192)
    ctx.fillStyle = stops(
      ctx.createRadialGradient(96, 96, 0, 96, 96, 96),
      rgb + 'ff',
      [0.13, rgb + 'b0'],
      [0.36, rgb + '51'],
      [0.7, rgb + '17'],
      rgb + '00',
    )
    ctx.fillRect(0, 0, 192, 192)
    glows.set(rgb, (image = surface))
  }
  const old = c.globalAlpha
  c.globalAlpha *= Math.min(1, opacity)
  c.drawImage(image, x - size, y - height, size * 2, height * 2)
  c.globalAlpha = old
}

export function label(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  color: Paint,
  size = 12,
  align: CanvasTextAlign = 'center',
  bold = false,
  mono = false,
) {
  c.font =
    (bold ? '700 ' : '500 ') +
    size +
    'px ' +
    (mono ? 'Consolas, monospace' : '"Segoe UI","Microsoft YaHei UI",sans-serif')
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(text, x, y)
}
