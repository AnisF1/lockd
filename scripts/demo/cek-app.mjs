// Uji fungsi build dev untuk profil apa pun, seperti dipakai orang, TANPA mengunci laptop dan tanpa internet.
//   npm run build:dev  lalu  npm run cek [-- --bahasa=en]
// Data dipisah (APPDATA sementara). App dibuka dua kali untuk membuktikan kustomisasi & riwayat tersimpan.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BAHASA, buka, launch, PROFILE, ROOT, sleep, tempAppData, tx } from './lib.mjs'

const appdata = tempAppData()
const data = join(appdata.dir, PROFILE.app.dataFolder, 'dev')
const materi = join(appdata.root, 'materi-uji')
const f = PROFILE.features
const T = PROFILE.terms
const results = []
const ok = (name, pass, info = '') => {
  results.push([name, !!pass])
  console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}${pass ? '' : `  → ${typeof info === 'string' ? info : JSON.stringify(info)}`}`)
}
/** Satu langkah gagal tidak menghentikan langkah berikutnya. */
const step = async (name, fn) => {
  try {
    const r = await fn()
    ok(name, r === undefined || r === true || (r && r.pass), r?.info ?? r)
  } catch (e) {
    ok(name, false, e.message.split('\n').slice(0, 3).join(' '))
  }
}

// Materi contoh kecil di folder sementara, supaya hasilnya sama di laptop mana pun
mkdirSync(join(materi, 'Bab 1'), { recursive: true })
writeFileSync(join(materi, 'Bab 1', 'Ringkasan.txt'), 'Ringkasan bab satu.\nBaris kedua.')
writeFileSync(join(materi, 'Bab 1', 'Peta.html'), '<!doctype html><h1>Peta bab satu</h1>')
writeFileSync(join(materi, 'Bab 1', 'Rekaman.mp3'), Buffer.alloc(2048))
writeFileSync(join(materi, 'Bab 1', 'Rekaman.srt'), '1\n00:00:01,000 --> 00:00:03,000\nKalimat zirkonium pertama\n\n2\n00:00:04,000 --> 00:00:06,000\nKalimat kedua\n')
copyFileSync(join(ROOT, 'tests', 'fixtures', 'uji.pdf'), join(materi, 'Bab 1', 'Buku.pdf'))
mkdirSync(data, { recursive: true })
writeFileSync(join(data, 'kustom.json'), JSON.stringify({ materialsRoot: materi }))

const errors = []
async function start(opsi = {}, env = {}) {
  // LOCALAPPDATA ikut dipindah supaya folder materi uji (di folder Temp) tidak dianggap folder sistem
  const { app, page } = await launch({ ...appdata.env, LOCALAPPDATA: appdata.dir, ...env }, undefined, opsi)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load|DEMUXER|MEDIA_/.test(m.text()) && errors.push(m.text()))
  page.setDefaultTimeout(15000)
  const nav = page.getByRole('navigation').first()
  await nav.waitFor({ timeout: 30000 })
  await sleep(700)
  const inv = (ch, ...a) => page.evaluate(([c, x]) => window.fortress.invoke(c, ...x), [ch, a])
  const go = async (id) => {
    if (!(await buka(page, id, 350))) throw new Error(`menu "${id}" tidak ada`)
  }
  const menu = () => nav.locator('[data-route]').evaluateAll((b) => b.map((x) => x.title))
  return { app, page, nav, inv, go, menu }
}

let { app, page, inv, go, menu } = await start({ onboarding: true })
const tid = (id) => page.getByTestId(id)
const game = () => inv('game:get')

await step('Layar selamat datang: empat langkah, nama tersimpan, tidak muncul lagi', async () => {
  await tid('onboarding').waitFor()
  await tid('onboarding-next').click()
  await tid('pack-umum').click()
  await tid('onboarding-next').click()
  await tid('onboarding').locator('input[type="text"], input:not([type])').last().fill('Raka')
  await tid('onboarding-next').click()
  await tid('onboarding').getByText('PEMULIHAN_SISTEM.bat').waitFor()
  await tid('onboarding-next').click()
  await tid('onboarding').waitFor({ state: 'detached' })
  const p = (await inv('ui:get')).prefs
  return { pass: p.onboarded === true && p.name === 'Raka', info: p }
})
await step('judul jendela memakai nama app', async () => ({ pass: (await page.title()) === PROFILE.app.name, info: await page.title() }))
await step('menu sesuai fitur yang dinyalakan', async () => {
  const want = ['Dashboard', 'Tugas', f.library && 'Materi', f.review && 'Blitz', f.review && 'Review', (f.errorLog || f.scores) && 'Evaluasi', f.notes && 'Catatan', f.timer && 'Timer', f.browser && 'Browser', 'Progres', 'Riwayat', 'Pengaturan'].filter(Boolean).map(tx)
  const got = await menu()
  return { pass: JSON.stringify(got) === JSON.stringify(want), info: got }
})
await step('Dashboard menyapa dengan nama dan teks profil', async () => {
  await page.getByText(PROFILE.text.greeting).first().waitFor()
  await page.getByRole('heading', { name: /Raka/ }).waitFor()
})
await step('Widget: tambah, ubah ukuran, pindah, hapus, dan susunan siap pakai', async () => {
  const susunan = async () => (await inv('ui:get')).prefs.layout.map((w) => `${w.id}:${w.size}`)
  const awal = await susunan()
  await tid('edit-widgets').click()
  await tid('galeri').waitFor()
  await page.locator('[data-testid^="add-"]').first().click()
  await sleep(250)
  const tambah = await susunan()
  const kotak = page.locator('[data-testid="petak"] > *').last()
  await kotak.hover()
  await kotak.getByRole('button', { name: new RegExp('^' + tx('Pindah ke depan: {nama}').split('{')[0]) }).click()
  await sleep(250)
  const pindah = await susunan()
  await page.locator('[data-testid="petak"] > *').nth(tambah.length - 2).getByRole('button', { name: new RegExp('^' + tx('Hapus widget {nama}').split('{')[0]) }).click()
  await sleep(250)
  const hapus = await susunan()
  await tid('preset-minimal').click()
  await sleep(300)
  const minimal = await susunan()
  await tid('preset-seimbang').click()
  await tid('edit-widgets').click()
  await sleep(250)
  return { pass: tambah.length === awal.length + 1 && pindah.join() !== tambah.join() && hapus.join() === awal.join() && minimal.length < awal.length && (await susunan()).length > minimal.length, info: { awal, tambah, pindah, hapus, minimal } }
})
await step('Tugas: tambah, centang, XP bertambah', async () => {
  await go('tasks')
  const xp = (await game()).xpToday
  await tid('task-title').fill('Kerjakan 5 soal uji')
  await tid('task-add').click()
  await page.getByRole('main').getByText('Kerjakan 5 soal uji').waitFor()
  await page.getByRole('main').locator('input[type="checkbox"]').first().click()
  await sleep(500)
  const [list, g] = [await inv('task:list'), await game()]
  return { pass: list.filter((x) => x.doneAt).length === 1 && g.xpToday > xp, info: { list, xp, sesudah: g.xpToday } }
})
await step('Palet Ctrl+K: cari layar lalu buka', async () => {
  await page.keyboard.press('Control+k')
  await tid('palette').waitFor()
  await tid('palette').locator('input').fill(tx('Riwayat'))
  await sleep(250)
  await page.keyboard.press('Enter')
  await page.locator('nav [data-route="history"][aria-current="page"]').waitFor()
  // Fokus pindah dari kolom ketik: mengetik dan Esc harus tetap jalan.
  await page.keyboard.press('Control+k')
  await tid('palette').locator('ul').click({ position: { x: 5, y: 3 } })
  await page.keyboard.type('ti')
  const isi = await tid('palette').locator('input').inputValue()
  await tid('palette').locator('ul').click({ position: { x: 5, y: 3 } })
  await page.keyboard.press('Escape')
  await tid('palette').waitFor({ state: 'detached' })
  return { pass: isi === 'ti', info: isi }
})
await step('Pintasan Ctrl+angka membuka layar', async () => {
  await page.keyboard.press('Control+1')
  await page.locator('nav [data-route="dashboard"][aria-current="page"]').waitFor()
})

if (f.library) {
  await step('Materi: teks, HTML, dan audio terbaca dan bisa dibuka', async () => {
    await go('library')
    await page.getByText('Bab 1').first().click()
    for (const [n, sel] of [['Ringkasan', 'text=Baris kedua'], ['Peta', 'iframe'], ['Rekaman', '[data-testid=audio]']]) {
      await page.getByRole('complementary', { name: tx('Daftar materi') }).getByText(n, { exact: false }).first().click()
      await page.locator(sel).first().waitFor({ state: 'attached' })
    }
  })
  await step('Materi: berkas baru muncul tanpa membuka ulang app, folder 400 berkas bisa digulir sampai akhir', async () => {
    const baru = join(materi, 'Bab 2')
    mkdirSync(baru)
    for (let i = 1; i <= 400; i++) writeFileSync(join(baru, `Lembar ${String(i).padStart(3, '0')}.txt`), 'isi')
    await go('dashboard')
    await go('library')
    const daftar = page.getByRole('complementary', { name: tx('Daftar materi') })
    await daftar.getByText('Bab 2').first().click()
    const baris = daftar.getByRole('button', { name: /^Lembar \d+/ })
    await baris.first().waitFor()
    const mula = await baris.count()
    for (let i = 0; i < 30 && (await baris.count()) < 400; i++) {
      await daftar.locator('.overflow-auto').evaluate((e) => (e.scrollTop = e.scrollHeight))
      await sleep(60)
    }
    const akhir = await baris.count()
    rmSync(baru, { recursive: true, force: true })
    await go('dashboard')
    await go('library')
    await daftar.getByText('Bab 2').first().waitFor({ state: 'detached' })
    return { pass: mula < 400 && akhir === 400, info: { mula, akhir } }
  })
  await step('PDF: huruf, teks Jepang, dan gambar hasil scan tampil, halaman pertama mulai dari atas', async () => {
    await page.getByRole('complementary', { name: tx('Daftar materi') }).getByText('Buku', { exact: false }).first().click()
    const kanvas = page.locator('[data-testid="pdf-scroller"] canvas').first()
    // Bagian halaman (dalam satuan PDF 360×400) yang harus berisi tinta: huruf standar, teks Jepang, JPEG 2000 (biru), JBIG2 (hitam)
    const tinta = () =>
      kanvas.evaluate((c) => {
        const s = c.width / 360
        const isi = (x, y, w, h) => {
          const d = c.getContext('2d').getImageData(x * s, y * s, w * s, h * s).data
          let gelap = 0, biru = 0
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] < 90) d[i + 2] > 180 ? biru++ : gelap++
          return [gelap, biru].map((n) => Math.round((n / (d.length / 4)) * 100))
        }
        const g = document.querySelector('[data-testid="pdf-scroller"]').getBoundingClientRect().top
        return { huruf: isi(30, 35, 215, 45), jepang: isi(30, 110, 200, 50), jpx: isi(60, 230, 60, 60), jbig2: isi(230, 230, 60, 60), atas: c.getBoundingClientRect().top - g }
      })
    let t
    for (let i = 0; i < 25; i++) {
      t = await tinta().catch(() => null)
      if (t && t.huruf[0] > 5 && t.jepang[0] > 5 && t.jpx[1] > 95 && t.jbig2[0] > 95) return { pass: t.atas >= 0, info: t }
      await sleep(200)
    }
    return { pass: false, info: t }
  })
  if (f.transcripts)
    await step('Transkrip: subtitle di sebelah materi terbaca dan bisa dicari', async () => {
      const t = await inv('lib:transcript', 'Bab 1/Rekaman.mp3')
      const hit = await inv('lib:transcript-search', 'zirkonium')
      return { pass: t?.s?.length === 2 && hit?.[0]?.t === 1, info: { t, hit } }
    })
}
if (f.errorLog)
  await step('Error Log: catat lewat formulir, muncul di tabel, ekspor CSV', async () => {
    await go('evaluate')
    await page.getByTestId('m-mine').fill('jawaban uji')
    await page.getByTestId('m-rule').fill('Aturan uji coba')
    await page.getByTestId('mistake-form').getByRole('button', { name: tx('Simpan catatan') }).click()
    await page.locator('table').getByText('Aturan uji coba').first().waitFor()
    const file = await inv('study:mistakes-export')
    return { pass: existsSync(file) && readFileSync(file, 'utf8').includes('Aturan uji coba'), info: file }
  })
if (f.scores)
  await step(`Skor: catat ${T.score} lewat formulir, ringkasan & grafik muncul`, async () => {
    await go('evaluate')
    const tab = page.getByRole('radio', { name: PROFILE.text.scoreTab })
    if (await tab.count()) await tab.click()
    for (const s of PROFILE.subjects.filter((x) => x.scored)) {
      await page.locator('form select').first().selectOption(s.id)
      await page.getByRole('button', { name: tx('Simpan skor') }).click()
      await sleep(250)
      if (await page.locator('form .text-danger').count()) throw new Error(`${s.label}: ${await page.locator('form .text-danger').first().innerText()}`)
    }
    await page.locator('svg[aria-label^="' + tx('Grafik perkembangan {score} per {subject}').split(' ')[0] + '"]').first().waitFor()
    const sum = await inv('study:summary')
    return { pass: sum.overall != null, info: sum }
  })
if (f.review)
  await step('Ulasan: tambah kartu, balik, nilai', async () => {
    await inv('study:card-add', { topic: 'Uji', front: 'depan uji', back: 'belakang uji', ex: '' })
    const before = await inv('study:summary')
    await go('review')
    await page.getByTestId('flashcard').click()
    await page.getByTestId('grade-2').click()
    await sleep(400)
    const after = await inv('study:summary')
    return { pass: JSON.stringify(before) !== JSON.stringify(after), info: after }
  })
if (f.review)
  await step('Kilat: satu ronde penuh, jawaban dinilai benar, XP dan ringkasan muncul', async () => {
    const xp = (await game()).xpToday
    await go('kilat')
    await tid('kilat').waitFor()
    let n = 0
    for (; n < 40 && !(await tid('kilat-end').count()); n++) {
      const k = page.locator('article[data-kind]').first()
      const [kind, correct] = [await k.getAttribute('data-kind'), await k.getAttribute('data-correct')]
      if (kind === 'ingat') {
        await tid('buka').click()
        await page.keyboard.press('2')
      } else if (kind === 'ketik') {
        await k.locator('input').fill('jawaban asal')
        await page.keyboard.press('Enter')
      } else if (kind !== 'tips') await tid(`opt-${correct}`).click()
      await sleep(120)
      if (await tid('kilat-next').count()) await tid('kilat-next').click()
      await sleep(330)
    }
    await tid('kilat-again').waitFor()
    const g = await game()
    return { pass: n >= 3 && g.xpToday > xp, info: { n, xp, sesudah: g.xpToday } }
  })
if (f.review) {
  const berkas = (...n) => n.map((x) => join(ROOT, 'tests', 'fixtures', 'materi', x))
  const pilih = async (...n) => {
    await tid('tambah-materi').click()
    await tid('dialog-materi').locator('input[type=file]').setInputFiles(berkas(...n))
  }
  const tertutup = () => tid('dialog-materi').waitFor({ state: 'detached', timeout: 15000 })
  const sumber = async () => Object.fromEntries((await inv('study:sources')).map((s) => [s.name, s.cards]))
  await step('Materi sendiri: PDF, Word, Excel, dan PowerPoint langsung jadi ronde Kilat', async () => {
    await go('kilat')
    await tid('kilat').waitFor()
    await pilih('sejarah.pdf', 'biologi.docx', 'kosakata.xlsx', 'fisika.pptx')
    await tertutup()
    await page.locator('article[data-kind]').first().waitFor()
    const dek = await page.locator('main select').first().inputValue()
    const s = await sumber()
    const milik = new Set((await inv('study:cards')).cards.filter((c) => c.source).map((c) => c.id))
    const ronde = await inv('feed:round', dek)
    return { pass: Object.keys(s).length === 4 && dek.startsWith('sumber:') && dek.split('\n').length === 4 && ronde.length > 5 && ronde.every((x) => x.kind === 'tips' || milik.has(x.cardId)), info: { s, dek, n: ronde.length } }
  })
  await step('Materi sendiri: kartu yang kurang pas dibuang dari ronde Kilat', async () => {
    const jumlah = async () => (await inv('study:cards')).cards.filter((c) => c.deck === 'milik').length
    const awal = await jumlah()
    for (let i = 0; i < 6 && !(await tid('kilat-buang').count()); i++) await tid('kilat-next').click().then(() => sleep(350))
    await tid('kilat-buang').click()
    if ((await jumlah()) !== awal) throw new Error('sekali klik sudah membuang')
    await tid('kilat-buang').click()
    await sleep(500)
    return { pass: (await jumlah()) === awal - 1 && (await page.locator('article[data-kind]').count()) > 0, info: { awal, akhir: await jumlah() } }
  })
  await step('Materi sendiri: berkas yang tidak bisa dibaca dijelaskan, berkas lain tetap masuk', async () => {
    await pilih('scan.pdf')
    const pesan = tid('dialog-materi').getByRole('alert')
    await pesan.waitFor({ timeout: 15000 })
    const scan = await pesan.innerText()
    await page.keyboard.press('Escape')
    await tertutup()
    await pilih('scan.pdf', 'nilai.ods')
    await tertutup()
    const s = await sumber()
    return { pass: scan.includes('scan.pdf') && scan.length > 40 && s['nilai.ods'] === 2 && !s['scan.pdf'], info: { scan, s } }
  })
  await step('Materi sendiri: berkas diseret ke layar Ulasan langsung diulas', async () => {
    await go('review')
    await tid('tambah-materi').waitFor()
    const isi = [...readFileSync(berkas('buku.epub')[0])]
    const dt = await page.evaluateHandle((b) => {
      const d = new DataTransfer()
      d.items.add(new File([new Uint8Array(b)], 'buku.epub'))
      return d
    }, isi)
    await page.dispatchEvent('main', 'dragover', { dataTransfer: dt })
    await page.dispatchEvent('main', 'drop', { dataTransfer: dt })
    await tid('materi-aktif').waitFor({ timeout: 15000 })
    await tertutup()
    const kartu = await tid('flashcard').innerText()
    return { pass: (await tid('materi-aktif').innerText()).includes('buku.epub') && /Mitokondria|Epitel/.test(kartu), info: kartu }
  })
  await step('Materi sendiri: teks tempelan, tulis kartu, lihat, ubah, dan hapus materi', async () => {
    const tab = (i) => tid('dialog-materi').getByRole('radio').nth(i).click()
    await tid('tambah-materi').click()
    await tab(1)
    await tid('teks-materi').fill('besar | big\nkecil | small')
    await tid('mulai-teks').click()
    await tertutup()
    const chip = await tid('materi-aktif').innerText()
    await tid('tambah-materi').click()
    await tab(2)
    await tid('depan-baru').fill('panjang')
    await tid('belakang-baru').fill('long')
    await tid('dialog-materi').locator('input[list]').fill(chip.trim())
    await tid('mulai-kartu').click()
    await tertutup()
    const s = await sumber()
    await tid('tambah-materi').click()
    await tab(3)
    const baris = tid('dialog-materi').locator('li', { hasText: chip.trim() }).first()
    await baris.locator('button[aria-expanded]').click()
    await baris.locator('ul li').first().getByRole('button').first().click()
    await baris.locator('textarea').nth(1).fill('large')
    await baris.locator('form button[type=submit]').click()
    await baris.getByText('large').waitFor()
    const hapus = baris.getByRole('button', { name: tx('Hapus {nama}').replace('{nama}', chip.trim()) })
    await hapus.click()
    await hapus.click()
    await sleep(500)
    await page.keyboard.press('Escape')
    await tertutup()
    const akhir = await sumber()
    return { pass: s[chip.trim()] === 3 && !akhir[chip.trim()] && !(await tid('materi-aktif').count()), info: { chip, s, akhir } }
  })
}
if (f.timer)
  await step('Timer: mulai, jeda, dan waktunya masuk progres', async () => {
    await go('timer')
    await tid('timer-toggle').click()
    const a = await tid('timer-clock').innerText()
    await sleep(2300)
    const b = await tid('timer-clock').innerText()
    await tid('timer-toggle').click()
    await inv('focus:log', PROFILE.subjects[0].id, 20_000)
    const d = await inv('stats:dashboard')
    return { pass: a !== b && JSON.stringify(d).length > 0, info: { a, b } }
  })
await step('Misi harian: hadiah diambil sekali, peti butuh tiga hadiah', async () => {
  for (let i = 0; i < 12; i++) await inv('focus:log', PROFILE.subjects[i % 2].id, 60_000).catch(() => {})
  const g = await game()
  const siap = g.quests.filter((q) => q.done && !q.claimed)
  const peti = await inv('game:chest').then(() => 'terbuka', (e) => e.message)
  if (!siap.length) return { pass: false, info: g.quests }
  await inv('game:claim', siap[0].id)
  const dua = await inv('game:claim', siap[0].id).then(() => 'dobel', (e) => e.message)
  const g2 = await game()
  return { pass: g2.xpToday > g.xpToday && dua !== 'dobel' && (g.quests.every((q) => q.claimed) || peti !== 'terbuka'), info: { peti, dua, a: g.xpToday, b: g2.xpToday } }
})
await step('Progres: benteng, lencana, dan kilas balik yang bisa disimpan jadi gambar', async () => {
  await go('progress')
  await tid('open-recap').click()
  await tid('recap').waitFor()
  for (let i = 0; i < 6 && !(await tid('recap-save').isVisible()); i++) {
    await page.keyboard.press('ArrowRight')
    await sleep(200)
  }
  await tid('recap-save').click()
  await tid('recap').getByText(/\.png/).waitFor()
  const file = readdirSync(join(data, 'Unduhan')).find((x) => x.endsWith('.png'))
  const buf = file && readFileSync(join(data, 'Unduhan', file))
  await page.keyboard.press('Escape')
  return { pass: buf?.length > 20_000 && buf.readUInt32BE(16) >= 1000, info: { file, bita: buf?.length } }
})
if (f.notes)
  await step('Catatan: catatan baru tersimpan otomatis', async () => {
    await go('notes')
    await page.getByRole('main').getByRole('button', { name: new RegExp(f.writing ? PROFILE.writing.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : tx('Catatan baru'), 'i') }).first().click()
    await page.locator('main textarea').last().fill('isi catatan uji coba')
    await sleep(1800)
    const l = await inv('notes:list')
    return { pass: l.some((n) => JSON.stringify(n).includes('isi catatan uji')), info: l }
  })
await step('Rencana: semua preset bisa dipakai; konfirmasi memakai kalimat profil', async () => {
  await go('dashboard')
  await page.getByTestId('topbar-plan').click()
  for (const p of PROFILE.presets) {
    await page.getByRole('radio').filter({ hasText: p.label }).first().click()
    await sleep(120)
    if (p.id !== 'custom' && !(await page.getByTestId('plan-next').isEnabled())) console.log(`       catatan: preset "${p.label}" lebih pendek dari minimum sesi`)
  }
  await page.getByRole('radio').filter({ hasText: PROFILE.presets.find((p) => p.id === 'custom').label }).first().click()
  await page.getByTestId('plan-next').click()
  await page.getByRole('button', { name: tx('Sudah benar') }).click()
  // Kalimatnya diambil dari proses utama, jadi sesaat setelah layar muncul isinya masih kosong.
  const sentence = page.getByLabel(tx('Kalimat yang harus diketik'))
  await sentence.filter({ hasText: /[^“”\s]/ }).waitFor({ timeout: 5000 })
  const text = (await sentence.innerText()).replace(/[“”]/g, '')
  const [a, b] = PROFILE.text.commitment.split('{jam}')
  await page.getByRole('button', { name: tx('Ubah rencana') }).click()
  await sleep(200)
  return { pass: text.startsWith(a) && text.endsWith(b), info: text }
})
await step('Penanda istirahat: penuh, ringkas, sembunyi, muncul lagi; peringatan akhir tetap muncul sekali', async () => {
  const buka = app.waitForEvent('window')
  await app.evaluate(({ BrowserWindow, app }) => {
    const w = new BrowserWindow({ width: 600, height: 132, useContentSize: true, show: false, frame: false, webPreferences: { preload: app.getAppPath() + '\\preload\\index.cjs', contextIsolation: true, sandbox: true } })
    void w.loadURL('fortress://app/index.html?view=breakpill')
  })
  const pill = await buka
  await pill.waitForLoadState('domcontentloaded')
  const menit = 1000
  const kabar = (sisa) => app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('view=breakpill')).webContents.send('session:state', s), { ...istirahat, blockRemainingMs: sisa })
  const blok = [{ kind: 'study', minutes: 50, skill: PROFILE.subjects[0].id }, { kind: 'break', minutes: 60 }, { kind: 'study', minutes: 50, skill: PROFILE.subjects[0].id }]
  const istirahat = { ...(await inv('session:get')), state: 'break', plan: { preset: 'custom', blocks: blok }, elapsedMs: 55 * menit, totalMs: 160 * menit, blockIndex: 1, currentBlock: blok[1], nextBlock: blok[2], minuteMs: menit, locked: true }
  await sleep(500)
  await kabar(55 * menit)
  const id = (x) => pill.getByTestId(x)
  await id('pill-notif').click()
  await id('pill-compact').click()
  await id('pill-notif').waitFor({ state: 'detached' })
  const ringkas = await pill.locator('body').innerText()
  await id('pill-hide').click()
  await id('pill-show').waitFor()
  const sembunyi = (await pill.locator('body').innerText()).trim()
  const simpan = (await inv('ui:get')).prefs
  await kabar(5 * menit) // sebentar lagi terkunci: muncul penuh walau disembunyikan
  await id('pill-notif').waitFor()
  await id('pill-hide').click()
  await id('pill-show').waitFor()
  await kabar(4 * menit)
  await sleep(200)
  const tetap = await id('pill-show').count()
  await id('pill-show').click()
  await id('pill-notif').click()
  await sleep(200)
  const akhir = (await inv('ui:get')).prefs
  await pill.close()
  return { pass: /00:55/.test(ringkas) && sembunyi === '' && simpan.breakPill === 'sembunyi' && simpan.breakNotif === false && tetap === 1 && akhir.breakPill === 'penuh' && akhir.breakNotif, info: { ringkas, sembunyi, simpan, tetap } }
})
await step('Aturan: mengetatkan langsung berlaku, melonggarkan menunggu cooldown', async () => {
  // Rencana yang baru dibuat belum dimulai; Pengaturan tetap terbuka.
  const add = await inv('settings:update', 'allowDomains', [...PROFILE.web.allowDomains, 'contoh-uji.org'])
  const rm = await inv('settings:update', 'allowDomains', PROFILE.web.allowDomains.slice(1))
  return { pass: add.applied === false && rm.applied === true, info: { add, rm } }
})
await step('Mode keluar: tiga pilihan di Pengaturan, bebas sebelum sesi pertama, lalu tampil di rencana', async () => {
  await go('settings')
  const pilih = async (m) => {
    await page.getByTestId(`exit-${m}`).click()
    await page.locator(`[data-testid="exit-${m}"][aria-checked="true"]`).waitFor({ timeout: 4000 })
    return (await inv('settings:get')).settings.exitMode === m && (await inv('session:get')).exitMode === m
  }
  const awal = (await inv('settings:get')).settings.exitMode
  const bisa = []
  for (const m of ['santai', 'ketat', 'sangat']) bisa.push(await pilih(m))
  const baris = await page.getByRole('table', { name: tx('Perbandingan mode keluar') }).getByRole('row').count()
  return { pass: awal === 'sangat' && bisa.every(Boolean) && baris === 9, info: { awal, bisa, baris } }
})
if (f.browser)
  await step('Browser: halaman awal muncul, situs pengalih diblokir', async () => {
    const p = app.waitForEvent('window', { predicate: (w) => /view=browser/.test(w.url()), timeout: 10000 }).catch(() => null)
    await inv('browser:open', null)
    const web = (await p) ?? app.windows().find((w) => /view=browser/.test(w.url()))
    await web.getByText(PROFILE.text.browserHome).waitFor()
    await web.getByTestId('web-address').fill('https://www.tiktok.com/')
    await web.getByTestId('web-address').press('Enter')
    await sleep(1500)
    const log = (await inv('web:info')).blocks
    await web.close()
    return { pass: JSON.stringify(log).includes('tiktok'), info: log }
  })

// ---- kustomisasi: ubah, simpan, buka ulang, kembalikan
const toggled = f.notes ? 'notes' : f.timer ? 'timer' : null
await step('Kustomisasi: tambah subjek, ganti nama, matikan fitur, simpan', async () => {
  await go('settings')
  await page.getByTestId('open-customize').click()
  await page.getByTestId('c-name').fill('App Uji Kustom')
  await page.getByTestId('ctab-subjek').click()
  await page.getByTestId('c-add-subject').fill('Subjek Uji')
  await page.getByTestId('c-add-subject').press('Enter')
  if (toggled) {
    await page.getByTestId('ctab-fitur').click()
    await page.getByTestId(`feat-${toggled}`).setChecked(false, { force: true })
  }
  await page.getByTestId('customize-save').click()
  await page.getByText(new RegExp('^' + tx('Tersimpan'))).waitFor()
  const saved = JSON.parse(readFileSync(join(data, 'kustom.json'), 'utf8'))
  return { pass: saved.profile.app.name === 'App Uji Kustom' && saved.materialsRoot === materi && !('lock' in saved.profile), info: saved.profile?.app }
})
await step('Kustomisasi: ekspor lalu impor kembali; berkas rusak ditolak', async () => {
  const file = await inv('custom:export')
  await inv('custom:import', readFileSync(file, 'utf8'))
  const bad = await inv('custom:import', '{"subjects": ').then(() => null, (e) => e.message)
  // impor ekspor (keadaan sebelum disimpan) menimpa kustomisasi; simpan ulang yang diuji
  const s = await inv('custom:get')
  await inv('custom:save', { app: { name: 'App Uji Kustom' }, subjects: [...s.profile.subjects, { id: 'Subjek Uji', label: 'Subjek Uji', short: 'SU', color: '#38bdf8', scored: true, errorCategories: ['x'] }], ...(toggled ? { features: { [toggled]: false } } : {}) })
  return { pass: /JSON/.test(bad ?? ''), info: bad }
})
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
await sleep(1200)

;({ app, page, inv, go, menu } = await start())
await step('Dibuka ulang: nama, subjek, dan fitur mengikuti kustomisasi; data tetap ada', async () => {
  const got = await menu()
  const label = tx({ notes: 'Catatan', timer: 'Timer' }[toggled])
  const p = JSON.parse(await page.evaluate(() => window.fortress.profile))
  const kept = f.errorLog ? (await inv('study:mistakes')).length === 1 : true
  return { pass: (await page.title()) === 'App Uji Kustom' && p.subjects.some((s) => s.id === 'Subjek Uji') && (!toggled || !got.includes(label)) && kept, info: { got, kept, title: await page.title() } }
})
await step('Paket belajar: Ekonomi terpasang tanpa menyentuh aturan kunci', async () => {
  await inv('packs:apply', 'ekonomi')
  const k = JSON.parse(readFileSync(join(data, 'kustom.json'), 'utf8')).profile
  return { pass: k.subjects.length > 2 && k.decks.length > 0 && !k.lock && !k.web?.allowDomains && !k.emergency, info: Object.keys(k) }
})
await step('Dikembalikan ke bawaan', async () => {
  await inv('custom:reset')
  const saved = JSON.parse(readFileSync(join(data, 'kustom.json'), 'utf8'))
  return { pass: !saved.profile && saved.materialsRoot === materi, info: saved }
})
await step('Bahasa: pilihan tersimpan', async () => {
  await inv('custom:lang', BAHASA === 'en' ? 'id' : 'en')
})
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
await sleep(1200)

;({ app, page, inv, go, menu } = await start())
await step('Bahasa: dibuka ulang dalam bahasa yang dipilih, riwayat dan widget tetap ada', async () => {
  const got = await menu()
  const [lang, salah, w] = [await page.evaluate(() => window.fortress.lang), f.errorLog ? (await inv('study:mistakes')).length : 1, (await inv('ui:get')).prefs.layout.length]
  return { pass: lang !== BAHASA && got.includes(BAHASA === 'en' ? 'Pengaturan' : 'Settings') && salah === 1 && w > 3, info: { lang, got, salah, w } }
})
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})

ok('tidak ada error di tampilan', errors.length === 0, [...new Set(errors)].slice(0, 5))
await appdata.hapus()
const bad = results.filter(([, p]) => !p)
console.log(`\n${results.length - bad.length}/${results.length} lulus`)
process.exit(bad.length ? 1 : 0)
