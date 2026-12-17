import { clamp, TAU } from '../engine/math'
import type { Frame } from '../engine/camera'
import type { BossNode, Player, Point, Target, WorldState } from '../game/types'
import type { World } from '../game/world'
import type { Copy, Language } from './locale'
import { arcLight, visibility } from '../render/visibility'
import { cards, copy, sites, stages } from './locale'
import type { Training } from './tutorial'
import { upgradePath, upgradeTint } from './icons'
import { lessons, tips } from './tutorial'
import { dot, halo, label, line, path, ring, stops } from '../render/draw'
import type { Ctx } from '../render/draw'
import { brackets } from '../render/entities'

const gold = '#ffdc88',
  cyan = '#83fff1',
  white = '#e7fcff',
  faint = '#a2c8d7',
  red = '#ff7189'
const rule = '#68c7d957'
const icons = {
  ping: 'M-8 5Q0 -2 8 5M-12 1Q0 -10 12 1M-15 -3Q0 -18 15 -3M-1 9H1',
  hook: 'M-10 10L10 -10M1 -8L11 -11L8 -1M-8 4L-4 8M-12 7L-7 12',
  dash: 'M-9 -9L0 0L-9 9M0 -9L9 0L0 9M-12 -4L-8 0L-12 4',
  decoy:
    'M0 -8V-12M-4 3L0 -4L4 3L0 10ZM6 -6Q11 -2 6 2M10 -10Q18 -2 10 5M-6 -6Q-11 -2 -6 2M-10 -10Q-18 -2 -10 5',
}
function plate(c: Ctx, x: number, y: number, w: number, h: number, slice = 10) {
  c.beginPath()
  c.moveTo(x, y + slice)
  c.lineTo(x + slice, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w, y + h - slice)
  c.lineTo(x + w - slice, y + h)
  c.lineTo(x, y + h)
  c.closePath()
  c.fillStyle = stops(c.createLinearGradient(x, y, x + w, y + h), '#052037eb', '#041629d9')
  c.fill()
  c.strokeStyle = rule
  c.lineWidth = 1
  c.stroke()
  line(c, x + slice + 3, y, x + slice + 30, y, '#92edeacd', 1.5)
  line(c, x + w - slice - 23, y + h, x + w - slice - 3, y + h, '#b6dfdf99', 1)
}
function gem(c: Ctx, x: number, y: number, on: boolean) {
  c.save()
  c.translate(x, y)
  if (on) halo(c, 0, 0, 19, '#ffbe3c', 0.85)
  path(c, 'M0 -11L7 -1L0 11L-7 -1Z', on ? gold : '#082837', on ? '#fffad1' : '#a1bdc5', 1.35)
  path(c, 'M0 -11L2 -1L0 11M-6 -1H7', undefined, on ? '#bf822b' : '#628595', 1)
  c.restore()
}

function integrity(c: Ctx, p: Player, s: Copy) {
  c.save()
  c.translate(25, 23)
  plate(c, 0, 0, 251, 85)
  const color = p.hp > p.maxHp * 0.32 ? cyan : red
  ring(c, 44, 43, 32, '#346073', 4, Math.PI * 0.75, Math.PI * 2.25)
  ring(c, 44, 43, 32, color, 4, Math.PI * 0.75, Math.PI * (0.75 + (1.5 * p.hp) / p.maxHp))
  for (let i = 0; i < 21; i++) {
    const a = Math.PI * (0.75 + 0.075 * i)
    const x = Math.cos(a),
      y = Math.sin(a)
    line(c, 44 + x * 26, 43 + y * 26, 44 + x * 29, 43 + y * 29, '#77d3dbb0')
  }
  label(c, String(p.hp), 44, 43, white, 23, 'center', true, true)
  label(c, s.hull, 44, 65, color, 11, 'center', true)
  label(c, s.reserve, 91, 21, p.pressure > 20 ? white : red, 13, 'left', true)
  label(c, Math.ceil(p.pressure) + '%', 234, 21, p.pressure > 20 ? gold : red, 14, 'right', true, true)
  for (let i = 0; i < 24; i++) {
    c.fillStyle = i < p.pressure * 0.24 ? (p.pressure > 20 ? gold : red) : '#3f5360'
    c.fillRect(91 + i * 6, 35, 4.5, 5)
  }
  for (let i = 0; i < 10; i++) {
    const span = ((i % 5) + 1) * 1.44
    line(
      c,
      91 + i * 4.2,
      61 - span,
      91 + i * 4.2,
      61 + span,
      i < Math.max(0.2, p.noise * 10) ? cyan : '#3e6576',
      2.25,
    )
  }
  label(c, p.noise < 0.15 ? s.drift : s.thrust, 234, 61, p.noise < 0.15 ? cyan : faint, 13, 'right')
  c.restore()
}
function spineMarker(c: Ctx, x: number, y: number, node: BossNode) {
  if (node.active && !node.broken) return gem(c, x, y, true)
  c.save()
  c.translate(x, y)
  if (node.broken) {
    path(c, 'M0 -11L7 -1L0 11L-7 -1Z', '#0b1522', '#536171', 1.45)
    path(c, 'M3 -8L-2 0L2 -1L-3 8', undefined, '#91a1b0', 1.55)
  } else {
    path(c, 'M0 -11L7 -1L0 11L-7 -1Z', '#47326966', '#ba8ff5', 1.65)
    path(c, 'M-7 -1L0 11L7 -1', undefined, '#57c6de', 1.65)
  }
  c.restore()
}
function objectives(c: Ctx, w: WorldState, v: Frame, s: Copy) {
  c.save()
  c.translate(v.w - 252, 23)
  plate(c, 0, 0, 227, 124)
  if (w.boss) {
    const boss = w.boss
    label(c, 'DEPTH 05', 17, 24, cyan, 14, 'left', true, true)
    label(c, '5,200 M', 210, 24, white, 15, 'right', true, true)
    label(c, s.part, 17, 63, faint, 13, 'left')
    boss.nodes.forEach((n, i) => spineMarker(c, 149 + 25 * i, 63, n))
  } else if (w.wave) {
    label(c, s.wave, 17, 24, faint, 14, 'left')
    label(c, String(w.wave).padStart(2, '0'), 210, 24, gold, 21, 'right', true, true)
    label(c, s.left, 17, 63, faint, 13, 'left')
    label(c, String(w.enemies.filter((e) => e.alive).length), 210, 63, white, 16, 'right', true, true)
  } else {
    for (let i = 0; i < w.cores.length; i++) gem(c, 22 + i * 21, 24, w.collected > i)
    label(c, s.cores, 107, 24, faint, 13, 'left')
    label(c, w.collected + ' / ' + w.cores.length, 209, 24, gold, 18, 'right', true, true)
    label(c, s.gate, 17, 63, faint, 13, 'left')
    label(c, w.gate.open ? s.open : s.shut, 210, 63, w.gate.open ? cyan : white, 13, 'right', true)
  }
  line(c, 17, 44, 211, 44, rule)
  line(c, 17, 82, 211, 82, rule)
  label(c, s.score, 210, 102, faint, 12, 'right')
  label(c, String(w.score).padStart(6, '0'), 161, 102, white, 18, 'right', true, true)
  if (w.combo > 0) {
    label(c, '×' + w.combo, 17, 101, gold, 19, 'left', true, true)
    line(c, 17, 114, 69, 114, '#506171', 2)
    line(c, 17, 114, 17 + 52 * clamp(w.comboTime / 4.5), 114, gold, 2)
  } else {
    label(c, s.combo + '  –', 17, 102, faint, 12, 'left')
  }
  c.restore()
}
function leviathan(c: Ctx, w: World, v: Frame, lang: Language) {
  const b = w.boss
  if (!b || b.state === 'dissolving') return
  const s = copy[lang],
    i = lang === 'zh' ? 0 : 1
  const fin = b.state === 'finisher',
    stun = b.state === 'stunned',
    chant = b.state === 'chant'
  const incoming = b.state === 'telegraph' || b.state === 'charge'
  const border = b.phase === 3 ? '#ff7599' : '#f79cda'
  const f = clamp(b.hp / b.maxHp)
  const tint = stun ? cyan : fin ? gold : border
  c.save()
  c.translate(v.w * 0.5, 23)
  plate(c, -246, 0, 492, 65, 8)
  // Crown and three notches track the broken resonance plates.
  path(c, 'M-230 14L-223 21L-219 11L-215 21L-208 14L-211 27H-227Z', undefined, tint, 1.6)
  label(c, s.boss, -198, 20, white, 16, 'left', true)
  label(
    c,
    ['I', 'II', 'III'][b.phase - 1] + '   /   ' + stages[b.phase - 1][i],
    228,
    21,
    tint,
    14,
    'right',
    true,
  )
  const x = -227,
    y = 40,
    length = 401
  c.fillStyle = '#253550'
  c.fillRect(x, y, length, 9)
  c.fillStyle = stops(c.createLinearGradient(x, y, x + length, y), '#d454a6', tint)
  c.fillRect(x, y, length * f, 9)
  for (const t of [0.3, 0.65]) {
    const pos = x + length * t
    line(c, pos, y - 2, pos, y + 11, '#06182b', 4)
    line(c, pos, y - 2, pos, y + 11, '#ffde9f', 1.45)
  }
  label(c, fin ? '1 HP' : Math.ceil(f * 100) + '%', 228, 45, white, 14, 'right', true, true)
  const tooFar = Math.hypot(w.player.x - b.heart.x, w.player.y - b.heart.y) > w.hookRange
  const surge =
    b.phase === 3 && Math.hypot(w.player.x - w.width / 2, w.player.y - w.height / 2) > b.stormRadius - 22
  const hasSpines = b.nodes.some((n) => !n.broken)
  let hint: string
  if (fin) hint = (tooFar ? s.near + ' · ' : '') + s.tear
  else if (chant) hint = s.counter
  else if (stun) hint = s.exposed
  else if (incoming) hint = s.torpedo
  else if (surge) hint = s.edge
  else if (b.phase === 3) hint = hasSpines ? s.stormNodes : s.stormArmor
  else hint = hasSpines ? s.nodes : s.bomb
  const messageColor = fin ? gold : chant || stun ? cyan : incoming || surge ? red : white
  const width = fin ? 437 : b.phase === 3 && !stun && !incoming && !surge ? 457 : 387
  const center = fin || (b.y - v.y < 222 && Math.abs(b.x - v.x - v.w / 2) < 287) ? v.h - 161 : 90
  plate(c, -width / 2, center - (fin ? 24 : 17), width, fin ? 48 : 34, 7)
  label(c, hint, 0, center, messageColor, fin ? 19 : 14, 'center', true)
  if (chant || stun || b.state === 'telegraph') {
    const ratio = clamp(b.timer / Math.max(0.01, b.duration))
    line(c, -174, center + 14, -174 + 348 * ratio, center + 14, messageColor, 2.25)
  }
  if (fin) {
    const px = b.heart.x - v.x - v.w / 2,
      py = b.heart.y - v.y - 23
    brackets(c, px, py, 43, gold, true)
  }
  c.restore()
}

function depthScale(c: Ctx, v: Frame, w: World, lang: Language) {
  const { time: t, alert, depthId } = w,
    s = copy[lang]
  const site = sites[depthId - 1],
    i = lang === 'zh' ? 0 : 1
  c.save()
  c.translate(v.w * 0.5, 24)
  const glass = c.createRadialGradient(0, 14, 22, 0, 14, 172)
  glass.addColorStop(0, '#02142ad9')
  glass.addColorStop(1, '#02142a00')
  c.save()
  c.scale(1, 0.54)
  c.fillStyle = glass
  c.fillRect(-177, -52, 354, 240)
  c.restore()
  c.shadowColor = '#061429'
  c.shadowBlur = 5
  label(c, w.wave ? 'ENDLESS' : 'DEPTH 0' + depthId, -15, 7, cyan, 14, 'right', true, true)
  label(c, site[2] + ' M', 15, 7, white, 14, 'left', true, true)
  line(c, 0, 0, 0, 14, '#86cbc9aa')
  for (let i = -18; i <= 18; i++) {
    const height = i % 6 === 0 ? 8 : 3
    line(c, i * 8, 24, i * 8, 24 + height, i === 0 ? gold : '#79d8db80', i === 0 ? 2 : 1)
  }
  const hot = w.vents.some(
    (a) =>
      a.state === 'warning' &&
      Math.abs(a.x - w.player.x) < a.width * 0.5 + 100 &&
      w.player.y > a.y - a.height - 100 &&
      w.player.y < a.y + 80,
  )
  const danger = w.lights.some((l) => l.triggered) ? s.lit : hot ? s.heat : alert ? s.danger : ''
  if (danger) {
    c.globalAlpha = 0.92 + 0.08 * Math.sin(t * 7)
    label(c, '!  ' + danger, 0, 48, '#ff8d99', 14, 'center', true)
  } else label(c, w.inKelp ? s.kelp : w.wave ? s.clear : site[i], 0, 48, w.inKelp ? cyan : '#cdeaf2', 13)
  c.restore()
}

function skill(
  c: Ctx,
  x: number,
  name: keyof typeof icons,
  text: string,
  hotkey: string,
  remaining: number,
  interval: number,
  qty?: number,
) {
  c.save()
  c.translate(x, 0)
  const f = 1 - clamp(remaining / (interval || 1))
  const active = qty === undefined ? f >= 0.999 : qty > 0
  const color = active ? cyan : faint
  ring(c, 0, 0, 21, '#2a5064', 2)
  ring(c, 0, 0, 21, color, 2, -Math.PI / 2, -Math.PI / 2 + TAU * f)
  if (active) {
    path(c, icons[name], undefined, color, 1.7)
    if (qty !== undefined) {
      dot(c, 16, 14, 9, '#ffe1a1')
      label(c, qty + '', 16, 14, '#052538', 12, 'center', true, true)
    }
  } else label(c, (Math.ceil(remaining * 10) / 10).toFixed(1), 0, 0, gold, 15, 'center', true, true)
  label(c, text, 33, -9, active ? white : faint, 13, 'left', true)
  const width = hotkey.length * 7.45 + 12
  c.fillStyle = '#112f43'
  c.fillRect(33, 3, width, 17)
  c.strokeStyle = '#6598ad8c'
  c.lineWidth = 1
  c.strokeRect(33, 3, width, 17)
  label(c, hotkey, 33 + width * 0.5, 11.5, faint, 12, 'center', true, true)
  c.restore()
}
function tools(c: Ctx, w: World, v: Frame, s: Copy) {
  const p = w.player
  c.save()
  c.translate(v.w / 2, v.h - 56)
  plate(c, -268, -34, 536, 68, 9)
  for (const x of [-139, 0, 135]) line(c, x, -17, x, 17, rule)
  skill(c, -229, 'ping', p.charging ? s.charge : s.ping, 'LMB', p.pingCooldown, p.pingInterval)
  skill(c, -96, 'hook', w.tether ? s.pull : s.hook, 'RMB/E', p.hookCooldown, 0.2)
  skill(c, 41, 'dash', s.dash, 'SPACE', p.dashCooldown, 1.6)
  skill(c, 175, 'decoy', s.decoy, 'Q', p.decoyCooldown, w.decoyInterval, p.decoys)
  if (p.ghostReady) label(c, s.armed, -208, -50, cyan, 13, 'center', true)
  c.restore()
}
function training(c: Ctx, v: Frame, tr: Training, lang: Language, w: WorldState) {
  c.save()
  c.translate(25, v.h - 44)
  const s = copy[lang]
  c.shadowColor = '#031327'
  c.shadowBlur = 3
  label(c, 'ESC / P', 0, 13, '#acd4dd', 12, 'left', true, true)
  label(c, s.pauseKey, 68, 13, faint, 12, 'left')
  if (tr.active && w.depthId === 1 && !w.wave) {
    const [key, zh, en] = tips[tr.active]
    const done = tr.doneAt >= 0
    c.globalAlpha = clamp(tr.age * 6 + 0.35) * (done ? clamp((0.83 - tr.age + tr.doneAt) * 2.7) : 1)
    const accent = done ? cyan : gold
    plate(c, 0, -62, 302, 55, 7)
    label(c, done ? '✓' : key, 38, -41, accent, done ? 21 : 14, 'center', true, !done)
    line(c, 77, -51, 77, -19, rule)
    label(c, lang === 'zh' ? zh : en, 89, -35, done ? cyan : white, 13, 'left', true)
    lessons.forEach((key, i) => {
      const x = 16 + i * 11
      if (w.tutorial[key]) dot(c, x, -22, 2.6, cyan)
      else if (tr.active === key) dot(c, x, -22, 2.9, gold)
      else ring(c, x, -22, 2.2, '#6c91a6', 1)
    })
  } else if (w.upgrades.length) {
    const n = w.upgrades.length
    const last = w.upgrades[n - 1]
    const text = n <= 4 ? cards[last][lang === 'en' ? 1 : 0] : ''
    c.font = '700 13px "Segoe UI","Microsoft YaHei UI",sans-serif'
    const width = n * 28 + 14 + (text ? c.measureText(text).width + 18 : 0)
    plate(c, 0, -55, width, 43, 7)
    w.upgrades.forEach((id, i) => {
      c.save()
      c.translate(11 + i * 28, -44)
      c.scale(0.86, 0.86)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      path(c, upgradePath[id], undefined, upgradeTint[id], 1.9)
      c.restore()
    })
    if (text) {
      line(c, n * 28 + 9, -43, n * 28 + 9, -24, rule)
      label(c, text, width - 13, -33, upgradeTint[last], 13, 'right', true)
    }
  }
  c.restore()
}

/** A faint engraving of the actual reef. The chart reveals sites, never unscanned threats. */
function chart(c: Ctx, v: Frame, w: WorldState) {
  c.save()
  const k = 0.061,
    width = w.width * k,
    height = w.height * k
  c.translate(v.w - width - 33, v.h - height - 31)
  plate(c, -8, -8, width + 16, height + 16)
  c.beginPath()
  c.rect(0, 0, width, height)
  c.clip()
  c.fillStyle = '#0e3b52'
  c.fillRect(0, 0, width, height)
  for (const rock of w.rocks) {
    c.beginPath()
    for (const p of rock) c.lineTo(p.x * k, p.y * k)
    c.closePath()
    c.fillStyle = '#051829'
    c.strokeStyle = '#417985'
    c.lineWidth = 0.8
    c.fill()
    c.stroke()
  }
  c.strokeStyle = '#98edec38'
  c.strokeRect(v.x * k, v.y * k, v.w * k, v.h * k)
  for (const site of w.cores) {
    if (site.collected) continue
    c.save()
    c.translate(site.x * k, site.y * k)
    c.rotate(Math.PI / 4)
    c.fillStyle = gold
    c.fillRect(-2.7, -2.7, 5.4, 5.4)
    c.restore()
  }
  for (const e of w.enemies) if (e.glow > 0.15 && e.alive) dot(c, e.x * k, e.y * k, 1.85, red)
  const b = w.boss
  if (b && (b.glow > 0.1 || b.phase > 1 || b.state !== 'patrol')) {
    if (b.phase === 3) ring(c, width / 2, height / 2, b.stormRadius * k, '#ed75bb', 1)
    for (const seg of b.segments) dot(c, seg.x * k, seg.y * k, 1.35, '#fd8dcc')
    dot(c, b.x * k, b.y * k, 3, '#ffc9e0')
  }
  if (w.cores.length)
    ring(c, w.gate.x * k, w.gate.y * k, w.gate.open ? 5 : 3.5, w.gate.open ? cyan : '#6595a5', 1.5)
  c.translate(w.player.x * k, w.player.y * k)
  c.rotate(w.player.angle)
  path(c, 'M7 0L-5 -4L-3 0L-5 4Z', '#ffffff', cyan)
  c.restore()
}

function bearing(c: Ctx, v: Frame, w: World, s: Copy) {
  const objective = nextObjective(w)
  const x = objective.x - v.x,
    y = objective.y - v.y
  if (x > 52 && x < v.w - 52 && y > 42 && y < v.h - 55) {
    if (w.gate.open) {
      c.shadowColor = '#041523'
      c.shadowBlur = 5
      label(c, s.gate, x, y - 102, cyan, 14, 'center', true)
      c.shadowBlur = 0
    }
    return
  }
  const px = w.player.x - v.x,
    py = w.player.y - v.y
  const dx = x - px,
    dy = y - py
  const t = Math.min(
    dx ? (dx > 0 ? v.w - 51 - px : 51 - px) / dx : Infinity,
    dy ? (dy > 0 ? v.h - 125 - py : 169 - py) / dy : Infinity,
  )
  const ox = clamp(px + dx * clamp(t, 0, 1), 55, v.w - 55),
    oy = clamp(py + dy * clamp(t, 0, 1), 169, v.h - 125)
  const tint = w.gate.open ? cyan : w.wave ? red : w.boss && !w.boss.heart.active ? '#f7a7e1' : gold
  c.save()
  c.translate(ox, oy)
  halo(c, 0, 0, 30, '#04162b', 1)
  c.save()
  c.rotate(Math.atan2(dy, dx))
  path(c, 'M10 -6L16 0L10 6', undefined, tint, 2.4)
  c.restore()
  if (w.gate.open) ring(c, 0, 0, 7, cyan, 2)
  else {
    c.rotate(Math.PI / 4)
    c.fillStyle = tint
    c.fillRect(-4, -4, 8, 8)
  }
  c.restore()
}

export function nextObjective(w: World): Point {
  if (w.gate.open) return w.gate
  const p = w.player
  const d = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y)
  const nearest = (a: Point, b: Point) => d(a) - d(b)
  if (w.wave) return w.enemies.filter((e) => e.alive).sort(nearest)[0] ?? p
  if (w.boss) {
    if (w.boss.heart.active) return w.boss.heart
    return w.boss.nodes.filter((n) => n.active && !n.broken).sort(nearest)[0] ?? w.boss
  }
  return w.cores.filter((core) => !core.collected).sort(nearest)[0] ?? w.gate
}

export function hud(c: Ctx, w: World, v: Frame, tr: Training, lang: Language) {
  const s = copy[lang]
  c.save()
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, 125), '#00152ba6', '#03163100')
  c.fillRect(0, 0, v.w, 125)
  c.fillStyle = stops(c.createLinearGradient(0, v.h - 125, 0, v.h), '#02102300', '#01112999')
  c.fillRect(0, v.h - 125, v.w, 125)
  const x = w.player.x - v.x,
    y = w.player.y - v.y
  c.globalAlpha = x < 288 && y < 123 ? 0.43 : 1
  integrity(c, w.player, s)
  c.globalAlpha = x > v.w - 275 && y < 156 ? 0.43 : 1
  objectives(c, w, v, s)
  c.globalAlpha = 1
  if (w.boss) leviathan(c, w, v, lang)
  else depthScale(c, v, w, lang)
  c.globalAlpha = y > v.h - 103 && Math.abs(x - v.w / 2) < 276 ? 0.42 : 1
  tools(c, w, v, s)
  c.globalAlpha = x < 340 && y > v.h - 114 ? 0.38 : 1
  training(c, v, tr, lang, w)
  c.globalAlpha = x > v.w - 212 && y > v.h - 156 ? 0.32 : 1
  chart(c, v, w)
  c.globalAlpha = 1
  if (w.boss?.state !== 'dissolving') bearing(c, v, w, s)
  if (w.player.pressure <= 20) label(c, s.dangerP, 150, 128, red, 14, 'center', true)
  c.restore()
}

/** Clear both the target brackets and the cursor's 25 px progress ring. */
export function reticleLabelY(target: number, cursor: number, height: number, clearance = 49) {
  const below = target + clearance
  const above = target - clearance - 2
  const free = (y: number) => Math.abs(y - cursor) >= 40
  const bottom = height - 104
  if (below <= bottom && free(below)) return below
  if (above >= 163 && free(above)) return above
  return Math.max(below, cursor + 40) <= bottom ? Math.max(below, cursor + 40) : Math.min(above, cursor - 40)
}

export function reticle(c: Ctx, v: Frame, w: World, cursor: Point, target: Target | null, lang: Language) {
  const { x, y } = cursor,
    p = w.player,
    s = copy[lang]
  c.save()
  let color = white,
    caption = ''
  const hooked = w.tether
  const hidden = (a: Target) =>
    (a.kind === 'enemy' || a.kind === 'mine') &&
    visibility(p, a, w.depthId, w.rocks, arcLight(a, w.arcs, w.time)) <= 0.38
  if (hooked) {
    const kind = hooked.target.kind
    const cracking = Boolean(hooked.peeling)
    const tearing = kind === 'node' || kind === 'heart' || cracking
    caption = kind === 'anchor' ? s.swing : cracking ? s.shake : kind === 'core' || tearing ? s.pull : s.whip
    if (tearing)
      ring(
        c,
        x,
        y,
        25,
        gold,
        2.8,
        -Math.PI / 2,
        -Math.PI / 2 +
          TAU *
            clamp(
              hooked.age / (cracking ? 0.35 : kind === 'heart' && w.boss?.state === 'finisher' ? 0.24 : 0.32),
            ),
      )
    color = hooked.tension > 0.82 ? gold : cyan
  } else if (target && !hidden(target)) {
    color =
      target.kind === 'anchor'
        ? '#64ffc3'
        : target.kind === 'core' || target.kind === 'node' || target.kind === 'heart'
          ? gold
          : target.kind === 'medusa'
            ? cyan
            : '#ff99a5'
    const key =
      target.kind === 'enemy'
        ? target.species
        : target.kind === 'mine' && target.battery
          ? 'battery'
          : target.kind
    const hold =
      target.kind === 'node' ||
      target.kind === 'heart' ||
      (target.kind === 'enemy' && target.armor && !target.stun)
    caption = s[key] + (hold ? (lang === 'zh' ? ' · 按住右键' : ' · Hold RMB') : ' · RMB')
    if (target.kind !== 'heart' || w.boss?.state !== 'finisher')
      brackets(c, target.x - v.x, target.y - v.y, target.kind === 'core' ? 34 : 28, color, true)
    const dist = Math.hypot(x - p.x + v.x, y - p.y + v.y)
    if (dist > 130) {
      c.setLineDash([2.5, 7])
      line(c, p.x - v.x, p.y - v.y, target.x - v.x, target.y - v.y, color + '85', 1)
      c.setLineDash([])
    }
  } else if (Math.hypot(x + v.x - p.x, y + v.y - p.y) > w.hookRange) {
    const hovered = [
      ...w.enemies,
      ...w.mines,
      ...w.cores,
      ...w.anchors,
      ...w.medusae,
      ...(w.boss ? [w.boss.heart, ...w.boss.nodes] : []),
    ].find(
      (a) =>
        !hidden(a) &&
        (!('active' in a) || a.active) &&
        (!('alive' in a) || a.alive) &&
        (!('collected' in a) || !a.collected) &&
        Math.hypot(a.x - x - v.x, a.y - y - v.y) < 34,
    )
    if (hovered && Math.hypot(hovered.x - p.x, hovered.y - p.y) > w.hookRange) {
      color = faint
      caption = s.outOfRange
      const angle = Math.atan2(y + v.y - p.y, x + v.x - p.x)
      c.setLineDash([5, 4])
      ring(c, p.x - v.x, p.y - v.y, w.hookRange, '#d8fff8be', 1.5, angle - 0.15, angle + 0.15)
      c.setLineDash([])
    }
  }
  if (p.charging) {
    color = p.charge >= 1 ? gold : cyan
    caption = p.charge >= 1 ? s.high : s.charge
  }
  c.shadowBlur = 3
  c.shadowColor = '#021125'
  c.translate(x, y)
  ring(c, 0, 0, 11, '#031d2d', 3)
  ring(c, 0, 0, 11, color, 1.3)
  dot(c, 0, 0, 2, color)
  for (let i = 0; i < 4; i++) {
    line(c, 0, 7, 0, 17, '#031d2d', 3.5)
    line(c, 0, 7, 0, 17, color, 1.5)
    c.rotate(TAU / 4)
  }
  if (p.charging || p.pingCooldown > 0) {
    const f = p.charging ? p.charge : 1 - p.pingCooldown / p.pingInterval
    ring(c, 0, 0, 21, p.charging ? color : '#91cedd', 2.6, -Math.PI / 2, -Math.PI / 2 + TAU * f)
  }
  if (caption && y > 90 && y < v.h - 97) {
    const focus = hooked?.target ?? target
    const crystal = w.boss?.state === 'finisher' && focus?.kind === 'heart'
    const ref = crystal ? focus : target && !hooked && !hidden(target) ? target : { x: x + v.x, y: y + v.y }
    c.font = '700 13px "Segoe UI","Microsoft YaHei UI",sans-serif'
    const boxWidth = Math.ceil(c.measureText(caption).width) + 22
    const labelX = clamp(ref.x - v.x, boxWidth / 2 + 6, v.w - boxWidth / 2 - 6) - x
    const screenY = ref.y - v.y
    const labelY = reticleLabelY(screenY, y, v.h, crystal ? 68 : 49) - y
    if (screenY < 132 && (ref.x - v.x > v.w - 287 || ref.x - v.x < 278 || w.boss)) {
      c.restore()
      return
    }
    c.fillStyle = '#03192dc7'
    c.beginPath()
    c.roundRect(labelX - boxWidth / 2, labelY - 11, boxWidth, 22, 5)
    c.fill()
    label(c, caption, labelX, labelY, color, 13, 'center', true)
  }
  c.restore()
}
