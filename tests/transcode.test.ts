import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Library } from '../src/main/library/scanner'
import { parseFfmpegInfo, Transcoder, type TranscodeStatus } from '../src/main/library/transcode'
import { tempDir } from './helpers'

// Integrasi nyata dengan ffmpeg yang dibundel: materi tidak berisi .mts, jadi dibuat klip .mts
// sintetis (H.264 + AAC dalam MPEG-TS, sama seperti rekaman kamera) lalu dilewatkan ke jalur
// Library → Transcoder yang sama dengan yang dipakai app.
const BIN = resolve(__dirname, '..', 'resources', 'bin')
const ffmpeg = join(BIN, 'ffmpeg.exe')
const hasFfmpeg = existsSync(ffmpeg)

function info(file: string) {
  try {
    execFileSync(ffmpeg, ['-hide_banner', '-nostdin', '-i', file], { encoding: 'utf8', stdio: 'pipe' })
  } catch (e) {
    return { ...parseFfmpegInfo(String((e as { stderr?: string }).stderr)), text: String((e as { stderr?: string }).stderr) }
  }
  return { v: '', a: '', duration: 0, text: '' }
}

function waitDone(t: Transcoder, rel: string): Promise<TranscodeStatus> {
  return new Promise((res) => {
    t.on('status', (s: TranscodeStatus) => {
      if (s.rel === rel && (s.state === 'done' || s.state === 'error')) res(s)
    })
  })
}

describe.skipIf(!hasFfmpeg)('transcode .mts / .ts', () => {
  for (const ext of ['mts', 'ts']) {
    it(`.${ext} dikenali Library dan di-remux ke mp4 yang bisa diputar`, async () => {
      const root = tempDir()
      mkdirSync(join(root, 'Course'))
      const src = join(root, 'Course', `clip.${ext}`)
      execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25:duration=2', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-f', 'mpegts', src])
      const lib = new Library(root)
      const node = lib.search(`clip.${ext}`, 'all')[0]
      expect(node?.type).toBe('video-ts')
      const cache = tempDir()
      const t = new Transcoder(cache, ffmpeg, () => {})
      const st = statSync(src)
      const done = waitDone(t, node.rel)
      t.request(node.rel, src, st.size, st.mtimeMs, false)
      const s = await done
      expect(s.state).toBe('done')
      expect(s.mode).toBe('remux')
      const out = join(cache, s.cacheFile!)
      const probe = info(out)
      expect(probe.text).toMatch(/Input #0, mov,mp4/)
      expect(probe.duration).toBeGreaterThan(1.5)
      expect([probe.v, probe.a]).toEqual(['h264', 'aac'])
    }, 60000)
  }
})

describe('parseFfmpegInfo', () => {
  it('membaca codec & durasi dari stderr ffmpeg', () => {
    const t = `Input #0, mpegts, from 'x.ts':\n  Duration: 00:01:02.50, start: 1.4, bitrate: 900 kb/s\n  Stream #0:0[0x100]: Video: h264 (High) ([27][0][0][0] / 0x001B), yuv420p\n  Stream #0:1[0x101](eng): Audio: aac (LC) ([15][0][0][0] / 0x000F), 48000 Hz`
    expect(parseFfmpegInfo(t)).toEqual({ v: 'h264', a: 'aac', duration: 62.5 })
    expect(parseFfmpegInfo('garbage')).toEqual({ v: '', a: '', duration: 0 })
  })
})
