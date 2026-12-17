import type { UpgradeId } from '../game/types'

// The same etched glyphs identify a module on a card, in the HUD and on the pause screen.
export const upgradePath: Record<UpgradeId, string> = {
  harmonic: 'M2 12h4l2-6 4 12 3-9 2 3h5M5 5q7-6 14 0M5 19q7 6 14 0',
  ricochet: 'M2 4H22M3 20L12 6l8 12m-7-2 7 2 1-7M9 12Q5 10 5 7m10 5q4-2 4-5',
  thermal: 'M4 20L17 7M7 22L20 9M3 10l4-7 1 6 4-1M12 6l8-3 1 8M13 19h4l-1 3 6-6',
  winch:
    'M4 12L14 2m-4 18 11-11m-6-4 6-2-2 6-1-3zM12 12l6-6M13 15a5 5 0 1 1-10 0 5 5 0 1 1 10 0M10 15a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  whisper: 'M2 8q3-3 8 0t8 0M5 12q3-3 8 0t9 0M2 16q3-3 8 0t8 0M6 21L18 3',
  nova: 'M13 2l1 6 6-2-4 5 6 3-7 1 2 6-5-4-5 5 1-7-6-2 6-3-3-6 6 3zM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  siren:
    'M6 18Q0 12 6 6m12 0q6 6 0 12M8.5 9q-3 3 0 6m7 0q3-3 0-6M12 3v3m0 8v7m-3 0h6M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  siphon: 'M12 2Q5 10 5 15a7 7 0 1 0 14 0Q19 10 12 2ZM12 11v7M8.5 14.5h7M3 5l2 2M21 5l-2 2',
  capacitor: 'M13 2l-7 12h5l-1 8 8-13h-6zM4 17A9 9 0 0 1 8 4m8 16a9 9 0 0 0 4-13',
  titanium: 'M12 2l9 4-2 11-7 5-7-5L3 6zM12 6l5 2-1 7-4 3-4-3-1-7zM12 6v12',
}
export const upgradeTint: Record<UpgradeId, string> = {
  harmonic: '#99efff',
  ricochet: '#97baff',
  thermal: '#ff9764',
  winch: '#ffd780',
  whisper: '#8dcaff',
  nova: '#8dfcec',
  siren: '#d0abff',
  siphon: '#8effac',
  capacitor: '#ffca70',
  titanium: '#dee6ff',
}
const symbols = {
  endless: '<path d="M12 12C6 2 1 8 1 12s5 10 11 0 11-4 11 0-5 10-11 0ZM7 3h10M7 21h10"/>',
  crest:
    '<circle cx="12" cy="12" r="10"/><path d="M3 12q9 3 18 0l-9 9zm3-3a6.8 6.8 0 0 1 12 0M9 10a3.3 3.3 0 0 1 6 0M12 13v8"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  start: '<path d="M12 2v14M6 10l6 6 6-6M5 15l7 6 7-6"/><path d="M3 9a9 9 0 0 1 18 0" opacity=".55"/>',
  depths: '<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  audio: '<path d="M3 10v4m4-9v14m5-17v20m5-16v12m4-9v6"/>',
  muted: '<path d="M3 9v6h4l5 4V5L7 9zM16 9l6 6m0-6-6 6"/>',
  sound: '<path d="M2 9v6h4l5 4V5L6 9zM15 9a4 4 0 0 1 0 6M18 5a9 9 0 0 1 0 14"/>',
  controls:
    '<path d="M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5Q16 3 12 6v14M5 9l4 .5m-4 3 4 .5m6-3.5 4-.5m-4 4 4-.5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  restart: '<path d="M4 5v6h6M4 11a8.4 8.4 0 1 1 2 7"/>',
  home: '<path d="M2 11L12 3l10 8M5 9v11h14V9m-9 11v-7h4v7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  core: '<path d="M12 2l7 9-7 11-7-11zM5 11h14m-7-9 3 9-3 11-3-11z"/>',
}
export type Icon = keyof typeof symbols | UpgradeId
export function icon(name: Icon) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55">' +
    (name in upgradePath
      ? '<path d="' + upgradePath[name as UpgradeId] + '"/>'
      : symbols[name as keyof typeof symbols]) +
    '</svg>'
  )
}
