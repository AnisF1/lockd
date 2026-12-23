/** Baca .srt / .vtt menjadi [detik mulai, kalimat]. Tag gaya dibuang; baris kembar (subtitle bergulir) digabung. */
export function parseSubtitles(raw: string): Array<[number, string]> {
  const out: Array<[number, string]> = []
  const blocks = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
  let last = ''
  for (const b of blocks) {
    const lines = b.split('\n')
    const i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0) continue
    const m = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(lines[i])
    if (!m) continue
    const t = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000
    const text = decode(
      lines
        .slice(i + 1)
        .join(' ')
        .replace(/<[^>]+>|\{\\[^}]*\}/g, '')
    )
      .replace(/\s+/g, ' ')
      .trim()
    if (!text || text === last) continue
    out.push([Math.round(t * 10) / 10, last && text.startsWith(last + ' ') ? text.slice(last.length + 1) : text])
    last = text
  }
  return out.sort((a, b) => a[0] - b[0])
}

function decode(s: string): string {
  return s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
}
