import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FortressDb } from '../src/main/db'
import type { RegValue, SystemPorts } from '../src/main/lock/ports'

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'fortress-test-'))
}

export function tempDb(): FortressDb {
  return new FortressDb(join(tempDir(), 'test.db'))
}

/** Registry/shell/task palsu di memori. */
export function fakePorts(initial: Record<string, Record<string, RegValue>> = {}) {
  const reg = new Map<string, Map<string, RegValue>>()
  for (const [k, vals] of Object.entries(initial)) reg.set(k.toLowerCase(), new Map(Object.entries(vals)))
  const tasks = new Set<string>()
  const shell = { explorer: true, taskbar: true }
  const ports: SystemPorts = {
    registry: {
      async keyExists(key) { return reg.has(key.toLowerCase()) },
      async read(key, name) { return reg.get(key.toLowerCase())?.get(name) ?? null },
      async write(key, name, value) {
        const k = key.toLowerCase()
        if (!reg.has(k)) reg.set(k, new Map())
        reg.get(k)!.set(name, { ...value })
      },
      async remove(key, name) { reg.get(key.toLowerCase())?.delete(name) },
      async removeKeyIfEmpty(key) { const m = reg.get(key.toLowerCase()); if (m && m.size === 0) reg.delete(key.toLowerCase()) }
    },
    shell: {
      async explorerRunning() { return shell.explorer },
      async startExplorer() { shell.explorer = true },
      async setTaskbarVisible(v) { shell.taskbar = v },
      async taskbarVisible() { return shell.taskbar }
    },
    tasks: {
      async exists(n) { return tasks.has(n) },
      async create(n) { tasks.add(n); return { ok: true } },
      async remove(n) { tasks.delete(n) }
    }
  }
  const dump = () => JSON.stringify({ reg: [...reg].map(([k, m]) => [k, [...m].sort()]).sort(), tasks: [...tasks].sort(), shell })
  return { ports, reg, tasks, shell, dump }
}

export class FakeMono {
  t = 1000
  now = () => this.t
  advance(ms: number) { this.t += ms }
}
