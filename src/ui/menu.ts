import type { AudioSettings } from '../audio/AudioEngine'
import type { Option, Run } from '../game/run'
import { isModule, rating, depths, presets } from '../game/run'
import type { Profile } from '../game/profile'
import { drawSpecimen } from '../render/specimen'
import { descriptions, specimens } from './locale'
import { cards, copy, duration, guide, sites } from './locale'
import type { Language } from './locale'
import { icon, upgradeTint } from './icons'
import type { Icon } from './icons'

export type Scene = 'title' | 'playing' | 'paused' | 'upgrade' | 'victory' | 'gameover'
export type Page = 'main' | 'controls' | 'codex' | 'audio' | 'depths'
export interface MenuModel {
  scene: Scene
  page: Page
  lang: Language
  audio: AudioSettings
  run: Run
  profile: Profile
  options: Option[]
  selected?: Option
}
export type Volume = Exclude<keyof AudioSettings, 'muted'>

function button(action: string, symbol: Icon, text: string, active = false) {
  return `<button data-action="${action}" class="choice ${active ? 'primary' : ''}">${icon(symbol)}<span>${text}</span>${icon('arrow')}</button>`
}

function title({ lang, profile }: MenuModel) {
  const deepest = depths.filter((d) => profile.depths[d]).at(-1)
  const high = profile.campaign ?? (deepest && profile.depths[deepest])
  const z = lang === 'zh',
    s = copy[lang]
  return `
    <div class="mast">${icon('crest')}<div>${z ? '深海勘测计划' : 'PELAGIC SURVEY'}</div><i></i> 01</div>
    <section class="masthead">
      <div class="lockup">
        <h1>${z ? '深渊回声' : 'ABYSSAL PING'}</h1>
        <div class="subline"><b></b>${z ? 'ABYSSAL PING' : '深渊回声'}<b></b></div>
      </div>
      <nav>
        ${button('start', 'start', s.start, true)}
        ${button('depths', 'depths', s.depths)}
        ${button('endless', 'endless', s.endless)}
        ${button('controls', 'controls', s.controls)}
        ${button('audio', 'audio', s.audio)}
      </nav>
    </section>
    <div class="origin"><span class="marker"></span>${
      high || profile.endless.score
        ? [
            high
              ? `${profile.campaign ? s.campaign : 'D0' + deepest} · ${s.best} <b>${high.rank}</b> / ${high.score}`
              : '',
            profile.endless.score ? `${s.endless} <b>${profile.endless.score}</b>` : '',
          ]
            .filter(Boolean)
            .join('<i></i>')
        : '38° 17′ S &nbsp; 149° 04′ E <i></i><span>AP–01</span>'
    }</div>
    <div class="dial"><div class="rule"></div><div>400<small> M</small> ◀</div></div>
    <div class="site"><div class="id">01</div><div><small>DEPTH &nbsp;/ &nbsp;400 M</small><strong>${s.location}</strong></div></div>`
}

function topbar({ lang, audio }: MenuModel) {
  const z = lang === 'zh',
    s = copy[lang]
  return `<div class="topbar">
    <button data-action="mute" class="tool" aria-label="${audio.muted ? s.sound : s.mute}" aria-pressed="${audio.muted}">${icon(audio.muted ? 'muted' : 'sound')}</button>
    <button data-action="lang" class="language" aria-label="${s.language}"><span class="${z ? 'on' : ''}">中</span><i>/</i><span class="${z ? '' : 'on'}">EN</span></button>
  </div>`
}

function sliders(p: MenuModel) {
  const s = copy[p.lang]
  return `<div class="mixer">${(['master', 'music', 'sfx'] as const)
    .map((key) => {
      const value = Math.round(100 * p.audio[key])
      return `<label class="level"><span>${s[key]}</span>
      <input type="range" min="0" max="100" data-level="${key}" style="--value:${value}%" value="${value}"/>
      <output>${value}%</output></label>`
    })
    .join('')}
    <button class="mute" data-action="mute" aria-pressed="${p.audio.muted}">
      ${icon(p.audio.muted ? 'muted' : 'sound')}${s.mute}<i></i>
    </button></div>`
}

function installed({ run, lang }: MenuModel) {
  const ids = run.world.upgrades,
    s = copy[lang],
    ix = lang === 'zh' ? 0 : 1
  if (!ids.length) return ''
  return `<section class="fitted"><h3>${s.loadout} <b>${ids.length}/10</b></h3>
   <div>${ids.map((id) => `<span style="--accent:${upgradeTint[id]}" title="${cards[id][ix + 2]}">${icon(id)}${cards[id][ix]}</span>`).join('')}</div></section>`
}

function manual({ page, lang }: MenuModel) {
  const s = copy[lang],
    i = lang === 'zh' ? 0 : 1
  const tabs = `<div class="tabs">${(['controls', 'codex'] as const)
    .map(
      (key) =>
        `<button aria-pressed="${page === key}" data-action="${key}">${icon(key === 'controls' ? 'controls' : 'crest')}${key === 'controls' ? s.keys : s.codex}</button>`,
    )
    .join('')}</div>`
  if (page === 'codex')
    return (
      tabs +
      `<section class="catalog">${specimens
        .map(
          (entry, n) =>
            `<article class="sample"><canvas data-sample="${n}" width="320" height="200" aria-hidden="true"></canvas>
      <div><h3><small>0${n + 1}</small>${entry[1 + i]}</h3><p>${entry[3 + i]}</p></div></article>`,
        )
        .join('')}</section>`
    )
  return (
    tabs +
    `<p class="objective">${s.objective}</p>
    <div class="controls">${guide.map((row) => `<div><kbd>${i && row[3] ? row[3] : row[0]}</kbd><span>${row[1 + i]}</span></div>`).join('')}</div>
    <p class="advice">${icon('crest')}${s.note}</p>`
  )
}

function maps({ lang, profile }: MenuModel) {
  const s = copy[lang],
    i = lang === 'zh' ? 0 : 1
  return `<p class="intro">${s.advice}</p><div class="maplist">${depths
    .map((d) => {
      const row = sites[d - 1],
        record = profile.depths[d]
      return `<button data-action="depth-${d}">
      <small>0${d}</small>
      <span class="name">${row[i]} <em>${row[2]} m</em><span>${descriptions[d - 1][i]}</span></span>
      <span class="preset" title="${presets[d].map((key) => cards[key][i]).join(' · ') || s.empty}">${presets[d].map((key) => icon(key)).join('')}</span>
      <span class="mapscore">${record ? String(record.score).padStart(5, '0') : s.best}<b>${record?.rank ?? '–'}</b></span>${icon('arrow')}</button>`
    })
    .join('')}</div>`
}

function upgrades(p: MenuModel) {
  const { lang, options, run } = p
  const s = copy[lang],
    i = lang === 'zh' ? 0 : 1,
    w = run.world
  const next = w.wave ? s.nextWave + ' ' + (w.wave + 1) : s.next + ' · ' + sites[w.depthId][i]
  return `<div class="destination"><p>${options.every(isModule) ? s.fit : s.supplies}</p><span>${next}</span></div>
    <div class="cards">${options
      .map((id, n) => {
        const card = cards[id]
        const symbol = isModule(id)
          ? id
          : ({ repair: 'siphon', shield: 'titanium', boost: 'nova' } as const)[id]
        return `<button class="card" data-action="upgrade-${id}" style="--accent:${upgradeTint[symbol]}">
        <span class="index">0${n + 1}</span><span class="sigil">${icon(symbol)}</span>
        <strong>${card[i]}</strong><span class="detail">${card[2 + i]}</span>
        <span class="fit"><kbd>${n + 1}</kbd>${isModule(id) ? s.install : s.supplies}${icon('arrow')}</span></button>`
      })
      .join('')}</div>${installed(p)}`
}

function summary({ lang, run, profile, scene }: MenuModel) {
  const s = copy[lang],
    w = run.world,
    won = scene === 'victory'
  const r = run.total,
    { rank, points } = rating(r)
  const metrics = [
    [s.score, String(r.score).padStart(6, '0')],
    [s.time, duration(r.time)],
    w.wave
      ? [s.wave, w.wave]
      : r.required
        ? [s.cores, r.collected + ' / ' + r.required]
        : [s.heart, r.heart ? s.recovered : '–'],
    [s.tactics, r.tactics],
    [s.bestCombo, '×' + r.peakCombo],
    [s.health, Math.round(r.hull * 100) + '%'],
  ]
  const top = won
    ? `<div class="grade"><div><strong>${rank}</strong></div>
      <span>${s.rank} &nbsp; ${points} / 100</span></div>`
    : ''
  const extra = won
    ? `<div class="laurel">${icon('core')}${s.abyss} <em>5,200 M</em></div>`
    : `<p class="tip">${w.wave ? s.record + ' · ' + profile.endless.score : w.boss ? s.nodes : s.lostHint}</p>`
  return `<div class="summarybody">${top}<div class="stats">${metrics.map(([k, v]) => `<span>${k}<strong>${v}</strong></span>`).join('')}</div></div>
    ${extra}<nav>
    ${
      won
        ? button('start', 'start', s.start, true) + button('endless', 'endless', s.endless)
        : button('restart', 'restart', w.wave ? s.retryWave : s.restart, true) +
          (w.wave ? '' : button('start', 'start', s.start))
    }
    ${button('home', 'home', s.back)}</nav>`
}

function pane(p: MenuModel) {
  const { lang, scene, run, page } = p,
    w = run.world,
    s = copy[lang]
  const location = w.wave ? s.wave + ' ' + w.wave : 'DEPTH 0' + w.depthId
  let layout = '',
    heading = '',
    badge = '',
    contents = ''
  if (page === 'depths') {
    heading = s.depths
    layout = 'depths'
    badge = '400 — 5,200 M'
    contents = maps(p)
  } else if (page === 'controls' || page === 'codex') {
    layout = 'manual'
    heading = s.controls
    badge = 'AP / 01'
    contents = manual(p)
  } else if (page === 'audio') {
    layout = 'settings'
    heading = s.audio
    badge = 'STEREO'
    contents = sliders(p)
  } else if (scene === 'paused') {
    layout = 'paused'
    heading = s.pause
    badge = location + ' / ' + duration(run.total.time)
    contents = `<div class="pause-grid"><nav>
      ${button('resume', 'play', s.resume, true)}
      ${button('restart', 'restart', w.wave ? s.retryWave : s.restart)}
      ${button('controls', 'controls', s.controls)}
      ${button('home', 'home', s.back)}
      </nav><div><h3>${s.audio}</h3>${sliders(p)}</div></div>${installed(p)}`
  } else if (scene === 'upgrade') {
    layout = 'upgrades'
    heading = s.bay
    badge = location + '  /  ' + (w.wave ? w.score : s.rank + ' ' + rating(run.stage).rank)
    contents = upgrades(p)
  } else {
    const won = scene === 'victory'
    layout = won ? 'summary triumph' : 'summary failure'
    heading = won ? s.complete : w.wave ? s.wreck : s.lost
    badge = won
      ? (run.mode === 'direct' ? s.depths : s.campaign) + ' / 0' + run.startDepth + ' – 05'
      : location
    contents = summary(p)
  }
  return `<div class="scrim"></div><section class="pane ${layout}" aria-labelledby="pane-head">
    <header><h2 id="pane-head">${heading}</h2><small>${badge}</small>
    ${page === 'main' ? '' : `<button class="close" data-action="close" aria-label="${s.close}">${icon('close')}</button>`}</header>
    ${contents}
  </section>`
}

export function showMenu(panel: HTMLElement, p: MenuModel) {
  const lang = p.lang === 'zh' ? 'zh-CN' : 'en'
  document.documentElement.lang = lang
  document.title = p.lang === 'zh' ? '深渊回声 · ABYSSAL PING' : 'ABYSSAL PING · 深渊回声'
  document
    .getElementById('ocean')
    ?.setAttribute(
      'aria-label',
      sites[p.scene === 'title' ? 0 : p.run.world.depthId - 1][p.lang === 'zh' ? 0 : 1],
    )
  document.body.classList.toggle('in-dive', p.scene === 'playing')
  if (p.scene === 'playing') {
    panel.replaceChildren()
    return
  }
  panel.innerHTML = (p.scene === 'title' && p.page === 'main' ? title(p) : pane(p)) + topbar(p)
  if (p.page === 'codex')
    for (const canvas of panel.querySelectorAll<HTMLCanvasElement>('canvas[data-sample]')) {
      const c = canvas.getContext('2d')!
      c.scale(2, 2)
      drawSpecimen(c, specimens[Number(canvas.dataset.sample)][0])
    }
  if (p.profile.campaign) panel.querySelector('[data-action="endless"]')?.classList.add('unlocked')
}

/** Delegate once. Changing the language or scene replaces the view without stacking listeners. */
export function bindMenu(
  panel: HTMLElement,
  action: (name: string) => void,
  level: (name: Volume, value: number) => void,
  hover: () => void,
) {
  panel.addEventListener('click', (ev) => {
    const button = (ev.target as Element).closest('button')
    if (button?.dataset.action && !button.disabled) action(button.dataset.action)
  })
  panel.addEventListener('pointerover', (ev) => {
    const b = (ev.target as Element).closest('button')
    if (b && !b.disabled && !b.contains(ev.relatedTarget as Node | null)) hover()
  })
  panel.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement
    if (!el.dataset.level) return
    const value = el.valueAsNumber
    el.style.setProperty('--value', value + '%')
    el.parentElement!.querySelector('output')!.textContent = value + '%'
    level(el.dataset.level as Volume, value / 100)
  })
}
