import type { ProcAction, ProcInfo } from './types'

// Aturan safety #3: jangan pernah membunuh proses sistem.
// Urutan keputusan:
//   1. Proses milik app sendiri → allow
//   2. Allowlist proses kritis Windows (berdasarkan nama) → allow, tidak disentuh
//   3. Apa pun di dalam folder Windows (System32, SysWOW64, SystemApps, WinSxS, ...) → TIDAK PERNAH
//      dibunuh. Kalau namanya ada di daftar "jendela sistem pengalih" (notepad, cmd, regedit, ...) dan
//      jendelanya terlihat → jendelanya disembunyikan/ditutup (WM_CLOSE), bukan prosesnya.
//   4. App diizinkan (katalog Office/Notepad/... + tambahan pengguna) → allow (dicek sebelum aturan 3)
//   5. Blocklist pengalih → kill
//   6. Punya jendela terlihat & tidak di allowlist → kill
//   7. Selain itu (proses latar tanpa jendela) → allow

export const CRITICAL_PROCESSES = [
  'system', 'idle', 'registry', 'secure system', 'memory compression', 'smss.exe', 'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe', 'lsass.exe', 'lsaiso.exe',
  'svchost.exe', 'dwm.exe', 'fontdrvhost.exe', 'audiodg.exe', 'ctfmon.exe', 'explorer.exe', 'sihost.exe', 'taskhostw.exe', 'runtimebroker.exe', 'searchhost.exe', 'searchapp.exe', 'searchui.exe',
  'startmenuexperiencehost.exe', 'shellexperiencehost.exe', 'textinputhost.exe', 'lockapp.exe', 'logonui.exe', 'conhost.exe', 'dllhost.exe', 'spoolsv.exe', 'wudfhost.exe',
  'securityhealthservice.exe', 'securityhealthsystray.exe', 'msmpeng.exe', 'nissrv.exe', 'mpdefendercoreservice.exe', 'smartscreen.exe', 'applicationframehost.exe',
  'systemsettingsbroker.exe', 'useroobebroker.exe', 'widgets.exe', 'widgetservice.exe', 'phoneexperiencehost.exe', 'searchindexer.exe', 'wlanext.exe', 'dashost.exe', 'atieclxx.exe'
]

/** Proses latar pihak ketiga yang wajar punya jendela overlay/tray, tidak dihentikan. */
export const TRUSTED_BACKGROUND = [
  'nvcontainer.exe', 'nvidia overlay.exe', 'nvidia share.exe', 'nvidia app.exe', 'nvsphelper64.exe', 'nvdisplay.container.exe', 'rtkauduservice64.exe', 'realtekaudioservice.exe',
  'igfxem.exe', 'igfxtray.exe', 'onedrive.exe', 'msedgewebview2.exe', 'powertoys.exe', 'asus_framework.exe', 'armourycrate.usersessionhelper.exe', 'lenovovantage.exe',
  'synaptics.exe', 'syntpenh.exe', 'etdctrl.exe', 'avastui.exe', 'mbam.exe', 'crossdeviceresume.exe'
]

/** Proses di folder Windows yang jendelanya boleh disembunyikan (prosesnya tidak dibunuh). */
export const SYSTEM_WINDOW_DISTRACTORS = [
  'notepad.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'regedit.exe', 'mmc.exe', 'taskmgr.exe', 'control.exe', 'systemsettings.exe', 'mspaint.exe', 'write.exe',
  'wordpad.exe', 'magnify.exe', 'snippingtool.exe', 'calc.exe', 'resmon.exe', 'perfmon.exe', 'msinfo32.exe', 'charmap.exe', 'osk.exe', 'wscript.exe', 'mshta.exe'
]

/** Kelas jendela explorer.exe yang merupakan File Explorer (boleh ditutup, explorer tetap hidup). */
export const EXPLORER_DISTRACTOR_CLASSES = ['CabinetWClass', 'ExploreWClass']

export const DISTRACTOR_BLOCKLIST = [
  // browser eksternal
  'chrome.exe', 'msedge.exe', 'firefox.exe', 'opera.exe', 'opera_gx.exe', 'brave.exe', 'vivaldi.exe', 'iexplore.exe', 'tor.exe', 'yandex.exe', 'arc.exe', 'waterfox.exe', 'librewolf.exe', 'thorium.exe', 'ucbrowser.exe',
  // chat & sosial
  'discord.exe', 'discordptb.exe', 'discordcanary.exe', 'telegram.exe', 'whatsapp.exe', 'whatsapp.root.exe', 'line.exe', 'signal.exe', 'slack.exe', 'skype.exe', 'teams.exe', 'ms-teams.exe', 'messenger.exe', 'instagram.exe', 'tiktok.exe',
  // game & launcher
  'steam.exe', 'steamwebhelper.exe', 'epicgameslauncher.exe', 'battle.net.exe', 'riotclientservices.exe', 'riotclientux.exe', 'leagueclient.exe', 'origin.exe', 'eadesktop.exe', 'upc.exe', 'ubisoftconnect.exe', 'gog galaxy.exe', 'galaxyclient.exe', 'xboxapp.exe', 'xboxpcapp.exe', 'gamebar.exe', 'minecraft.exe', 'minecraftlauncher.exe', 'robloxplayerbeta.exe', 'garena.exe', 'bluestacks.exe', 'hd-player.exe', 'ldplayer.exe', 'dnplayer.exe', 'noxplayer.exe', 'memu.exe',
  // media & lain-lain
  'vlc.exe', 'potplayermini64.exe', 'mpc-hc64.exe', 'netflix.exe', 'notepad++.exe', 'code.exe', 'wordpad.exe', 'qbittorrent.exe', 'utorrent.exe', 'bittorrent.exe', 'obs64.exe', 'anydesk.exe', 'teamviewer.exe', 'windowsterminal.exe', 'wt.exe', 'processhacker.exe', 'systeminformer.exe', 'procexp.exe', 'procexp64.exe'
]

export interface PolicyCtx {
  selfPids: Set<number>
  /** Nama proses (huruf kecil) app yang diizinkan: katalog aktif + tambahan pengguna. */
  allowApps: string[]
  /** File Explorer diizinkan (jendela CabinetWClass tidak disembunyikan). */
  allowExplorer?: boolean
  windowsDir: string
}

export function isUnderWindowsDir(path: string, windowsDir: string): boolean {
  if (!path) return false
  const p = path.replace(/\//g, '\\').toLowerCase()
  const w = windowsDir.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  return p.startsWith(w + '\\')
}

export function decideProcess(proc: ProcInfo, ctx: PolicyCtx): { action: ProcAction; reason: string } {
  const name = proc.name.toLowerCase()
  if (ctx.selfPids.has(proc.pid)) return { action: 'allow', reason: 'proses aplikasi ini' }
  if (proc.pid <= 4) return { action: 'allow', reason: 'proses kernel' }
  if (CRITICAL_PROCESSES.includes(name)) {
    if (name === 'explorer.exe' && !ctx.allowExplorer && proc.hasWindow && proc.windowClass && EXPLORER_DISTRACTOR_CLASSES.includes(proc.windowClass)) {
      return { action: 'hide-window', reason: 'jendela File Explorer' }
    }
    return { action: 'allow', reason: 'proses kritis Windows' }
  }
  // Tanpa path (akses ditolak) dianggap bisa saja proses sistem: jangan dibunuh.
  if (!proc.path) return { action: 'allow', reason: 'path tidak terbaca (dianggap sistem)' }
  // App yang diizinkan diperiksa sebelum aturan folder Windows (mis. notepad.exe, mspaint.exe).
  if (ctx.allowApps.some((a) => a.toLowerCase() === name)) return { action: 'allow', reason: 'app diizinkan' }
  if (isUnderWindowsDir(proc.path, ctx.windowsDir)) {
    if (proc.hasWindow && SYSTEM_WINDOW_DISTRACTORS.includes(name)) return { action: 'hide-window', reason: 'jendela sistem pengalih (proses tidak dibunuh)' }
    return { action: 'allow', reason: 'berada di folder Windows' }
  }
  if (TRUSTED_BACKGROUND.includes(name)) return { action: 'allow', reason: 'proses latar tepercaya' }
  if (DISTRACTOR_BLOCKLIST.includes(name)) return { action: 'kill', reason: 'blocklist pengalih' }
  if (proc.hasWindow) return { action: 'kill', reason: 'jendela terlihat di luar allowlist' }
  return { action: 'allow', reason: 'proses latar tanpa jendela' }
}
