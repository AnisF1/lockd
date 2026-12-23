// Dipanggil electron-builder setelah berkas app disusun, sebelum dibungkus jadi installer.
// Compiler shader DirectX 12 (±26 MB) hanya dipakai WebGPU, yang tidak dipakai app ini. Chromium memakainya hanya bila ada.
// vk_swiftshader.dll SENGAJA dibiarkan: laptop lama tanpa driver grafis yang layak menggambar tampilan lewat berkas itu.
const { rmSync } = require('node:fs')
const { join } = require('node:path')
exports.default = async ({ appOutDir }) => {
  for (const f of ['dxcompiler.dll', 'dxil.dll']) rmSync(join(appOutDir, f), { force: true })
  // App contoh bawaan Electron, tidak pernah dipakai
  rmSync(join(appOutDir, 'resources', 'default_app.asar'), { force: true })
}
