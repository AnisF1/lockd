import { t } from './i18n'
import { EXPLORER_SHELL_CLASSES, FOREGROUND_DIALOG_HOSTS } from './appCatalog'

// Kebijakan jendela di depan (foreground) selama sesi terkunci, dan daftar jendela yang
// tampil di dock / Alt+Tab internal. Murni (tanpa I/O) supaya bisa diuji.

export interface WinInfo {
  hwnd: string
  pid: number
  /** pid asli (app UWP di dalam ApplicationFrameHost). */
  rpid: number
  exe: string
  path: string
  cls: string
  title: string
  min: boolean
  max: boolean
  x: number
  y: number
  w: number
  h: number
}

export interface FgCtx {
  selfPids: Set<number>
  /** Nama proses app yang diizinkan (huruf kecil). */
  allowed: string[]
  explorerAllowed: boolean
  /** Panel sistem lain yang boleh di depan di versi Windows ini (lihat WIN10_QUICK_PANEL). */
  panels?: string[]
}

export type FgVerdict = { allow: true; reason: string } | { allow: false; reason: string; shell: boolean; pending?: boolean }

const isDialogHost = (exe: string, ctx: FgCtx): boolean => FOREGROUND_DIALOG_HOSTS.includes(exe) || !!ctx.panels?.includes(exe)

export function foregroundVerdict(w: WinInfo, ctx: FgCtx): FgVerdict {
  if (ctx.selfPids.has(w.pid) || ctx.selfPids.has(w.rpid)) return { allow: true, reason: 'jendela Lockd' }
  const exe = (w.exe || '').toLowerCase()
  if (exe === 'explorer.exe') {
    if (EXPLORER_SHELL_CLASSES.includes(w.cls)) return { allow: false, reason: `shell Windows (${w.cls})`, shell: true }
    if (ctx.explorerAllowed) return { allow: true, reason: 'File Explorer' }
    return { allow: false, reason: 'File Explorer dimatikan', shell: false }
  }
  if (exe && ctx.allowed.includes(exe)) return { allow: true, reason: 'app diizinkan' }
  if (exe && isDialogHost(exe, ctx)) return { allow: true, reason: 'dialog sistem untuk app' }
  // App UWP yang baru dibuka: sesaat jendela bingkainya belum terhubung ke proses app aslinya.
  if (exe === 'applicationframehost.exe' && w.cls === 'ApplicationFrameWindow' && w.rpid === w.pid)
    return { allow: false, reason: 'app UWP sedang dibuka', shell: false, pending: true }
  if (['startmenuexperiencehost.exe', 'searchhost.exe', 'shellexperiencehost.exe', 'searchapp.exe', 'searchui.exe', 'widgets.exe', 'lockapp.exe'].includes(exe))
    return { allow: false, reason: `shell Windows (${exe})`, shell: true }
  return { allow: false, reason: t('{exe} tidak diizinkan', { exe: exe || 'proses tak dikenal' }), shell: false }
}

/**
 * Jendela di depan tidak diizinkan: fokus dipindah ke mana. Desktop Windows yang muncul karena Lockd
 * dikecilkan pengguna dibiarkan ('desktop': yang terlihat desktop Lockd), bukan alasan memunculkannya lagi.
 */
export function pushTarget(o: { shell: boolean; main: string | null; mainMin: boolean; last: string | null; open: Array<{ hwnd: string; min: boolean }> }): { to: 'window'; hwnd: string } | { to: 'main' } | { to: 'desktop' } {
  const last = o.open.find((w) => w.hwnd === o.last && !w.min && !(o.mainMin && w.hwnd === o.main))
  if (last) return { to: 'window', hwnd: last.hwnd }
  return o.shell && o.mainMin ? { to: 'desktop' } : { to: 'main' }
}

/** Jendela yang boleh tampil di dock / Alt+Tab (jendela app diizinkan + jendela Lockd yang didaftarkan). */
export function switchable(list: WinInfo[], ctx: FgCtx & { selfHwnds: Set<string> }): WinInfo[] {
  return list.filter((w) => {
    if (ctx.selfHwnds.has(w.hwnd)) return true
    if (ctx.selfPids.has(w.pid) || ctx.selfPids.has(w.rpid)) return false // backdrop, dock, overlay Lockd
    if (!w.title.trim()) return false
    const v = foregroundVerdict(w, ctx)
    return v.allow && !isDialogHost((w.exe || '').toLowerCase(), ctx)
  })
}

// ------------------------------------------------------------------ tata letak (snap)

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface SnapLayout {
  id: string
  label: string
  /** Zona dalam pecahan area kerja: [x, y, w, h] dengan nilai 0..1. */
  zones: Array<[number, number, number, number]>
}

export const SNAP_LAYOUTS: SnapLayout[] = [
  { id: 'half', label: t('Dua kolom'), zones: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { id: 'main-side', label: t('Utama + samping'), zones: [[0, 0, 2 / 3, 1], [2 / 3, 0, 1 / 3, 1]] },
  { id: 'side-main', label: t('Samping + utama'), zones: [[0, 0, 1 / 3, 1], [1 / 3, 0, 2 / 3, 1]] },
  { id: 'one-two', label: t('Satu + dua'), zones: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: 'thirds', label: t('Tiga kolom'), zones: [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]] },
  { id: 'quad', label: t('Empat kotak'), zones: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] }
]

/** Kotak zona dalam koordinat layar (dibulatkan; zona bersebelahan tidak bercelah). */
export function zoneRect(area: Rect, zone: [number, number, number, number]): Rect {
  const x0 = Math.round(area.x + zone[0] * area.width)
  const y0 = Math.round(area.y + zone[1] * area.height)
  const x1 = Math.round(area.x + (zone[0] + zone[2]) * area.width)
  const y1 = Math.round(area.y + (zone[1] + zone[3]) * area.height)
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/** Win+panah: kiri/kanan = setengah layar, atas = penuh, bawah = kembalikan/kecilkan. */
export function arrowSnap(dir: 'left' | 'right' | 'up' | 'down'): { kind: 'zone'; zone: [number, number, number, number] } | { kind: 'max' } | { kind: 'down' } {
  if (dir === 'left') return { kind: 'zone', zone: [0, 0, 0.5, 1] }
  if (dir === 'right') return { kind: 'zone', zone: [0.5, 0, 0.5, 1] }
  if (dir === 'up') return { kind: 'max' }
  return { kind: 'down' }
}
