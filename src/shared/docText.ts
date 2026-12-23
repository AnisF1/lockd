import { t } from './i18n'

// ---------- Isi berkas → blok teks sederhana (judul, paragraf, butir, tabel) ----------
// Tanpa paket tambahan dan tanpa internet: berkas Office dan OpenDocument hanyalah zip berisi XML.
// PDF dibaca pdf.js di jendela app (lihat lib/readFile.ts); di sini hanya penyusunan barisnya.

export type DocBlock = { k: 'h' | 'p' | 'li'; text: string; bold?: string[] } | { k: 'table'; rows: string[][]; head?: boolean }

/** Batas isi satu berkas setelah dibuka dari zip (melindungi dari berkas rusak atau jebakan). */
const MAX_UNZIPPED = 150 * 1024 * 1024
const MAX_ROWS = 5000
const MAX_COLS = 40

const clean = (s: string): string =>
  s
    .replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
    .replace(/[\u200b-\u200f\u00ad\ufeff\u0000-\u0008]/g, '')
    .replace(/[ \r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()

/** Sel dan blok kosong dibuang; tabel satu kolom hanyalah daftar baris. */
class Out {
  blocks: DocBlock[] = []
  add(k: 'h' | 'p' | 'li', raw: string, bold: string[] = []): void {
    const text = clean(raw)
    if (!text) return
    const b = [...new Set(bold.map(clean).filter((x) => x.length > 1 && (x.length < 60 || text.endsWith(x))))]
    // Teks yang seluruhnya tebal dan pendek dipakai orang sebagai judul.
    if (k === 'p' && b.length === 1 && b[0] === text && text.length <= 90 && !/[.!?;]$/.test(text)) k = 'h'
    this.blocks.push(b.length && k !== 'h' ? { k, text, bold: b } : { k, text })
  }
  /** `head`: baris pertama ditandai sebagai kepala tabel di berkasnya (tebal, <th>, atau gaya PowerPoint). */
  table(rows: string[][], head = false): void {
    let part: string[][] = []
    const flush = () => {
      if (part.length) {
        if (Math.max(...part.map((r) => r.filter(Boolean).length)) < 2) for (const r of part) this.add('p', r.filter(Boolean).join(' '))
        else this.blocks.push(head && part.length > 1 ? { k: 'table', rows: part, head } : { k: 'table', rows: part })
      }
      part = []
      head = false
    }
    for (const r of rows.slice(0, MAX_ROWS)) {
      const row = r.slice(0, MAX_COLS).map((c) => clean(c ?? ''))
      if (row.some(Boolean)) part.push(row)
      else flush()
    }
    flush()
  }
}

// ---------- XML / HTML ----------

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', times: '×', divide: '÷', deg: '°', plusmn: '±', rarr: '→', le: '≤', ge: '≥', ne: '≠', eacute: 'é', copy: '©', reg: '®' }
function decode(s: string): string {
  return s.includes('&')
    ? s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, e: string) => {
        if (e[0] !== '#') return ENTITY[e] ?? ENTITY[e.toLowerCase()] ?? all
        const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
      })
    : s
}

interface Visitor {
  open?(name: string, attr: (n: string) => string | null): void
  close?(name: string): void
  text?(s: string): void
}

/** Membaca tag satu per satu. Dipakai untuk XML Office maupun HTML yang tidak rapi. */
export function walk(xml: string, v: Visitor): void {
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/([\w:.-]+)[^>]*>|<([\w:.-]+)((?:"[^"]*"|'[^']*'|[^"'>])*)>|([^<]+)|</g
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[5] !== undefined) v.text?.(decode(m[5]))
    else if (m[1] !== undefined) v.text?.(m[1])
    else if (m[2]) v.close?.(m[2])
    else if (m[3]) {
      const raw = m[4]
      v.open?.(m[3], (n) => {
        const a = new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(raw)
        return a ? decode(a[1] ?? a[2] ?? a[3] ?? '') : null
      })
      if (raw.endsWith('/')) v.close?.(m[3])
    }
  }
}

// ---------- zip ----------

export type Zip = Map<string, () => Promise<Uint8Array>>

const BROKEN = () => new Error(t('Berkas ini rusak atau dikunci kata sandi, jadi tidak bisa dibaca'))

export function openZip(data: Uint8Array): Zip {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let end = data.length - 22
  while (end >= 0 && dv.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw BROKEN()
  const out: Zip = new Map()
  let at = dv.getUint32(end + 16, true)
  const budget = { left: MAX_UNZIPPED }
  for (let i = dv.getUint16(end + 10, true); i > 0; i--) {
    if (at + 46 > data.length || dv.getUint32(at, true) !== 0x02014b50) throw BROKEN()
    const method = dv.getUint16(at + 10, true)
    const size = dv.getUint32(at + 20, true)
    const nameLen = dv.getUint16(at + 28, true)
    const local = dv.getUint32(at + 42, true)
    const encrypted = (dv.getUint16(at + 8, true) & 1) === 1
    const name = new TextDecoder().decode(data.subarray(at + 46, at + 46 + nameLen)).replace(/\\/g, '/')
    out.set(name, async () => {
      if (encrypted || local + 30 > data.length) throw BROKEN()
      const from = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true)
      const body = data.subarray(from, from + size)
      if (method === 0) return body
      if (method !== 8) throw BROKEN()
      return inflate(body, budget)
    })
    at += 46 + nameLen + dv.getUint16(at + 30, true) + dv.getUint16(at + 32, true)
  }
  return out
}

async function inflate(body: Uint8Array, budget: { left: number }): Promise<Uint8Array> {
  const reader = new Blob([body as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: Uint8Array[] = []
  let n = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      n += value.length
      budget.left -= value.length
      if (budget.left < 0) throw new Error('besar')
    }
  } catch (e) {
    throw (e as Error).message === 'besar' ? new Error(t('Isi berkas ini terlalu besar')) : BROKEN()
  }
  const all = new Uint8Array(n)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}

const readXml = async (z: Zip, name: string): Promise<string> => {
  const f = z.get(name)
  return f ? new TextDecoder().decode(await f()) : ''
}

/** Hubungan antarberkas di dalam dokumen Office: rId → jalur di dalam zip. */
async function rels(z: Zip, part: string): Promise<Map<string, string>> {
  const dir = part.slice(0, part.lastIndexOf('/') + 1)
  const out = new Map<string, string>()
  walk(await readXml(z, `${dir}_rels/${part.slice(dir.length)}.rels`), {
    open: (n, a) => {
      if (n === 'Relationship') out.set(a('Id') ?? '', resolvePath(dir, a('Target') ?? ''))
    }
  })
  return out
}

function resolvePath(dir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const out: string[] = []
  for (const p of (dir + target).split('/')) p === '..' ? out.pop() : p !== '.' && out.push(p)
  return out.join('/')
}

// ---------- rumus (Word dan PowerPoint) ----------

/** Pecahan, pangkat, indeks, dan akar ditulis datar: a/b, x^2, x_1, √(…). */
const MATH_OPEN: Record<string, string> = { 'm:num': '(', 'm:den': '/(', 'm:sup': '^(', 'm:sub': '_(', 'm:rad': '√(' }
const MATH_CLOSE = new Set(Object.keys(MATH_OPEN))
const flatMath = (s: string): string => s.replace(/([\^_])\(\)/g, '').replace(/√\(\(([^()]*)\)\)/g, '√($1)').replace(/([\^_/]|^|[\s=+\-×·(])\((\p{L}|\d+)\)/gu, '$1$2')

// ---------- Word ----------

/** Penomoran otomatis Word tidak tersimpan sebagai teks; dihitung ulang supaya soal dan pilihannya dikenali. */
function wordNumbers(xml: string): (numId: string, level: number) => string {
  const kind = new Map<string, string[]>()
  const nums = new Map<string, { abs: string; own: boolean }>()
  let abs = ''
  let num = ''
  let lvl = 0
  walk(xml, {
    open(n, a) {
      if (n === 'w:abstractNum') kind.set((abs = a('w:abstractNumId') ?? ''), [])
      else if (n === 'w:num') nums.set((num = a('w:numId') ?? ''), { abs: '', own: false })
      else if (n === 'w:abstractNumId' && num) nums.get(num)!.abs = a('w:val') ?? ''
      else if (n === 'w:startOverride' && num) nums.get(num)!.own = true
      else if (n === 'w:lvl' && !num) lvl = Number(a('w:ilvl')) || 0
      else if (n === 'w:numFmt' && !num) kind.get(abs)![lvl] = a('w:val') ?? ''
    }
  })
  const count = new Map<string, number[]>()
  return (id, level) => {
    const o = nums.get(id)
    if (!o) return ''
    const key = o.own ? `n${id}` : o.abs
    const c = count.get(key) ?? []
    count.set(key, c)
    c[level] = (c[level] ?? 0) + 1
    c.length = level + 1
    const fmt = kind.get(o.abs)?.[level] ?? ''
    if (fmt === 'decimal' || fmt === 'decimalZero') return `${c[level]}. `
    return (fmt === 'upperLetter' || fmt === 'lowerLetter') && c[level] <= 26 ? `${String.fromCharCode(64 + c[level])}. ` : ''
  }
}

export function docxBlocks(xml: string, numbering = ''): DocBlock[] {
  const out = new Out()
  const label = wordNumbers(numbering)
  let level = 0
  let mark = ''
  let skip = 0
  let depth = 0
  let rows: string[][] = []
  let cell = ''
  let boldRows: boolean[] = []
  let k: 'h' | 'p' | 'li' = 'p'
  let text = ''
  let bold: string[] = []
  let inRun = false
  let runBold = false
  let run = ''
  let take = false
  let math = false
  // Kotak teks berada di dalam paragraf lain: paragraf luarnya dilanjutkan lagi sesudahnya.
  const outer: Array<() => void> = []
  walk(xml, {
    open(n, a) {
      if (n === 'mc:Fallback' || n === 'w:del' || n === 'w:moveFrom') skip++
      if (skip) return
      if (n === 'w:txbxContent') {
        const s = { k, text, bold, inRun, runBold, run, math }
        outer.push(() => void ({ k, text, bold, inRun, runBold, run, math } = s))
      } else if (n === 'w:p') {
        k = 'p'
        text = ''
        bold = []
        math = false
        level = 0
        mark = ''
      } else if (n === 'w:pStyle') k = /^(heading|judul|title|subtitle|subjudul)/i.test(a('w:val') ?? '') ? 'h' : /^(list|daftar)(?!paragraph)/i.test(a('w:val') ?? '') ? 'li' : k
      else if (n === 'w:numPr' && k === 'p') k = 'li'
      else if (n === 'w:ilvl') level = Number(a('w:val')) || 0
      else if (n === 'w:numId') mark = label(a('w:val') ?? '', level)
      else if (n === 'w:r') {
        inRun = true
        runBold = false
        run = ''
      } else if (n === 'w:b' && inRun) runBold = !/^(0|false|off)$/.test(a('w:val') ?? '')
      else if (n === 'w:t' || n === 'm:t') take = true
      else if (n === 'w:tab' && inRun) run += '\t'
      else if ((n === 'w:br' || n === 'w:cr') && inRun) run += '\n'
      else if (n === 'w:tbl' && ++depth === 1) [rows, boldRows] = [[], []]
      else if (n === 'w:tr' && depth === 1) boldRows.push(rows.push([]) > 0)
      else if (n === 'w:tc' && depth === 1) cell = ''
      else if (MATH_OPEN[n]) {
        text += MATH_OPEN[n]
        math = true
      }
    },
    close(n) {
      if (n === 'mc:Fallback' || n === 'w:del' || n === 'w:moveFrom') return void (skip = Math.max(0, skip - 1))
      if (skip) return
      if (n === 'w:t' || n === 'm:t') take = false
      else if (n === 'w:txbxContent') outer.pop()?.()
      else if (n === 'w:r') {
        inRun = false
        text += run
        // Kata tebal yang terpecah menjadi beberapa potong disatukan lagi.
        if (runBold && run.trim()) text.endsWith((bold.at(-1) ?? '\0') + run) ? (bold[bold.length - 1] += run) : bold.push(run)
      } else if (MATH_CLOSE.has(n)) text += ')'
      else if (n === 'w:p') {
        const s = math ? flatMath(text) : text
        if (depth) {
          cell += (cell && s.trim() ? '\n' : '') + s
          if (s.trim() && bold.join('').trim() !== s.trim()) boldRows[boldRows.length - 1] = false
        } else if (/\t/.test(s.trim()) && k === 'p') out.table([s.trim().split(/\t+/)])
        else {
          // Pilihan jawaban yang diberi gaya judul = ditebalkan, cara umum menandai kunci di berkas soal.
          if (k === 'h' && follows(mark, out.blocks.at(-1))) {
            k = 'li'
            bold = [s]
          }
          out.add(k, k !== 'h' && s.trim() && !NUMBERED.test(s) ? mark + s : s, bold)
        }
      } else if (n === 'w:tc' && depth === 1) rows.at(-1)?.push(cell)
      else if (n === 'w:tbl' && --depth === 0) out.table(rows, boldRows[0] && !boldRows[1])
    },
    text(s) {
      if (skip || !take) return
      if (inRun) run += s
      else text += s
    }
  })
  return joinTables(out.blocks)
}

/** Apakah huruf ini melanjutkan daftar pilihan ("B." setelah "A.", atau "A." setelah soalnya). */
function follows(mark: string, last: DocBlock | undefined): boolean {
  const n = 'ABCDE'.indexOf(mark[0])
  if (!mark || n < 0 || !last || last.k === 'table') return false
  return n ? last.k === 'li' && last.text.startsWith('ABCDE'[n - 1] + '. ') : /^\d{1,3}[.)]\s/.test(last.text) || /[?:…]$/.test(last.text)
}

/** Baris-baris bertab yang berurutan adalah satu tabel. */
function joinTables(blocks: DocBlock[]): DocBlock[] {
  const out: DocBlock[] = []
  for (const b of blocks) {
    const last = out.at(-1)
    if (b.k === 'table' && b.rows.length === 1 && last?.k === 'table' && last.rows[0].length === b.rows[0].length) last.rows.push(...b.rows)
    else out.push(b)
  }
  return out
}

// ---------- PowerPoint ----------

export function slideBlocks(xml: string): DocBlock[] {
  const title = new Out()
  const body = new Out()
  let skip = 0
  let ph = ''
  let text = ''
  let bold: string[] = []
  let runBold = false
  let take = false
  let rows: string[][] | null = null
  let head = false
  let cell = ''
  walk(xml, {
    open(n, a) {
      if (n === 'mc:Fallback' || n === 'a:fld') skip++
      if (skip) return
      if (n === 'p:sp') ph = ''
      else if (n === 'p:ph') ph = a('type') ?? 'body'
      else if (n === 'a:p') {
        text = ''
        bold = []
      } else if (n === 'a:r') runBold = false
      else if (n === 'a:rPr') runBold = /^(1|true)$/.test(a('b') ?? '')
      else if (n === 'a:t' || n === 'm:t') take = true
      else if (n === 'a:br') text += '\n'
      else if (n === 'a:tbl') rows = []
      else if (n === 'a:tblPr') head = /^(1|true)$/.test(a('firstRow') ?? '')
      else if (n === 'a:tr') rows?.push([])
      else if (n === 'a:tc') cell = ''
      else if (MATH_OPEN[n]) text += MATH_OPEN[n]
    },
    close(n) {
      if (n === 'mc:Fallback' || n === 'a:fld') return void (skip = Math.max(0, skip - 1))
      if (skip) return
      if (n === 'a:t' || n === 'm:t') take = false
      else if (MATH_CLOSE.has(n)) text += ')'
      else if (n === 'a:p') {
        const s = /[\^_√/]\(/.test(text) ? flatMath(text) : text
        if (rows) cell += (cell && s.trim() ? '\n' : '') + s
        else if (ph === 'title' || ph === 'ctrTitle') title.add('h', s)
        else if (!['dt', 'ftr', 'sldNum', 'hdr'].includes(ph)) body.add('li', s, bold)
      } else if (n === 'a:tc') rows?.at(-1)?.push(cell)
      else if (n === 'a:tbl' && rows) {
        body.table(rows, head)
        rows = null
      } else if (n === 'p:sp') ph = ''
    },
    text(s) {
      if (skip || !take) return
      text += s
      if (runBold) bold.push(s)
    }
  })
  // Judul salindia bisa berada di urutan mana pun di dalam berkasnya.
  const heads = title.blocks.map((b) => (b.k === 'table' ? '' : b.text)).join(' ')
  return heads ? [{ k: 'h', text: heads }, ...body.blocks] : body.blocks
}

// ---------- Excel ----------

const colIndex = (ref: string): number => {
  let n = 0
  for (const c of ref.replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + c.charCodeAt(0) - 64
  return n - 1
}

/** Nomor seri Excel → tanggal/jam yang bisa dibaca. */
function serial(v: number, date1904: boolean): string {
  const ms = Math.round((v - 25569 + (date1904 ? 1462 : v < 60 ? 1 : 0)) * 86_400_000)
  const iso = new Date(ms).toISOString()
  const time = iso.slice(11, 16)
  if (v < 1) return time
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}${v % 1 > 1e-6 ? ' ' + time : ''}`
}

async function xlsx(z: Zip): Promise<DocBlock[]> {
  const shared: string[] = []
  let ph = 0
  walk(await readXml(z, 'xl/sharedStrings.xml'), {
    open: (n) => void (n === 'si' ? shared.push('') : n === 'rPh' && ph++),
    close: (n) => void (n === 'rPh' && ph--),
    text: (s) => void (shared.length && !ph && (shared[shared.length - 1] += s))
  })
  // Format angka per gaya sel: hanya tanggal dan persen yang mengubah arti angkanya.
  const custom = new Map<number, string>()
  const style: Array<{ fmt: 'date' | 'pct' | ''; bold: boolean }> = []
  const fonts: boolean[] = []
  let inFonts = false
  let xfs = false
  walk(await readXml(z, 'xl/styles.xml'), {
    open(n, a) {
      if (n === 'numFmt') custom.set(Number(a('numFmtId')), (a('formatCode') ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))
      else if (n === 'fonts') inFonts = true
      else if (n === 'font' && inFonts) fonts.push(false)
      else if (n === 'b' && inFonts) fonts[fonts.length - 1] = !/^(0|false)$/.test(a('val') ?? '')
      else if (n === 'cellXfs') xfs = true
      else if (n === 'xf' && xfs) {
        const id = Number(a('numFmtId'))
        const code = custom.get(id) ?? ''
        style.push({ fmt: (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdhs]/i.test(code) ? 'date' : id === 9 || id === 10 || code.includes('%') ? 'pct' : '', bold: fonts[Number(a('fontId'))] ?? false })
      }
    },
    close: (n) => void (n === 'cellXfs' ? (xfs = false) : n === 'fonts' && (inFonts = false))
  })
  const map = await rels(z, 'xl/workbook.xml')
  const sheets: Array<{ name: string; file: string }> = []
  let date1904 = false
  walk(await readXml(z, 'xl/workbook.xml'), {
    open(n, a) {
      if (n === 'workbookPr') date1904 = /^(1|true)$/.test(a('date1904') ?? '')
      if (n === 'sheet' && !/hidden/i.test(a('state') ?? '')) sheets.push({ name: a('name') ?? '', file: map.get(a('r:id') ?? '') ?? '' })
    }
  })
  const out = new Out()
  for (const s of sheets) {
    const rows: string[][] = []
    const boldRows: boolean[] = []
    let col = -1
    let type = ''
    let look: (typeof style)[number] | undefined
    let raw = ''
    let take = false
    let at = 0
    walk(await readXml(z, s.file), {
      open(n, a) {
        if (n === 'row') {
          // Baris kosong tidak ditulis di berkasnya; satu baris pemisah cukup untuk memisahkan dua tabel.
          const r = Number(a('r')) || at + 1
          if (rows.length && r > at + 1) boldRows.push(rows.push([]) < 0)
          at = r
          boldRows.push(rows.push([]) > 0)
          col = -1
        } else if (n === 'c') {
          const ref = a('r')
          col = ref ? colIndex(ref) : col + 1
          type = (a('t') ?? '').replace(/^n$/, '')
          look = style[Number(a('s') ?? 0)]
          raw = ''
        } else if (n === 'v' || n === 't') take = true
      },
      close(n) {
        if (n === 'v' || n === 't') take = false
        else if (n === 'c' && raw !== '' && col >= 0 && col < MAX_COLS) {
          const num = Number(raw)
          const row = rows.at(-1)
          if (!row) return
          while (row.length < col) row.push('')
          if (!look?.bold) boldRows[boldRows.length - 1] = false
          row[col] = type === 's' ? (shared[num] ?? '') : type === 'e' ? '' : type === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : type || !Number.isFinite(num) ? raw : look?.fmt === 'date' && num >= 0 && num < 2_958_466 ? serial(num, date1904) : look?.fmt === 'pct' ? `${Number((num * 100).toPrecision(12))}%` : String(Number(num.toPrecision(12)))
        }
      },
      text: (x) => void (take && (raw += x))
    })
    // Nama bawaan ("Sheet1") tidak berarti apa-apa sebagai topik.
    if (rows.length && !/^(sheet|lembar)\s*\d*$/i.test(s.name)) out.add('h', s.name)
    out.table(rows, boldRows[0] && !boldRows[1])
  }
  return out.blocks
}

// ---------- OpenDocument ----------

export function odfBlocks(xml: string): DocBlock[] {
  const out = new Out()
  const SKIP = new Set(['office:annotation', 'presentation:notes', 'text:tracked-changes', 'office:styles', 'office:automatic-styles', 'office:font-face-decls', 'text:note'])
  let skip = 0
  let list = 0
  let depth = 0
  let rows: string[][] = []
  let cell = ''
  let repeat = 1
  let gap = 0
  let title = false
  let text: string | null = null
  walk(xml, {
    open(n, a) {
      if (SKIP.has(n)) skip++
      if (skip) return
      if (n === 'text:p' || n === 'text:h') text = ''
      else if (n === 'text:s' && text !== null) text += ' '.repeat(Math.min(20, Number(a('text:c')) || 1))
      else if (n === 'text:tab' && text !== null) text += '\t'
      else if (n === 'text:line-break' && text !== null) text += '\n'
      else if (n === 'text:list-item') list++
      else if (n === 'draw:frame') title = /^(title|subtitle)$/.test(a('presentation:class') ?? '')
      else if (n === 'table:table' && ++depth === 1) {
        rows = []
        const name = a('table:name') ?? ''
        if (/<office:spreadsheet/.test(xml.slice(0, 200_000)) && !/^(sheet|lembar)\s*\d*$/i.test(name)) out.add('h', name)
      } else if (n === 'table:table-row' && depth === 1) {
        rows.push([])
        gap = 0
      } else if ((n === 'table:table-cell' || n === 'table:covered-table-cell') && depth === 1) {
        cell = ''
        repeat = Math.max(1, Number(a('table:number-columns-repeated')) || 1)
      }
    },
    close(n) {
      if (SKIP.has(n)) return void (skip = Math.max(0, skip - 1))
      if (skip) return
      if ((n === 'text:p' || n === 'text:h') && text !== null) {
        if (depth) cell += (cell && text ? '\n' : '') + text
        else out.add(n === 'text:h' || title ? 'h' : list ? 'li' : 'p', text)
        text = null
      } else if (n === 'text:list-item') list--
      else if (n === 'draw:frame') title = false
      else if ((n === 'table:table-cell' || n === 'table:covered-table-cell') && depth === 1) {
        // Sel kosong berulang (ribuan) di ujung baris tidak perlu ditulis.
        if (!cell) gap += repeat
        else {
          const row = rows.at(-1)
          for (let i = 0; i < Math.min(gap, MAX_COLS); i++) row?.push('')
          for (let i = 0; i < Math.min(repeat, MAX_COLS); i++) row?.push(cell)
          gap = 0
        }
      } else if (n === 'table:table' && --depth === 0) out.table(rows)
    },
    text: (s) => void (!skip && text !== null && (text += s))
  })
  return out.blocks
}

// ---------- HTML ----------

const HTML_BLOCK = /^(p|div|section|article|header|footer|main|aside|blockquote|pre|figcaption|ul|ol|dl|table|tr|h[1-6]|li|dt|dd|br|hr|td|th|body|title)$/

export function htmlBlocks(html: string): DocBlock[] {
  const out = new Out()
  let skip = 0
  let k: 'h' | 'p' | 'li' = 'p'
  let text = ''
  let bold: string[] = []
  let isBold = false
  let depth = 0
  let rows: string[][] = []
  let cell: string | null = null
  let ths = 0
  let dt = ''
  let defs: string[][] = []
  const flush = () => {
    if (cell !== null) cell += text + ' '
    else out.add(k, text, bold)
    text = ''
    bold = []
  }
  walk(html, {
    open(name) {
      const n = name.toLowerCase()
      if (/^(script|style|head|nav|noscript|template|svg|select|button)$/.test(n)) skip++
      if (skip) return
      if (n === 'b' || n === 'strong') isBold = true
      if (!HTML_BLOCK.test(n)) return
      if (n === 'dd') dt = text.trim() || dt
      if (n === 'dd') text = ''
      flush()
      if (/^h[1-6]$/.test(n)) k = 'h'
      else if (n === 'li') k = 'li'
      else if (n === 'table' && ++depth === 1) rows = []
      else if (n === 'tr' && depth === 1) ths = rows.push([]) === 1 ? 0 : ths
      else if ((n === 'td' || n === 'th') && depth === 1) {
        cell = ''
        if (n === 'th' && rows.length === 1) ths++
      }
    },
    close(name) {
      const n = name.toLowerCase()
      if (/^(script|style|head|nav|noscript|template|svg|select|button)$/.test(n)) return void (skip = Math.max(0, skip - 1))
      if (skip) return
      if (n === 'b' || n === 'strong') isBold = false
      if (!HTML_BLOCK.test(n)) return
      if (n === 'dt') {
        dt = text
        text = ''
      } else if (n === 'dd') {
        defs.push([dt, text])
        text = ''
      } else if (n === 'dl') {
        out.table(defs)
        defs = []
      } else flush()
      if (/^(h[1-6]|li)$/.test(n)) k = 'p'
      else if ((n === 'td' || n === 'th') && depth === 1 && cell !== null) {
        rows.at(-1)?.push(cell)
        cell = null
      } else if (n === 'table' && --depth === 0) out.table(rows, ths > 1 && ths === rows[0]?.length)
    },
    text(s) {
      if (skip) return
      const x = s.replace(/\s+/g, ' ')
      text += x
      if (isBold && x.trim()) bold.push(x)
    }
  })
  flush()
  return out.blocks
}

async function epub(z: Zip): Promise<DocBlock[]> {
  let opf = ''
  walk(await readXml(z, 'META-INF/container.xml'), { open: (n, a) => void (n === 'rootfile' && (opf ||= a('full-path') ?? '')) })
  const dir = opf.slice(0, opf.lastIndexOf('/') + 1)
  const href = new Map<string, string>()
  const order: string[] = []
  walk(await readXml(z, opf), {
    open(n, a) {
      if (/(^|:)item$/.test(n)) href.set(a('id') ?? '', a('href') ?? '')
      else if (/(^|:)itemref$/.test(n)) order.push(a('idref') ?? '')
    }
  })
  const out: DocBlock[] = []
  for (const id of order) out.push(...htmlBlocks(await readXml(z, resolvePath(dir, decodeURIComponent(href.get(id) ?? '')))))
  return out
}

// ---------- teks, Markdown, CSV, takarir ----------

export interface Line {
  text: string
  /** Lebih dari satu: baris tabel. */
  cells?: string[]
  /** Huruf lebih besar dari teks biasa (PDF) atau judul Markdown. */
  big?: boolean
  /** Ada jarak kosong di atasnya. */
  gap?: boolean
}

const BULLET = /^\s*[-*+•▪‣●○◦·➢➤✓❖–■□◆▶►]\s+(?=\S)/
const NUMBERED = /^\s*(\d{1,3}|[A-Ha-h])[.)]\s+\S/
const LABELLED = /^[^.:=]{2,50}\s*[:=–—]\s/

/** Baris → paragraf. Baris yang terpotong di tepi halaman disambung lagi; butir, soal, dan "istilah: arti" tetap terpisah. */
export function lineBlocks(lines: Line[]): DocBlock[] {
  const out = new Out()
  const widths = lines.filter((l) => !l.cells && l.text).map((l) => l.text.length).sort((a, b) => a - b)
  const full = (widths[Math.floor(widths.length * 0.9)] ?? 0) * 0.75
  let k: 'h' | 'p' | 'li' = 'p'
  let text = ''
  let last = 0
  let table: string[][] = []
  const flush = () => {
    if (text) out.add(k, text)
    text = ''
    if (table.length) out.table(table)
    table = []
  }
  for (const l of lines) {
    if (l.cells && l.cells.length > 1) {
      if (text || (table.length && l.gap && l.cells.length !== table[0].length)) flush()
      table.push(l.cells)
      continue
    }
    const s = l.text.trim()
    if (!s) continue
    const bullet = BULLET.test(s)
    const numbered = NUMBERED.test(s)
    const starts = bullet || numbered || l.gap || !!l.big !== (k === 'h') || LABELLED.test(s)
    const lower = /^[\p{Ll}(,]/u.test(s)
    if (text && !starts && (l.big || lower || last >= Math.max(30, full))) text = /[\p{L}]-$/u.test(text) && lower ? text.slice(0, -1) + s : `${text} ${s}`
    else {
      flush()
      k = l.big ? 'h' : bullet || numbered ? 'li' : 'p'
      text = bullet ? s.replace(BULLET, '') : s
    }
    last = s.length
  }
  flush()
  return out.blocks
}

/** Teks biasa atau Markdown. Baris "depan | belakang" dan baris bertab dibaca sebagai tabel. */
export function textBlocks(src: string): DocBlock[] {
  const lines: Line[] = []
  let gap = false
  let code = false
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const s = raw.trimEnd()
    if (/^\s*(```|~~~)/.test(s)) code = !code
    if (code || !s.trim() || /^\s*(```|~~~)/.test(s) || /^\s*([-*_=]\s*){3,}$/.test(s)) {
      gap = true
      continue
    }
    if (s.includes('|') && /^[\s|:-]+$/.test(s)) continue // garis pemisah tabel Markdown
    const bar = /(^|[^\\])\|/.test(s)
    const cells = bar ? s.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|')) : /\S\t+\S/.test(s) ? s.trim().split('\t') : undefined
    const head = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/.exec(s)
    lines.push({ text: plain(head ? head[1] : s), cells: cells?.map(plain), big: !!head, gap })
    gap = false
  }
  const bold = [...src.matchAll(/\*\*([^*\n]{3,50})\*\*/g)].map((m) => m[1])
  const blocks = lineBlocks(lines)
  if (bold.length) for (const b of blocks) if (b.k !== 'table' && b.k !== 'h') {
    const own = bold.filter((x) => b.text.includes(x))
    if (own.length) b.bold = own
  }
  return blocks
}

const plain = (s: string): string => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)(.+?)\1/g, '$2')

export function csvBlocks(src: string): DocBlock[] {
  const head = src.slice(0, 4000).replace(/"[^"]*"/g, '')
  const count = (c: string) => head.split(c).length
  const sep = ['\t', ';', ','].reduce((a, b) => (count(b) > count(a) ? b : a))
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') cell += src[++i]
      else quoted = false
    } else if (c === '"' && !cell.trim()) {
      quoted = true
      cell = ''
    } else if (c === sep) {
      rows.at(-1)!.push(cell)
      cell = ''
    } else if (c === '\n') {
      rows.at(-1)!.push(cell)
      cell = ''
      rows.push([])
    } else if (c !== '\r') cell += c
  }
  rows.at(-1)!.push(cell)
  const out = new Out()
  out.table(rows)
  return out.blocks
}

/** Takarir (.srt/.vtt): hanya ucapannya. */
export function subtitleBlocks(src: string): DocBlock[] {
  const said: string[] = []
  for (const l of src.replace(/\r\n?/g, '\n').split('\n')) {
    const s = l.replace(/<[^>]+>/g, '').trim()
    if (s && !/^(\d+|WEBVTT.*|NOTE\b.*)$/.test(s) && !s.includes('-->') && s !== said.at(-1)) said.push(s)
  }
  const out = new Out()
  for (const p of said.join(' ').match(/(?:[^.!?]+[.!?]+\s*){1,4}|[^.!?]+$/g) ?? []) out.add('p', p)
  return out.blocks
}

/** Teks berkas: UTF-8, UTF-16 (dengan penanda), atau Windows-1252 untuk berkas lama. */
export function decodeText(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data)
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    return new TextDecoder('windows-1252').decode(data)
  }
}

// ---------- PDF ----------

export interface PdfItem {
  str: string
  transform: number[]
  width: number
}
interface PdfRow {
  x: number
  end: number
  y: number
  h: number
  cells: Array<{ x: number; text: string }>
  gap: boolean
}

/** Potongan teks satu halaman → baris. Jarak mendatar yang lebar berarti pindah kolom. */
function pdfRows(items: PdfItem[]): PdfRow[] {
  const rows: PdfRow[] = []
  let cur: PdfRow | null = null
  let space = false
  for (const it of items) {
    if (typeof it.str !== 'string') continue
    if (!it.str.trim()) {
      space ||= !!it.str
      continue
    }
    const h = Math.hypot(it.transform[2], it.transform[3]) || 10
    const [x, y] = [it.transform[4], it.transform[5]]
    const line: PdfRow | null = cur
    if (line && Math.abs(y - line.y) < 0.5 * Math.max(h, line.h) && x >= line.end - h) {
      const gap = x - line.end
      if (gap > 1.8 * Math.max(h, line.h)) line.cells.push({ x, text: it.str })
      else line.cells[line.cells.length - 1].text += (gap > 0.15 * h || space ? ' ' : '') + it.str
      line.end = x + it.width
      line.h = Math.max(line.h, h)
    } else {
      const above: PdfRow | undefined = rows.at(-1)
      cur = { x, end: x + it.width, y, h, cells: [{ x, text: it.str }], gap: !above || above.y - y > 1.9 * Math.max(h, above.h) || y > above.y }
      rows.push(cur)
    }
    space = false
  }
  // Isi sel yang turun ke baris berikutnya kembali ke selnya.
  const out: PdfRow[] = []
  for (const r of rows) {
    const up = out.at(-1)
    const at = up && up.cells.length > 1 && r.cells.length === 1 && !r.gap ? up.cells.findIndex((c, i) => i > 0 && Math.abs(c.x - r.x) < r.h) : -1
    if (up && at > 0) {
      up.cells[at].text += ' ' + r.cells[0].text
      up.y = r.y
    } else out.push(r)
  }
  return out
}

export function pdfBlocks(pages: PdfItem[][]): DocBlock[] {
  const all = pages.map(pdfRows)
  // Kepala dan kaki halaman: baris yang sama (angka diabaikan) di banyak halaman.
  const key = (r: PdfRow) => r.cells.map((c) => c.text.trim()).join(' ').replace(/\d+/g, '#')
  const often = new Map<string, number>()
  for (const p of all) for (const k of new Set(p.map(key))) often.set(k, (often.get(k) ?? 0) + 1)
  const size = new Map<number, number>()
  for (const p of all) for (const r of p) size.set(Math.round(r.h * 2) / 2, (size.get(Math.round(r.h * 2) / 2) ?? 0) + key(r).length)
  const body = [...size].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10
  const lines: Line[] = []
  for (const p of all)
    for (const r of p) {
      const n = often.get(key(r)) ?? 0
      const text = r.cells.map((c) => c.text.trim()).join(' ')
      if ((n >= 3 && n >= pages.length / 3) || /^\W*(hal(aman)?\.?|page)?\s*\d{1,4}\W*$/i.test(text)) continue
      const big = r.h > body * 1.15 && text.length <= 120
      lines.push({ text, cells: big || r.cells.length < 2 ? undefined : r.cells.map((c) => c.text.trim()), big, gap: r.gap })
    }
  return lineBlocks(lines)
}

// ---------- pintu masuk ----------

/** Jenis berkas yang bisa dibaca, untuk pemilih berkas. */
export const READABLE = ['.pdf', '.docx', '.docm', '.dotx', '.xlsx', '.xlsm', '.xltx', '.pptx', '.pptm', '.ppsx', '.odt', '.ods', '.odp', '.epub', '.csv', '.tsv', '.txt', '.md', '.markdown', '.html', '.htm', '.srt', '.vtt']
const OLD_OFFICE: Record<string, string> = { '.doc': '.docx', '.rtf': '.docx', '.xls': '.xlsx', '.ppt': '.pptx', '.pps': '.pptx' }

export const extOf = (name: string): string => /\.[a-z0-9]{1,8}$/i.exec(name)?.[0].toLowerCase() ?? ''

/** Kenapa berkas ini tidak bisa dibaca, atau null bila bisa. */
export function whyUnreadable(name: string): string | null {
  const ext = extOf(name)
  if (READABLE.includes(ext)) return null
  if (OLD_OFFICE[ext]) return t('Format lama {ext} belum bisa dibaca. Buka berkasnya di Office, pilih Simpan Sebagai {baru}, lalu ambil lagi.', { ext, baru: OLD_OFFICE[ext] })
  if (/^\.(jpe?g|png|gif|webp|bmp|heic|tiff?)$/.test(ext)) return t('Gambar tidak berisi teks yang bisa dibaca. Ketik isinya di "Tempel teks".')
  return t('Jenis berkas {ext} belum didukung', { ext: ext || t('tanpa akhiran') })
}

/** Semua jenis kecuali PDF. */
export async function fileBlocks(name: string, data: Uint8Array): Promise<DocBlock[]> {
  const ext = extOf(name)
  if (/^\.(docx|docm|dotx|xlsx|xlsm|xltx|pptx|pptm|ppsx|odt|ods|odp|epub)$/.test(ext)) {
    const z = openZip(data)
    if (/^\.(doc|dot)/.test(ext)) return docxBlocks(await readXml(z, 'word/document.xml'), await readXml(z, 'word/numbering.xml'))
    if (ext.startsWith('.xl')) return xlsx(z)
    if (ext.startsWith('.pp')) {
      const map = await rels(z, 'ppt/presentation.xml')
      const slides: string[] = []
      walk(await readXml(z, 'ppt/presentation.xml'), { open: (n, a) => void (n === 'p:sldId' && slides.push(map.get(a('r:id') ?? '') ?? '')) })
      const out: DocBlock[] = []
      for (const s of slides) out.push(...slideBlocks(await readXml(z, s)))
      return out
    }
    return ext === '.epub' ? epub(z) : odfBlocks(await readXml(z, 'content.xml'))
  }
  const text = decodeText(data).replace(/^\ufeff/, '')
  if (ext === '.csv' || ext === '.tsv') return csvBlocks(text)
  if (ext === '.html' || ext === '.htm') return htmlBlocks(text)
  if (ext === '.srt' || ext === '.vtt') return subtitleBlocks(text)
  return textBlocks(text)
}
