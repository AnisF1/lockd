import { useSyncExternalStore } from 'react'
import { normalizePrefs, type Prefs } from '../../../shared/prefs'
import { PROFILE } from '../../../shared/profile'
import { call } from './api'
import { setSoundOn } from './sound'
import { applyAccent } from './theme'

export interface UiState {
  prefs: Prefs
  theme: 'dark' | 'light'
}
let state: UiState = { prefs: normalizePrefs({}), theme: PROFILE.theme.mode }
const subs = new Set<() => void>()
let themed = false

/** Laptop dengan RAM ≤ 4 GB atau ≤ 4 inti, atau yang meminta gerakan dikurangi, memakai tampilan hemat. */
export function lowEnd(): boolean {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return (mem != null && mem <= 4) || (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(prefers-reduced-motion: reduce)').matches
}
export const isHemat = (p: Prefs = state.prefs): boolean => p.effects === 'hemat' || (p.effects === 'auto' && lowEnd())

function apply(next: UiState): void {
  state = next
  applyAccent(next.prefs.accent ?? PROFILE.theme.accent)
  const root = document.documentElement
  root.toggleAttribute('data-hemat', isHemat(next.prefs))
  if (themed) root.classList.toggle('light', next.theme === 'light')
  setSoundOn(next.prefs.sound)
  subs.forEach((f) => f())
}

export async function loadPrefs(view: string): Promise<void> {
  // Dock, latar, dan pengalih selalu gelap.
  themed = view === 'main' || view === 'browser'
  apply(await call<UiState>('ui:get').catch(() => state))
  window.fortress.on('ui:changed', (s: UiState) => apply(s))
}

export function setPrefs(patch: Partial<Prefs>): void {
  // Langsung terlihat; proses utama lalu menyiarkan nilai yang sudah diperiksa ke semua jendela.
  apply({ ...state, prefs: normalizePrefs({ ...state.prefs, ...patch }) })
  void call('ui:set', patch).catch(() => undefined)
}
export function setTheme(theme: 'dark' | 'light'): void {
  apply({ ...state, theme })
  void call('settings:update', 'theme', theme).catch(() => undefined)
}
export function useUi(): UiState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state
  )
}
