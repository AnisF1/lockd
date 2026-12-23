// Mengumpulkan semua teks yang lewat t() di kode sumber. Dipakai tests/i18n.test.ts, bisa juga dijalankan langsung:
//   node scripts/kunci-i18n.mjs            daftar kunci
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from '@babel/parser'

const SRC = fileURLToPath(new URL('../src', import.meta.url))
const NAMA = new Set(['t', 'T', 'tr'])

/** @returns {{ kunci: Map<string, string>, dinamis: string[], mentah: string[] }} kunci → lokasi pertama, panggilan yang isinya bukan teks langsung, dan teks JSX yang tidak lewat t() */
export function kumpulkan() {
  const kunci = new Map()
  const dinamis = []
  const mentah = []
  for (const rel of readdirSync(SRC, { recursive: true })) {
    const nama = String(rel).replaceAll('\\', '/')
    if (!/\.tsx?$/.test(nama) || nama.startsWith('shared/i18n')) continue
    const src = readFileSync(join(SRC, nama), 'utf8')
    const ast = parse(src, { sourceType: 'module', plugins: ['typescript', ...(nama.endsWith('x') ? ['jsx'] : [])] })
    const catat = (n, line) => {
      if (n.type === 'StringLiteral') kunci.has(n.value) || kunci.set(n.value, `${nama}:${line}`)
      else if (n.type === 'TemplateLiteral' && !n.expressions.length) kunci.has(n.quasis[0].value.cooked) || kunci.set(n.quasis[0].value.cooked, `${nama}:${line}`)
      else if (n.type === 'ConditionalExpression') { catat(n.consequent, line); catat(n.alternate, line) }
      else dinamis.push(`${nama}:${line} ${src.slice(n.start, n.end).slice(0, 80)}`)
    }
    const jalan = (n) => {
      if (n.type === 'JSXText' && n.value.trim()) mentah.push(`${nama}:${n.loc.start.line} ${n.value.trim()}`)
      if (n.type === 'JSXAttribute' && n.value?.type === 'StringLiteral' && !/^(className|id|key|data-.*|type|name|value|viewBox|d|role|href|accept|inputMode|variant|size|tone)$/.test(n.name.name)) mentah.push(`${nama}:${n.loc.start.line} ${n.value.value}`)
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && NAMA.has(n.callee.name) && n.arguments[0]) catat(n.arguments[0], n.loc.start.line)
      for (const [k, v] of Object.entries(n)) {
        if (k === 'loc' || k.endsWith('Comments')) continue
        if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && jalan(c))
        else if (v && typeof v.type === 'string') jalan(v)
      }
    }
    jalan(ast.program)
  }
  return { kunci, dinamis, mentah }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { kunci, dinamis } = kumpulkan()
  for (const [k, at] of kunci) console.log(JSON.stringify(k) + '\t' + at)
  console.error(`${kunci.size} teks, ${dinamis.length} dinamis:\n` + dinamis.join('\n'))
}
