import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXT_PREFIX, ExternalFiles, fileFromCommandLine } from '../src/main/library/externalFiles'
import { ProcessMonitor } from '../src/main/lock/processMonitor'

describe('PDF dari File Explorer → Lockd', () => {
  it('baca path file dari baris perintah Chrome/Edge', () => {
    expect(fileFromCommandLine('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --single-argument D:\\Materi IELTS\\Modul Writing.pdf')).toBe('D:\\Materi IELTS\\Modul Writing.pdf')
    expect(fileFromCommandLine('"msedge.exe" --single-argument "C:\\Users\\A\\Downloads\\soal.pdf"')).toBe('C:\\Users\\A\\Downloads\\soal.pdf')
    expect(fileFromCommandLine('"chrome.exe" "file:///D:/IELTS%20Materi/peta.html"')).toBe('D:\\IELTS Materi\\peta.html')
    expect(fileFromCommandLine('"chrome.exe" "C:\\Users\\A\\catatan.txt"')).toBe('C:\\Users\\A\\catatan.txt')
  })
  it('abaikan URL web, subproses, dan browser tanpa file', () => {
    expect(fileFromCommandLine('"chrome.exe" --single-argument https://ielts.org/')).toBeNull()
    expect(fileFromCommandLine('chrome.exe --type=renderer D:\\a.pdf')).toBeNull()
    expect(fileFromCommandLine('"chrome.exe" --profile-directory=Default')).toBeNull()
    expect(fileFromCommandLine('')).toBeNull()
  })

  it('hanya file yang didaftarkan yang bisa dibuka; aset HTML terbatas di foldernya', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fx-'))
    mkdirSync(join(dir, 'img'))
    writeFileSync(join(dir, 'modul.pdf'), '%PDF-1.4')
    writeFileSync(join(dir, 'lain.pdf'), '%PDF-1.4')
    writeFileSync(join(dir, 'img', 'a.png'), 'x')
    writeFileSync(join(dir, 'video.mp4'), 'x')
    const ext = new ExternalFiles()
    expect(() => ext.open(EXT_PREFIX + join(dir, 'lain.pdf'))).toThrow()
    const rel = ext.register(join(dir, 'modul.pdf'))!
    expect(rel.startsWith(EXT_PREFIX)).toBe(true)
    const f = ext.open(rel)
    expect(f.type).toBe('pdf')
    expect(f.url).toMatch(/^fortress-media:\/\/ext\/[0-9a-f]{12}\/modul\.pdf$/)
    const id = f.url!.split('/')[3]
    expect(ext.resolveUrl(id, 'img/a.png')).toBe(join(f.folder, 'img', 'a.png'))
    expect(() => ext.resolveUrl(id, '../rahasia.txt')).toThrow()
    expect(() => ext.resolveUrl('000000000000', 'modul.pdf')).toThrow()
    // Jenis yang bukan untuk browser (video) dan file yang tidak ada → tidak didaftarkan.
    expect(ext.register(join(dir, 'video.mp4'))).toBeNull()
    expect(ext.register(join(dir, 'tidak-ada.pdf'))).toBeNull()
  })

  it('monitor meneruskan PDF ke penampil Lockd, URL ke browser Lockd', async () => {
    const opened: string[] = []
    const files: string[] = []
    const cmds: Record<number, string> = {
      11: '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --single-argument D:\\Materi\\a.pdf',
      12: '"msedge.exe" --single-argument https://www.bbc.co.uk/news'
    }
    let procs = [{ pid: 1, name: 'chrome.exe', path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' }]
    const helper = { procs: async () => procs, hideWindow: async () => undefined, request: async () => ({}) }
    const m = new ProcessMonitor(helper as never, () => new Set(), () => [], () => undefined, false, () => true, {
      commandLine: async (pid) => cmds[pid] ?? null,
      open: (u) => opened.push(u),
      openFile: (p) => files.push(p)
    })
    await m.scan() // baseline: chrome milik pengguna sebelum sesi, tidak diteruskan
    procs = [
      { pid: 11, name: 'chrome.exe', path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
      { pid: 12, name: 'msedge.exe', path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' }
    ]
    await m.scan()
    expect(files).toEqual(['D:\\Materi\\a.pdf'])
    expect(opened).toEqual(['https://www.bbc.co.uk/news'])
  })
})
