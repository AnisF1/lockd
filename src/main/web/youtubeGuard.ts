import { t } from '../../shared/i18n'
import { channelAllowed, parseChannelIdFromWatchHtml, type ChannelEntry } from '../../shared/youtube'

export interface VideoVerdict {
  allowed: boolean
  channelId: string | null
  reason: string
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

// Memeriksa channel pemilik video SEBELUM video boleh diputar. Gagal memeriksa = blokir.
export class YouTubeGuard {
  private cache = new Map<string, VideoVerdict>()
  private inflight = new Map<string, Promise<VideoVerdict>>()

  constructor(
    private readonly channels: () => ChannelEntry[],
    private readonly log: (m: string) => void,
    private readonly fetcher: (url: string, init?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)
  ) {}

  cached(videoId: string): VideoVerdict | null {
    return this.cache.get(videoId) ?? null
  }

  checkVideo(videoId: string): Promise<VideoVerdict> {
    const c = this.cache.get(videoId)
    if (c) return Promise.resolve(c)
    let p = this.inflight.get(videoId)
    if (!p) {
      p = this.lookup(videoId).finally(() => this.inflight.delete(videoId))
      this.inflight.set(videoId, p)
    }
    return p
  }

  private async lookup(videoId: string): Promise<VideoVerdict> {
    let channelId: string | null = null
    let handle: string | null = null
    try {
      const r = await this.fetcher(`https://www.youtube.com/watch?v=${videoId}&hl=en`, { headers: { 'user-agent': UA, 'accept-language': 'en' } })
      channelId = parseChannelIdFromWatchHtml(await r.text())
    } catch (e) {
      this.log(`yt: gagal ambil halaman ${videoId}: ${(e as Error).message}`)
    }
    if (!channelId) {
      // Cadangan: oEmbed memberi author_url (handle), bukan channel ID.
      try {
        const r = await this.fetcher(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}`)
        if (r.ok) {
          const j = (await r.json()) as { author_url?: string }
          const m = j.author_url?.match(/youtube\.com\/(@[^/?#]+|channel\/(UC[\w-]{22}))/)
          if (m) {
            channelId = m[2] ?? null
            handle = m[2] ? null : m[1]
          }
        }
      } catch {}
    }
    let verdict: VideoVerdict
    if (!channelId && !handle) verdict = { allowed: false, channelId: null, reason: t('Channel video tidak bisa diverifikasi') }
    else if (channelAllowed(this.channels(), { id: channelId, handle })) verdict = { allowed: true, channelId, reason: t('Channel ada di allowlist') }
    else verdict = { allowed: false, channelId, reason: t('Channel {channelId} tidak ada di allowlist', { channelId: channelId ?? handle }) }
    // Hanya cache hasil yang pasti (gagal jaringan boleh dicoba lagi).
    if (channelId || handle) this.cache.set(videoId, verdict)
    this.log(`yt: ${videoId} → ${verdict.allowed ? 'BOLEH' : 'BLOKIR'} (${verdict.reason})`)
    return verdict
  }

  checkChannelRef(ref: string): VideoVerdict {
    const isId = /^UC[\w-]{22}$/.test(ref)
    const ok = channelAllowed(this.channels(), isId ? { id: ref } : { handle: ref.replace(/^c\/|^user\//, '') })
    return { allowed: ok, channelId: isId ? ref : null, reason: ok ? t('Channel ada di allowlist') : t('Halaman channel {ref} tidak ada di allowlist', { ref }) }
  }
}

export function youtubeInjectCss(): string {
  return `
ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytd-rich-section-renderer, grid-shelf-view-model,
ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-shorts, ytd-reel-video-renderer,
a[href^="/shorts"], a[title="Shorts"], ytd-guide-entry-renderer:has(a[href^="/shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
#related, ytd-watch-next-secondary-results-renderer, #comments, ytd-comments, ytd-comments-entry-point-header-renderer,
.ytp-autonav-toggle-button-container, .ytp-autonav-toggle, .ytp-endscreen-content, .ytp-ce-element, .ytp-suggestion-set, .ytp-pause-overlay,
ytd-browse[page-subtype="home"] #contents, ytd-browse[page-subtype="trending"], #guide, ytd-mini-guide-renderer, tp-yt-app-drawer, #guide-button,
ytd-notification-topbar-button-renderer, #voice-search-button, ytd-merch-shelf-renderer, #chat, ytd-live-chat-frame,
ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, #masthead-ad, ytd-banner-promo-renderer, ytd-statement-banner-renderer,
ytd-search-pyv-renderer, ytd-promoted-sparkles-web-renderer, ytd-horizontal-card-list-renderer, ytd-shelf-renderer:has(ytd-reel-item-renderer)
{ display: none !important; }
[data-fortress-hidden] { display: none !important; }
`
}

/** Skrip yang disuntikkan: tahan video sampai channel terverifikasi, sembunyikan hasil pencarian dari channel di luar allowlist. */
export function youtubeInjectJs(channels: ChannelEntry[]): string {
  const ids = JSON.stringify(channels.map((c) => c.id))
  const handles = JSON.stringify(channels.map((c) => c.handle.toLowerCase()))
  return `(() => {
  if (window.__fortressYT) return;
  const IDS = new Set(${ids}); const HANDLES = new Set(${handles});
  const st = window.__fortressYT = { hold: true };
  const allowedHref = (href) => {
    if (!href) return false;
    const m = href.match(/\\/(?:channel\\/(UC[\\w-]{22})|@([^/?#]+))/);
    if (!m) return false;
    return (m[1] && IDS.has(m[1])) || (m[2] && HANDLES.has(decodeURIComponent(m[2]).toLowerCase()));
  };
  const filterResults = () => {
    const items = document.querySelectorAll('ytd-video-renderer, ytd-channel-renderer, ytd-playlist-renderer, ytd-radio-renderer, ytd-movie-renderer, yt-lockup-view-model, ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer');
    const path = location.pathname;
    // Di halaman channel yang diizinkan (mis. /@kanal/videos) kartu video tidak memuat tautan
    // channel; isinya pasti milik channel itu, jadi boleh tampil.
    const onAllowedChannel = allowedHref(path);
    for (const it of items) {
      if (it.getAttribute('data-fortress-checked') === path && !it.hasAttribute('data-fortress-hidden')) continue;
      const links = it.querySelectorAll('a[href*="/@"], a[href*="/channel/"]');
      const ok = onAllowedChannel || [...links].some((a) => allowedHref(a.getAttribute('href')));
      if (!ok && links.length === 0 && !it.hasAttribute('data-fortress-seen')) { it.setAttribute('data-fortress-seen', '1'); it.setAttribute('data-fortress-hidden', '1'); continue; }
      it.setAttribute('data-fortress-checked', path);
      if (ok) it.removeAttribute('data-fortress-hidden'); else it.setAttribute('data-fortress-hidden', '1');
    }
  };
  const holdVideo = () => {
    for (const v of document.querySelectorAll('video')) {
      v.autoplay = false;
      if (st.hold && !v.paused) v.pause();
      if (!v.__fortressEnded) { v.__fortressEnded = true; v.addEventListener('ended', () => { try { v.pause(); } catch (e) {} }); }
    }
  };
  // Chip filter "Shorts" di halaman pencarian disembunyikan (Shorts tetap diblokir di filter request).
  const hideShortsChips = () => {
    for (const c of document.querySelectorAll('yt-chip-cloud-chip-renderer, chip-shape, yt-chip-view-model')) {
      if ((c.textContent || '').trim().toLowerCase() === 'shorts') c.style.display = 'none';
    }
  };
  // Iklan video: adblock tidak memakai scriptlet berat di YouTube, jadi iklan pra-putar dipercepat 16x di sini
  // dan tombol "Lewati" diklik begitu muncul. (Memajukan iklan langsung ke akhir membuat pemutar macet.)
  const skipAds = () => {
    const p = document.querySelector('#movie_player, .html5-video-player');
    const v = p && p.querySelector('video');
    if (!v) return;
    if (p.classList.contains('ad-showing')) {
      if (v.playbackRate !== 16) { v.__fortressAd = true; v.playbackRate = 16; }
      const b = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern');
      if (b) b.click();
    } else if (v.__fortressAd) {
      v.__fortressAd = false;
      v.playbackRate = 1;
    }
  };
  // Video yang belum diverifikasi dijeda tepat saat mulai diputar, tidak menunggu pemindaian berikutnya.
  document.addEventListener('play', (e) => { if (st.hold && e.target && e.target.pause) e.target.pause(); }, true);
  // Jeda antarpemindaian mengikuti lamanya: paling banyak ±1/8 waktu laptop, juga di prosesor yang pelan.
  let wait = 120;
  const run = () => {
    const a = performance.now();
    st.queued = false; filterResults(); holdVideo(); hideShortsChips(); skipAds();
    wait = Math.min(800, Math.max(120, (performance.now() - a) * 7));
  };
  // YouTube mengubah DOM ratusan kali per detik; pemindaian digabung paling sering tiap 120 ms (dulu: setiap perubahan → lag).
  new MutationObserver(() => { if (!st.queued) { st.queued = true; setTimeout(run, wait); } }).observe(document.documentElement, { childList: true, subtree: true });
  const loop = () => { run(); setTimeout(loop, Math.max(400, wait)); };
  setTimeout(loop, 400);
})();`
}
