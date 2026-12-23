import { t } from './i18n'
import { PROFILE } from './profile'
import { isYouTubeHost, youtubePathVerdict, type YtPathVerdict } from './youtube'

// Kebijakan URL untuk browser internal.
//  - Navigasi halaman/frame (mainFrame, subFrame): HANYA domain allowlist (+ jalur auth terbatas).
//  - Sub-resource (script, gambar, xhr, media): boleh dari host mana pun KECUALI hard block,
//    karena situs allowlist butuh CDN; konten dari host hard block tetap ditolak.
//  - Hard block menang atas segalanya, termasuk lewat redirect (setiap hop dicek ulang).

/** Domain bawaan dari profil (profil.json → web.allowDomains). Perubahan pengguna tersimpan di Pengaturan. */
export const DEFAULT_ALLOW_DOMAINS: string[] = PROFILE.web.allowDomains

/** Situs belajar yang boleh menanam video apa pun (YouTube/Vimeo) di halamannya (profil: web.embedSites).
 *  Video tanaman di situs lain tetap mengikuti allowlist channel YouTube; Vimeo tetap diblokir di luar sini. */
export const STUDY_EMBED_SITES: string[] = PROFILE.web.embedSites

/** Halaman induk (frame yang menanam) adalah situs belajar di atas? */
export function isStudyEmbedParent(parentUrl: string | null | undefined): boolean {
  if (!parentUrl) return false
  try {
    const u = new URL(parentUrl)
    if (u.protocol !== 'https:') return false
    return STUDY_EMBED_SITES.some((d) => hostMatches(u.hostname, d))
  } catch {
    return false
  }
}

/** Pemutar Vimeo (dipakai banyak kursus). vimeo.com sendiri tetap diblokir. */
const VIMEO_PLAYER = 'player.vimeo.com'

/** Pengalih umum. Profil bisa menambah (web.block) atau membuka yang memang dipakai belajar (web.unblock,
 *  mis. chess.com untuk belajar catur); yang dibuka tetap harus ada di allowlist supaya bisa dikunjungi. */
const COMMON_BLOCK = [
  // jaringan iklan (iklan bergambar/bervideo adalah pengalih; diblokir untuk semua jenis request)
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'googletagservices.com',
  // sosial & video pendek
  'tiktok.com', 'tiktokv.com', 'tiktokcdn.com', 'tiktokw.us', 'byteoversea.com', 'musical.ly',
  'instagram.com', 'cdninstagram.com', 'threads.net', 'threads.com',
  'x.com', 'twitter.com', 'twimg.com', 't.co',
  'facebook.com', 'fb.com', 'fbcdn.net', 'fb.watch', 'messenger.com',
  'reddit.com', 'redd.it', 'redditmedia.com', 'redditstatic.com',
  'snapchat.com', 'pinterest.com', 'tumblr.com', '9gag.com', 'linkedin.com',
  // chat
  'discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'web.telegram.org', 'telegram.org', 't.me', 'web.whatsapp.com', 'whatsapp.com', 'line.me',
  // streaming & hiburan
  'netflix.com', 'nflxvideo.net', 'twitch.tv', 'ttvnw.net', 'disneyplus.com', 'hotstar.com', 'primevideo.com', 'vidio.com', 'viu.com', 'iq.com', 'wetv.vip', 'bilibili.com', 'bilibili.tv', 'dailymotion.com', 'vimeo.com', 'kick.com', 'imdb.com', 'spotify.com', 'soundcloud.com',
  // game
  'roblox.com', 'steampowered.com', 'steamcommunity.com', 'epicgames.com', 'poki.com', 'crazygames.com', 'miniclip.com', 'y8.com', 'friv.com', 'chess.com', 'lichess.org', 'itch.io', 'minecraft.net', 'mobilelegends.com', 'garena.com',
  // berita & portal
  'detik.com', 'kompas.com', 'tribunnews.com', 'liputan6.com', 'cnnindonesia.com', 'okezone.com', 'kumparan.com', 'suara.com', 'tempo.co', 'cnn.com', 'foxnews.com', 'nytimes.com', 'theguardian.com', 'buzzfeed.com', 'msn.com', 'yahoo.com', 'news.google.com',
  // belanja
  'shopee.co.id', 'tokopedia.com', 'lazada.co.id', 'amazon.com',
  // layanan Google yang bukan untuk belajar (chat, hiburan)
  'chat.google.com', 'hangouts.google.com', 'play.google.com', 'photos.google.com', 'maps.google.com', 'earth.google.com',
  'shopping.google.com', 'music.youtube.com', 'stadia.google.com', 'books.google.com', 'arts.google.com'
]

/** Domain yang tidak pernah boleh, apa pun allowlist-nya. */
export const HARD_BLOCK_DOMAINS: string[] = [...new Set([...COMMON_BLOCK.filter((d) => !PROFILE.web.unblock.includes(d)), ...PROFILE.web.block])]

// ------------------------------------------------------------------ Google (sangat terbatas)

/** Subdomain Google yang boleh dibuka sebagai halaman (bila 'google.com' ada di allowlist). */
export const GOOGLE_SERVICES = [
  'mail.google.com',
  'accounts.google.com',
  'myaccount.google.com',
  'docs.google.com',
  'drive.google.com',
  'translate.google.com',
  'translate.google.co.id',
  'classroom.google.com',
  'keep.google.com',
  'meet.google.com', // kelas & speaking partner
  'gemini.google.com', // asisten AI
  'bard.google.com', // nama lama Gemini (dialihkan ke gemini.google.com)
  ...PROFILE.web.googleExtra // mis. colab.research.google.com, scholar.google.com
]

/**
 * Boleh minta kamera/mikrofon? Ya untuk semua halaman HTTPS (atas permintaan pengguna 18-12-2026):
 * latihan Speaking, rekam suara, Meet, Gemini, dll. Browser Lockd hanya bisa membuka situs di allowlist,
 * jadi izin ini juga terbatas ke situs itu. HTTP biasa ditolak (Chromium juga mensyaratkan konteks aman).
 */
export function mediaAllowed(url: string, _mediaTypes: string[] = []): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/** Boleh berbagi layar (getDisplayMedia)? Hanya Google Meet. */
export function screenShareAllowed(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname.toLowerCase() === 'meet.google.com'
  } catch {
    return false
  }
}
export const MEET_LOGIN = 'https://accounts.google.com/ServiceLogin?ltmpl=meet&continue=https%3A%2F%2Fmeet.google.com%2F'
export const GMAIL_LOGIN = 'https://accounts.google.com/ServiceLogin?service=mail&continue=https%3A%2F%2Fmail.google.com%2Fmail%2F'
const GOOGLE_SEARCH_HOSTS = ['google.com', 'www.google.com', 'google.co.id', 'www.google.co.id']
const GOOGLE_SEARCH_PATHS = ['/', '/search', '/webhp', '/url', '/sorry/', '/complete/search', '/imgres']
/** Tab Google Search yang diblokir: belanja, buku, maps, video pendek, dll.
 *  Diizinkan atas permintaan pengguna (16-12-2026): Gambar (tbm=isch / udm=2), Video (tbm=vid / udm=7),
 *  Berita (tbm=nws / udm=12), Mode AI (udm=50). SafeSearch tetap dipaksa; tautan keluar dari hasil tetap
 *  melewati allowlist situs (situs berita di luar allowlist tetap diblokir saat dibuka). */
const BLOCKED_TBM = ['shop', 'bks', 'lcl', 'flm', 'fin']
const BLOCKED_UDM = ['18', '28', '36', '39', '44']

export function isGoogleHost(host: string): boolean {
  return hostMatches(host, 'google.com') || hostMatches(host, 'google.co.id') || hostMatches(host, 'googleusercontent.com') || host === 'accounts.youtube.com'
}

/** Host akun Google per negara: accounts.google.com, accounts.google.co.id, accounts.google.com.sg, … */
const GOOGLE_ACCOUNTS_HOST = /^accounts\.google\.(?:com|[a-z]{2,3}|com?\.[a-z]{2})$/
/** Jalur penyetel cookie sesi setelah login: Google memantul ke domain negara pengguna lalu kembali. */
const GOOGLE_COOKIE_SYNC_PATHS = ['/accounts/setsid', '/accounts/setosid', '/accounts/checkcookie', '/accounts/sendcookies']

/** Langkah akhir login Google (SetSID di domain negara, mis. accounts.google.co.id). Hanya jalur cookie. */
export function isGoogleCookieSync(host: string, path: string): boolean {
  return GOOGLE_ACCOUNTS_HOST.test(host.toLowerCase()) && GOOGLE_COOKIE_SYNC_PATHS.some((p) => path.toLowerCase().startsWith(p))
}

export function googleVerdict(u: URL, type: ResourceType): UrlVerdict {
  const host = u.hostname.toLowerCase()
  const path = u.pathname.toLowerCase()
  // Login Google memantul ke accounts.youtube.com untuk menyetel cookie YouTube.
  if (host === 'accounts.youtube.com') return { action: 'allow' }
  // Lampiran Gmail / unduhan Drive.
  if (hostMatches(host, 'googleusercontent.com')) return { action: 'allow' }
  if (GOOGLE_SEARCH_HOSTS.includes(host)) {
    if (type === 'subFrame') return { action: 'allow' }
    if (!GOOGLE_SEARCH_PATHS.some((p) => (p.endsWith('/') && p !== '/' ? path.startsWith(p) : path === p))) {
      return { action: 'block', reason: t('Dari Google cuma pencarian web yang boleh') }
    }
    if (path === '/search') {
      const q = u.searchParams
      if (BLOCKED_TBM.includes(q.get('tbm') ?? '') || BLOCKED_UDM.includes(q.get('udm') ?? '')) {
        return { action: 'block', reason: t('Google: tab belanja, buku, peta, video pendek, dan sejenisnya diblokir') }
      }
      if (q.get('safe') !== 'active') {
        q.set('safe', 'active')
        return { action: 'redirect', to: u.toString() }
      }
    }
    return { action: 'allow' }
  }
  // Gmail tanpa login memantul ke halaman pemasaran Workspace → langsung ke halaman login Gmail.
  if (host === 'workspace.google.com' && type === 'mainFrame' && /\/gmail\/?$/.test(path)) {
    return { action: 'redirect', to: GMAIL_LOGIN }
  }
  // Meet tanpa login memantul ke halaman pemasaran (apps.google.com/meet) → halaman login Meet.
  if ((host === 'apps.google.com' || host === 'workspace.google.com') && type === 'mainFrame' && /(^|\/)meet\/?$/.test(path)) {
    return { action: 'redirect', to: MEET_LOGIN }
  }
  if (host === 'mail.google.com' && path.startsWith('/chat')) return { action: 'block', reason: t('Google Chat di Gmail diblokir') }
  if (GOOGLE_SERVICES.some((s) => host === s)) return { action: 'allow' }
  // Widget pendukung (menu akun, kartu kontak, notifikasi) hanya sebagai frame di dalam layanan di atas.
  if (type === 'subFrame') return { action: 'allow' }
  return { action: 'block', reason: t('{host} bukan layanan Google yang diizinkan', { host }) }
}

/** Halaman login yang benar-benar dibutuhkan claude.ai, dibatasi path-nya. */
export const AUTH_PATHS: Array<{ host: string; paths: string[] }> = [
  { host: 'accounts.google.com', paths: ['/o/oauth2/', '/signin/', '/v3/signin/', '/servicelogin', '/accountchooser', '/checkcookie', '/_/', '/gsi/', '/signin/oauth/', '/info/sessionexpired'] },
  { host: 'appleid.apple.com', paths: ['/auth/'] },
  { host: 'challenges.cloudflare.com', paths: ['/'] },
  // Halaman perantara Firebase Auth ("Masuk dengan Google" di banyak situs, mis. engnovate): hanya jalur /__/auth/.
  { host: 'firebaseapp.com', paths: ['/__/auth/'] },
  { host: 'web.app', paths: ['/__/auth/'] }
]

/** Host infrastruktur yang boleh dimuat sebagai sub-frame (bukan halaman utama). */
export const SUBFRAME_INFRA: Array<{ host: string; path: string }> = [
  { host: 'google.com', path: '/recaptcha/' },
  { host: 'recaptcha.net', path: '/' },
  // hCaptcha: verifikasi login/pesan di claude.ai (frame-nya dulu diblokir).
  { host: 'hcaptcha.com', path: '/' },
  { host: 'challenges.cloudflare.com', path: '/' },
  { host: 'accounts.google.com', path: '/gsi/' },
  { host: 'firebaseapp.com', path: '/__/auth/' },
  { host: 'web.app', path: '/__/auth/' }
]

export type ResourceType = 'mainFrame' | 'subFrame' | 'other'

export type UrlVerdict =
  | { action: 'allow' }
  | { action: 'block'; reason: string }
  | { action: 'redirect'; to: string }
  | { action: 'check-video'; videoId: string }
  | { action: 'check-channel'; ref: string }

export function hostMatches(host: string, domain: string): boolean {
  host = host.toLowerCase().replace(/\.$/, '')
  domain = domain.toLowerCase()
  return host === domain || host.endsWith('.' + domain)
}

export function isHardBlocked(host: string): boolean {
  return HARD_BLOCK_DOMAINS.some((d) => hostMatches(host, d))
}

function ytToVerdict(v: YtPathVerdict): UrlVerdict {
  switch (v.kind) {
    case 'allow':
      return { action: 'allow' }
    case 'block':
      return { action: 'block', reason: v.reason }
    case 'redirect':
      return { action: 'redirect', to: v.to }
    case 'check-video':
      return { action: 'check-video', videoId: v.videoId }
    case 'check-channel':
      return { action: 'check-channel', ref: v.ref }
  }
}

/** parentUrl: halaman yang menanam frame ini (hanya dipakai untuk sub-frame video di situs belajar). */
export function evaluateUrl(raw: string, type: ResourceType, allowDomains: string[], parentUrl?: string | null): UrlVerdict {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return { action: 'block', reason: t('URL nggak valid') }
  }
  const scheme = u.protocol
  // Halaman kosong bawaan browser: dipakai situs untuk popup login (mis. engnovate) dan frame kosong.
  // Tidak memuat apa pun dari jaringan, jadi selalu aman. Dulu memunculkan layar "Halaman diblokir".
  if (raw === 'about:blank' || raw === 'about:srcdoc') return { action: 'allow' }
  if (scheme === 'data:' || scheme === 'blob:') return type === 'mainFrame' ? { action: 'block', reason: t('Jenis alamat ini nggak diizinkan') } : { action: 'allow' }
  if (scheme === 'fortress:' || scheme === 'devtools:') return { action: 'allow' }
  if (scheme !== 'https:' && scheme !== 'http:' && scheme !== 'wss:') return { action: 'block', reason: t('Alamat {scheme} diblokir', { scheme }) }
  const host = u.hostname.toLowerCase()
  // Video kursus: pemutar Vimeo hanya sebagai sub-resource, atau sebagai frame di dalam situs belajar.
  if (host === VIMEO_PLAYER && (type === 'other' || (type === 'subFrame' && isStudyEmbedParent(parentUrl)))) return { action: 'allow' }
  if (isHardBlocked(host)) return { action: 'block', reason: t('{host} diblokir permanen', { host }) }

  if (type === 'other') return { action: 'allow' }

  // Login Google menyetel cookie juga di domain negara (accounts.google.co.id/accounts/SetSID) lalu
  // langsung kembali ke halaman tujuan. Tanpa ini login berhenti di "Halaman diblokir".
  if (isGoogleCookieSync(host, u.pathname)) return { action: 'allow' }

  if (isGoogleHost(host) && allowDomains.includes('google.com')) return googleVerdict(u, type)

  const lowerPath = u.pathname.toLowerCase()
  const yt = isYouTubeHost(host)
  // Video YouTube yang ditanam di situs belajar (web.embedSites) boleh diputar
  // walau channelnya tidak ada di allowlist; hanya pemutar /embed/, bukan halaman YouTube.
  if (yt && type === 'subFrame' && lowerPath.startsWith('/embed/') && isStudyEmbedParent(parentUrl)) return { action: 'allow' }
  if (yt && allowDomains.some((d) => d === 'youtube.com')) {
    // Halaman API/aset YouTube (frame) tidak perlu dicek jalurnya.
    if (type === 'subFrame' && !lowerPath.startsWith('/embed/')) return { action: 'allow' }
    return ytToVerdict(youtubePathVerdict(raw))
  }

  if (allowDomains.some((d) => hostMatches(host, d))) return { action: 'allow' }

  const auth = AUTH_PATHS.find((a) => hostMatches(host, a.host))
  if (auth && auth.paths.some((p) => lowerPath.startsWith(p))) return { action: 'allow' }

  if (type === 'subFrame') {
    if (SUBFRAME_INFRA.some((s) => hostMatches(host, s.host) && lowerPath.startsWith(s.path))) return { action: 'allow' }
    return { action: 'block', reason: t('Frame dari {host} belum diizinkan', { host }) }
  }
  return { action: 'block', reason: t('{host} nggak ada di daftar yang diizinkan', { host }) }
}
