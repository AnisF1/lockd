import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { statSync } from 'node:fs'
import { AdBlocker, pathBlocked } from '../src/main/web/adblock'
import { withChromeBrand } from '../src/main/web/webFilter'
import { DEFAULT_ALLOW_DOMAINS, evaluateUrl } from '../src/shared/urlPolicy'
import { GENERIC_AD_CSS, YOUTUBE_AD_CSS, YOUTUBE_AD_PRUNE } from '../src/preload/webpage'

describe('adblock ringan bawaan', () => {
  const ab = new AdBlocker(() => {})
  it('daftar domain dimuat dari resources/adblock/hosts.txt.gz (kecil)', () => {
    expect(ab.load(join(__dirname, '..', 'resources'))).toBe(true)
    expect(ab.size).toBeGreaterThan(20000)
    expect(statSync(join(__dirname, '..', 'resources', 'adblock', 'hosts.txt.gz')).size).toBeLessThan(1.5e6)
  })
  const sub = (url: string, resourceType: Parameters<AdBlocker['check']>[0]['resourceType'] = 'script') => ab.check({ url, resourceType }).action
  it('iklan & pelacak diblokir (juga subdomain)', () => {
    expect(sub('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')).toBe('block')
    expect(sub('https://securepubads.g.doubleclick.net/tag/js/gpt.js')).toBe('block')
    expect(sub('https://www.google-analytics.com/analytics.js')).toBe('block')
    expect(sub('https://connect.facebook.net/en_US/fbevents.js')).toBe('block')
    expect(sub('https://x.y.z.doubleclick.net/a', 'image')).toBe('block')
  })
  it('jalur iklan YouTube/Google diblokir, video & halaman tidak', () => {
    expect(sub('https://www.youtube.com/api/stats/ads?ver=2', 'xhr')).toBe('block')
    expect(sub('https://www.youtube.com/pagead/adview?x=1', 'xhr')).toBe('block')
    expect(sub('https://www.youtube.com/ptracking?html5=1', 'image')).toBe('block')
    expect(pathBlocked('www.youtube.com', '/youtubei/v1/player')).toBe(false)
    expect(sub('https://www.youtube.com/youtubei/v1/player?key=x', 'xhr')).toBe('allow')
    expect(sub('https://rr3---sn-abc.googlevideo.com/videoplayback?expire=1', 'media')).toBe('allow')
    expect(sub('https://i.ytimg.com/vi/abc/hqdefault.jpg', 'image')).toBe('allow')
    expect(sub('https://www.youtube.com/s/player/abc/base.js')).toBe('allow')
  })
  it('konten biasa & login Google tidak diblokir', () => {
    expect(sub('https://www.ielts-exam.net/style.css', 'stylesheet')).toBe('allow')
    expect(sub('https://accounts.google.com/gsi/client')).toBe('allow')
    expect(sub('https://apis.google.com/js/platform.js')).toBe('allow')
    expect(sub('https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js')).toBe('allow')
    expect(sub('https://cdn.jsdelivr.net/npm/pdfjs-dist/build/pdf.min.js')).toBe('allow')
    expect(sub('https://imasdk.googleapis.com/js/sdkloader/ima3.js')).toBe('allow')
    expect(sub('https://claude.ai/api/x', 'xhr')).toBe('allow')
  })
  it('navigasi utama & URL aneh tidak pernah diblokir adblock', () => {
    expect(ab.check({ url: 'https://googleads.g.doubleclick.net/pagead/viewthroughconversion/1', resourceType: 'mainFrame' }).action).toBe('allow')
    expect(sub('data:image/png;base64,xx', 'image')).toBe('allow')
    expect(sub('blob:https://x/y', 'media')).toBe('allow')
  })
  it('cepat: 100 ribu pemeriksaan < 300 ms', () => {
    const urls = ['https://i.ytimg.com/vi/abc/hq.jpg', 'https://a.b.c.d.example.co.uk/x.js', 'https://securepubads.g.doubleclick.net/tag/js/gpt.js', 'https://www.youtube.com/api/stats/ads']
    // Yang tercepat dari 5 kali: beban sesaat di laptop (mis. build lain) tidak ikut terukur.
    const runs = Array.from({ length: 5 }, () => {
      const t = performance.now()
      for (let i = 0; i < 100000; i++) ab.check({ url: urls[i & 3], resourceType: 'script' })
      return performance.now() - t
    })
    expect(Math.min(...runs)).toBeLessThan(300)
  })
  it('CSS & skrip YouTube kecil dan valid', () => {
    expect(GENERIC_AD_CSS.length + YOUTUBE_AD_CSS.length + YOUTUBE_AD_PRUNE.length).toBeLessThan(6000)
    expect(() => new Function(YOUTUBE_AD_PRUNE)).not.toThrow()
    expect(YOUTUBE_AD_CSS).toContain('ytd-ad-slot-renderer')
  })
  it('header Sec-CH-UA mendapat merek Google Chrome', () => {
    expect(withChromeBrand('"Chromium";v="146", "Not-A.Brand";v="24"')).toBe('"Chromium";v="146", "Not-A.Brand";v="24", "Google Chrome";v="146"')
    expect(withChromeBrand('"Not-A.Brand";v="24"')).toBe('"Not-A.Brand";v="24"')
  })
  it('login Firebase (engnovate) boleh, hanya jalur /__/auth/', () => {
    const A = DEFAULT_ALLOW_DOMAINS
    expect(evaluateUrl('https://engnovate.firebaseapp.com/__/auth/iframe?apiKey=x', 'subFrame', A).action).toBe('allow')
    expect(evaluateUrl('https://engnovate.firebaseapp.com/__/auth/handler?apiKey=x', 'mainFrame', A).action).toBe('allow')
    expect(evaluateUrl('https://engnovate.firebaseapp.com/', 'mainFrame', A).action).toBe('block')
    expect(evaluateUrl('https://random-game.web.app/play', 'mainFrame', A).action).toBe('block')
  })
})
