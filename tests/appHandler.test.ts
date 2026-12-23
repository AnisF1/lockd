import { describe, expect, it } from 'vitest'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createAppHandler } from '../src/main/library/mediaProtocol'
import { tempDir } from './helpers'

describe('berkas UI fortress://app (17-12-2026)', () => {
  it('sekali terbaca disimpan di memori: jendela yang dibuka belakangan tidak bergantung pada disk', async () => {
    const dir = tempDir()
    writeFileSync(join(dir, 'index.html'), '<!doctype html><p>ok</p>')
    const logs: string[] = []
    const h = createAppHandler(dir, (m) => logs.push(m))
    const r1 = await h(new Request('fortress://app/index.html?view=switcher'))
    expect(r1.status).toBe(200)
    expect(await r1.text()).toContain('ok')
    rmSync(join(dir, 'index.html'))
    const r2 = await h(new Request('fortress://app/index.html?view=dock'))
    expect(r2.status).toBe(200)
    expect(await r2.text()).toContain('ok')
    expect(logs).toEqual([])
  })
  it('berkas yang tidak ada → 404, dan tidak bisa keluar dari folder UI', async () => {
    const dir = tempDir()
    const h = createAppHandler(dir)
    expect((await h(new Request('fortress://app/tidak-ada.js'))).status).toBe(404)
    expect((await h(new Request('fortress://app/..%2F..%2Fsecret.txt'))).status).toBe(404)
  })
})
