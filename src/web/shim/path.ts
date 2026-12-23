// node:path gaya Windows, secukupnya untuk kode proses utama yang dipakai versi web.
export const sep = '\\'
const rapi = (p: string): string => {
  const out: string[] = []
  for (const x of p.replaceAll('/', sep).split(sep)) {
    if (x === '..') out.pop()
    else if (x && x !== '.') out.push(x)
  }
  return out.join(sep)
}
export const join = (...p: string[]): string => rapi(p.filter(Boolean).join(sep))
export const isAbsolute = (p: string): boolean => /^([a-z]:)?[\\/]/i.test(p)
export const resolve = (...p: string[]): string => p.reduce((a, b) => (isAbsolute(b) ? rapi(b) : join(a, b)), 'C:')
export const dirname = (p: string): string => rapi(p).split(sep).slice(0, -1).join(sep) || 'C:'
export const basename = (p: string): string => rapi(p).split(sep).at(-1) ?? ''
export const extname = (p: string): string => /[^.]\.[^.\\/]*$/.test(p) ? p.slice(p.lastIndexOf('.')) : ''
export const parse = (p: string): { root: string } => ({ root: /^[a-z]:/i.exec(p)?.[0] ?? '' })
export function relative(dari: string, ke: string): string {
  const a = rapi(dari).split(sep)
  const b = rapi(ke).split(sep)
  let i = 0
  while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join(sep)
}
