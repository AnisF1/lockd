import type { DocBlock } from './docText'

// ---------- Blok teks → kartu belajar, dengan aturan yang jelas (tanpa AI, tanpa internet) ----------
// Yang sudah berbentuk tanya-jawab didahulukan: tabel, soal dengan kunci, "istilah: arti", "X adalah Y", judul dengan butirnya.
// Kalimat biasa hanya dipakai bila masih kurang, sebagai isian "____" pada kata terpentingnya.

export interface MadeCard {
  topic: string
  front: string
  back: string
  ex: string
}

/** Batas sisi kartu, sama dengan yang disimpan (lihat StudyStore.addOwnCard). */
export const SIDE_MAX = 300
const EX_MAX = 400
export const MAX_CARDS = 1000
const BLANK = '____'

type Made = MadeCard & { at: number }
type Text = Exclude<DocBlock, { k: 'table' }>

const LABELLED = /^[^.:]{2,30}:\s/
const words = (s: string): string[] => s.split(/\s+/).filter(Boolean)
const cut = (s: string, n: number): string => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…')
const tidy = (s: string): string => s.replace(/^[\s,;:–—●•▪◦■➢-]+|[\s,;→⇒🡪➔]+$/gu, '').trim()
const noDot = (s: string): string => (/[^.]\.$/.test(s) && !/\b\p{L}\.$/u.test(s) ? s.slice(0, -1) : s)
const noNumber = (s: string): string => s.replace(/^\s*(?:\(\d{1,3}\)|(?:\d{1,3}|[A-Za-z])[.)])\s+/, '')
const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Bagian yang bukan bahan belajar. */
const SKIP_SECTION = /^(\W|\d)*(daftar (isi|pustaka|gambar|tabel|rujukan|lampiran)|referensi|bibliografi|kata pengantar|table of contents|contents|references|bibliography|acknowledg\w*|further reading)\W*$/i
/** Judul yang terlalu umum untuk ditanyakan ("Rangkuman" → apa saja?). */
const GENERIC_HEAD = /^\W*(rangkuman|ringkasan|kesimpulan|simpulan|penutup|pendahuluan|pengantar|tujuan( pembelajaran)?|tips?|agenda|jadwal|materi|catatan|summary|conclusions?|introduction|overview|outline|objectives|key (points|takeaways)|notes?|schedule)\W*$/i
/** Baris yang jelas masih bersambung ke baris berikutnya. */
const DANGLING = /\b(yang|dan|atau|untuk|dengan|oleh|dari|pada|adalah|the|an?|of|and|or|to|that|which|with|by|for|is|are)$/i
const TIME = /^\d{1,2}[.:]\d{2}\s*([–—-]\s*\d{1,2}[.:]\d{2})?(\s*\([^)]*\))?$/
/** Label yang bukan istilah. */
const META = /^(nama|kelas|nim|nis|npm|no|nomor|dosen|guru|mata (kuliah|pelajaran)|hari|tanggal|waktu|alamat|email|e-mail|telp|telepon|penulis|penyusun|penerbit|oleh|disusun oleh|sumber|gambar|tabel|grafik|halaman|hal|catatan|perhatikan|petunjuk|isbn|issn|doi|http|https|www|name|class|date|time|author|by|source|figure|fig|table|page|note|see|copyright|url|tel|phone|address)\b[\s\d.]*$/i
const EXAMPLE = /^(contoh(?: kalimat)?|misal(?:nya)?|example|e\.g\.?)$/i
const PRONOUN = /^(below|above|the following|ini|itu|hal (ini|itu|tersebut)|dia|ia|mereka|kami|kita|saya|anda|kamu|yang|tersebut|di sini|inilah|itulah|berikut( ini)?|and|but|this|that|these|those|it|he|she|they|we|you|i|there|here|which|who|what|when|where|how|why|if|so|as|one|all|some|many|most|dan|tetapi|namun|jika|bila|karena|sehingga|maka)$/i
const PRONOUN_START = /^(ini|itu|hal (ini|itu)|dia|ia|mereka|this|that|these|those|it|he|she|they|there|here|di (sini|situ)|namun|tetapi|selain itu|oleh karena itu|however|therefore|moreover|also)\b/i

// ---------- tabel ----------

const HEAD_FRONT = /^(istilah|kata|kosakata|kosa kata|pertanyaan|soal|depan|konsep|term|word|vocab(ulary)?|question|front|concept|kanji|hanzi|frasa|phrase|rumus|nama|besaran|simbol|lambang|unsur|negara|tokoh|symbol|country|element)$/i
const HEAD_BACK = /^(arti|makna|definisi|pengertian|penjelasan|jawaban|belakang|keterangan|terjemahan|definition|meaning|answer|back|explanation|translation|description|deskripsi|fungsi|function|satuan|ibu ?kota|unit|capital|peran|role)$/i
const HEAD_EX = /^(contoh( kalimat)?|kalimat|example( sentence)?|sentence)$/i
const HEAD_TOPIC = /^(topik|bab|kategori|topic|category|chapter|tag|tema)$/i
const HEAD_NO = /^(no|nomor|number|#|id)\.?$/i

function fromTable(rows: string[][], marked: boolean, topic: string, at: number): Made[] {
  const width = Math.max(...rows.map((r) => r.length))
  const head = rows[0].map((c) => c.trim())
  const known = head.filter((h) => [HEAD_FRONT, HEAD_BACK, HEAD_EX, HEAD_TOPIC, HEAD_NO].some((r) => r.test(h))).length
  const hasHead = marked || (rows.length > 1 && known >= Math.min(2, head.filter(Boolean).length))
  const body = hasHead ? rows.slice(1) : rows
  const col = (r: string[], i: number) => (i < 0 ? '' : (r[i] ?? '').trim())
  // Kolom kosong dan kolom nomor urut tidak dihitung.
  const cols = Array.from({ length: width }, (_, i) => i).filter((i) => {
    const v = body.map((r) => col(r, i))
    if (!v.some(Boolean) || (hasHead && HEAD_NO.test(head[i] ?? ''))) return false
    return !(i === 0 && width > 2 && body.length > 1 && v.every((x) => /^\d{0,4}[.)]?$/.test(x)))
  })
  if (cols.length < 2) return []
  const pick = (re: RegExp) => (hasHead ? cols.findIndex((i) => re.test(head[i] ?? '')) : -1)
  const at2 = (p: number) => (p < 0 ? -1 : cols[p])
  const made = (front: string, back: string, ex = '', tp = ''): Made => ({ topic: tp || topic, front: META.test(front) || TIME.test(front) ? '' : front, back, ex, at })
  const [F, B, E, T] = [HEAD_FRONT, HEAD_BACK, HEAD_EX, HEAD_TOPIC].map((r) => at2(pick(r)))
  if (F >= 0 || B >= 0 || cols.length === 2) {
    const f = F >= 0 ? F : cols.find((i) => i !== B && i !== E && i !== T)!
    const b = B >= 0 ? B : cols.find((i) => i !== f && i !== E && i !== T)!
    if (f === undefined || b === undefined) return []
    return body.map((r) => made(col(r, f), col(r, b), col(r, E), col(r, T)))
  }
  // Baris pertama terlihat seperti kepala tabel (semua terisi, pendek, tanpa angka): tanya tiap sel, "Bumi · Radius".
  const heads = cols.map((i) => col(rows[0], i))
  const titled = (marked || rows.length > 2) && heads.slice(1).every((h) => h && h.length <= 40 && !/^[\d.,%\s-]+$/.test(h))
  const numeric = rows.slice(1).some((r) => cols.slice(1).some((i) => /^[\d.,%\s-]+$/.test(col(r, i)) && col(r, i)))
  if (titled && (marked || numeric || cols.length > 4)) return rows.slice(1).flatMap((r) => cols.slice(1).filter((i) => col(r, cols[0])).map((i) => made(`${col(r, cols[0])} · ${col(rows[0], i)}`, col(r, i))))
  // Tanpa kepala: depan, belakang, contoh, topik (urutan yang sama dengan "Tempel teks").
  return body.map((r) => made(col(r, cols[0]), col(r, cols[1]), col(r, cols[2] ?? -1), col(r, cols[3] ?? -1).length <= 60 ? col(r, cols[3] ?? -1) : ''))
}

// ---------- soal ----------

const OPTION = /^\(?([A-Ea-e])[.)]\s+(\S.*)$/s
/** Pilihan ke-n: hurufnya harus berurutan. Di sebagian PDF titik setelah hurufnya tidak ada ("A Nitrogen"). */
function option(s: string, n: number): string | null {
  const m = OPTION.exec(s) ?? /^([A-E])\s+(\S.*)$/s.exec(s)
  return m && m[1].toUpperCase() === 'ABCDE'[n] ? m[2].trim() : null
}
const ANSWER = /^(?:kunci(?: jawaban)?|jawab(?:an)?(?: yang benar)?|answer(?: key)?|ans|correct answer)\s*[:.=]?\s*(.*)$/i
const ASK = /^(?:soal|pertanyaan|question|tanya|q)\s*\d*\s*[:.)]\s*(\S.*)$/i
const REPLY = /^(?:jawab(?:an)?|answer|ans|a)\s*:\s*(\S.*)$/i
const KEY_HEAD = /^\W*(kunci jawaban|kunci|answer key|answers|jawaban)\W*$/i

const inlineOptions = (s: string): string[] | null => {
  const at = s.search(/\s\(?[Aa][.)]\s+\S/)
  if (at < 0) return null
  const list = s.slice(at).trim().split(/\s+(?=\(?[B-Eb-e][.)]\s+\S)/)
  return list.length >= 3 && list.every((o) => OPTION.test(o)) ? [s.slice(0, at).trim(), ...list] : null
}

/** Kunci yang ditulis terpisah di akhir berkas: "1. B  2. C  3. A". */
function answerKey(blocks: DocBlock[]): Map<number, string> {
  const out = new Map<number, string>()
  const from = blocks.findIndex((b) => b.k !== 'table' && KEY_HEAD.test(b.text))
  if (from < 0) return out
  for (const b of blocks.slice(from + 1)) {
    const s = b.k === 'table' ? b.rows.map((r) => r.join(' ')).join(' ') : b.text
    for (const m of s.matchAll(/(?:^|\s)(\d{1,3})\s*[.):=-]?\s*\(?([A-Ea-e])\b/g)) out.set(Number(m[1]), m[2].toUpperCase())
  }
  return out
}

/** Soal pilihan ganda mulai dari blok `i`. `next` = blok pertama setelah soal ini. */
function choiceAt(blocks: DocBlock[], i: number, key: Map<number, string>): { card: { front: string; back: string } | null; next: number } | null {
  const b = blocks[i] as Text
  const inline = inlineOptions(b.text)
  let q = b.text
  let next = i + 1
  const opts: Array<{ letter: string; text: string; bold: boolean }> = []
  const add = (s: string, bold: boolean) => {
    const text = option(s, opts.length)
    if (text) opts.push({ letter: 'ABCDE'[opts.length], text, bold })
    return !!text
  }
  if (inline) {
    q = inline[0]
    inline.slice(1).forEach((o) => add(o, false))
  }
  // Soal yang panjang bisa terbagi beberapa paragraf sebelum pilihannya.
  if (!inline && /^\s*\d{1,3}[.)]\s/.test(q)) {
    const from = next
    const textAt = (j: number) => (blocks[j] && blocks[j].k !== 'table' ? (blocks[j] as Text).text : '')
    let j = next
    while (j < next + 3 && blocks[j]?.k === 'p' && !option(textAt(j), 0) && !inlineOptions(' ' + textAt(j))) j++
    if (j > from && option(textAt(j), 0)) {
      for (; next < j; next++) q += '\n' + textAt(next)
    }
  }
  for (; next < blocks.length && opts.length < 5; next++) {
    const o = blocks[next]
    if (o.k === 'table') break
    const many = inlineOptions(' ' + o.text)
    if (many && !many[0]) many.slice(1).forEach((x) => add(x, false))
    else if (!add(o.text, !!o.bold?.some((x) => o.text.endsWith(x)))) break
  }
  if (opts.length < 3 || !q) return null
  let letter = ''
  const after = blocks[next]
  if (after && after.k !== 'table') {
    const m = ANSWER.exec(after.text)
    if (m) {
      letter = /^\(?([A-Ea-e])\b/.exec(m[1])?.[1].toUpperCase() ?? ''
      next++
    }
  }
  letter ||= key.get(Number(/^\s*(\d{1,3})[.)]/.exec(q)?.[1])) ?? ''
  const marked = opts.filter((o) => o.bold || /[*✓√]\s*$/.test(o.text))
  const right = opts.find((o) => o.letter === letter) ?? (marked.length === 1 ? marked[0] : undefined)
  if (!right) return { card: null, next }
  const text = right.text.replace(/\s*[*✓√]\s*$/, '')
  const question = noNumber(q)
  const full = [question, ...opts.map((o) => `${o.letter}. ${o.text.replace(/\s*[*✓√]\s*$/, '')}`)].join('\n')
  // Pilihannya ikut ditulis bila soalnya tidak bisa dijawab tanpa melihat pilihan.
  const needs = !/\?$/.test(question) || /(berikut|di bawah|kecuali|following|except|below|not true|which of)/i.test(question)
  return { card: needs && full.length <= SIDE_MAX ? { front: full, back: `${right.letter}. ${text}` } : { front: question, back: text }, next }
}

// ---------- istilah dan definisi ----------

function isTerm(s: string, max = 7): boolean {
  const n = words(s).length
  return n > 0 && n <= max && s.length <= 70 && /\p{L}/u.test(s) && !/^[["“']/.test(s) && s.split('(').length === s.split(')').length && !META.test(s) && !PRONOUN.test(s) && !/https?:|www\.|@/.test(s)
}

function fromLabel(line: string): { term: string; def: string; formula: boolean } | null {
  const m = /^([^:：]{1,70}?)\s*[:：]\s+(\S.*)$/s.exec(line) ?? /^(.{1,60}?)\s+(?:[–—-]|->|→|⇒)\s+(\S.*)$/s.exec(line) ?? /^([^=]{1,50}?)\s*(=)\s*(\S[^=]*)$/s.exec(line)
  if (!m || /^\d{1,2}[.:]\d{2}\b/.test(m[1])) return null
  const formula = m[2] === '='
  // "Mitokondria adalah tempat respirasi – penghasil energi": definisinya lebih tepat daripada tanda hubungnya.
  if (!formula && fromSentence(line)) return null
  const term = tidy(noNumber(m[1]))
  const def = tidy(m[3] ?? m[2])
  if (!isTerm(term, formula ? 5 : 8) || !def || /[.!?]\s/.test(term)) return null
  return { term, def, formula: formula && (term.length <= 3 || /[\d+×*/^√()_]/.test(def)) }
}

const IS_A = [
  /^(.{2,70}?)\s+(?:adalah|ialah|merupakan|yaitu|yakni|didefinisikan sebagai|diartikan sebagai|disebut juga(?: sebagai)?|berarti)\s+(.{3,})$/s,
  /^(.{2,70}?)\s+(?:is defined as|are defined as|refers to|refer to|is known as|are known as|means|is called)\s+(.{3,})$/s,
  /^(.{2,70}?)\s+(?:is|are)\s+((?:an?|the|any|one of|called)\s.{6,})$/s
]
function fromSentence(s: string): { term: string; def: string } | null {
  for (const re of IS_A) {
    const m = re.exec(s)
    if (!m) continue
    const term = noNumber(m[1]).replace(/^(the|an?)\s+/i, '')
    if (!isTerm(term) || /[,;]|\b(ini|itu|tersebut)$|^(if|when|while|jika|bila|ketika|saat|kalau|dengan|untuk|pada|di|dalam|in|on|at|to)\b|\b(yang|that|which|tidak|not|bukan)$/i.test(term) || PRONOUN_START.test(term)) return null
    return { term, def: noDot(tidy(m[2])) }
  }
  return null
}

const sentences = (s: string): string[] =>
  s
    .replace(/\n/g, ' ')
    // Titik pada singkatan dan angka desimal bukan akhir kalimat.
    .split(/(?<=[.!?。])(?<!\b(?:dr|prof|mr|mrs|ms|st|no|hal|dll|dsb|dkk|vs|etc|e\.g|i\.e|fig|vol|\p{Lu})\.)\s+(?=[\p{Lu}\d"“(])/u)
    .flatMap((x) => (x.length > SIDE_MAX ? x.split(/;\s+/) : x))
    .map((x) => noNumber(x.trim()))
    .filter(Boolean)

// ---------- isian ----------

const STOP = new Set(
  (
    'yang dan atau dari pada untuk dengan dalam adalah merupakan sebagai tidak akan telah sudah dapat bisa harus oleh karena sehingga maka jika bila ketika saat juga lebih paling sangat hanya antara secara serta tersebut ini itu suatu sebuah seorang para setiap semua beberapa banyak berbagai lain lainnya seperti yaitu yakni kepada terhadap tentang namun tetapi agar supaya masih belum menjadi terjadi memiliki mempunyai digunakan dilakukan menggunakan melakukan terdapat berada disebut contoh misalnya selain setelah sebelum selama hingga sampai bagian cara hal proses hasil jenis bentuk ' +
    'the and for with from that this these those which what when where while will would could should have has had been being were was are not but also more most very only between into over under about their there they them then than such each every some many much other another because therefore however during after before through using used uses use can may might must does did done make made makes example called known often usually generally process part parts type types different same first second one two three'
  ).split(' ')
)

/** Sisa daftar pilihan, daftar bernomor yang menyatu, atau judul bab yang terbawa: bukan kalimat. */
const FRAGMENT = /^\d+\s*[,;)]|\s\(?[A-Ea-e][.)]$|\s\d{1,2}\)\s|\b(BAB|CHAPTER)\s+[IVXL\d]+\b|\s[a-e]\.\s/

interface Gap {
  text: string
  score: number
}
function bestGap(s: string, freq: Map<string, number>, heads: Set<string>, bold: string[]): Gap | null {
  let best: Gap | null = null
  const consider = (text: string, score: number) => {
    if (!best || score > best.score) best = { text, score }
  }
  for (const b of bold) if (s.includes(b) && words(b).length <= 4 && b.length < s.length * 0.5) consider(b, 8)
  // Nama diri beberapa kata ("Perang Dunia") dihitung satu istilah.
  for (const m of s.matchAll(/\p{Lu}[\p{L}\p{N}'’-]+(?:\s+\p{Lu}[\p{L}\p{N}'’-]+){0,3}|[\p{L}\p{N}][\p{L}\p{N}'’-]*(?:[.,]\d+)*%?/gu)) {
    const w = m[0]
    const low = w.toLowerCase()
    const digits = /\d/.test(w)
    if (STOP.has(low) || (!digits && w.length < 4 && !/^\p{Lu}{2,}$/u.test(w))) continue
    const n = freq.get(low) ?? 0
    const start = m.index === 0
    let score = 0
    if (digits) score += /^\d{4}$|\d{2,}/.test(w) ? 3.5 : 1.5
    else if (/^\p{Lu}/u.test(w) && !start) score += 3
    if (heads.has(low)) score += 2.5
    if (n > 1) score += Math.min(2.5, Math.log2(n))
    if (!digits && w.length >= 7) score += 1
    if (start) score -= 0.5
    consider(w, score)
  }
  return best
}

// ---------- semuanya ----------

/** Paragraf yang terpotong di tengah kalimat (enter sebelum selesai) disambung lagi. */
function joinCut(blocks: DocBlock[]): DocBlock[] {
  const out: DocBlock[] = []
  for (const b of blocks) {
    const p = out.at(-1)
    if (p && p.k !== 'table' && p.k !== 'h' && b.k === 'p' && DANGLING.test(p.text) && /^\p{Ll}/u.test(b.text) && !OPTION.test(b.text)) out[out.length - 1] = { ...p, text: `${p.text} ${b.text}`, bold: [...(p.bold ?? []), ...(b.bold ?? [])] }
    else out.push(b)
  }
  return out
}

export function makeCards(input: DocBlock[], opts: { max?: number; everything?: boolean } = {}): MadeCard[] {
  const blocks = joinCut(input)
  const max = opts.max ?? MAX_CARDS
  const made: Made[] = []
  const key = answerKey(blocks)
  const prose: Array<{ s: string; at: number; topic: string; bold: string[] }> = []
  let topic = ''
  let skip = false
  let bullets: Array<{ text: string; at: number }> = []
  let head = ''

  const closeList = () => {
    // Judul dengan butir-butirnya: "sebutkan semuanya". Daftar panjang dipecah.
    if (head && (opts.everything || !GENERIC_HEAD.test(head)) && bullets.length >= 2 && bullets.every((b) => b.text.length <= 160)) {
      const parts: Array<typeof bullets> = [[]]
      for (const b of bullets) {
        const cur = parts.at(-1)!
        if (cur.length >= 6 || cur.reduce((n, x) => n + x.text.length + 3, 0) + b.text.length > SIDE_MAX - 3) parts.push([b])
        else cur.push(b)
      }
      if (parts.length <= 6) parts.forEach((p, i) => made.push({ topic, front: parts.length > 1 ? `${head} (${i + 1}/${parts.length})` : head, back: p.map((b) => `• ${b.text}`).join('\n'), ex: '', at: p[0].at }))
    }
    bullets = []
  }

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    if (b.k === 'table') {
      closeList()
      if (!skip) made.push(...fromTable(b.rows, !!b.head, topic, i))
      continue
    }
    const text = b.text.replace(/\.{4,}\s*\d*$/, '').trim()
    if (!text || (text !== b.text && b.k !== 'h')) continue // baris daftar isi: "Bab 1 ........ 3"
    // Baris pendek tepat sebelum butir berfungsi sebagai judul walau tidak ditandai.
    const after = blocks[i + 1]
    const intro = b.k === 'p' && after?.k === 'li' && !OPTION.test(after.text) && text.length <= 90 && !/[.!?]$/.test(text)
    if (b.k === 'h' || intro || KEY_HEAD.test(text)) {
      closeList()
      skip = !opts.everything && (SKIP_SECTION.test(text) || KEY_HEAD.test(text))
      head = noNumber(text.replace(/\n/g, ' ')).replace(/\s*[:：]\s*$/, '')
      if (b.k === 'h' || !topic) topic = cut(head, 60)
      continue
    }
    if (skip) continue

    const choice = choiceAt(blocks, i, key)
    if (choice) {
      if (choice.card) made.push({ topic, ...choice.card, ex: '', at: i })
      i = choice.next - 1
      continue
    }
    const ask = ASK.exec(text)?.[1] ?? (/\?$/.test(text) && text.length <= SIDE_MAX ? noNumber(text) : null)
    if (ask) {
      if (after && after.k !== 'table' && after.k !== 'h' && !/\?$/.test(after.text) && !/^(Q\s?\d+|\d{1,3})\s*[.:)]/i.test(after.text)) {
        made.push({ topic, front: ask, back: REPLY.exec(after.text)?.[1] ?? after.text, ex: '', at: i })
        i++
      }
      continue
    }

    const label = fromLabel(text)
    if (label && label.def.length > SIDE_MAX) {
      // Penjelasan panjang: kalimat pertamanya jadi arti, selebihnya diperlakukan seperti paragraf biasa.
      const [first, ...rest] = sentences(label.def)
      if (!EXAMPLE.test(label.term)) made.push({ topic, front: label.term, back: noDot(first), ex: '', at: i })
      for (const s of rest) prose.push({ s, at: i, topic, bold: b.bold ?? [] })
      continue
    }
    if (label) {
      const prev = made.at(-1)
      if (EXAMPLE.test(label.term)) {
        if (prev && prev.at === i - 1) Object.assign(prev, { ex: label.def, at: i })
        continue
      }
      // "Contoh:" di dalam baris yang sama menjadi contoh kartunya.
      const [def, ex] = label.def.split(/\s*[.;(]?\s*\b(?:contoh|misalnya|example|e\.g\.)\s*[:.]\s*/i)
      made.push({ topic, front: label.formula ? `${label.term} = ?` : label.term, back: noDot(def || label.def), ex: ex ? ex.replace(/\)$/, '') : '', at: i })
      continue
    }
    if (b.k === 'li' && text.length <= 160 && !fromSentence(text)) {
      bullets.push({ text: noNumber(text), at: i })
      if (words(text).length >= 6 && /[.!]$/.test(text)) prose.push({ s: noNumber(text), at: i, topic, bold: b.bold ?? [] })
      continue
    }
    for (const s of sentences(text)) {
      const d = fromSentence(s)
      if (d) made.push({ topic, front: d.term, back: d.def, ex: '', at: i })
      else prose.push({ s, at: i, topic, bold: b.bold ?? [] })
    }
  }
  closeList()

  let cards = dedupe(made)
  cards.push(...fillGaps(blocks, prose, cards.length))
  cards = dedupe(cards)
  // Seluruh berkas ternyata berada di bawah judul yang biasanya dilewati (mis. lembar bernama "Daftar isi").
  if (!cards.length && blocks.length && !opts.everything) return makeCards(input, { max, everything: true })
  return cards
    .sort((a, b) => a.at - b.at)
    .slice(0, max)
    .map(({ topic: tp, front, back, ex }) => ({ topic: cut(tp.replace(/\n/g, ' '), 60), front, back, ex }))
}

function dedupe(list: Made[]): Made[] {
  const seen = new Set<string>()
  return list.flatMap((c) => {
    const x = { ...c, front: cut(c.front.trim(), SIDE_MAX), back: cut(c.back.trim(), SIDE_MAX), ex: cut(c.ex.trim(), EX_MAX) }
    const k = x.front.toLowerCase()
    if (!x.front || !/[\p{L}\p{N}]/u.test(x.back) || !/[\p{L}\p{N}]/u.test(x.front) || /^[@©]/.test(x.front) || seen.has(k) || norm(x.front) === norm(x.back)) return []
    seen.add(k)
    return [x]
  })
}

/** Kalimat isian sebanyak yang dibutuhkan, dari kalimat yang kata pentingnya paling jelas. */
function fillGaps(blocks: DocBlock[], prose: Array<{ s: string; at: number; topic: string; bold: string[] }>, have: number): Made[] {
  const want = Math.min(120, Math.max(20, Math.round(prose.length / 4))) - have
  if (want <= 0) return []
  const freq = new Map<string, number>()
  const heads = new Set<string>()
  for (const b of blocks) {
    if (b.k === 'table') continue
    for (const w of b.text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []) {
      freq.set(w, (freq.get(w) ?? 0) + 1)
      if (b.k === 'h' && w.length >= 4 && !STOP.has(w)) heads.add(w)
    }
  }
  const good: Array<{ card: Made; score: number }> = []
  for (const p of prose) {
    const n = words(p.s).length
    if (FRAGMENT.test(p.s) || (p.s.match(/\p{L}{3,}/gu) ?? []).length < 4) continue
    // Potongan daftar atau judul bukan kalimat: tidak berakhir titik, terlalu banyak koma, atau terpotong di awal.
    if (n < 5 || LABELLED.test(p.s) || (n < 8 && !/[.!。”")]$/.test(p.s)) || p.s.split(',').length > 6 || /(…|\.\.\.?)$|^\p{Ll}/u.test(p.s) || p.s.length > SIDE_MAX - BLANK.length || /https?:|www\.|\?$|[:;,]$/.test(p.s)) continue
    const gap = bestGap(p.s, freq, heads, p.bold)
    if (!gap || gap.score <= 0) continue
    // Angka kecil di ujung biasanya nomor butir berikutnya yang ikut terbawa.
    if (/^\d{1,2}$/.test(gap.text) && new RegExp(`\\b${gap.text}\\W*$`).test(p.s)) continue
    // Kalimat yang menunjuk ke kalimat sebelumnya sulit dijawab sendirian.
    const score = gap.score - (PRONOUN_START.test(p.s) ? 2.5 : 0)
    // Kata yang sama di kalimat yang sama ikut ditutup, supaya jawabannya tidak terlihat.
    const front = p.s.split(new RegExp(`(?<![\\p{L}\\p{N}])${gap.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu')).join(BLANK)
    const holes = front.split(BLANK).length - 1
    if (holes && holes <= 2) good.push({ score, card: { topic: p.topic, front, back: gap.text, ex: '', at: p.at } })
  }
  // Yang jelas dulu; berkas pendek boleh memakai yang nilainya rendah supaya tetap ada kartunya.
  const clear = good.filter((g) => g.score >= 3)
  const pool = clear.length + have >= 8 ? clear : good
  return pool
    .sort((a, b) => b.score - a.score)
    .slice(0, want)
    .map((g) => g.card)
}
