import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { StudyStore } from '../src/main/studyStore'
import { makeCards, SIDE_MAX, type MadeCard } from '../src/shared/cardMaker'
import { csvBlocks, docxBlocks, fileBlocks, htmlBlocks, pdfBlocks, subtitleBlocks, textBlocks, whyUnreadable, type PdfItem } from '../src/shared/docText'
import { buildRound, distractors } from '../src/shared/feed'
import { buildQueue, inDeck, OWN_MAX, sourceDeck } from '../src/shared/study'

// Berkas uji dibuat oleh scripts/demo/buat-berkas-uji.py dengan pustaka Office yang sesungguhnya.
const read = (f: string) => new Uint8Array(readFileSync(new URL(`./fixtures/materi/${f}`, import.meta.url)))
const cards = async (f: string) => makeCards(await fileBlocks(f, read(f)))
const pairs = (c: MadeCard[]) => Object.fromEntries(c.map((x) => [x.front, x.back]))
const fromText = (s: string) => pairs(makeCards(textBlocks(s)))

async function pdf(f: string) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: read(f), verbosity: 0 }).promise
  const pages: PdfItem[][] = []
  for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items as PdfItem[])
  return pdfBlocks(pages)
}

describe('berkas → kartu', () => {
  it('Word: definisi, kata tebal, butir, tabel, dan soal dengan kunci; daftar pustaka dilewati', async () => {
    const c = await cards('biologi.docx')
    expect(pairs(c)).toEqual({
      Fotosintesis: 'proses pembuatan makanan pada tumbuhan hijau dengan bantuan cahaya matahari',
      'Zat hijau daun bernama ____ menyerap cahaya merah dan biru di dalam kloroplas.': 'klorofil',
      'Bahan yang dibutuhkan': '• air dari akar\n• karbon dioksida dari udara\n• cahaya matahari',
      Stomata: 'celah kecil di permukaan daun',
      Xilem: 'pembuluh pengangkut air',
      Floem: 'pembuluh pengangkut hasil fotosintesis',
      'Gas apa yang dihasilkan fotosintesis?': 'Oksigen'
    })
    expect(c.find((x) => x.front === 'Xilem')!.topic).toBe('Istilah')
  })
  it('Excel: kolom dikenali dari judulnya, tanggal dan persen terbaca, lembar tersembunyi dilewati', async () => {
    const c = await cards('kosakata.xlsx')
    expect(c[0]).toEqual({ topic: 'Sifat', front: 'abundant', back: 'melimpah', ex: 'Water is abundant here.' })
    expect(pairs(c)).toMatchObject({ 'Uranus · Dikunjungi': '24/01/1986', 'Uranus · Bagian': '25.5%', 'Neptunus · Radius (km)': '24622', Majapahit: 'Raden Wijaya' })
    expect(c.some((x) => /terlihat|Pendiri/.test(x.front + x.back))).toBe(false)
  })
  it('PowerPoint: urutan salindia, rumus, daftar, dan tabel dengan kepala', async () => {
    const c = await cards('fisika.pptx')
    expect(c.map((x) => x.front)).toEqual(['Inersia', 'F = ?', 'Aksi', 'Lapisan Atmosfer', 'Gaya', 'Energi'])
    expect(pairs(c)['F = ?']).toBe('m × a')
  })
  it('PDF: baris terpotong disambung, kaki halaman dibuang, isi sel yang turun baris kembali ke selnya', async () => {
    const b = await pdf('sejarah.pdf')
    expect(JSON.stringify(b)).not.toMatch(/Sejarah Dunia - Bab/)
    expect(b).toContainEqual({ k: 'h', text: 'Perang Dunia II' })
    expect(pairs(makeCards(b))).toMatchObject({ Blitzkrieg: 'serangan kilat dengan tank dan pesawat', 'Franklin Roosevelt': 'presiden Amerika Serikat pada masa perang', 'Markas besarnya berada di ____.': 'New York' })
    expect(await pdf('scan.pdf')).toEqual([])
  })
  it('OpenDocument dan EPUB', async () => {
    expect(pairs(await cards('ekonomi.odt'))).toEqual({ Inflasi: 'kenaikan harga barang & jasa secara umum dan terus-menerus', Deflasi: 'penurunan harga secara umum' })
    expect(pairs(await cards('nilai.ods'))).toEqual({ Jepang: 'Tokyo', Mesir: 'Kairo' })
    expect(pairs(await cards('buku.epub'))).toEqual({ Mitokondria: 'tempat respirasi sel – penghasil energi', Epitel: 'jaringan pelapis tubuh' })
  })
  it('CSV, HTML, Markdown, dan takarir', () => {
    expect(pairs(makeCards(csvBlocks('kata;arti\n"besar; luas";"big ""wide"""\nkecil;small')))).toEqual({ 'besar; luas': 'big "wide"', kecil: 'small' })
    expect(pairs(makeCards(htmlBlocks('<head><title>x</title></head><script>a: b</script><table><tr><th>Hewan</th><th>Suara</th></tr><tr><td>Kucing</td><td>meong</td></tr></table>')))).toEqual({ Kucing: 'meong' })
    expect(fromText('# Kimia\n\n| Unsur | Lambang |\n|---|---|\n| Emas | Au |\n\n**Katalis** mempercepat reaksi tanpa ikut habis bereaksi.')).toEqual({ Emas: 'Au', '____ mempercepat reaksi tanpa ikut habis bereaksi.': 'Katalis' })
    expect(subtitleBlocks('1\n00:00:01,000 --> 00:00:02,000\n<i>Air mendidih</i>\n\n2\n00:00:02,000 --> 00:00:03,000\npada 100 derajat.')).toEqual([{ k: 'p', text: 'Air mendidih pada 100 derajat.' }])
  })
  it('teks tempelan: "depan | belakang | contoh | topik", tab, dan tanya jawab', () => {
    expect(makeCards(textBlocks('apel | apple | I eat an apple. | Buah\nroti | bread | | Makanan'))).toEqual([
      { topic: 'Buah', front: 'apel', back: 'apple', ex: 'I eat an apple.' },
      { topic: 'Makanan', front: 'roti', back: 'bread', ex: '' }
    ])
    expect(fromText('satu\tone\ndua\ttwo')).toEqual({ satu: 'one', dua: 'two' })
    expect(fromText('Q: Siapa penemu telepon?\nA: Alexander Graham Bell\n\nApa ibu kota Prancis?\nParis')).toEqual({ 'Siapa penemu telepon?': 'Alexander Graham Bell', 'Apa ibu kota Prancis?': 'Paris' })
  })
  it('soal: kunci di akhir berkas, pilihan sebaris, dan soal tanpa kunci dilewati', () => {
    expect(fromText('1. Lambang kimia air?\nA. CO2\nB. H2O\nC. O2\n\n2. Planet terbesar? A. Mars B. Bumi C. Jupiter D. Venus\n\nKunci Jawaban\n1. B 2. C')).toEqual({ 'Lambang kimia air?': 'H2O', 'Planet terbesar?': 'Jupiter' })
    expect(fromText('1. Lambang kimia air?\nA. CO2\nB. H2O\nC. O2')).toEqual({})
  })
  it('penomoran otomatis Word dihitung ulang; pilihan yang ditebalkan adalah kuncinya', () => {
    const numbering = '<w:abstractNum w:abstractNumId="3"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="upperLetter"/></w:lvl></w:abstractNum><w:num w:numId="7"><w:abstractNumId w:val="3"/></w:num>'
    const p = (lvl: number, s: string, style = '') => `<w:p><w:pPr>${style && `<w:pStyle w:val="${style}"/>`}<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="7"/></w:numPr></w:pPr><w:r><w:t>${s}</w:t></w:r></w:p>`
    const b = docxBlocks([p(0, 'Mata uang Jepang?'), p(1, 'Won'), p(1, 'Yen', 'Heading1'), p(1, 'Yuan'), p(0, 'Mata uang Korea?'), p(1, 'Won', 'Heading1'), p(1, 'Yen'), p(1, 'Yuan')].join(''), numbering)
    expect(b[4]).toEqual({ k: 'li', text: '2. Mata uang Korea?' })
    expect(pairs(makeCards(b))).toEqual({ 'Mata uang Jepang?': 'Yen', 'Mata uang Korea?': 'Won' })
  })
  it('potongan yang bukan kalimat tidak dijadikan kartu, kalimat yang terpotong enter disambung', () => {
    expect(fromText('Berikut hasil akhir dari seluruh praktikum anatomi hewan BAB III PENUTUP\n\n2, 4, dan 5 b. pernyataan nomor empat saja yang benar menurut Newton.\n\nKoloni terbesar mereka dulu berada di Hindia Timur.')).toEqual({ 'Koloni terbesar mereka dulu berada di ____.': 'Hindia Timur' })
    expect(fromText('[Petunjuk: baca halaman tujuh]\n\nTranskripsi balik (catatan: tabung didinginkan)\n\n● Kodon: tiga basa pada mRNA')).toEqual({ Kodon: 'tiga basa pada mRNA' })
    expect(fromText('PPF adalah suatu model ekonomi yang\n\nmenunjukkan pilihan produksi.')).toEqual({ PPF: 'suatu model ekonomi yang menunjukkan pilihan produksi' })
    // Judul umum bukan pertanyaan, kecuali berkasnya memang hanya berisi itu.
    const butir = '\n- air dan tanah\n- udara bersih\n'
    expect(Object.keys(fromText(`# Rangkuman${butir}\n# Sumber daya alam${butir}`))).toEqual(['Sumber daya alam'])
    expect(Object.keys(fromText(`# Rangkuman${butir}`))).toEqual(['Rangkuman'])
  })
  it('sisi kartu tidak pernah melebihi batas, tidak kosong, dan tidak kembar', () => {
    const long = Array.from({ length: 400 }, (_, i) => `Istilah${i % 390}: ${'penjelasan panjang sekali '.repeat(30)}`).join('\n')
    const c = makeCards(textBlocks(long))
    expect(c.length).toBe(390)
    expect(c.every((x) => x.front && x.back && x.back.length <= SIDE_MAX)).toBe(true)
  })
  it('berkas yang tidak bisa dibaca dijelaskan alasannya', async () => {
    expect(whyUnreadable('a.PDF')).toBeNull()
    expect(whyUnreadable('Tugas.doc')).toMatch(/\.docx/)
    expect(whyUnreadable('foto.jpg')).toMatch(/Gambar/)
    expect(whyUnreadable('film.mp4')).toMatch(/\.mp4/)
    await expect(fileBlocks('rusak.docx', new Uint8Array(400))).rejects.toThrow(/rusak/)
    const cut = read('biologi.docx')
    await expect(fileBlocks('potong.docx', cut.slice(0, cut.length - 3000))).rejects.toThrow(/rusak/)
  })
})

describe('materi sendiri', () => {
  const list = Array.from({ length: 40 }, (_, i) => ({ front: `d${i}`, back: `b${i}` }))
  it('disimpan per materi, tidak digandakan saat diambil lagi, dan dihapus bersama jadwalnya', () => {
    const s = new StudyStore(new DatabaseSync(':memory:'))
    expect(s.addOwnCards('Bab  1.pdf', list)).toEqual({ name: 'Bab 1.pdf', added: 40, same: 0 })
    expect(s.addOwnCards('Bab 1.pdf', [...list, { front: 'baru', back: 'x' }])).toMatchObject({ added: 1, same: 40 })
    s.addOwnCard({ front: 'satuan', back: 'y' })
    expect(s.ownSources()).toEqual([{ name: 'Bab 1.pdf', cards: 41 }])
    const all = s.allCards()
    const own = all.filter((c) => inDeck(c, sourceDeck('Bab 1.pdf')))
    expect(own.length).toBe(41)
    s.updateOwnCard(Number(own[0].id.slice(1)), { front: 'diubah', back: 'z' })
    s.grade(own[0].id, 2, '2026-12-23', null)
    expect(s.allCards().find((c) => c.id === own[0].id)).toMatchObject({ front: 'diubah', reviews: 1, source: 'Bab 1.pdf' })
    s.deleteOwnSource('Bab 1.pdf')
    s.deleteOwnSource('')
    expect(s.allCards().filter((c) => c.deck === 'milik').map((c) => c.front)).toEqual(['satuan'])
    expect(() => s.grade(own[0].id, 2, '2026-12-23', null)).toThrow()
  })
  it('kartu rusak atau melewati batas membatalkan seluruh materi', () => {
    const s = new StudyStore(new DatabaseSync(':memory:'))
    expect(() => s.addOwnCards('x', [...list, { front: 'a', back: '' }])).toThrow()
    expect(() => s.addOwnCards(' ', list)).toThrow()
    expect(() => s.addOwnCards('x', Array.from({ length: OWN_MAX + 1 }, (_, i) => ({ front: `f${i}`, back: 'b' })))).toThrow(String(OWN_MAX))
    expect(s.ownSources()).toEqual([])
  })
  it('database versi lama mendapat kolom materi tanpa kehilangan kartu', () => {
    const db = new DatabaseSync(':memory:')
    db.exec("CREATE TABLE own_cards (id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, topic TEXT NOT NULL DEFAULT '', front TEXT NOT NULL, back TEXT NOT NULL, ex TEXT NOT NULL DEFAULT ''); INSERT INTO own_cards(created_at, front, back) VALUES(1, 'lama', 'x')")
    new StudyStore(db)
    expect(new StudyStore(db).allCards().find((c) => c.front === 'lama')).toMatchObject({ deck: 'milik', source: '' })
  })
  it('Kilat dan Ulasan memakai materi yang dipilih saja; antrean harian tidak dibanjiri', () => {
    const s = new StudyStore(new DatabaseSync(':memory:'))
    s.addOwnCards('A', list)
    s.addOwnCards('B', [{ front: 'lain', back: 'z' }])
    const all = s.allCards()
    const front = (deck: string) => buildRound(all, '2026-12-23', { deck, size: 100 }).map((x) => all.find((c) => c.id === x.cardId)!.source)
    expect(new Set(front(sourceDeck('A')))).toEqual(new Set(['A']))
    expect(front(sourceDeck('A', 'B')).length).toBe(41)
    expect(buildQueue(all, '2026-12-23', 10).length).toBe(10)
  })
  it('pengecoh berbentuk sama dengan jawabannya', () => {
    const s = new StudyStore(new DatabaseSync(':memory:'))
    s.addOwnCards('A', [{ front: 'proklamasi', back: '1945' }, { front: 'a', back: 'penjelasan yang panjang sekali tentang sesuatu' }, { front: 'b', back: '1928' }, { front: 'c', back: 'Jakarta' }, { front: 'd', back: '1908' }, { front: 'e', back: '1998' }])
    const all = s.allCards()
    expect(distractors(all.find((c) => c.front === 'proklamasi')!, all, 'back', Math.random).sort()).toEqual(['1908', '1928', '1998'])
  })
})
