import { t } from './i18n'
import { PROFILE } from './profile'

export interface ChannelEntry {
  id: string
  handle: string
  name: string
}

/** Channel bawaan dari profil (profil.json → web.channels). */
export const DEFAULT_CHANNELS: ChannelEntry[] = PROFILE.web.channels

/** Beranda YouTube diganti hasil pencarian topik, supaya tidak ada feed rekomendasi. */
export const YOUTUBE_HOME = `https://www.youtube.com/results?search_query=${encodeURIComponent(PROFILE.web.youtubeHome)}`

const YT_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be']

export function isYouTubeHost(host: string): boolean {
  host = host.toLowerCase()
  return YT_HOSTS.some((h) => host === h || host.endsWith('.' + h))
}

/** Ambil video ID dari URL watch / embed / youtu.be / shorts. */
export function extractVideoId(raw: string): string | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (!isYouTubeHost(u.hostname)) return null
  const valid = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? id : null)
  if (u.hostname.endsWith('youtu.be')) return valid(u.pathname.slice(1).split('/')[0])
  if (u.pathname === '/watch') return valid(u.searchParams.get('v'))
  const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]{11})/)
  return m ? valid(m[2]) : null
}

export type YtPathVerdict =
  | { kind: 'allow' }
  | { kind: 'block'; reason: string }
  | { kind: 'redirect'; to: string }
  | { kind: 'check-video'; videoId: string }
  | { kind: 'check-channel'; ref: string }

/** Aturan path YouTube untuk navigasi halaman/frame. */
export function youtubePathVerdict(raw: string): YtPathVerdict {
  const u = new URL(raw)
  const path = u.pathname.replace(/\/+$/, '') || '/'
  const lower = path.toLowerCase()
  if (u.hostname.endsWith('youtu.be')) {
    const id = extractVideoId(raw)
    return id ? { kind: 'check-video', videoId: id } : { kind: 'block', reason: t('Link YouTube nggak dikenal') }
  }
  if (lower.startsWith('/shorts') || /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+)\/shorts/.test(lower)) return { kind: 'block', reason: t('YouTube Shorts diblokir') }
  if (path === '/' || lower === '/feed' || lower.startsWith('/feed/')) return { kind: 'redirect', to: YOUTUBE_HOME }
  if (['/gaming', '/trending', '/live', '/premium', '/music', '/kids'].some((p) => lower === p || lower.startsWith(p + '/'))) return { kind: 'block', reason: t('Bagian YouTube ini diblokir') }
  if (lower === '/watch' || lower.startsWith('/embed/') || lower.startsWith('/live/') || lower.startsWith('/v/')) {
    const id = extractVideoId(raw)
    return id ? { kind: 'check-video', videoId: id } : { kind: 'block', reason: t('Video nggak valid') }
  }
  const ch = path.match(/^\/(@[^/]+|channel\/(UC[\w-]{22})|c\/[^/]+|user\/[^/]+)/)
  if (ch) return { kind: 'check-channel', ref: ch[2] ?? ch[1] }
  return { kind: 'allow' }
}

export function channelAllowed(channels: ChannelEntry[], ref: { id?: string | null; handle?: string | null }): boolean {
  const id = ref.id ?? null
  const handle = (ref.handle ?? '').replace(/^@/, '').toLowerCase()
  return channels.some((c) => (id && c.id === id) || (handle && c.handle === handle))
}

/** Parse channelId dari HTML halaman watch YouTube. */
export function parseChannelIdFromWatchHtml(html: string): string | null {
  const m =
    html.match(/<meta itemprop="channelId" content="(UC[\w-]{22})"/) ||
    html.match(/"videoDetails":\{[^}]*?"channelId":"(UC[\w-]{22})"/) ||
    html.match(/"channelId":"(UC[\w-]{22})"/)
  return m ? m[1] : null
}
