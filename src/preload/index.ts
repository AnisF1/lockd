import { contextBridge, ipcRenderer, webFrame } from 'electron'
import { DEV_INVOKE_CHANNELS, EVENT_CHANNELS, INVOKE_CHANNELS } from '../shared/ipc'

// Jembatan sempit: renderer hanya bisa memanggil kanal yang terdaftar.
const invokeSet = new Set<string>([...INVOKE_CHANNELS, ...DEV_INVOKE_CHANNELS])
const eventSet = new Set<string>(EVENT_CHANNELS)

const boot = ipcRenderer.sendSync('profile:get') as { profile: string; lang: string; logo: string[] }
// Layar pembuka (index.html) digambar sebelum skrip app jalan, jadi warna logonya dipasang dari sini.
if (location.hash === '#muat' && boot.logo.length === 2) webFrame.insertCSS(`:root{--muat-1:${boot.logo[0]};--muat-2:${boot.logo[1]}}`)

contextBridge.exposeInMainWorld('fortress', {
  invoke(channel: string, ...args: unknown[]) {
    if (!invokeSet.has(channel)) return Promise.reject(new Error(`Kanal tidak diizinkan: ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  },
  on(channel: string, cb: (payload: unknown) => void) {
    if (!eventSet.has(channel)) throw new Error(`Event tidak diizinkan: ${channel}`)
    const fn = (_e: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on(channel, fn)
    return () => ipcRenderer.removeListener(channel, fn)
  },
  isDev: __DEV_BUILD__,
  /** Profil app (JSON), dibaca sekali saat jendela dibuat. */
  profile: String(boot.profile),
  lang: boot.lang
})
