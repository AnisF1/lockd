// Uji halaman utama dan halaman cara pasang (out-web) di Edge tanpa jendela: npm run build:web lalu
//   node scripts/demo/cek-halaman.mjs [--bahasa=en] [--foto=<folder>] [--hanya=<sebagian nama uji>]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { RILIS } from '../../src/web/utama/isiPasang.ts'
import { BAHASA, sleep } from './lib.mjs'
import { sajikanWeb } from './sajikan-web.mjs'

const FOTO = process.argv.find((a) => a.startsWith('--foto='))?.slice(7)
if (FOTO) mkdirSync(FOTO, { recursive: true })
const { url, hilang, tutup } = await sajikanWeb()
const EN = BAHASA === 'en'
const HALAMAN = EN ? url : `${url}id/`
const PASANG = EN ? `${url}install/` : `${url}id/pasang/`
const LOKAL = EN ? 'en-GB' : 'id-ID'

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const BATAS = process.env.CI ? 200 : 180
setTimeout(() => {
  console.log(`GAGAL  waktu habis (${BATAS} detik)`)
  browser.close().finally(() => process.exit(1))
}, BATAS * 1000).unref()
const galat = []
const luar = []
/** Konteks baru = pengunjung baru (belum pernah memilih bahasa). */
const buka = async (alamat, { lebar = 1366, tinggi = 768, tunggu = 'load', awal, ...opsi } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: lebar, height: tinggi }, locale: LOKAL, isMobile: lebar < 700, hasTouch: lebar < 700, ...opsi })
  const p = await ctx.newPage()
  p.setDefaultTimeout(15000)
  if (awal) await p.addInitScript(awal)
  p.on('pageerror', (e) => galat.push(e.message))
  p.on('console', (m) => m.type() === 'error' && galat.push(m.text()))
  p.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(url) && luar.push(r.url()))
  await p.goto(alamat, { waitUntil: tunggu })
  return p
}
/** Digulir sampai bawah, lalu ditunggu sampai semua gerakan masuknya selesai. */
const gulirSemua = async (p) => {
  await p.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) {
      scrollTo({ top: y, behavior: 'instant' })
      await new Promise((r) => setTimeout(r, 60))
    }
    // Digulir secepat ini, browser boleh melewati gambar yang ditunda; yang diuji di sini berkasnya.
    document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'))
    await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 8000))])
    for (let i = 0; i < 60 && document.querySelector('[data-m]:not(.tampak)'); i++) await new Promise((r) => setTimeout(r, 50))
    scrollTo({ top: 0, behavior: 'instant' })
  })
  await p.waitForFunction(() => !document.querySelector('[data-m]'))
}

/** Pemeriksaan yang sama untuk halaman utama lalu halaman cara pasang. */
const keduanya = async (f) => {
  const [utama, pasang] = [await f(HALAMAN), await f(PASANG)]
  return { pass: utama.pass && pasang.pass, info: { ...(utama.pass ? {} : { utama: utama.info }), ...(pasang.pass ? {} : { pasang: pasang.info }) } }
}

const uji = {
  'pengunjung baru dibawa ke bahasanya, dan pilihannya diingat': async () => {
    const p = await buka(url)
    await p.waitForURL(HALAMAN)
    const lain = EN ? `${url}id/` : url
    await p.locator('.bahasa a').click()
    await p.waitForURL((u) => u.href.split('?')[0] === lain)
    await p.goto(url)
    await p.waitForURL((u) => u.href === lain)
    const lang = await p.evaluate(() => document.documentElement.lang)
    // Tautan cara pasang yang dibagikan ke orang berbahasa lain pun sampai di bahasanya, di langkah yang sama.
    const q = await buka(`${url}install/#buka`)
    await q.waitForURL(`${PASANG}#buka`)
    await q.locator('.bahasa a').click()
    await q.waitForURL((u) => u.href.split('?')[0] === (EN ? `${url}id/pasang/` : `${url}install/`))
    return { pass: lang === (EN ? 'id' : 'en'), info: { lang, url: p.url() } }
  },
  'tidak ada yang melebar atau terpotong di semua lebar layar': () => keduanya(async (alamat) => {
    const salah = {}
    await Promise.all([320, 360, 390, 768, 1024, 1366, 1920].map(async (lebar) => {
      const p = await buka(alamat, { lebar, tinggi: lebar < 700 ? 780 : 768, reducedMotion: 'reduce' })
      // Yang belum muncul pun tidak boleh melebarkan halaman.
      const melar = await p.evaluate(() => { scrollTo(9999, 0); return scrollX })
      if (melar) salah[`${lebar} sebelum muncul`] = melar
      await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
      await gulirSemua(p)
      const r = await p.evaluate((w) => {
        const out = []
        if (document.documentElement.scrollWidth > w) out.push(`halaman ${document.documentElement.scrollWidth}`)
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('svg, .jalan, .cahaya, .lewati, .simbol')) continue
          const b = el.getBoundingClientRect()
          if (!b.width || !b.height) continue
          if ((b.right > w + 1 || b.left < -1) && !el.closest('.jendela')) out.push(`${el.tagName}.${el.className} ${Math.round(b.left)}..${Math.round(b.right)}`)
          const teks = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
          // Lingkaran nomor sengaja menonjol di sudut tombolnya; yang diukur tulisannya.
          const nomor = el.matches('.klik') && el.querySelector(':scope > .titik')
          if (nomor) nomor.style.display = 'none'
          if (teks && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && !el.closest('.bilah')) out.push(`teks ${el.tagName}.${el.className} ${el.scrollWidth}>${el.clientWidth}: ${el.textContent.slice(0, 30)}`)
          if (nomor) nomor.style.display = ''
        }
        // Baris menu harus muat di layar dan tidak menumpuk.
        const nav = [...document.querySelectorAll('.nav > *')].map((x) => x.getBoundingClientRect()).filter((b) => b.width)
        nav.slice(1).forEach((b, i) => b.left < nav[i].right - 1 && out.push('menu bertumpuk'))
        return out.slice(0, 6)
      }, lebar)
      if (r.length) salah[lebar] = r
      await p.context().close()
    }))
    // Dengan animasi penuh, bagian yang belum muncul bergeser lebih jauh: halamannya tetap tidak boleh melebar atau bisa digeser.
    await Promise.all([360, 1366].map(async (lebar) => {
      const p = await buka(alamat, { lebar, reducedMotion: 'no-preference' })
      const r = await p.evaluate(() => { scrollTo(9999, 0); return [scrollX, document.documentElement.scrollWidth - innerWidth] })
      if (r.some((x) => x > 0)) salah[`${lebar} animasi penuh`] = r
      await p.context().close()
    }))
    return { pass: !Object.keys(salah).length, info: salah }
  }),
  'semua tautan dan gambar benar': () => keduanya(async (alamat) => {
    const p = await buka(alamat)
    await gulirSemua(p)
    const r = await p.evaluate(async () => {
      const a = [...document.querySelectorAll('a[href]')]
      const mati = a.filter((x) => x.getAttribute('href').startsWith('#') && !document.getElementById(x.getAttribute('href').slice(1))).map((x) => x.getAttribute('href'))
      const dalam = [...new Set(a.map((x) => x.href.split('#')[0]).filter((x) => x.startsWith(location.origin)))]
      for (const x of dalam) if (!(await fetch(x)).ok) mati.push(x)
      // Tautan ke bagian tertentu di halaman lain: bagiannya harus ada di sana.
      for (const x of a.filter((x) => x.hash && x.origin === location.origin && x.pathname !== location.pathname)) if (!(await (await fetch(x.href)).text()).includes(` id="${x.hash.slice(1)}"`)) mati.push(x.href)
      const gambar = [...document.images].filter((i) => !i.naturalWidth || Math.abs(i.naturalWidth / i.naturalHeight - i.width / i.height) > 0.02 && getComputedStyle(i).objectFit === 'fill').map((i) => `${i.src} ${i.naturalWidth}x${i.naturalHeight} → ${i.width}x${i.height}`)
      return {
        mati, gambar, dalam: dalam.length,
        tanpaAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
        luar: [...new Set(a.map((x) => x.href).filter((x) => !x.startsWith(location.origin)))].filter((x) => !/^https:\/\/(github\.com\/AnisF1\/lockd|anisf1\.github\.io\/$)/.test(x)),
        kosong: [...document.querySelectorAll('a, button')].filter((x) => !(x.textContent.trim() || x.getAttribute('aria-label'))).length,
        judul: document.querySelectorAll('h1').length
      }
    })
    return { pass: !r.mati.length && !r.gambar.length && !r.tanpaAlt && !r.luar.length && !r.kosong && r.judul === 1 && r.dalam >= 3, info: r }
  }),
  'menu menggulir ke bagiannya, dan tidak ada bagian kosong yang terlewat': async () => {
    const p = await buka(HALAMAN)
    await sleep(700)
    const salah = []
    for (const id of ['tanya', 'sesi', 'keluar']) {
      await p.locator(`.menu a[href="#${id}"]`).click()
      await p.waitForFunction((id) => { const y = document.getElementById(id).getBoundingClientRect().top; return y > -5 && y < 130 }, id).catch(() => salah.push(id))
      await sleep(250)
    }
    // Semua yang ada di atas elemen terbawah yang sudah tampil harus ikut tampil.
    const kosong = await p.evaluate(() => {
      const batas = Math.max(...[...document.querySelectorAll('.tampak')].map((x) => x.getBoundingClientRect().top))
      return [...document.querySelectorAll('[data-m]:not(.tampak)')].filter((x) => x.getBoundingClientRect().top < batas).map((x) => x.className || x.tagName).slice(0, 5)
    })
    return { pass: !salah.length && !kosong.length, info: { salah, kosong } }
  },
  'simulasi benteng menghitung dengan aturan app': async () => {
    const p = await buka(HALAMAN)
    await p.waitForFunction(() => document.getElementById('s-geser').value === '120', null, { timeout: 15000 })
    const baca = () => p.evaluate(() => ({ jam: document.getElementById('s-jam').textContent, xp: document.getElementById('s-xp').textContent.replace(/\D/g, ''), level: +document.getElementById('s-level').textContent, gambar: document.querySelector('#benteng use:last-child').getAttribute('href'), nama: document.getElementById('s-nama').textContent }))
    const setel = (hari) => p.locator('#s-geser').evaluate((x, h) => ((x.value = h), x.dispatchEvent(new Event('input', { bubbles: true }))), hari)
    const awal = await baca()
    await setel(0)
    const nol = await baca()
    await p.locator('[data-menit="90"]').click()
    await setel(365)
    await sleep(200)
    const penuh = await baca()
    // level l butuh 50·l·(l−1) XP; 90 menit × 2 XP + 50 XP per sesi
    const xp = 365 * (90 * 2 + 50)
    let level = 1
    while (50 * (level + 1) * level <= xp) level++
    const pass = awal.jam === '100' && awal.xp === '18000' && awal.gambar === '#b7' && nol.jam === '0' && nol.gambar === '#b0' && penuh.jam === '547' && +penuh.xp === xp && penuh.level === level && penuh.gambar === '#b9'
    return { pass, info: { awal, nol, penuh, level } }
  },
  'simulasi berjalan sendiri lalu berhenti saat dipegang': async () => {
    const coba = async () => {
      const p = await buka(HALAMAN)
      const hari = () => p.locator('#s-geser').inputValue().then(Number)
      await p.waitForFunction(() => +document.getElementById('s-geser').value > 20)
      await p.locator('#s-geser').focus()
      await p.keyboard.press('ArrowRight')
      const a = await hari()
      await sleep(500)
      const b = await hari()
      await p.context().close()
      return { a, b }
    }
    // Laptop sedang sibuk: simulasinya keburu selesai sebelum dipegang, jadi belum menguji apa-apa. Diulang.
    let r = await coba()
    for (let i = 0; i < 2 && r.a >= 120; i++) r = await coba()
    return { pass: r.a === r.b && r.a < 120, info: r }
  },
  'Coba demo membuka app dalam bahasa yang sama, dan ada jalan baliknya': async () => {
    const p = await buka(HALAMAN)
    const tujuan = await p.locator('a[href*="demo/"]').evaluateAll((x) => [...new Set(x.map((a) => a.getAttribute('href')))])
    await p.locator('.hero a[href*="demo/"]').click()
    await p.locator('nav [data-route="dashboard"]').first().waitFor({ timeout: 15000 })
    const lang = await p.evaluate(() => document.documentElement.lang)
    await p.getByTestId('demo-tentang').click()
    await p.waitForURL(HALAMAN)
    return { pass: lang === BAHASA && tujuan.length === 1, info: { lang, tujuan } }
  },
  'animasinya jalan saat dibuka dan saat digulir, juga bila animasi Windows dimatikan': async () => {
    const cek = async (reducedMotion) => {
      // Dicatat sejak halaman dibuka: animasi pembuka yang pendek bisa sudah selesai sebelum sempat diperiksa.
      const p = await buka(HALAMAN, { reducedMotion, tunggu: 'commit', awal: () => { window.__gerak = new Set(); addEventListener('animationstart', (e) => e.target.closest('.hero, .nav') && window.__gerak.add(e.animationName), true) } })
      await p.waitForFunction(() => document.querySelector('.hero h1'))
      return p.evaluate(async () => {
        const tidur = (ms) => new Promise((r) => setTimeout(r, ms))
        // Satu kartu diikuti dari belum terlihat sampai selesai muncul.
        const k = document.querySelector('#fitur .kartu')
        const jarak = new DOMMatrix(getComputedStyle(k).transform).f
        const mulai = getComputedStyle(k).opacity
        // Lamanya dilaporkan browser sendiri, jadi tetap benar walaupun laptopnya sedang tersendat dan nilai di tengahnya terlewat.
        let pudar = 0
        k.addEventListener('transitionend', (e) => e.target === k && e.propertyName === 'opacity' && (pudar = Math.round(e.elapsedTime * 1000)))
        scrollTo({ top: k.getBoundingClientRect().top + scrollY - innerHeight / 2, behavior: 'instant' })
        let tengah = 0
        let macet = 0
        for (let i = 0, lalu = performance.now(); i < 400 && !pudar; i++) { const o = +getComputedStyle(k).opacity; if (o > 0 && o < 1) tengah++; await tidur(10); const kini = performance.now(); macet = Math.max(macet, Math.round(kini - lalu)); lalu = kini }
        const akhir = getComputedStyle(k).opacity
        const angka = document.querySelector('[data-hitung]')
        const awal = angka.textContent
        await tidur(400)
        for (let i = 0; i < 60 && window.__gerak.size < 4; i++) await tidur(50)
        return { gerak: [...window.__gerak], tanpaAnimasi: !document.documentElement.classList.contains('js'), mulai, jarak: Math.round(jarak), pudar, tengah, macet, akhir, angka: [awal, angka.dataset.hitung] }
      })
    }
    // Bila skripnya baru siap setelah 4 detik, halaman sengaja tampil tanpa animasi. Itu bukan yang diuji di sini: diulang.
    const pasti = async (gerak) => {
      let r = await cek(gerak)
      for (let i = 0; i < 2 && r.tanpaAnimasi; i++) r = await cek(gerak)
      return r
    }
    const [biasa, tenang] = await Promise.all([pasti('no-preference'), pasti('reduce')])
    const muncul = (r) => r.gerak.length >= 4 && r.mulai === '0' && r.pudar >= 200 && r.akhir === '1'
    // Yang mematikan animasi hanya mendapat pudar dan geseran pendek.
    return { pass: muncul(biasa) && muncul(tenang) && biasa.jarak > 50 && tenang.jarak > 0 && tenang.jarak < 40, info: { biasa, tenang } }
  },
  'terbaca penuh tanpa JavaScript, dan tidak ada yang tertinggal setelah animasinya selesai': () => keduanya(async (alamat) => {
    const cek = async (opsi) => {
      const p = await buka(alamat, opsi)
      if (opsi.javaScriptEnabled !== false) await gulirSemua(p)
      return p.evaluate(() => {
        const tersembunyi = [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, main figure, main .titik, main kbd')].filter((x) => { const s = getComputedStyle(x); return !x.closest('details:not([open])') && (+s.opacity < 1 || s.visibility !== 'visible' || (s.transform !== 'none' && s.transform !== 'matrix(1, 0, 0, 1, 0, 0)')) }).map((x) => x.textContent.slice(0, 30))
        return { tersembunyi: tersembunyi.slice(0, 5), teks: document.querySelector('main').innerText.length, angka: [...document.querySelectorAll('[data-hitung]')].every((x) => x.textContent === x.dataset.hitung) }
      })
    }
    // evaluate tetap bisa dipakai walaupun JavaScript halamannya dimatikan.
    const [tanpaJs, tenang, biasa] = await Promise.all([cek({ javaScriptEnabled: false }), cek({ reducedMotion: 'reduce' }), cek({})])
    return { pass: [tanpaJs, tenang, biasa].every((r) => !r.tersembunyi.length && r.angka && r.teks > 3500), info: { tanpaJs, tenang, biasa } }
  }),
  'bisa dipakai dengan keyboard dan jari': () => keduanya(async (alamat) => {
    const p = await buka(alamat)
    await p.keyboard.press('Tab')
    const lewati = await p.evaluate(() => ({ kelas: document.activeElement.className, y: document.activeElement.getBoundingClientRect().top }))
    await sleep(100)
    const hp = await buka(alamat, { lebar: 390, tinggi: 844, reducedMotion: 'reduce' })
    const kecil = await hp.evaluate(() => [...document.querySelectorAll('a, button, summary, label')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && !x.matches('.lewati, p a, footer a') && b.height < 38 }).map((x) => `${x.textContent.slice(0, 20)} ${Math.round(x.getBoundingClientRect().height)}`))
    await hp.locator('summary').nth(2).click()
    const terbuka = await hp.locator('details[open]').count()
    // Menu melayang di atas isi: tanpa efek buram, tulisan di belakangnya ikut terbaca.
    const buram = await hp.evaluate(() => getComputedStyle(document.querySelector('.nav')).backdropFilter)
    return { pass: lewati.kelas === 'lewati' && !kecil.length && terbuka >= 1 && buram.includes('blur'), info: { lewati, kecil, terbuka, buram } }
  }),
  'cara pasang: pilihan versi mengganti langkahnya, urutannya tetap benar, dan pilihannya diingat': async () => {
    const baca = (p) => p.evaluate(() => {
      const tampil = (x) => x.getClientRects().length > 0
      const langkah = [...document.querySelectorAll('.tahapan > li')].filter(tampil)
      const nama = langkah.map((x) => x.querySelector('h3').textContent)
      const daftar = [...document.querySelectorAll('.rel li')].filter(tampil).map((x) => x.textContent)
      return {
        id: langkah.map((x) => x.id), sama: JSON.stringify(nama) === JSON.stringify(daftar),
        berkas: [...new Set(document.querySelector('main').innerText.match(/Lockd-[\d.]+-(setup|portable)\.exe/g))],
        klik: document.querySelector('#download .klikan').innerText,
        // Nomor di gambar harus punya pasangan di langkahnya.
        titik: langkah.filter((x) => { const n = x.querySelectorAll('.klikan > li').length; return [...x.querySelectorAll('figure .titik')].filter(tampil).some((t) => !(+t.textContent >= 1 && +t.textContent <= n)) }).map((x) => x.id)
      }
    })
    const benar = (r, v) => r.sama && !r.titik.length && r.id.includes('installer') === (v === 'setup') && r.id.includes('pindah') === (v === 'portable') && r.id.length === 10 && r.klik.includes(`${v}.exe`) && !r.klik.includes(v === 'setup' ? 'portable' : 'setup')
    const p = await buka(PASANG)
    const setup = await baca(p)
    await p.locator('label:has(#v-portable)').click()
    const portable = await baca(p)
    await p.reload()
    const ingat = await p.locator('#v-portable').isChecked()
    const tanpa = await buka(PASANG, { javaScriptEnabled: false })
    await tanpa.locator('label:has(#v-portable)').click()
    const tanpaJs = await baca(tanpa)
    return { pass: benar(setup, 'setup') && benar(portable, 'portable') && benar(tanpaJs, 'portable') && ingat, info: { setup, portable, tanpaJs, ingat } }
  },
  'cara pasang: perintahnya bisa disalin, langkah yang dibaca ditandai, dan bisa balik ke halaman utama': async () => {
    const p = await buka(HALAMAN)
    // Papan klip laptop ini tidak disentuh: yang ditulis ke sana dicatat saja.
    await p.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => void (window.__salin = x) } }))
    await p.locator('a.tombol[href$="pasang/"], a.tombol[href$="install/"]').click()
    await p.waitForURL(PASANG)
    await p.locator('.sha summary').click()
    await p.locator('.sha button:visible').click()
    const salin = await p.evaluate(() => window.__salin)
    const label = await p.locator('.sha button:visible').innerText()
    const tertanda = []
    for (const id of ['installer', 'siap', 'darurat']) {
      await p.locator(`.rel a[href="#${id}"]`).click()
      await p.waitForFunction((id) => document.querySelector('.rel [aria-current]')?.hash === `#${id}`, id, { timeout: 5000 }).then(() => tertanda.push(id)).catch(() => {})
    }
    await p.locator('.merek').click()
    await p.waitForURL(HALAMAN)
    return { pass: salin === `Get-FileHash "$HOME\\Downloads\\${RILIS.setup.file}"` && label.trim() === (EN ? 'Copied' : 'Tersalin') && tertanda.length === 3, info: { salin, label, tertanda } }
  },
  'tulisannya kontras dengan latarnya': () => keduanya(async (alamat) => {
    const p = await buka(alamat, { reducedMotion: 'reduce' })
    const r = await p.evaluate(() => {
      const angka = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m }
      const campur = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1)
      const terang = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      const banding = (a, b) => { const [x, y] = [terang(a), terang(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
      const out = []
      for (const el of document.querySelectorAll('body *')) {
        if (!el.getClientRects().length || el.closest('svg, script, h1, .akhir h2, .langit, .jendela') || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
        // Tiap warna di gradasi dihitung; yang terburuk yang dipakai.
        const lapis = []
        for (let x = el; x; x = x.parentElement) {
          const s = getComputedStyle(x)
          const g = s.backgroundImage.match(/rgba?\([^)]+\)/g)?.map(angka) ?? []
          lapis.push([...(g.length ? g : [[0, 0, 0, 0]]).map((c) => campur3(c, angka(s.backgroundColor)))])
        }
        function campur3(a, b) { const al = a[3] + b[3] * (1 - a[3]); return al ? [0, 1, 2].map((i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / al).concat(al) : [0, 0, 0, 0] }
        let latar = [[13, 8, 32, 1]]
        for (const l of lapis.reverse()) latar = l.flatMap((c) => latar.map((b) => campur(c, b))).sort((a, b) => terang(a) - terang(b)).filter((_, i, a) => !i || i === a.length - 1)
        const s = getComputedStyle(el)
        const warna = angka(s.color)
        const rasio = Math.min(...latar.map((b) => banding(campur(warna, b), b)))
        const besar = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700)
        if (rasio < (besar ? 3 : 4.5)) out.push(`${rasio.toFixed(2)} ${el.tagName}.${el.className}: ${el.textContent.slice(0, 30)}`)
      }
      return out
    })
    return { pass: !r.length, info: r.slice(0, 8) }
  })
}

// Empat sekaligus: lebih dari itu membuat animasinya tersendat dan hasil ujinya tidak bisa dipercaya.
const hasil = []
const HANYA = process.argv.find((a) => a.startsWith('--hanya='))?.slice(8) ?? ''
const antre = Object.entries(uji).filter(([nama]) => nama.includes(HANYA))
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let u = antre.shift(); u; u = antre.shift()) {
    const [nama, f] = u
    const r = await f().catch((e) => ({ pass: false, info: e.message.split('\n').slice(0, 3).join(' ') }))
    console.log(`${r.pass ? 'LULUS' : 'GAGAL'}  ${nama}${r.pass && !HANYA ? '' : `  → ${JSON.stringify(r.info)}`}`)
    hasil.push(r.pass)
  }
}))
const bersih = !galat.length && !hilang.length && !luar.length
console.log(`${bersih ? 'LULUS' : 'GAGAL'}  tidak ada galat, berkas hilang, atau permintaan ke luar${bersih ? '' : `  → ${JSON.stringify({ galat: galat.slice(0, 5), hilang, luar: luar.slice(0, 5) })}`}`)
hasil.push(bersih)
if (FOTO)
  for (const [nama, alamat] of [['', HALAMAN], ['pasang-', PASANG]])
    for (const [lebar, tinggi] of [[1366, 768], [1920, 1080], [390, 844]]) {
      const p = await buka(alamat, { lebar, tinggi, reducedMotion: 'reduce' })
      await gulirSemua(p)
      if (!nama) await p.waitForFunction(() => document.getElementById('s-geser').value === '120', null, { timeout: 15000 })
      await p.addStyleTag({ content: '.nav{position:absolute!important}.langkah li,.rel{position:static!important}' })
      await sleep(400)
      await p.screenshot({ path: join(FOTO, `${nama}${BAHASA}-${lebar}.png`), fullPage: true, timeout: 20000 })
      await p.context().close()
    }
await browser.close()
tutup()
console.log(`${hasil.filter(Boolean).length}/${hasil.length} lulus`)
process.exit(hasil.every(Boolean) ? 0 : 1)
