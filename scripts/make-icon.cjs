// Membuat build/icon.ico (+ resources/icon.ico) dari SVG, dirender oleh Electron sendiri.
// Warna dari build/icon-warna.json (ditulis scripts/terapkan-profil.mjs). Jalankan: npm run icon
const { app, BrowserWindow } = require('electron')
const { existsSync, readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { resolve } = require('node:path')

const colors = resolve(__dirname, '..', 'build', 'icon-warna.json')
const C = existsSync(colors) ? JSON.parse(readFileSync(colors, 'utf8')) : { from: '#818cf8', to: '#3730a3', check: '#4f46e5' }

// Cincin timer fokus dengan lubang kunci di tengah. Bentuknya sama dengan src/renderer/src/components/Logo.tsx.
const gambar = (r, tebal, busur, lubang) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
<defs><linearGradient id="g" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="${C.from}"/><stop offset=".5" stop-color="${C.check}"/><stop offset="1" stop-color="${C.to}"/></linearGradient></defs>
<rect x="8" y="8" width="240" height="240" rx="60" fill="url(#g)"/>
<circle cx="128" cy="128" r="${r}" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="${tebal}"/>
<path d="${busur}" fill="none" stroke="#fff" stroke-width="${tebal}" stroke-linecap="round"/>
<path d="${lubang}" fill="#fff"/>
</svg>`
const SVG = gambar(77, 25, 'M128 51A77 77 0 1 1 54.8 104.2', 'M114 132.7A25 25 0 1 1 142 132.7L150.2 163.2Q152 170 145 170H111Q104 170 105.8 163.2z')
/** ≤ 24 piksel: cincin lebih tebal dan lubang kunci lebih besar, supaya tetap terbaca di 16 piksel. */
const SVG_KECIL = gambar(80, 32, 'M128 48A80 80 0 1 1 48.6 118', 'M111 139.1A32 32 0 1 1 145 139.1L156.7 172.2Q158 176 154 176H102Q98 176 99.3 172.2z')

function ico(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  const entries = []
  let offset = 6 + 16 * pngs.length
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16)
    e.writeUInt8(size >= 256 ? 0 : size, 0)
    e.writeUInt8(size >= 256 ? 0 : size, 1)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += data.length
    entries.push(e)
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)])
}

// SVG digambar di kanvas halaman lalu diambil sebagai PNG. Tidak memakai capturePage, yang bisa menggantung
// di laptop tertentu bila jendelanya tidak tampil ("UnknownVizError").
app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 256, height: 256, show: false, webPreferences: { sandbox: true } })
  await w.loadURL('data:text/html;charset=utf-8,<html><body></body></html>')
  const draw = (svg, sizes) => new Promise((ok, no) => {
    const img = new Image()
    img.onerror = () => no(new Error('SVG tidak bisa digambar'))
    img.onload = () => ok(sizes.map((n) => {
      const c = Object.assign(document.createElement('canvas'), { width: n, height: n })
      const g = c.getContext('2d')
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, 0, 0, n, n)
      return c.toDataURL('image/png')
    }))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
  const sizes = [256, 64, 48, 32, 24, 20, 16]
  const urls = []
  for (const [svg, s] of [[SVG, sizes.filter((n) => n > 24)], [SVG_KECIL, sizes.filter((n) => n <= 24)]]) urls.push(...(await w.webContents.executeJavaScript(`(${draw})(${JSON.stringify(svg)}, ${JSON.stringify(s)})`)))
  const pngs = urls.map((u, i) => ({ size: sizes[i], data: Buffer.from(u.split(',')[1], 'base64') }))
  const root = resolve(__dirname, '..')
  const out = ico(pngs)
  mkdirSync(resolve(root, 'build'), { recursive: true })
  writeFileSync(resolve(root, 'build/icon.ico'), out)
  writeFileSync(resolve(root, 'resources/icon.ico'), out)
  writeFileSync(resolve(root, 'build/icon.png'), pngs[0].data)
  writeFileSync(resolve(root, 'build/icon.svg'), SVG)
  console.log('icon.ico ditulis', out.length, 'byte')
  app.exit(0)
}).catch((e) => {
  console.error(e)
  app.exit(1)
})
