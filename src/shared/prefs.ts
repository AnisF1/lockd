import type { AccentId } from './profileCore'
import { normalizeLayout, type WidgetItem } from './widgets'

// Selera tampilan dan kebiasaan belajar. Terpisah dari Pengaturan (yang mengatur kunci) dan bebas diubah kapan saja,
// termasuk saat sesi berjalan: tidak ada satu pun isinya yang bisa melonggarkan kunci.
export type BreakPillView = 'penuh' | 'ringkas' | 'sembunyi'
export const BREAK_PILL_VIEWS: readonly BreakPillView[] = ['penuh', 'ringkas', 'sembunyi']

export interface Prefs {
  /** Nama panggilan di sapaan; kosong = tanpa nama. */
  name: string
  /** null = ikut profil. */
  accent: AccentId | null
  /** Target menit fokus per hari. */
  goalMin: number
  sound: boolean
  /** Animasi & efek: otomatis menilai kemampuan laptop. */
  effects: 'auto' | 'penuh' | 'hemat'
  /** Bilah samping dilipat jadi ikon saja. */
  compactNav: boolean
  layout: WidgetItem[]
  /** Perkenalan pertama sudah dilewati. */
  onboarded: boolean
  ambient: { id: string; volume: number }
  /** Penanda istirahat di atas layar: penuh, ringkas (sisa waktu saja), atau sembunyi (tinggal pegangan kecil). */
  breakPill: BreakPillView
  /** Layar istirahat di jendela utama ditampilkan. */
  breakScreen: boolean
  /** Notifikasi Windows saat istirahat mulai dan selesai. */
  breakNotif: boolean
}

const ACCENT_IDS: AccentId[] = ['indigo', 'blue', 'sky', 'cyan', 'teal', 'emerald', 'lime', 'amber', 'orange', 'red', 'rose', 'pink', 'fuchsia', 'purple', 'violet', 'slate']

export function normalizePrefs(raw: unknown): Prefs {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<Prefs>
  const goal = Math.round(Number(p.goalMin))
  const vol = Number(p.ambient?.volume)
  return {
    name: String(p.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24),
    accent: ACCENT_IDS.includes(p.accent as AccentId) ? (p.accent as AccentId) : null,
    goalMin: Number.isFinite(goal) && goal > 0 ? Math.min(720, Math.max(10, goal)) : 60,
    sound: p.sound !== false,
    effects: p.effects === 'penuh' || p.effects === 'hemat' ? p.effects : 'auto',
    compactNav: p.compactNav === true,
    layout: normalizeLayout(p.layout),
    onboarded: p.onboarded === true,
    ambient: { id: /^[a-z]{2,20}$/.test(String(p.ambient?.id ?? '')) ? String(p.ambient!.id) : '', volume: Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 0.5 },
    breakPill: BREAK_PILL_VIEWS.includes(p.breakPill as BreakPillView) ? (p.breakPill as BreakPillView) : 'penuh',
    breakScreen: p.breakScreen !== false,
    breakNotif: p.breakNotif !== false
  }
}
