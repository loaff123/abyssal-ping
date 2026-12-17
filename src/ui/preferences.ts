import { DEFAULT_AUDIO } from '../audio/AudioEngine'
import type { AudioSettings } from '../audio/AudioEngine'
import type { Language } from './locale'
import { clamp } from '../engine/math'

const KEY = 'abyssal-ping.helm.v1'
export function loadPreferences(): { audio: AudioSettings; lang: Language } {
  const preset = { ...DEFAULT_AUDIO }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    for (const key of ['master', 'music', 'sfx'] as const) {
      if (Number.isFinite(saved?.audio?.[key])) preset[key] = clamp(saved.audio[key])
    }
    preset.muted = saved?.audio?.muted === true
    return { audio: preset, lang: saved?.lang === 'en' ? 'en' : 'zh' }
  } catch {
    return { audio: preset, lang: 'zh' }
  }
}
export function savePreferences(audio: AudioSettings, lang: Language) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ audio, lang }))
  } catch {
    /* A private browsing policy must never prevent local play. */
  }
}
