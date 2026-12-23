// Preload untuk halaman web di browser Lockd (bukan UI Lockd). Tidak membuka API apa pun ke halaman.
// 1. Adblock ringan (tampilan): CSS kecil penyembunyi kotak iklan, tanpa panggilan ke proses utama.
//    Pemblokiran jaringan ada di src/main/web/adblock.ts.
// 2. YouTube: penghapus data iklan dari respons pemutar (±1 KB), sebelum skrip YouTube berjalan.
// 3. Login Google: browser bawaan Electron tidak mengaku "Google Chrome" di navigator.userAgentData, sehingga
//    Google bisa menolak login ("browser ini mungkin tidak aman"). Di halaman akun Google saja, merek Chrome ditambahkan.
import { webFrame } from 'electron'

const GOOGLE_LOGIN = /^https:\/\/accounts\.google\.com\//i
const YOUTUBE = /^https:\/\/(www\.|m\.)?youtube\.com\//i

const BRAND_PATCH = `(() => {
  try {
    const P = window.NavigatorUAData && NavigatorUAData.prototype
    if (!P) return
    const brands = Object.getOwnPropertyDescriptor(P, 'brands').get
    const hev = P.getHighEntropyValues
    const add = (list) => {
      if (!Array.isArray(list) || list.some((b) => b.brand === 'Google Chrome')) return list
      const c = list.find((b) => b.brand === 'Chromium')
      return c ? [...list, { brand: 'Google Chrome', version: c.version }] : list
    }
    Object.defineProperty(P, 'brands', { configurable: true, get() { return add(brands.call(this)) } })
    P.getHighEntropyValues = function (hints) {
      return hev.call(this, hints).then((v) => (v.fullVersionList ? { ...v, brands: add(v.brands), fullVersionList: add(v.fullVersionList) } : { ...v, brands: add(v.brands) }))
    }
  } catch {}
})()`

/** Kotak iklan umum (Google AdSense/GPT, Taboola, Outbrain, dll.). Sengaja spesifik agar tidak merusak situs. */
export const GENERIC_AD_CSS = `
ins.adsbygoogle, .adsbygoogle, [id^="google_ads_iframe"], [id^="div-gpt-ad"], [id^="gpt-ad-"], [data-google-query-id],
iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], iframe[id^="google_ads_"], iframe[src*="amazon-adsystem.com"],
[id^="taboola-"], .trc_rbox_container, .OUTBRAIN, [data-widget-id^="outbrain"], .ob-widget, [id^="rc_widget"],
[id^="ezoic-pub-ad"], .ezoic-ad, [class^="adthrive"], .adthrive-ad, [id^="AdThrive_"], .mv-ad-box, [data-ad-slot]:not(body),
[id^="ad_unit"], .ad-slot--leaderboard, amp-ad, amp-embed[type="taboola"]
{ display: none !important; }`

/** Iklan di tampilan YouTube (beranda, pencarian, halaman tonton, overlay pemutar). */
export const YOUTUBE_AD_CSS = `
ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-promoted-sparkles-web-renderer, ytd-promoted-video-renderer,
ytd-display-ad-renderer, ytd-compact-promoted-video-renderer, ytd-banner-promo-renderer, ytd-statement-banner-renderer,
ytd-video-masthead-ad-v3-renderer, ytd-primetime-promo-renderer, ytd-companion-slot-renderer, ytd-action-companion-ad-renderer,
ytd-player-legacy-desktop-watch-ads-renderer, ytd-search-pyv-renderer, ytd-merch-shelf-renderer, ytd-ads-engagement-panel-content-renderer,
ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer), ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
#masthead-ad, #player-ads, #panels > ytd-engagement-panel-section-list-renderer[target-id*="ads"],
.ytp-ad-overlay-container, .ytp-ad-overlay-slot, .ytp-ad-image-overlay, .ytp-featured-product, .ytd-merch-shelf-renderer
{ display: none !important; }`

/**
 * Menghapus data iklan (adPlacements, playerAds, adSlots) dari respons pemutar YouTube: dari halaman awal
 * (ytInitialPlayerResponse) dan dari fetch /youtubei/v1/player saat berpindah video. Hanya respons itu yang
 * disentuh; permintaan lain diteruskan apa adanya. Bila YouTube tetap memutar iklan, penjaga YouTube
 * (youtubeGuard.ts) mempercepatnya 16x dan menekan "Lewati".
 */
export const YOUTUBE_AD_PRUNE = `(() => {
  if (window.__fortressAdPrune) return; window.__fortressAdPrune = 1;
  const KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams'];
  const prune = (o) => {
    if (!o || typeof o !== 'object') return o;
    if (Array.isArray(o)) { o.forEach(prune); return o; }
    for (const k of KEYS) if (k in o) delete o[k];
    if (o.playerResponse) prune(o.playerResponse);
    return o;
  };
  try {
    let v = window.ytInitialPlayerResponse;
    prune(v);
    Object.defineProperty(window, 'ytInitialPlayerResponse', { configurable: true, get: () => v, set: (x) => { v = prune(x); } });
  } catch (e) {}
  const PLAYER = /\\/youtubei\\/v1\\/(player|get_watch)\\b/;
  const orig = window.fetch;
  window.fetch = function (input, init) {
    const p = orig.apply(this, arguments);
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!PLAYER.test(url)) return p;
    return p.then((r) => r.clone().json().then((j) => {
      const h = new Headers(r.headers); h.delete('content-length'); h.delete('content-encoding');
      return new Response(JSON.stringify(prune(j)), { status: r.status, statusText: r.statusText, headers: h });
    }).catch(() => r));
  };
})()`

try {
  const url = location.href
  if (GOOGLE_LOGIN.test(url)) void webFrame.executeJavaScript(BRAND_PATCH).catch(() => undefined)
  // Hanya frame utama: iframe iklan diblokir lewat jaringan saja.
  if (/^https?:/i.test(url) && process.isMainFrame) {
    if (YOUTUBE.test(url)) {
      void webFrame.executeJavaScript(YOUTUBE_AD_PRUNE).catch(() => undefined)
      webFrame.insertCSS(YOUTUBE_AD_CSS)
    } else {
      webFrame.insertCSS(GENERIC_AD_CSS)
    }
  }
} catch {
  /* halaman tetap jalan apa adanya */
}
