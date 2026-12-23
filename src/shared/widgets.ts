import { t } from './i18n'
import { on } from './profile'
import type { FeatureId } from './profileCore'

// ---------- Widget Dashboard ----------
// Katalog dan aturan susunannya. Gambarnya di renderer/src/widgets/.

/** Ukuran kolom × baris di petak 4 kolom. */
export type WidgetSize = '1x1' | '2x1' | '2x2' | '1x2' | '4x1' | '4x2'
export interface WidgetDef {
  id: string
  label: string
  desc: string
  icon: string
  group: 'progres' | 'belajar' | 'alat'
  sizes: WidgetSize[]
  need?: FeatureId
}
export interface WidgetItem {
  id: string
  size: WidgetSize
}

const W = (id: string, group: WidgetDef['group'], icon: string, label: string, desc: string, sizes: WidgetSize[], need?: FeatureId): WidgetDef => ({ id, group, icon, label, desc, sizes, need })

export const WIDGETS: WidgetDef[] = [
  W('hari', 'progres', 'target', t('Hari ini'), t('Target menit harian dan tombol mulai'), ['2x2', '2x1', '1x2']),
  W('misi', 'progres', 'clipboard', t('Misi harian'), t('Tiga misi kecil tiap hari plus peti hadiahnya'), ['2x2', '1x2']),
  W('benteng', 'progres', 'landmark', t('Bentengku'), t('Benteng yang makin besar dari jam belajarmu'), ['2x2', '1x2', '1x1']),
  W('level', 'progres', 'trophy', t('Level & XP'), t('Levelmu sekarang dan jarak ke level berikutnya'), ['1x1', '2x1']),
  W('streak', 'progres', 'flame', t('Streak'), t('Berapa hari berturut-turut kamu belajar, plus pelindungnya'), ['1x1', '2x1']),
  W('minggu', 'progres', 'chart', t('7 hari terakhir'), t('Menit belajar per hari'), ['2x2', '2x1']),
  W('aktivitas', 'progres', 'calendar', t('Peta aktivitas'), t('Aktivitasmu 12 minggu terakhir'), ['2x2', '4x2'], 'activity'),
  W('subjek', 'progres', 'sliders', t('Waktu per pelajaran'), t('Jam belajarmu kepakai buat apa aja, minggu ini dan totalnya'), ['2x2', '1x2'], 'activity'),
  W('lencana', 'progres', 'graduation', t('Badge'), t('Badge terbaru dan yang paling dekat'), ['2x1', '2x2']),
  W('ulasan', 'belajar', 'brain', t('Review hari ini'), t('Kartu yang waktunya diulang'), ['1x1', '2x1'], 'review'),
  W('kilat', 'belajar', 'zap', t('Blitz'), t('Satu ronde kartu cepat, langsung main'), ['1x1', '2x1'], 'review'),
  W('materi', 'belajar', 'book', t('Lanjutkan materi'), t('Materi yang terakhir kamu buka'), ['2x2', '2x1'], 'library'),
  W('ujian', 'belajar', 'calendar', t('Hitung mundur'), t('Berapa hari lagi ke ujian'), ['1x1', '2x1'], 'countdown'),
  W('nilai', 'belajar', 'chart', t('Nilai & target'), t('Perkiraan nilai dan jarak ke target'), ['1x1', '2x1'], 'scores'),
  W('pola', 'belajar', 'lightbulb', t('Pola kesalahan'), t('Kesalahan yang paling sering keulang'), ['1x1', '2x1'], 'errorLog'),
  W('tugas', 'belajar', 'list', t('Tugas'), t('Daftar tugas yang bisa langsung dicentang'), ['2x2', '1x2']),
  W('sesi', 'belajar', 'clock', t('Sesi terbaru'), t('Riwayat sesi dan pelanggaran terakhir'), ['2x2', '2x1']),
  W('timer', 'alat', 'timer', t('Pomodoro mini'), t('Timer fokus tanpa pindah layar'), ['1x1', '2x1'], 'timer'),
  W('suara', 'alat', 'headphones', t('Suara fokus'), t('Hujan, ombak, api unggun, dan white noise'), ['1x1', '2x1']),
  W('catatan', 'alat', 'pen', t('Catatan cepat'), t('Tulis sekarang, otomatis tersimpan'), ['2x2', '1x2', '2x1'], 'notes'),
  W('tautan', 'alat', 'globe', t('Link cepat'), t('Situs belajar yang diizinkan'), ['2x1', '2x2'], 'browser'),
  W('jam', 'alat', 'clock', t('Jam & tanggal'), t('Jam besar yang simpel'), ['1x1', '2x1'])
]
const BY_ID = new Map(WIDGETS.map((w) => [w.id, w]))
export const widgetDef = (id: string): WidgetDef | undefined => BY_ID.get(id)
export const widgetOn = (w: WidgetDef): boolean => !w.need || on(w.need)

const L = (s: string): WidgetItem[] => s.split(' ').map((x) => ({ id: x.split(':')[0], size: x.split(':')[1] as WidgetSize }))

export const LAYOUT_PRESETS: Array<{ id: string; label: string; desc: string; items: WidgetItem[] }> = [
  { id: 'seimbang', label: t('Seimbang'), desc: t('Semuanya ada, sedikit-sedikit'), items: L('hari:2x2 misi:2x2 streak:1x1 level:1x1 ulasan:1x1 kilat:1x1 minggu:2x2 benteng:2x2 tugas:2x2 materi:2x2') },
  { id: 'fokus', label: t('Fokus'), desc: t('Cuma yang dipakai pas belajar'), items: L('hari:2x2 timer:1x1 suara:1x1 tugas:2x2 materi:2x2 ulasan:1x1 kilat:1x1') },
  { id: 'ujian', label: t('Ujian'), desc: t('Tanggal, nilai, dan pola kesalahan'), items: L('hari:2x2 ujian:1x1 nilai:1x1 ulasan:1x1 pola:1x1 minggu:2x2 subjek:2x2 misi:2x2 materi:2x2') },
  { id: 'lengkap', label: t('Lengkap'), desc: t('Semua progres di satu layar'), items: L('hari:2x2 misi:2x2 streak:1x1 level:1x1 ulasan:1x1 kilat:1x1 minggu:2x2 benteng:2x2 aktivitas:2x2 subjek:2x2 ujian:1x1 nilai:1x1 pola:1x1 timer:1x1 tugas:2x2 materi:2x2 lencana:2x1 suara:2x1 sesi:2x2 catatan:2x2') },
  { id: 'minimal', label: t('Minimalis'), desc: t('Simpel, cuma satu baris'), items: L('hari:2x1 streak:1x1 kilat:1x1') }
]
export const DEFAULT_LAYOUT = LAYOUT_PRESETS[0].items

/** Bersihkan susunan dari penyimpanan: id tak dikenal, kembar, dan ukuran yang tidak didukung dibuang atau dibetulkan. */
export function normalizeLayout(raw: unknown): WidgetItem[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUT
  const seen = new Set<string>()
  const out: WidgetItem[] = []
  for (const x of raw as Array<Partial<WidgetItem>>) {
    const d = BY_ID.get(String(x?.id))
    if (!d || seen.has(d.id)) continue
    seen.add(d.id)
    out.push({ id: d.id, size: d.sizes.includes(x.size as WidgetSize) ? (x.size as WidgetSize) : d.sizes[0] })
  }
  return out
}

/** Pindahkan widget ke posisi lain di dalam urutan. */
export function moveWidget(items: WidgetItem[], id: string, to: number): WidgetItem[] {
  const from = items.findIndex((i) => i.id === id)
  if (from < 0) return items
  const rest = items.filter((i) => i.id !== id)
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, items[from])
  return rest
}
