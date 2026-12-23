// Katalog app Windows yang boleh dipakai selama sesi (selain jendela Lockd sendiri).
// Setiap app bisa dimatikan di Pengaturan ("App diizinkan"). Mematikan = pengetatan (langsung),
// menyalakan kembali = pelonggaran (menunggu 6 jam).

import { t } from './i18n'
import { PROFILE } from './profile'

export type AppCategory = 'office' | 'tools' | 'media' | 'chat'

export type LaunchSpec =
  /** exe biasa; kandidat path (pakai %VAR%) dan/atau nama di registry App Paths.
   *  `args` ikut dikirim saat membuka (mis. profil terpisah); `requires` = folder yang harus
   *  ada agar app dianggap terpasang. */
  | { kind: 'exe'; appPaths?: string; candidates: string[]; args?: string[]; requires?: string }
  /** App paket (Store), dibuka lewat shell:AppsFolder\<AUMID>. `candidates`: exe pengganti bila paketnya tidak ada
   *  (Windows 10 masih memakai Paint, Snipping Tool, dan di edisi LTSC juga Kalkulator versi lama di System32). */
  | { kind: 'aumid'; aumid: string; probe: string; candidates?: string[] }
  | { kind: 'explorer' }

export interface CatalogApp {
  id: string
  name: string
  desc: string
  category: AppCategory
  /** Nama proses (huruf kecil) yang dianggap bagian app ini. */
  exes: string[]
  /** Proses pendamping tanpa jendela utama (boleh hidup, tidak dimunculkan di dock). */
  helpers?: string[]
  launch: LaunchSpec
  /** Warna aksen ikon cadangan bila ikon exe tidak terbaca. */
  color: string
  /** File ikon (.ico/.png, pakai %VAR%) untuk ubin; dipakai bila ada. */
  iconFiles?: string[]
}

const OFFICE_HELPERS = ['officeclicktorun.exe', 'officec2rclient.exe', 'msoia.exe', 'msoasb.exe', 'msosync.exe', 'msotd.exe', 'ai.exe', 'sdxhelper.exe', 'excelcnv.exe', 'msoadfsb.exe', 'ocpubmgr.exe', 'filecoauth.exe', 'onenotem.exe', 'onenoteim.exe', 'msoev.exe', 'lync.exe']

const office = (id: string, name: string, desc: string, exe: string, color: string, extra: string[] = []): CatalogApp => ({
  id,
  name,
  desc,
  category: 'office',
  exes: [exe.toLowerCase(), ...extra],
  helpers: OFFICE_HELPERS,
  launch: {
    kind: 'exe',
    appPaths: exe,
    candidates: [`%ProgramFiles%\\Microsoft Office\\root\\Office16\\${exe}`, `%ProgramFiles(x86)%\\Microsoft Office\\root\\Office16\\${exe}`]
  },
  color
})

const BUILTIN_APPS: CatalogApp[] = [
  office('word', 'Word', t('Menulis esai & catatan'), 'WINWORD.EXE', '#2b579a'),
  office('excel', 'Excel', t('Tabel & data'), 'EXCEL.EXE', '#217346'),
  office('powerpoint', 'PowerPoint', t('Slide & kartu belajar'), 'POWERPNT.EXE', '#d24726'),
  office('onenote', 'OneNote', t('Buku catatan'), 'ONENOTE.EXE', '#7719aa'),
  office('outlook', 'Outlook', 'Email', 'OUTLOOK.EXE', '#0078d4', ['olk.exe']),
  office('access', 'Access', t('Basis data'), 'MSACCESS.EXE', '#a4373a'),
  {
    id: 'notepad',
    name: 'Notepad',
    desc: t('Teks cepat'),
    category: 'tools',
    exes: ['notepad.exe'],
    launch: { kind: 'exe', candidates: ['%SystemRoot%\\notepad.exe'] },
    color: '#3b82f6'
  },
  {
    id: 'explorer',
    name: 'File Explorer',
    desc: t('Semua file & folder'),
    category: 'tools',
    exes: ['explorer.exe'],
    launch: { kind: 'explorer' },
    color: '#eab308'
  },
  {
    id: 'calculator',
    name: t('Kalkulator'),
    desc: t('Hitung cepat'),
    category: 'tools',
    exes: ['calculatorapp.exe', 'calculator.exe', 'win32calc.exe'],
    launch: { kind: 'aumid', aumid: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App', probe: 'Microsoft.WindowsCalculator', candidates: ['%SystemRoot%\\System32\\win32calc.exe'] },
    color: '#64748b'
  },
  {
    id: 'paint',
    name: 'Paint',
    desc: t('Sketsa diagram'),
    category: 'tools',
    exes: ['mspaint.exe'],
    launch: { kind: 'aumid', aumid: 'Microsoft.Paint_8wekyb3d8bbwe!App', probe: 'Microsoft.Paint', candidates: ['%SystemRoot%\\System32\\mspaint.exe'] },
    color: '#0ea5e9'
  },
  {
    id: 'photos',
    name: t('Foto'),
    desc: t('Lihat gambar'),
    category: 'tools',
    exes: ['photos.exe', 'microsoft.photos.exe'],
    launch: { kind: 'aumid', aumid: 'Microsoft.Windows.Photos_8wekyb3d8bbwe!App', probe: 'Microsoft.Windows.Photos' },
    color: '#8b5cf6'
  },
  {
    id: 'snipping',
    name: 'Snipping Tool',
    desc: t('Screenshot & rekam layar'),
    category: 'tools',
    // Overlay Win+Shift+S / PrintScreen dijalankan SnippingTool.exe sendiri (versi lama: ScreenClippingHost.exe).
    exes: ['snippingtool.exe', 'screenclippinghost.exe', 'screensketch.exe'],
    launch: { kind: 'aumid', aumid: 'Microsoft.ScreenSketch_8wekyb3d8bbwe!App', probe: 'Microsoft.ScreenSketch', candidates: ['%SystemRoot%\\System32\\SnippingTool.exe'] },
    color: '#0f766e'
  },
  {
    id: 'gamebar',
    name: 'Xbox Game Bar',
    desc: t('Rekam & screenshot (Win+G)'),
    category: 'tools',
    exes: ['gamebar.exe', 'gamebarftserver.exe', 'xboxgamebarwidgets.exe', 'gamebarelevatedft_alias.exe'],
    helpers: ['gamebarpresencewriter.exe', 'broadcastdvrserver.exe', 'xboxservice.exe'],
    launch: { kind: 'aumid', aumid: 'Microsoft.XboxGamingOverlay_8wekyb3d8bbwe!App', probe: 'Microsoft.XboxGamingOverlay' },
    color: '#107c10'
  },
  {
    id: 'settings',
    name: t('Pengaturan Windows'),
    desc: t('Wi-Fi, suara, layar, Bluetooth'),
    category: 'tools',
    exes: ['systemsettings.exe'],
    helpers: ['systemsettingsbroker.exe', 'systemsettingsadminflows.exe'],
    launch: {
      kind: 'aumid',
      aumid: 'windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel',
      probe: 'windows.immersivecontrolpanel'
    },
    color: '#475569'
  },
  {
    id: 'claude',
    name: 'Claude',
    desc: t('Asisten AI'),
    category: 'chat',
    exes: ['claude.exe'],
    helpers: ['claude-ssh-proxy.exe', 'claude-ssh-askpass.exe', 'claude-make-data-folder.exe'],
    launch: { kind: 'aumid', aumid: 'Claude_pzs8sxrjxfjjc!Claude', probe: 'Claude' },
    color: '#d97757'
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    desc: t('Chat & grup belajar'),
    category: 'chat',
    // WhatsApp Desktop baru = WhatsApp.Root.exe + WebView2 (msedgewebview2 sudah proses latar tepercaya).
    exes: ['whatsapp.root.exe', 'whatsapp.exe'],
    launch: { kind: 'aumid', aumid: '5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App', probe: '5319275A.WhatsAppDesktop' },
    color: '#25d366'
  },
  {
    id: 'zoom',
    name: 'Zoom',
    desc: t('Kelas online'),
    category: 'media',
    exes: ['zoom.exe'],
    helpers: ['zoomwebview.exe', 'cpthost.exe', 'aomhost64.exe', 'zwebview2agent.exe'],
    launch: { kind: 'exe', candidates: ['%APPDATA%\\Zoom\\bin\\Zoom.exe', '%ProgramFiles%\\Zoom\\bin\\Zoom.exe'] },
    color: '#2d8cff'
  },
  {
    id: 'spotify',
    name: 'Spotify',
    desc: t('Musik fokus'),
    category: 'media',
    exes: ['spotify.exe'],
    launch: { kind: 'exe', candidates: ['%APPDATA%\\Spotify\\Spotify.exe', '%LOCALAPPDATA%\\Microsoft\\WindowsApps\\Spotify.exe'] },
    color: '#1db954'
  }
]

/** Katalog bawaan + app dari profil (apps.extra), dikurangi apps.hide; keterangan bisa diganti lewat apps.desc. */
export const APP_CATALOG: CatalogApp[] = [...BUILTIN_APPS, ...(PROFILE.apps.extra as unknown as CatalogApp[])]
  .filter((a, i, all) => !PROFILE.apps.hide.includes(a.id) && all.findIndex((b) => b.id === a.id) === i)
  .map((a) => ({ ...a, category: a.category ?? 'tools', color: a.color ?? '#475569', desc: PROFILE.apps.desc[a.id] ?? a.desc ?? '' }))

/** App yang mati sejak awal (bisa dinyalakan di Pengaturan setelah cooldown). */
export const DEFAULT_DISABLED_APPS: string[] = PROFILE.apps.off.filter((id) => APP_CATALOG.some((a) => a.id === id))

/** Proses sistem yang boleh berada di depan karena merupakan dialog milik app yang diizinkan. */
export const FOREGROUND_DIALOG_HOSTS = [
  'microsoft.aad.brokerplugin.exe', // login akun Microsoft (Office)
  'credentialuibroker.exe',
  'pickerhost.exe', // dialog buka/simpan file app paket
  'splwow64.exe', // cetak
  'werfault.exe',
  'openwith.exe',
  'filepicker.exe',
  'textinputhost.exe', // panel emoji (Win+.), riwayat clipboard (Win+V), dikte suara (Win+H)
  'windowsinternal.composableshell.experiences.textinput.inputapp.exe', // panel yang sama di Windows 10 lama (1809-1909)
  'shellhost.exe' // Pengaturan cepat (Win+A): Wi-Fi, Bluetooth, volume, kecerahan
]

/** Di Windows 10 panel Win+A (Action Center: Wi-Fi, volume, kecerahan) milik proses ini; di Windows 11 milik shellhost.exe. */
export const WIN10_QUICK_PANEL = 'shellexperiencehost.exe'

/** Kelas jendela explorer.exe yang BUKAN bagian File Explorer (shell, taskbar, desktop). */
export const EXPLORER_SHELL_CLASSES = ['Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Progman', 'WorkerW', 'NotifyIconOverflowWindow', 'TopLevelWindowForOverflowXamlIsland', 'Shell_InputSwitchTopLevelWindow']

/** Lokasi shell yang diblokir di File Explorer (Control Panel & variannya). */
export const BLOCKED_EXPLORER_LOCATIONS = [
  '::{26EE0668-A00A-44D7-9371-BEB064C98683}', // Control Panel
  '::{21EC2020-3AEA-1069-A2DD-08002B30309D}', // Control Panel (klasik)
  '::{ED7BA470-8E54-465E-825C-99712043E01C}', // "God mode"
  '::{BB06C0E4-D293-4F75-8A90-CB05B6477EEE}', // System
  '::{7B81BE6A-CE2B-4676-A29E-EB907A5126C5}' // Programs and Features
]

export function isBlockedExplorerLocation(path: string): boolean {
  const p = (path || '').toUpperCase()
  return BLOCKED_EXPLORER_LOCATIONS.some((g) => p.includes(g.toUpperCase()))
}

export function enabledApps(disabled: string[]): CatalogApp[] {
  return APP_CATALOG.filter((a) => !disabled.includes(a.id))
}

/** Nama proses (huruf kecil) yang diizinkan selama sesi untuk daftar app aktif + tambahan pengguna. */
export function allowedProcessNames(disabled: string[], extra: string[] = []): string[] {
  const out = new Set<string>()
  for (const a of enabledApps(disabled)) {
    for (const e of a.exes) out.add(e)
    for (const e of a.helpers ?? []) out.add(e)
  }
  for (const e of extra) out.add(e.toLowerCase())
  return [...out]
}

export function appForExe(exe: string, disabled: string[] = []): CatalogApp | null {
  const e = exe.toLowerCase()
  return enabledApps(disabled).find((a) => a.exes.includes(e)) ?? null
}
