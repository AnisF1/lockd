import { createRequire } from 'node:module'
import { expect, it, vi } from 'vitest'

vi.mock('sql.js/dist/sql-wasm-browser.wasm?url', () => ({ default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') }))
const { DatabaseSync, siapkanSqlite } = await import('../src/web/shim/sqlite')
const { cached } = await import('../src/main/dbCache')

it('demo web: hasil baca tetap baru walaupun database disimpan (ekspor) di antaranya', async () => {
  await siapkanSqlite()
  const raw = new DatabaseSync()
  raw.exec('CREATE TABLE x(a)')
  const semua = () => cached(raw as never, 'x', () => raw.prepare('SELECT a FROM x').all().map((r) => r.a))
  const isi = (a: number) => raw.prepare('INSERT INTO x VALUES(?)').run(a)
  for (let i = 1; i <= 6; i++) {
    isi(i)
    expect(semua()).toHaveLength(i)
    expect(semua()).toBe(semua())
    raw.ekspor()
  }
  raw.exec('BEGIN')
  isi(7)
  expect(semua()).toHaveLength(7)
  raw.exec('ROLLBACK')
  expect(semua()).toHaveLength(6)
})
