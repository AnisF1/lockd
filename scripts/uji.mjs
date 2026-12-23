// Semua pemeriksaan app dalam ±1–2 menit, TANPA mengunci laptop: npm run uji [-- --cepat | --potret]
//   tahap 1 (bersamaan): tipe, unit test, build dev
//   tahap 2 (bersamaan sebanyak yang kuat): uji semua fitur, halaman web, dan demo web dalam dua bahasa, audit tampilan di 4 ukuran jendela, dua bahasa, dua tema
// --cepat: tanpa audit tampilan · --potret: tambah foto semua layar ke demo/potret dan demo/potret-en
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism, freemem } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const logs = join(root, 'demo', 'uji')
mkdirSync(logs, { recursive: true })
const args = process.argv.slice(2)
const bin = (p) => join(root, 'node_modules', ...p.split('/'))
const quiet = '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON'
process.env.FORTRESS_OUT = 'out-uji' // app dev yang sedang dibuka (out-dev) tidak terganggu
const t0 = Date.now()
const secs = () => `${Math.round((Date.now() - t0) / 1000)} dtk`

/** Jalankan satu langkah; keluarannya masuk demo/uji/<nama>.log, dan ekornya ditampilkan bila gagal. */
function run(name, argv, { limitSec = 180, summary } = {}) {
  return new Promise((done) => {
    const p = spawn(process.execPath, argv, { cwd: root, windowsHide: true })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    const timer = setTimeout(() => {
      out += `\n(dihentikan setelah ${limitSec} dtk)`
      p.kill()
    }, limitSec * 1000)
    p.on('close', (code) => {
      clearTimeout(timer)
      writeFileSync(join(logs, `${name}.log`), out)
      const line = summary ? (out.match(summary) ?? []).at(-1) : ''
      console.log(`${code === 0 ? 'LULUS' : 'GAGAL'}  ${name} (${secs()})${line ? ` · ${line.trim()}` : ''}`)
      if (code !== 0) console.log(out.split(/\r?\n/).filter((l) => /GAGAL|FAIL|×|[Ee]rror|SALAH|audit|—|dihentikan/.test(l) && !/: 0$/.test(l)).slice(0, 25).map((l) => `       ${l.slice(0, 260)}`).join('\n') || out.slice(-1500))
      done(code === 0)
    })
  })
}

// Berurutan: menulis berkas yang dibaca langkah berikutnya
for (const s of [['profil', [quiet, 'scripts/terapkan-profil.mjs']], ['helper', [quiet, 'scripts/build-helper.mjs']], ['ffmpeg', ['scripts/vendor-ffmpeg.mjs']]]) if (!(await run(...s))) process.exit(1)
const first = await Promise.all([
  run('tipe', [bin('typescript/bin/tsc'), '--noEmit', '-p', 'tsconfig.json']),
  run('unit-test', [bin('vitest/vitest.mjs'), 'run'], { summary: /Tests .*/g }),
  run('build-dev', [bin('electron-vite/bin/electron-vite.js'), 'build', '--mode', 'development']),
  run('build-web', [bin('vite/bin/vite.js'), 'build', '-c', 'vite.web.config.ts'])
])
if (!first[2]) process.exit(1)
if (!(await run('pkg-dev', [quiet, 'scripts/write-dev-pkg.mjs']))) process.exit(1)
const cek = (nama, ...a) => () => run(nama, [quiet, 'scripts/demo/cek-app.mjs', ...a], { summary: /\d+\/\d+ lulus/g })
const audit = (nama, ...a) => () => run(nama, [quiet, 'scripts/demo/audit-ui.mjs', ...a], { summary: /total temuan \d+/g })
const potret = (nama, ...a) => () => run(nama, [quiet, 'scripts/demo/potret.mjs', ...a], { summary: /\d+ potret/g })
const web = (nama, ...a) => () => run(nama, [quiet, 'scripts/demo/cek-web.mjs', ...a], { summary: /\d+\/\d+ lulus/g })
const halaman = (nama, ...a) => () => run(nama, [quiet, 'scripts/demo/cek-halaman.mjs', ...a], { summary: /\d+\/\d+ lulus/g })
const antre = [cek('fitur-id'), cek('fitur-en', '--bahasa=en'), web('web-id'), web('web-en', '--bahasa=en'), halaman('halaman-id'), halaman('halaman-en', '--bahasa=en')]
if (!args.includes('--cepat'))
  antre.push(
    audit('tampilan-id-1', '--sizes=1366x768'),
    audit('tampilan-id-2', '--sizes=1024x720', '--terang'),
    audit('tampilan-id-3', '--sizes=1920x1080'),
    audit('tampilan-en-1', '--bahasa=en', '--sizes=1366x768', '--terang'),
    audit('tampilan-en-2', '--bahasa=en', '--sizes=1024x720'),
    audit('tampilan-en-3', '--bahasa=en', '--sizes=768x900')
  )
if (args.includes('--potret')) for (const b of ['id', 'en']) for (const n of [1, 2]) antre.push(potret(`potret-${b}-${n}`, `--bahasa=${b}`, `--bagian=${n}`))
// Tiap uji membuka satu app (±300 MB): jumlah yang bersamaan mengikuti prosesor dan memori yang bebas.
const serentak = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2), Math.floor(freemem() / 700e6)))
const second = []
await Promise.all(Array.from({ length: serentak }, async () => { for (let f = antre.shift(); f; f = antre.shift()) second.push(await f()) }))
const ok = [...first, ...second].every(Boolean)
console.log(`${ok ? 'Semua lulus' : 'Ada yang gagal; log lengkap di demo\\uji'} (${secs()})`)
process.exit(ok ? 0 : 1)
