// Audit tampilan (DEV, tanpa kunci): setiap layar di beberapa ukuran jendela, cari teks terpotong, tumpang tindih,
// dan konten yang meluber ke samping. Pemakaian: node scripts/demo/audit-ui.mjs [--bahasa=en] [--terang] [--shots] [--sizes=1920x1080,1024x720]
import { BAHASA, buka, isiContoh, isiRiwayat, launch, PROFILE, shot, sisaIndonesia, sleep, tempAppData } from './lib.mjs'
const args = process.argv.slice(2)
const SHOTS = args.includes('--shots')
const sizeArg = args.find((a) => a.startsWith('--sizes='))
const SIZES = (sizeArg ? sizeArg.slice(8) : '1920x1080,1366x768,1024x720,768x900').split(',').map((s) => s.split('x').map(Number))
const F = PROFILE.features
const SCREENS = ['dashboard', 'widget', 'palet', 'rencana', 'tasks', F.library && 'library', F.review && 'kilat', F.review && 'review', ...(F.review ? ['m-berkas', 'm-teks', 'm-kartu', 'm-daftar'] : []), (F.errorLog || F.scores) && 'evaluate', F.scores && 'skor', F.notes && 'notes', F.timer && 'timer', 'progress', 'kilas', 'history', 'settings', 'k-umum', 'k-subjek', 'k-fitur', 'k-sesi', 'k-nilai', 'k-kartu', 'k-browser', 'k-lanjutan', 'x-konfirmasi', 'x-sesi', 'x-santai', 'x-ketat', 'x-sangat'].filter(Boolean)
const CUSTOM = PROFILE.presets.find((p) => p.id === 'custom').label
const appdata = tempAppData()
let { app, page } = await launch({ ...appdata.env, FORTRESS_LOG_STDOUT: '' })
const errors = []
const watch = () => page.on('pageerror', (e) => errors.push(e.message))
watch()

// Data contoh dengan kategori terpanjang di profil, supaya kartu dan tabel diuji dalam keadaan terisi
await isiContoh(page, PROFILE, PROFILE.subjects.flatMap((s) => s.errorCategories).sort((a, b) => b.length - a.length)[0])
if (F.review) {
  const depan = PROFILE.subjects.flatMap((s) => s.errorCategories)
  await page.evaluate((d) => window.fortress.invoke('study:cards-add', 'Final_semester_summary_with_all_chapters_revised_again_(2).docx', d.map((x, i) => ({ topic: '', front: x + ' ' + i, back: x + ' '.repeat(1) + x.repeat(3) }))), depan)
}
await page.evaluate((x) => window.fortress.invoke('settings:update', 'theme', x), args.includes('--terang') ? 'light' : 'dark')
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
await sleep(900)
isiRiwayat(appdata.dir)
;({ app, page } = await launch({ ...appdata.env, FORTRESS_LOG_STDOUT: '' }))
watch()
await sleep(1200)
// Perayaan lencana dari riwayat contoh hanya dikirim sekali: muat ulang supaya tidak menutupi layar yang diperiksa.
await page.reload()
await page.waitForSelector('nav')
await sleep(600)

// custom = tab Kustomisasi: kolom isian bebas boleh lebih panjang dari kotaknya (bisa digeser dengan kursor)
const audit = (custom) =>
  page.evaluate((custom) => {
    const out = []
    const vis = (el) => {
      if (!el.checkVisibility()) return null // mis. isi <details> yang masih terlipat
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return null
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return null
      let L = r.left, T = r.top, R = r.right, B = r.bottom
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const acs = getComputedStyle(a)
        if (acs.overflowX === 'visible' && acs.overflowY === 'visible') continue
        const ar = a.getBoundingClientRect()
        L = Math.max(L, ar.left); T = Math.max(T, ar.top); R = Math.min(R, ar.right); B = Math.min(B, ar.bottom)
      }
      R = Math.min(R, innerWidth); B = Math.min(B, innerHeight)
      if (R - L < 2 || B - T < 2) return null
      return { left: L, top: T, right: R, bottom: B, full: r }
    }
    const desc = (el) => {
      const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 50)
      return `<${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 3).join('.') : ''}> "${t}"`
    }
    const leaves = []
    // Jendela mengambang (palet, kilas balik) memang menutupi halaman: yang diperiksa hanya isinya.
    const akar = document.querySelector('[data-testid="palette"], [data-testid="recap"]') ?? [...document.querySelectorAll('[role="dialog"]')].at(-1) ?? document.body
    for (const el of akar.querySelectorAll('*')) {
      // kotak bergulir yang tertekan sampai isinya tidak terlihat
      if (el.clientHeight < 10 && el.clientWidth > 10 && el.scrollHeight > 20 && el.checkVisibility() && getComputedStyle(el).overflowY !== 'visible') out.push(['gepeng', desc(el)])
      if (el.closest('[aria-hidden="true"],svg,webview,[data-audit-ignore]')) continue
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || el.tagName === 'INPUT'
      if (!hasText) continue
      const r = vis(el)
      if (!r) continue
      leaves.push({ el, r })
      const cs = getComputedStyle(el)
      // teks terpotong tanpa elipsis
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && cs.textOverflow !== 'ellipsis')
        out.push(['terpotong', desc(el)])
      if (el.scrollHeight > el.clientHeight + 2 && cs.overflowY === 'hidden' && !/line-clamp/.test(el.className) && cs.webkitLineClamp === 'none' && el.clientHeight > 0)
        out.push(['terpotong-vertikal', desc(el)])
      if (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'range' && el.scrollWidth > el.clientWidth + 1 && el.value && !custom) out.push(['isi-input-terpotong', desc(el)])
      // tulisan tombol turun baris sampai melewati tepi tombolnya
      const btn = el.closest('button')
      if (btn && btn.scrollHeight > btn.clientHeight + 3 && getComputedStyle(btn).overflowY === 'visible') out.push(['tombol-meluber', desc(btn)])
      // keluar dari bingkai leluhur yang memotong
      let a = el.parentElement
      while (a && a !== document.body) {
        const acs = getComputedStyle(a)
        if (acs.overflowX !== 'visible' || acs.overflowY !== 'visible') {
          const ar = a.getBoundingClientRect()
          const scrollsX = (acs.overflowX === 'auto' || acs.overflowX === 'scroll')
          const scrollsY = (acs.overflowY === 'auto' || acs.overflowY === 'scroll')
          const f = r.full
          if ((!scrollsX && (f.right > ar.right + 1 || f.left < ar.left - 1)) || (!scrollsY && (f.bottom > ar.bottom + 1 || f.top < ar.top - 1)))
            out.push(['keluar-bingkai', desc(el) + ' ⊄ ' + desc(a).slice(0, 60)])
          break
        }
        a = a.parentElement
      }
      // teks melewati tepi kartunya (kartu tidak memotong isi, jadi tidak terdeteksi di atas)
      const card = el.parentElement?.closest('.kartu, .kartu-aksen, [class*="rounded-2xl"]')
      if (card && cs.position !== 'absolute' && cs.position !== 'fixed') {
        const cr = card.getBoundingClientRect()
        const er = el.getBoundingClientRect()
        if (er.right > cr.right + 1 || er.left < cr.left - 1) out.push(['keluar-kartu', desc(el)])
      }
      // ellipsis tanpa tooltip
      if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && !el.title && !el.closest('[title]')) out.push(['elipsis-tanpa-title', desc(el)])
    }
    // tumpang tindih antar teks
    for (let i = 0; i < leaves.length; i++)
      for (let j = i + 1; j < leaves.length; j++) {
        const A = leaves[i], B = leaves[j]
        if (A.el.contains(B.el) || B.el.contains(A.el)) continue
        const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left)
        const h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top)
        // teks sebaris yang turun baris punya kotak luar yang lebar: bandingkan tiap potongan barisnya
        const ra = [...A.el.getClientRects()], rb = [...B.el.getClientRects()]
        const hit = ra.length + rb.length === 2 || ra.some((p) => rb.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3))
        if (w > 3 && h > 3 && hit) {
          // abaikan bila salah satu tertutup modal/di luar layar
          out.push(['tumpang-tindih', desc(A.el) + ' × ' + desc(B.el)])
        }
      }
    // kontras teks (WCAG AA: 4,5; teks besar 3). Teks di atas gradien/gambar dan tombol nonaktif dilewati.
    const kanvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const warna = new Map()
    const rgba = (c) => {
      if (!warna.has(c)) {
        kanvas.clearRect(0, 0, 1, 1)
        kanvas.fillStyle = c
        kanvas.fillRect(0, 0, 1, 1)
        const [r, g, b, a] = kanvas.getImageData(0, 0, 1, 1).data
        warna.set(c, [r, g, b, a / 255])
      }
      return warna.get(c)
    }
    const timpa = (a, b) => a.slice(0, 3).map((x, i) => x * a[3] + b[i] * (1 - a[3]))
    const terang = (c) => c.reduce((t, x, i) => t + [0.2126, 0.7152, 0.0722][i] * ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), 0)
    for (const { el } of leaves) {
      if (el.tagName === 'INPUT' || el.closest(':disabled, [inert], [aria-disabled="true"], option')) continue
      const lapis = []
      let lewati = false
      let redup = 1
      for (let a = el; a; a = a.parentElement) {
        const cs = getComputedStyle(a)
        redup *= Number(cs.opacity)
        const c = rgba(cs.backgroundColor)
        if (cs.backgroundImage !== 'none' || cs.position === 'absolute' || cs.position === 'fixed') lewati = true
        if (c[3] > 0) lapis.push(c)
        if (c[3] === 1 || lewati) break
      }
      if (lewati || redup < 0.99) continue
      const dasar = lapis.reverse().reduce((b, a) => timpa(a, b), [0, 0, 0])
      const cs = getComputedStyle(el)
      const [x, y] = [terang(timpa(rgba(cs.color), dasar)), terang(dasar)].sort((a, b) => b - a)
      const px = parseFloat(cs.fontSize)
      const batas = px >= 24 || (px >= 18.6 && Number(cs.fontWeight) >= 700) ? 3 : 4.5
      const rasio = (x + 0.05) / (y + 0.05)
      if (rasio < batas) out.push(['kontras', `${rasio.toFixed(2)} ${desc(el)}`])
    }
    // halaman meluber ke samping
    for (const el of document.querySelectorAll('main, main *, [role="main"]')) {
      const cs = getComputedStyle(el)
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2 && !el.matches('[data-hscroll]')) out.push(['geser-samping', desc(el)])
    }
    return [...new Map(out.map((o) => [o.join('|'), o])).values()]
  }, custom)

// x-… = layar sesi dan tiga mode keluar, dengan keadaan tiruan (tidak ada sesi yang dimulai)
const M = 60_000
const awal = await page.evaluate(() => window.fortress.invoke('session:get'))
const panjang = [...PROFILE.subjects].sort((a, b) => b.label.length - a.label.length).map((s) => s.id)
const blocks = [{ kind: 'study', minutes: 50, skill: panjang[0] }, { kind: 'break', minutes: 10 }, { kind: 'study', minutes: 50, skill: panjang[1] ?? panjang[0] }]
const tiruan = { ...awal, plan: { preset: 'custom', blocks }, sessionId: 1, minuteMs: M, totalMs: 110 * M, isDev: false }
const jalan = { ...tiruan, locked: true, state: 'studying', elapsedMs: 10 * M, blockIndex: 0, blockRemainingMs: 40 * M, currentBlock: blocks[0], nextBlock: blocks[1] }
const LAYAR_X = {
  'x-konfirmasi': [{ ...tiruan, state: 'planned' }],
  'x-sesi': [{ ...jalan, exitMode: 'santai' }],
  'x-santai': [{ ...jalan, exitMode: 'santai' }, { stages: [4], stage: 4, countdownRemainingMs: 0, countdownTotalMs: M }],
  'x-ketat': [{ ...jalan, exitMode: 'ketat' }, { stages: [1, 4], stage: 1, reasonMinWords: 50 }],
  'x-sangat': [{ ...jalan, exitMode: 'sangat' }, { stages: [1, 2, 3, 4], stage: 3, prompt: PROFILE.app.name, attempts: 2 }]
}
const kirim = (ch, x) => app.evaluate(({ BrowserWindow }, [ch, x]) => BrowserWindow.getAllWindows()[0].webContents.send(ch, x), [ch, x])
await app.evaluate(({ ipcMain }) => {
  for (const c of ['em:status', 'em:open', 'em:cancel', 'em:word']) ipcMain.removeHandler(c)
  ipcMain.handle('em:status', () => globalThis.__em)
  ipcMain.handle('em:word', () => ({ ok: true }))
  ipcMain.handle('em:cancel', () => null)
})
const layarX = async (name) => {
  const [snap, em] = LAYAR_X[name]
  await kirim('session:state', snap)
  if (!em) return
  await app.evaluate((_e, x) => void (globalThis.__em = x), { paragraph: null, paragraphIndex: null, prompt: null, essayElapsedMs: 0, essayMinMs: 40 * M, countdownRemainingMs: 5 * M, countdownTotalMs: 5 * M, reasonMinWords: 100, essayMinWords: 250, message: null, attempts: 1, mode: snap.exitMode, ...em })
  await sleep(150)
  await kirim('em:armed', { windowMs: 5000 })
  await sleep(100)
  await page.keyboard.type(BAHASA === 'en' ? 'EMERGENCY' : PROFILE.emergency.word)
  await page.locator('#em-title').waitFor({ timeout: 3000 })
}

let total = 0
for (const [w, h] of SIZES) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; win.unmaximize(); win.setContentSize(w, h) }, [w, h])
  await sleep(500)
  for (const name of SCREENS) {
    const inCustom = name.startsWith('k-')
    try {
      if (name.startsWith('x-')) { if (name === 'x-konfirmasi') await buka(page, 'dashboard'); await layarX(name) }
      else if (name === 'widget') { await buka(page, 'dashboard'); await page.getByTestId('edit-widgets').click() }
      else if (name === 'palet') await page.keyboard.press('Control+k')
      else if (name === 'rencana') { await buka(page, 'dashboard'); await page.getByTestId('topbar-plan').click() }
      else if (name.startsWith('m-')) {
        const i = ['m-berkas', 'm-teks', 'm-kartu', 'm-daftar'].indexOf(name)
        await buka(page, i % 2 ? 'review' : 'kilat')
        await page.getByTestId('tambah-materi').click()
        await page.getByTestId('dialog-materi').getByRole('radio').nth(i).click()
        if (i === 3) await page.getByTestId('dialog-materi').locator('button[aria-expanded]').first().click()
      }
      else if (name === 'skor') { await buka(page, 'evaluate'); await page.getByRole('radiogroup').first().getByRole('radio').nth(1).click() }
      else if (name === 'kilas') { await buka(page, 'progress'); await page.getByTestId('open-recap').click() }
      else if (name === 'k-umum') { await buka(page, 'settings'); await page.getByTestId('open-customize').click() }
      else if (inCustom) await page.getByTestId(`ctab-${name.slice(2)}`).click({ timeout: 3000 })
      else if (!(await buka(page, name))) throw new Error('menu tidak ada')
    } catch (e) { console.log(`[audit] ${w}x${h} ${name}: tombol tidak ditemukan — ${e.message.split('\n')[0]}`); total++; continue }
    await sleep(400)
    if (name === 'rencana') { const k = page.getByRole('radio').filter({ hasText: CUSTOM }).first(); if (await k.count()) { await k.click(); await sleep(300) } }
    if (inCustom) { await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => (d.open = true))); await sleep(150) }
    const found = [...(await audit(inCustom)), ...(await sisaIndonesia(page)).map((x) => ['bahasa-indonesia', x])]
    total += found.length
    console.log(`[audit] ${w}x${h} ${name}: ${found.length}`)
    for (const f of found.slice(0, 12)) console.log('   ', f[0], '—', f[1])
    // sisa halaman di bawah lipatan ikut diperiksa
    if (!['widget', 'palet', 'kilas', 'kilat'].includes(name)) {
      const turun = await page.evaluate(() => { const x = [...document.querySelectorAll('main .overflow-auto, main .overflow-y-auto')].sort((a, b) => b.clientHeight - a.clientHeight)[0]; if (!x || x.scrollHeight <= x.clientHeight + 40) return false; x.scrollTo(0, x.clientHeight * 0.9); return true })
      if (turun) {
        await sleep(200)
        const lagi = (await audit(inCustom)).filter((f) => !found.some((g) => g.join() === f.join()))
        total += lagi.length
        for (const f of lagi.slice(0, 12)) console.log('    (bawah)', f[0], '—', f[1])
      }
    }
    if (SHOTS) await shot(page, `audit-${BAHASA}-${w}-${name}`)
    if (['palet', 'kilas'].includes(name) || name.startsWith('m-')) await page.keyboard.press('Escape')
    if (name === 'widget') await page.getByTestId('edit-widgets').click()
    if (LAYAR_X[name]?.[1]) await page.getByRole('dialog').getByRole('button').first().click()
    if (name.startsWith('x-')) { await kirim('session:state', awal); await sleep(250) }
  }
}
console.log(`[audit] total temuan ${total}; pageerror ${errors.length}`, errors.slice(0, 3))
await app.evaluate(({ app }) => app.exit(0))
await appdata.hapus()
if (total || errors.length) process.exitCode = 1
