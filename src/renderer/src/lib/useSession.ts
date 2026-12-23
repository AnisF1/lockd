import { useEffect, useState } from 'react'
import { PROFILE } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import type { ShellMode, ShellWindowItem } from '../../../shared/ipc'
import { call, IS_WEB, useEvent } from './api'

/** Status sesi langsung dari main (dipakai semua jendela). */
export function useSession(): SessionSnapshot | null {
  const [snap, setSnap] = useState<SessionSnapshot | null>(null)
  useEffect(() => {
    call<SessionSnapshot>('session:get').then(setSnap).catch(() => {})
  }, [])
  useEvent<SessionSnapshot>('session:state', setSnap)
  return snap
}

export function useShellWindows(): ShellWindowItem[] {
  const [items, setItems] = useState<ShellWindowItem[]>([])
  useEffect(() => {
    call<{ windows: ShellWindowItem[] }>('shell:get').then((s) => setItems(s.windows)).catch(() => {})
  }, [])
  useEvent<ShellWindowItem[]>('shell:windows', setItems)
  return items
}

export function useShellMode(): ShellMode {
  const [mode, setMode] = useState<ShellMode>('off')
  useEffect(() => {
    call<{ mode: ShellMode }>('shell:get').then((s) => setMode(s.mode)).catch(() => {})
  }, [])
  useEvent<ShellMode>('shell:mode', setMode)
  return mode
}

/** Browser internal dinyalakan? (Pengaturan → Kustomisasi → Fitur). Berubah langsung tanpa memuat ulang app. */
export function useBrowserOn(): boolean {
  const [on, setOn] = useState(PROFILE.features.browser)
  useEffect(() => {
    const load = () => void call<{ settings: { browserEnabled: boolean } }>('settings:get').then((s) => setOn(s.settings.browserEnabled && !IS_WEB)).catch(() => undefined)
    load()
    window.addEventListener('fortress:settings-changed', load)
    return () => window.removeEventListener('fortress:settings-changed', load)
  }, [])
  return on
}

/** Jam dinding yang berdetak tiap detik (hanya untuk tampilan). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
