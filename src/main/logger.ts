import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './paths'

function stamp(d = new Date()): string {
  const p = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}

export function logFile(): string {
  return join(paths.logs, `fortress-${stamp().slice(0, 10)}.log`)
}

export function log(scope: string, msg: string): void {
  const line = `${stamp()} [${scope}] ${msg}`
  try {
    appendFileSync(logFile(), line + '\n', 'utf8')
  } catch {}
  if (process.env.FORTRESS_LOG_STDOUT) console.log(line)
}

export const logger = (scope: string) => (msg: string) => log(scope, msg)
