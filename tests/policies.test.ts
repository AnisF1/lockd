import { describe, expect, it } from 'vitest'
import { DEFAULT_ALLOW_DOMAINS, evaluateUrl, mediaAllowed, screenShareAllowed } from '../src/shared/urlPolicy'
import { allowedProcessNames, appForExe, isBlockedExplorerLocation } from '../src/shared/appCatalog'
import { foregroundVerdict, pushTarget, switchable, zoneRect, SNAP_LAYOUTS, type WinInfo } from '../src/shared/windowPolicy'
import { downloadAllowed, safeDownloadPath } from '../src/main/web/webFilter'
import { tempDir } from './helpers'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { channelAllowed, DEFAULT_CHANNELS, extractVideoId, parseChannelIdFromWatchHtml } from '../src/shared/youtube'
import { decideProcess } from '../src/shared/processPolicy'
import { classifyChange } from '../src/shared/settings'

const A = DEFAULT_ALLOW_DOMAINS
/** Allowlist tanpa Google (perilaku lama, mis. setelah pengguna menghapus google.com). */
const NO_GOOGLE = A.filter((d) => d !== 'google.com')
describe('filter domain', () => {
  it('allowlist boleh, subdomain juga', () => {
    expect(evaluateUrl('https://engnovate.com/ielts-reading-tests/', 'mainFrame', A).action).toBe('allow')
    expect(evaluateUrl('https://takeielts.britishcouncil.org/x', 'mainFrame', A).action).toBe('allow')
    expect(evaluateUrl('https://claude.ai/new', 'mainFrame', A).action).toBe('allow')
  })
  it('hard block menang, termasuk subresource dan subdomain', () => {
    for (const u of ['https://www.tiktok.com/', 'https://tiktok.com/@x', 'https://m.facebook.com', 'https://x.com/home', 'https://old.reddit.com/r/ielts', 'https://www.netflix.com', 'https://discord.com/app', 'https://www.twitch.tv', 'https://poki.com'])
      expect(evaluateUrl(u, 'mainFrame', [...A, 'tiktok.com', 'reddit.com']).action).toBe('block')
    expect(evaluateUrl('https://p16-sign.tiktokcdn.com/a.jpg', 'other', A).action).toBe('block')
  })
  it('bukan allowlist → blokir; host mirip tidak lolos', () => {
    expect(evaluateUrl('https://google.com/search?q=game', 'mainFrame', NO_GOOGLE).action).toBe('block')
    expect(evaluateUrl('https://ielts.org.evil.com/', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://notclaude.ai/', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://box.com/', 'mainFrame', A).action).toBe('block')
  })
  it('skema berbahaya diblokir', () => {
    expect(evaluateUrl('file:///C:/Windows/', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('chrome://settings', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('data:text/html,hi', 'mainFrame', A).action).toBe('block')
  })
  it('tanpa google.com di allowlist: hanya path login yang dibutuhkan claude.ai', () => {
    const G = NO_GOOGLE
    expect(evaluateUrl('https://accounts.google.com/o/oauth2/v2/auth?client_id=x', 'mainFrame', G).action).toBe('allow')
    expect(evaluateUrl('https://accounts.google.com/v3/signin/identifier', 'mainFrame', G).action).toBe('allow')
    expect(evaluateUrl('https://accounts.google.com/b/0/ManageAccount', 'mainFrame', G).action).toBe('block')
    expect(evaluateUrl('https://mail.google.com/', 'mainFrame', G).action).toBe('block')
  })
  it('Google sangat terbatas: Search web (SafeSearch), Gmail, Akun, Docs, Drive, Translate', () => {
    for (const u of ['https://mail.google.com/mail/u/0/', 'https://accounts.google.com/b/0/ManageAccount', 'https://myaccount.google.com/', 'https://docs.google.com/document/d/x/edit', 'https://drive.google.com/drive/my-drive', 'https://translate.google.com/?sl=en&tl=id', 'https://www.google.com/', 'https://www.google.com/search?q=ielts+band+7&safe=active', 'https://www.google.com/url?q=https://ielts.org', 'https://accounts.youtube.com/accounts/SetSID', 'https://mail-attachment.googleusercontent.com/x'])
      expect(evaluateUrl(u, 'mainFrame', A).action, u).toBe('allow')
    expect(evaluateUrl('https://workspace.google.com/intl/en-US/gmail/', 'mainFrame', A).action).toBe('redirect')
    expect(evaluateUrl('https://workspace.google.com/pricing', 'mainFrame', A).action).toBe('block')
    // SafeSearch dipaksa
    expect(evaluateUrl('https://www.google.com/search?q=ielts', 'mainFrame', A)).toEqual({ action: 'redirect', to: 'https://www.google.com/search?q=ielts&safe=active' })
    // tab belanja/video pendek & layanan lain diblokir (gambar, video, berita, mode AI diizinkan, lihat test di bawah)
    for (const u of ['https://www.google.com/search?q=x&tbm=shop&safe=active', 'https://www.google.com/search?q=x&udm=39&safe=active', 'https://www.google.com/search?q=x&udm=28&safe=active', 'https://www.google.com/maps', 'https://news.google.com/', 'https://chat.google.com/', 'https://play.google.com/store', 'https://photos.google.com/', 'https://mail.google.com/chat/u/0/', 'https://calendar.google.com/', 'https://sites.google.com/view/x'])
      expect(evaluateUrl(u, 'mainFrame', A).action, u).toBe('block')
    // chat juga diblokir sebagai frame/sub-resource (panel chat di Gmail)
    expect(evaluateUrl('https://chat.google.com/u/0/frame', 'subFrame', A).action).toBe('block')
    expect(evaluateUrl('https://ogs.google.com/widget/app', 'subFrame', A).action).toBe('allow')
  })
  it('Gemini, Meet, dan Translate dibuka; kamera/mikrofon hanya untuk yang perlu', () => {
    for (const u of ['https://gemini.google.com/app', 'https://meet.google.com/abc-defg-hij', 'https://meet.google.com/', 'https://translate.google.com/?sl=en&tl=id', 'https://mail.google.com/mail/u/0/#calls'])
      expect(evaluateUrl(u, 'mainFrame', A).action, u).toBe('allow')
    expect(evaluateUrl('https://apps.google.com/meet/', 'mainFrame', A).action).toBe('redirect')
    expect(evaluateUrl('https://apps.google.com/intl/en/meet/pricing', 'mainFrame', A).action).toBe('block')
    expect(mediaAllowed('https://meet.google.com/abc-defg-hij', ['audio', 'video'])).toBe(true)
    expect(mediaAllowed('https://gemini.google.com/app', ['audio'])).toBe(true)
    expect(mediaAllowed('https://translate.google.com/', ['audio'])).toBe(true)
    // Kamera & mikrofon diizinkan untuk semua situs HTTPS (situs tetap dibatasi allowlist browser).
    for (const u of ['https://gemini.google.com/app', 'https://britishcouncil.gelielts.com/test', 'https://claude.ai/new', 'https://engnovate.com/speaking'])
      expect(mediaAllowed(u, ['audio', 'video']), u).toBe(true)
    for (const u of ['http://meet.google.com/', 'file:///C:/x.html', 'bukan url'])
      expect(mediaAllowed(u, ['audio']), u).toBe(false)
    expect(screenShareAllowed('https://meet.google.com/abc-defg-hij')).toBe(true)
    expect(screenShareAllowed('https://gemini.google.com/app')).toBe(false)
  })
  it('situs belajar baru di allowlist bawaan', () => {
    for (const u of ['https://www.ted.com/talks', 'https://en.wikipedia.org/wiki/IELTS', 'https://www.merriam-webster.com/', 'https://quizlet.com/', 'https://www.deepl.com/translator'])
      expect(evaluateUrl(u, 'mainFrame', A).action, u).toBe('allow')
  })
  it('YouTube: shorts diblokir, beranda dialihkan, watch dicek channel', () => {
    expect(evaluateUrl('https://www.youtube.com/shorts/abcdefghijk', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://www.youtube.com/@ieltsliz/shorts', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://www.youtube.com/', 'mainFrame', A)).toMatchObject({ action: 'redirect' })
    expect(evaluateUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'mainFrame', A)).toEqual({ action: 'check-video', videoId: 'dQw4w9WgXcQ' })
    expect(evaluateUrl('https://youtu.be/dQw4w9WgXcQ', 'mainFrame', A)).toEqual({ action: 'check-video', videoId: 'dQw4w9WgXcQ' })
    expect(evaluateUrl('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'subFrame', A)).toEqual({ action: 'check-video', videoId: 'dQw4w9WgXcQ' })
    expect(evaluateUrl('https://www.youtube.com/results?search_query=ielts', 'mainFrame', A).action).toBe('allow')
    expect(evaluateUrl('https://www.youtube.com/@ieltsadvantage', 'mainFrame', A)).toEqual({ action: 'check-channel', ref: '@ieltsadvantage' })
    expect(evaluateUrl('https://www.youtube.com/gaming', 'mainFrame', A).action).toBe('block')
  })
  it('frame iklan/pihak ketiga diblokir, recaptcha boleh', () => {
    expect(evaluateUrl('https://ads.doubleclick.net/x', 'subFrame', A).action).toBe('block')
    expect(evaluateUrl('https://www.google.com/recaptcha/api2/anchor', 'subFrame', A).action).toBe('allow')
  })
})

describe('YouTube channel', () => {
  it('video ID dan channel allowlist', () => {
    expect(extractVideoId('https://www.youtube.com/watch?v=abc_DEF-123&t=1')).toBe('abc_DEF-123')
    expect(extractVideoId('https://example.com/watch?v=abc_DEF-123')).toBeNull()
    expect(channelAllowed(DEFAULT_CHANNELS, { id: 'UCXg7gy4XmPZEGr4kumPNGyQ' })).toBe(true)
    expect(channelAllowed(DEFAULT_CHANNELS, { handle: '@IELTSLiz' })).toBe(true)
    expect(channelAllowed(DEFAULT_CHANNELS, { id: 'UC0000000000000000000000' })).toBe(false)
    expect(parseChannelIdFromWatchHtml('<meta itemprop="channelId" content="UCXg7gy4XmPZEGr4kumPNGyQ">')).toBe('UCXg7gy4XmPZEGr4kumPNGyQ')
  })
})

describe('kebijakan proses', () => {
  const ctx = { selfPids: new Set([100]), allowApps: ['zoom.exe', 'spotify.exe'], allowExplorer: false, windowsDir: 'C:\\Windows' }
  const p = (name: string, path: string, hasWindow = true, pid = 500, windowClass?: string) => ({ pid, name, path, hasWindow, windowClass })
  it('proses sistem tidak pernah dibunuh', () => {
    for (const n of ['csrss.exe', 'winlogon.exe', 'lsass.exe', 'dwm.exe', 'svchost.exe', 'services.exe', 'smss.exe', 'wininit.exe', 'audiodg.exe', 'ctfmon.exe'])
      expect(decideProcess(p(n, `C:\\Windows\\System32\\${n}`), ctx).action).toBe('allow')
    expect(decideProcess(p('whatever.exe', 'C:\\Windows\\System32\\whatever.exe'), ctx).action).toBe('allow')
    expect(decideProcess(p('chrome.exe', 'C:\\Windows\\System32\\chrome.exe'), ctx).action).not.toBe('kill')
    expect(decideProcess(p('unknown.exe', ''), ctx).action).toBe('allow')
  })
  it('jendela sistem pengalih hanya disembunyikan, prosesnya tidak dibunuh', () => {
    expect(decideProcess(p('notepad.exe', 'C:\\Windows\\System32\\notepad.exe'), ctx).action).toBe('hide-window')
    expect(decideProcess(p('cmd.exe', 'C:\\Windows\\System32\\cmd.exe'), ctx).action).toBe('hide-window')
    expect(decideProcess(p('explorer.exe', 'C:\\Windows\\explorer.exe', true, 9, 'CabinetWClass'), ctx).action).toBe('hide-window')
    expect(decideProcess(p('explorer.exe', 'C:\\Windows\\explorer.exe', true, 9, 'Shell_TrayWnd'), ctx).action).toBe('allow')
  })
  it('blocklist dan jendela asing dihentikan, allowlist dibiarkan', () => {
    expect(decideProcess(p('chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', false), ctx).action).toBe('kill')
    expect(decideProcess(p('Discord.exe', 'C:\\Users\\u\\AppData\\Local\\Discord\\Discord.exe', false), ctx).action).toBe('kill')
    expect(decideProcess(p('random.exe', 'D:\\Games\\random.exe', true), ctx).action).toBe('kill')
    expect(decideProcess(p('random.exe', 'D:\\Games\\random.exe', false), ctx).action).toBe('allow')
    expect(decideProcess(p('Zoom.exe', 'C:\\Users\\u\\AppData\\Roaming\\Zoom\\bin\\Zoom.exe'), ctx).action).toBe('allow')
    expect(decideProcess(p('electron.exe', 'X:\\app\\electron.exe', true, 100), ctx).action).toBe('allow')
  })
  it('app katalog (Office, Notepad, Explorer) diizinkan; yang dimatikan tidak', () => {
    const c2 = { ...ctx, allowApps: allowedProcessNames([]), allowExplorer: true }
    expect(decideProcess(p('WINWORD.EXE', 'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE'), c2).action).toBe('allow')
    expect(decideProcess(p('Notepad.exe', 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsNotepad_11\\Notepad\\Notepad.exe'), c2).action).toBe('allow')
    expect(decideProcess(p('notepad.exe', 'C:\\Windows\\System32\\notepad.exe'), c2).action).toBe('allow')
    expect(decideProcess(p('mspaint.exe', 'C:\\Program Files\\WindowsApps\\Microsoft.Paint\\PaintApp\\mspaint.exe'), c2).action).toBe('allow')
    expect(decideProcess(p('explorer.exe', 'C:\\Windows\\explorer.exe', true, 9, 'CabinetWClass'), c2).action).toBe('allow')
    // sistem pengalih tetap disembunyikan, browser lain tetap dihentikan
    expect(decideProcess(p('cmd.exe', 'C:\\Windows\\System32\\cmd.exe'), c2).action).toBe('hide-window')
    expect(decideProcess(p('chrome.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'), c2).action).toBe('kill')
    const c3 = { ...ctx, allowApps: allowedProcessNames(['word', 'explorer']), allowExplorer: false }
    expect(decideProcess(p('WINWORD.EXE', 'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE'), c3).action).toBe('kill')
    expect(decideProcess(p('explorer.exe', 'C:\\Windows\\explorer.exe', true, 9, 'CabinetWClass'), c3).action).toBe('hide-window')
    expect(appForExe('EXCEL.EXE')?.id).toBe('excel')
    expect(appForExe('olk.exe')?.id).toBe('outlook')
    expect(appForExe('SnippingTool.exe')?.id).toBe('snipping')
    expect(appForExe('GameBar.exe')?.id).toBe('gamebar')
    expect(appForExe('SystemSettings.exe')?.id).toBe('settings')
    // Pengaturan Windows ada di C:\Windows dan termasuk "jendela pengalih"; diizinkan bila app-nya aktif.
    expect(decideProcess(p('SystemSettings.exe', 'C:\\Windows\\ImmersiveControlPanel\\SystemSettings.exe'), c2).action).toBe('allow')
    expect(decideProcess(p('SystemSettings.exe', 'C:\\Windows\\ImmersiveControlPanel\\SystemSettings.exe'), { ...c2, allowApps: allowedProcessNames(['settings']) }).action).toBe('hide-window')
  })
})

describe('jendela di depan & dock', () => {
  const w = (o: Partial<WinInfo>): WinInfo => ({ hwnd: '1', pid: 50, rpid: 50, exe: 'x.exe', path: '', cls: 'X', title: 'T', min: false, max: false, x: 0, y: 0, w: 800, h: 600, ...o })
  const ctx = { selfPids: new Set([100]), allowed: allowedProcessNames([]), explorerAllowed: true }
  it('hanya Lockd, app diizinkan, dan File Explorer yang boleh di depan', () => {
    expect(foregroundVerdict(w({ pid: 100, rpid: 100, exe: 'electron.exe' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'WINWORD.EXE' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'explorer.exe', cls: 'CabinetWClass' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'explorer.exe', cls: 'Shell_TrayWnd' }), ctx)).toMatchObject({ allow: false, shell: true })
    expect(foregroundVerdict(w({ exe: 'explorer.exe', cls: 'CabinetWClass' }), { ...ctx, explorerAllowed: false }).allow).toBe(false)
    expect(foregroundVerdict(w({ exe: 'StartMenuExperienceHost.exe' }), ctx)).toMatchObject({ allow: false, shell: true })
    expect(foregroundVerdict(w({ exe: 'chrome.exe' }), ctx)).toMatchObject({ allow: false, shell: false })
    // Pengaturan Windows, Snipping Tool, Game Bar, panel emoji/clipboard diizinkan; bila app dimatikan tidak
    expect(foregroundVerdict(w({ exe: 'SystemSettings.exe', cls: 'ApplicationFrameWindow', rpid: 88 }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'SnippingTool.exe' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'GameBar.exe' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'TextInputHost.exe' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'SystemSettings.exe' }), { ...ctx, allowed: allowedProcessNames(['settings']) }).allow).toBe(false)
    expect(foregroundVerdict(w({ exe: 'GameBar.exe' }), { ...ctx, allowed: allowedProcessNames(['gamebar']) }).allow).toBe(false)
    // app UWP: ApplicationFrameHost tanpa pid asli → tidak diizinkan; dengan pid asli Kalkulator → boleh
    expect(foregroundVerdict(w({ exe: 'ApplicationFrameHost.exe', cls: 'ApplicationFrameWindow' }), ctx)).toMatchObject({ allow: false, pending: true })
    expect(foregroundVerdict(w({ exe: 'ShellHost.exe', title: 'Quick settings' }), ctx).allow).toBe(true)
    expect(foregroundVerdict(w({ exe: 'CalculatorApp.exe', rpid: 77, cls: 'ApplicationFrameWindow' }), ctx).allow).toBe(true)
    // dialog login Office
    expect(foregroundVerdict(w({ exe: 'Microsoft.AAD.BrokerPlugin.exe' }), ctx).allow).toBe(true)
  })
  it('dock hanya berisi jendela kerja (bukan dock/backdrop Lockd, bukan dialog, bukan tanpa judul)', () => {
    const list = [
      w({ hwnd: '10', pid: 100, rpid: 100, exe: 'electron.exe', title: 'IELTS Fortress' }),
      w({ hwnd: '11', pid: 100, rpid: 100, exe: 'electron.exe', title: '' }),
      w({ hwnd: '12', exe: 'WINWORD.EXE', title: 'Essay.docx - Word' }),
      w({ hwnd: '13', exe: 'chrome.exe', title: 'YouTube' }),
      w({ hwnd: '14', exe: 'credentialuibroker.exe', title: 'Masuk' }),
      w({ hwnd: '15', exe: 'notepad.exe', title: '' })
    ]
    expect(switchable(list, { ...ctx, selfHwnds: new Set(['10']) }).map((x) => x.hwnd)).toEqual(['10', '12'])
  })
  it('Lockd yang dikecilkan pengguna tidak dimunculkan lagi hanya karena desktop terlihat', () => {
    const o = { shell: true, main: '1', mainMin: true, last: '1', open: [{ hwnd: '1', min: true }] }
    expect(pushTarget(o)).toEqual({ to: 'desktop' })
    // daftar jendela yang terlambat (belum tahu Lockd dikecilkan) tidak mengubahnya
    expect(pushTarget({ ...o, open: [{ hwnd: '1', min: false }] })).toEqual({ to: 'desktop' })
    // Lockd tidak dikecilkan, atau yang di depan app terlarang: tetap kembali ke Lockd
    expect(pushTarget({ ...o, mainMin: false, last: null })).toEqual({ to: 'main' })
    expect(pushTarget({ ...o, shell: false })).toEqual({ to: 'main' })
    // app yang terakhir dipakai masih terbuka: kembali ke app itu
    expect(pushTarget({ ...o, last: '2', open: [{ hwnd: '2', min: false }] })).toEqual({ to: 'window', hwnd: '2' })
    expect(pushTarget({ ...o, last: '2', open: [{ hwnd: '2', min: true }] })).toEqual({ to: 'desktop' })
  })
  it('zona tata letak rapat tanpa celah', () => {
    const area = { x: 0, y: 0, width: 1537, height: 912 }
    for (const l of SNAP_LAYOUTS) {
      const total = l.zones.reduce((s, z) => s + zoneRect(area, z).width * zoneRect(area, z).height, 0)
      expect(total, l.id).toBe(area.width * area.height)
    }
    const [a, b] = SNAP_LAYOUTS[0].zones.map((z) => zoneRect(area, z))
    expect(a.x + a.width).toBe(b.x)
  })
  it('Control Panel di File Explorer dikenali', () => {
    expect(isBlockedExplorerLocation('::{26EE0668-A00A-44D7-9371-BEB064C98683}\\0')).toBe(true)
    expect(isBlockedExplorerLocation('::{26ee0668-a00a-44d7-9371-beb064c98683}')).toBe(true)
    expect(isBlockedExplorerLocation('C:\\Users\\me\\Documents')).toBe(false)
    expect(isBlockedExplorerLocation('::{20D04FE0-3AEA-1069-A2D8-08002B30309D}')).toBe(false) // This PC
  })
})

describe('unduhan browser', () => {
  it('hanya dokumen & media belajar', () => {
    for (const f of ['essay.docx', 'Task 1.PDF', 'notes.txt', 'audio.mp3', 'chart.png', 'slides.pptx']) expect(downloadAllowed(f), f).toBe(true)
    for (const f of ['setup.exe', 'game.msi', 'x.zip', 'a.bat', 'b.ps1', 'c.lnk', 'd.js', 'noext']) expect(downloadAllowed(f), f).toBe(false)
  })
  it('nama file aman dan tidak menimpa', () => {
    const dir = tempDir()
    writeFileSync(join(dir, 'a.pdf'), 'x')
    expect(safeDownloadPath(dir, 'a.pdf')).toBe(join(dir, 'a (1).pdf'))
    expect(safeDownloadPath(dir, '..\\..\\evil.pdf').startsWith(dir)).toBe(true)
    expect(safeDownloadPath(dir, 'x:y?.pdf')).toBe(join(dir, 'x_y_.pdf'))
  })
})

describe('pengaturan: ketat langsung, longgar cooldown', () => {
  it('klasifikasi', () => {
    expect(classifyChange('baseMinMinutes', 60, 90)).toBe('tighten')
    expect(classifyChange('baseMinMinutes', 90, 60)).toBe('loosen')
    expect(classifyChange('allowDomains', ['a.com', 'b.com'], ['a.com'])).toBe('tighten')
    expect(classifyChange('allowDomains', ['a.com'], ['a.com', 'c.com'])).toBe('loosen')
    expect(classifyChange('allowDomains', ['a.com'], ['b.com'])).toBe('loosen')
    expect(classifyChange('theme', 'dark', 'light')).toBe('neutral')
    // disabledApps = daftar larangan: mematikan app = ketat, menyalakan lagi = longgar
    expect(classifyChange('disabledApps', [], ['outlook'])).toBe('tighten')
    expect(classifyChange('disabledApps', ['outlook'], [])).toBe('loosen')
  })
})

import { allowedProcessNames as allowedNames2, appForExe as appForExe2, APP_CATALOG as CATALOG2 } from '../src/shared/appCatalog'
import { decideProcess as decide2 } from '../src/shared/processPolicy'

describe('Claude & WhatsApp di katalog', () => {
  const ctx = (disabled: string[] = []) => ({ selfPids: new Set<number>(), allowApps: allowedNames2(disabled), allowExplorer: true, windowsDir: 'C:\\Windows' })
  const proc = (name: string, path: string) => ({ pid: 4242, name, path, hasWindow: true })
  const WA = 'C:\\Program Files\\WindowsApps\\5319275A.WhatsAppDesktop_2.2648.101.0_x64__cv1g1gvanyjgm\\WhatsApp.Root.exe'
  const CL = 'C:\\Program Files\\WindowsApps\\Claude_19.28495.1.0_x64__pzs8sxrjxfjjc\\app\\Claude.exe'

  it('Claude dan WhatsApp ada di katalog', () => {
    expect(['claude', 'whatsapp'].every((id) => CATALOG2.some((a) => a.id === id))).toBe(true)
  })
  it('WhatsApp & Claude diizinkan saat aktif (padahal WhatsApp ada di blocklist pengalih)', () => {
    expect(decide2(proc('WhatsApp.Root.exe', WA), ctx()).action).toBe('allow')
    expect(decide2(proc('claude.exe', CL), ctx()).action).toBe('allow')
    expect(decide2({ ...proc('claude-ssh-proxy.exe', CL), hasWindow: false }, ctx()).action).toBe('allow')
    expect(appForExe2('claude.exe')?.id).toBe('claude')
  })
  it('dimatikan di Pengaturan → WhatsApp dan Claude kembali ditutup', () => {
    expect(decide2(proc('WhatsApp.Root.exe', WA), ctx(['whatsapp'])).action).toBe('kill')
    expect(decide2(proc('claude.exe', CL), ctx(['claude'])).action).toBe('kill')
  })
})

import { evaluateUrl as evalUrl3, DEFAULT_ALLOW_DOMAINS as ALLOW3, isGoogleCookieSync } from '../src/shared/urlPolicy'

describe('login Google: SetSID di domain negara', () => {
  it('accounts.google.co.id/accounts/SetSID diizinkan (langkah akhir login)', () => {
    const u = 'https://accounts.google.co.id/accounts/SetSID?ssdc=1&sidt=ALWU2cs8b8E&continue=https%3A%2F%2Fmail.google.com%2Fmail%2F'
    expect(evalUrl3(u, 'mainFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3(u, 'subFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3('https://accounts.google.com.sg/accounts/SetSID?x=1', 'mainFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3('https://accounts.google.co.uk/accounts/SetOSID?x=1', 'mainFrame', ALLOW3).action).toBe('allow')
  })
  it('hanya jalur cookie; halaman lain & domain palsu tetap diblokir', () => {
    expect(evalUrl3('https://accounts.google.co.id/ManageAccount', 'mainFrame', ALLOW3).action).toBe('block')
    expect(evalUrl3('https://www.google.co.id/imghp', 'mainFrame', ALLOW3).action).toBe('block')
    expect(isGoogleCookieSync('accounts.google.co.id.evil.com', '/accounts/SetSID')).toBe(false)
    expect(isGoogleCookieSync('accounts-google.co.id', '/accounts/SetSID')).toBe(false)
    expect(isGoogleCookieSync('accounts.google.co.id', '/accounts/SetSID')).toBe(true)
  })
})

describe('Google: tab Gambar, Video, Berita, Mode AI diizinkan, SafeSearch tetap', () => {
  it('gambar & video diizinkan dengan safe=active', () => {
    for (const u of ['https://www.google.com/search?q=ielts&tbm=nws&safe=active', 'https://www.google.com/search?q=ielts&udm=50&safe=active', 'https://www.google.com/search?q=ielts&udm=12&safe=active', 'https://www.google.com/search?q=ielts&tbm=isch&safe=active', 'https://www.google.com/search?q=ielts&udm=2&safe=active', 'https://www.google.com/search?q=ielts&tbm=vid&safe=active', 'https://www.google.com/search?q=ielts&udm=7&safe=active', 'https://www.google.com/imgres?imgurl=x'])
      expect(evalUrl3(u, 'mainFrame', ALLOW3).action).toBe('allow')
  })
  it('tanpa SafeSearch dialihkan ke safe=active', () => {
    const v = evalUrl3('https://www.google.com/search?q=ielts&udm=2', 'mainFrame', ALLOW3)
    expect(v.action).toBe('redirect')
    expect(v.action === 'redirect' && v.to).toContain('safe=active')
  })
})

import { youtubeInjectJs } from '../src/main/web/youtubeGuard'

describe('skrip penjaga YouTube', () => {
  it('valid, memindai DOM secara digabung (tidak di setiap mutasi), dan melompati iklan', () => {
    const js = youtubeInjectJs([{ id: 'UC0123456789012345678901', handle: 'ieltsadvantage', name: 'IELTS Advantage' }])
    expect(() => new Function(js)).not.toThrow()
    expect(js).toContain('setTimeout(run, wait)')
    expect(js).toContain('Math.max(120, ')
    expect(js).not.toMatch(/MutationObserver\(\(\) => \{ filterResults/)
    expect(js).toContain('ad-showing')
  })
})

describe('perbaikan dari log pemakaian', () => {
  it('about:blank & about:srcdoc tidak memunculkan layar diblokir; skema about lain tetap diblokir', () => {
    expect(evalUrl3('about:blank', 'mainFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3('about:srcdoc', 'subFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3('about:settings', 'mainFrame', ALLOW3).action).toBe('block')
  })
  it('frame hCaptcha (claude.ai) diizinkan sebagai frame, bukan sebagai halaman utama', () => {
    expect(evalUrl3('https://newassets.hcaptcha.com/captcha/v1/abc/static/hcaptcha.html#frame=challenge&host=claude.ai', 'subFrame', ALLOW3).action).toBe('allow')
    expect(evalUrl3('https://hcaptcha.com/', 'mainFrame', ALLOW3).action).toBe('block')
  })
})

import { findFfmpeg } from '../src/main/paths'

describe('lokasi ffmpeg', () => {
  const has = (set: string[]) => (p: string) => set.includes(p)
  it('ffmpeg paket didahulukan', () => {
    expect(findFfmpeg('R', { PATH: 'C:\\x' }, has(['R\\bin\\ffmpeg.exe', 'C:\\x\\ffmpeg.exe']))).toBe('R\\bin\\ffmpeg.exe')
  })
  it('tanpa ffmpeg paket: pakai yang terpasang di Windows (PATH, lalu lokasi umum)', () => {
    expect(findFfmpeg('R', { PATH: 'C:\\a;"C:\\Tools\\ff"' }, has(['C:\\Tools\\ff\\ffmpeg.exe']))).toBe('C:\\Tools\\ff\\ffmpeg.exe')
    expect(findFfmpeg('R', { PATH: '', LOCALAPPDATA: 'C:\\L' }, has(['C:\\L\\Programs\\ffmpeg\\bin\\ffmpeg.exe']))).toBe('C:\\L\\Programs\\ffmpeg\\bin\\ffmpeg.exe')
    expect(findFfmpeg('R', { PATH: '' }, has([]))).toBeNull()
  })
})

describe('situs belajar IELTS: British Council, IELTS Liz, IELTS Advantage (16-12-2026)', () => {
  const A = DEFAULT_ALLOW_DOMAINS
  it('halaman latihan & akun bisa dibuka', () => {
    for (const u of [
      'https://britishcouncil.gelielts.com/login',
      'https://takeielts.britishcouncil.org/take-ielts/prepare/ielts-ready/premium',
      'https://www.britishcouncil.id/ujian/ielts',
      'https://www.roadtoielts.com/',
      'https://rti.clarityenglish.com/',
      'https://ieltsliz.com/ielts-writing-task-2/',
      'https://www.ieltslizstore.com/',
      'https://www.ieltsadvantage.com/writing-task-2/',
      'https://my.ieltsadvantage.com/',
      'https://mindset.ieltsadvantage.com/'
    ])
      expect(evaluateUrl(u, 'mainFrame', A).action, u).toBe('allow')
  })
  it('video tanaman di situs belajar boleh; di situs lain tetap ikut aturan', () => {
    const vimeo = 'https://player.vimeo.com/video/123456789?h=abc'
    expect(evaluateUrl(vimeo, 'subFrame', A, 'https://www.ieltsadvantage.com/vip/lesson-1/').action).toBe('allow')
    expect(evaluateUrl(vimeo, 'subFrame', A, 'https://ieltsliz.com/').action).toBe('allow')
    expect(evaluateUrl(vimeo, 'other', A).action).toBe('allow')
    expect(evaluateUrl(vimeo, 'subFrame', A, 'https://www.ted.com/').action).toBe('block')
    expect(evaluateUrl(vimeo, 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://vimeo.com/123456789', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl(vimeo, 'subFrame', A, 'https://ieltsadvantage.com.evil.net/').action).toBe('block')
    const yt = 'https://www.youtube.com/embed/9DZNBabcdef'
    expect(evaluateUrl(yt, 'subFrame', A, 'https://britishcouncil.gelielts.com/').action).toBe('allow')
    expect(evaluateUrl(yt, 'subFrame', A, 'https://www.wikipedia.org/').action).not.toBe('allow')
    // Halaman YouTube (bukan pemutar tanaman) tetap lewat aturan YouTube biasa, walau dibuka dari situs belajar.
    expect(evaluateUrl('https://www.youtube.com/shorts/abc', 'mainFrame', A, 'https://ieltsliz.com/').action).toBe('block')
  })
})
