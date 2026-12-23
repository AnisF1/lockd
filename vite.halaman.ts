import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import konten from './konten.json'
import { Benteng } from './src/renderer/src/components/Benteng'
import { CHEST_MAX, CHEST_MIN, FORTRESS_HOURS, FORTRESS_NAMES, xpForLevel, XP_PER_MINUTE, XP_PER_QUEST, XP_PER_SESSION, XP_RULES } from './src/shared/game'
import type { Lang } from './src/shared/i18n'
import { EN } from './src/shared/i18n/en'
import { ISI } from './src/shared/i18n/isi'
import { PACKS } from './src/shared/packs'
import { normalizeProfile, type DeckDef } from './src/shared/profileCore'
import { WIDGETS } from './src/shared/widgets'
import { Halaman, type DataApp } from './src/web/utama/Halaman'
import { isi, WEB } from './src/web/utama/isi'
import { isiPasang } from './src/web/utama/isiPasang'
import { HalamanPasang } from './src/web/utama/HalamanPasang'

// Menyusun halaman utama dan halaman cara pasang (src/web/utama) menjadi HTML jadi saat build, sekali per bahasa.
// Angka, nama tahap, dan gambar bentengnya diambil dari kode app.

/** Isi SVG satu tahap benteng, tanpa langitnya (langit digambar halaman ini sendiri). */
const gambarBenteng = (stage: number): string =>
  renderToStaticMarkup(createElement(Benteng, { stage, label: '', sky: false })).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<defs>.*?<\/defs>/, '').replace(/ class="[^"]*"/g, '')

export function dataApp(lang: Lang): DataApp {
  const nama = (x: string): string => (lang === 'en' ? (EN[x] ?? ISI[x] ?? x) : x)
  return {
    widget: WIDGETS.length,
    // Paket "Apa saja" memakai kartu bawaan di konten.json.
    kartu: PACKS.flatMap((p) => (p.patch?.decks ?? konten.decks) as DeckDef[]).reduce((n, x) => n + x.cards.length, 0),
    paket: PACKS.map((p) => nama(p.label)),
    xp: { menit: XP_PER_MINUTE, sesi: XP_PER_SESSION, misi: XP_PER_QUEST, peti: [CHEST_MIN, CHEST_MAX], ronde: XP_RULES.round.xp, salah: XP_RULES.mistake.xp, catatan: XP_RULES.note.xp, tugas: XP_RULES.task.xp, materi: XP_RULES.material.xp, kartu: XP_RULES.card.xp },
    jam: FORTRESS_HOURS,
    tahap: FORTRESS_NAMES.map(nama),
    gambar: FORTRESS_HOURS.map((_, i) => gambarBenteng(i)),
    level: Array.from({ length: 60 }, (_, i) => xpForLevel(i + 1)),
    jarak: normalizeProfile().srs.intervals.filter((x) => x > 0)
  }
}

type Hal = 'utama' | 'pasang'
/** Alamat tiap halaman, dihitung dari akar web. */
const ALAMAT: Record<Hal, Record<Lang, string>> = { utama: { en: '', id: 'id/' }, pasang: { en: 'install/', id: 'id/pasang/' } }

/**
 * Dijalankan sebelum halaman digambar: pengunjung berbahasa Indonesia diarahkan ke halaman Indonesianya, pilihan bahasa
 * diingat, dan animasi muncul hanya dipakai bila gerak.ts benar-benar jalan. `lain`: halaman yang sama dalam bahasa satunya.
 */
const awal = (lang: Lang, lain: string): string =>
  `(function(){var h=document.documentElement,u=new URL(location.href),m=u.searchParams.get('lang'),k='lockd-bahasa',s=null;try{if(m==='id'||m==='en')localStorage.setItem(k,m);s=localStorage.getItem(k)}catch(e){}var b=m||s||(/^(id|ms|jv|su)\\b/i.test(navigator.language)?'id':'en');` +
  (lang === 'en' ? `if(b==='id')return location.replace('${lain}'+location.hash);` : `if(m==='en')return location.replace('${lain}'+location.hash);`) +
  `if(m!==null){u.searchParams.delete('lang');history.replaceState(null,'',u)}h.classList.add('js');setTimeout(function(){if(!window.__jalan)h.classList.remove('js')},4000)})()`

function kepala(lang: Lang, hal: Hal): string {
  const s = hal === 'pasang' ? isiPasang(lang) : isi(lang)
  const alamat = ALAMAT[hal]
  const akar = '../'.repeat(alamat[lang].split('/').length - 1) || './'
  const skrip = awal(lang, akar + alamat[lang === 'en' ? 'id' : 'en'])
  const sandi = createHash('sha256').update(skrip).digest('base64')
  const url = WEB + alamat[lang]
  const aman = (x: string): string => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'sha256-${sandi}'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'" />
    <script>${skrip}</script>
    <title>${aman(s.judul)}</title>
    <meta name="description" content="${aman(s.deskripsi)}" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="en" href="${WEB}${alamat.en}" />
    <link rel="alternate" hreflang="id" href="${WEB}${alamat.id}" />
    <link rel="alternate" hreflang="x-default" href="${WEB}${alamat.en}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${aman(s.judul)}" />
    <meta property="og:description" content="${aman(s.deskripsi)}" />
    <meta property="og:image" content="${WEB}pratinjau.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#0d0820" />
    <link rel="icon" type="image/png" href="${akar}ikon.png" />`
}

export const halamanUtama = (): Plugin => ({
  name: 'halaman-utama',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      const [, lang, hal = 'utama'] = (html.match(/<!--halaman:(id|en)(?::(pasang))?-->/) ?? []) as [string?, Lang?, Hal?]
      if (!lang) return html
      const susun = (isinya: string): string => html.replace('<!--kepala-->', () => kepala(lang, hal)).replace(/<!--halaman:[\w:]+-->/, () => isinya)
      if (hal === 'pasang') return susun(renderToStaticMarkup(createElement(HalamanPasang, { lang })))
      const data = dataApp(lang)
      const s = isi(lang).simulasi
      // Dibaca utama.ts. "<" ditulis \u003c supaya tidak pernah menutup tag script.
      const untukSkrip = JSON.stringify({ jam: data.jam, tahap: data.tahap, level: data.level, xpMenit: data.xp.menit, xpSesi: data.xp.sesi, lang, teks: { hari: s.hari, tahap: s.tahap, benteng: s.benteng } }).replace(/</g, '\\u003c')
      return susun(`${renderToStaticMarkup(createElement(Halaman, { lang, data }))}\n    <script type="application/json" id="data">${untukSkrip}</script>`)
    }
  }
})
