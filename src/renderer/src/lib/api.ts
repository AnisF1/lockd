import { useEffect, useRef } from 'react'
import type { Lang } from '../../../shared/i18n'
import type { EventChannel, InvokeChannel } from '../../../shared/ipc'

declare global {
  interface Window {
    fortress: {
      invoke<T = unknown>(ch: InvokeChannel, ...args: unknown[]): Promise<T>
      on(ch: EventChannel, cb: (payload: any) => void): () => void
      isDev: boolean
      /** Profil app (JSON), lihat shared/profile.ts. */
      profile: string
      lang: Lang
      /** Versi web (demo): tanpa kunci laptop, tanpa browser internal. */
      web?: boolean
      /** Versi web: berisi data contoh atau tidak, dan cara mulai lagi. */
      demo?: { contoh: boolean; repo: string; ganti(contoh: boolean): void }
    }
  }
}

export function call<T = any>(ch: InvokeChannel, ...args: unknown[]): Promise<T> {
  return window.fortress.invoke<T>(ch, ...args).catch((e: Error) => {
    // Pesan error dari main dibungkus "Error invoking remote method ...: Error: <pesan>"
    throw new Error(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
  })
}

export function useEvent<T = any>(ch: EventChannel, cb: (payload: T) => void): void {
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => window.fortress.on(ch, (p) => ref.current(p)), [ch])
}

/** Berjalan di browser biasa (versi web), bukan di app Windows. */
export const IS_WEB = !!window.fortress.web
export const IS_DEV_BUILD = __DEV_BUILD__
