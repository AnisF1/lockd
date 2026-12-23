import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { dataPdf } from './vite.data-pdf'
import { halamanUtama } from './vite.halaman'

// Web (GitHub Pages): halaman utama di / (Inggris) dan /id/ (Indonesia), cara pasang di /install/ dan /id/pasang/, demo di /demo/.
// Demonya memakai kode app yang sama, dengan pengganti kecil untuk modul Node dan Electron di src/web/shim.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string; repository?: { url: string } }
const shim = (f: string): string => resolve('src/web/shim', f)
export default defineConfig({
  root: resolve('src/web'),
  base: './',
  define: { __DEV_BUILD__: 'false', __dirname: '"C:\\\\Demo"', 'process.env.APPDATA': '"C:\\\\Demo"', __VERSI__: JSON.stringify(pkg.version), __REPO__: JSON.stringify(pkg.repository?.url ?? '') },
  plugins: [react(), tailwindcss(), dataPdf('demo/'), halamanUtama()],
  resolve: {
    alias: [
      { find: /^node:(sqlite|crypto|events|path|fs)$/, replacement: shim('$1.ts') },
      { find: /^electron$/, replacement: shim('electron.ts') },
      { find: /^\.\/(logger|accounts|library\/mediaProtocol)$/, replacement: shim('main-kecil.ts') }
    ]
  },
  build: { outDir: resolve('out-web'), emptyOutDir: true, target: 'es2023', chunkSizeWarningLimit: 900, rollupOptions: { input: ['index.html', 'id/index.html', 'install/index.html', 'id/pasang/index.html', 'demo/index.html'].map((f) => resolve('src/web', f)) } }
})
