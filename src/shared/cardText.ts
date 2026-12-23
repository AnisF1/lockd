// Kartu sebagai teks yang mudah ditempel: satu kartu per baris, "depan | belakang | contoh | topik".
// Tempelan dari Excel/Google Sheets/Anki (dipisah tab) juga diterima.
import type { DeckCard } from './profileCore'

const esc = (s: string | undefined): string => (s ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '\\n')

function split(line: string): string[] {
  if (line.includes('\t') && !/(^|[^\\])\|/.test(line)) return line.split('\t').map((x) => x.trim())
  const out = ['']
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '\\' && i + 1 < line.length) {
      const n = line[++i]
      out[out.length - 1] += n === 'n' ? '\n' : n
    } else if (c === '|') out.push('')
    else out[out.length - 1] += c
  }
  return out.map((x) => x.trim())
}

export function cardsToText(cards: DeckCard[]): string {
  return cards.map((c) => [c.front, c.back, c.ex, c.topic].map(esc).join(' | ').replace(/( \| )+$/, '')).join('\n')
}

/** `prev`: kartu lama; kunci tetapnya dipakai lagi bila sisi depannya sama, supaya progres ulasan tidak hilang. */
export function textToCards(text: string, prev: DeckCard[] = [], topic = ''): { cards: DeckCard[]; bad: number[] } {
  const old = new Map(prev.map((c) => [c.front.toLowerCase(), c]))
  const cards: DeckCard[] = []
  const bad: number[] = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const [front = '', back = '', ex = '', t = ''] = split(line)
    if (!front || !back) {
      bad.push(i + 1)
      return
    }
    const o = old.get(front.toLowerCase())
    cards.push({ topic: t || o?.topic || topic, front, back, ...(ex ? { ex } : {}), ...(o?.key ? { key: o.key } : {}) })
  })
  return { cards, bad }
}
