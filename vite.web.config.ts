import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { dataPdf } from './vite.data-pdf'

// Demo web (GitHub Pages): kode app yang sama, dengan pengganti kecil untuk modul Node dan Electron di src/web/shim.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string; repository?: { url: string } }
const shim = (f: string): string => resolve('src/web/shim', f)
export default defineConfig({
  root: resolve('src/web'),
  base: './',
  define: { __DEV_BUILD__: 'false', __dirname: '"C:\\\\Demo"', 'process.env.APPDATA': '"C:\\\\Demo"', __VERSI__: JSON.stringify(pkg.version), __REPO__: JSON.stringify(pkg.repository?.url ?? '') },
  plugins: [react(), tailwindcss(), dataPdf()],
  resolve: {
    alias: [
      { find: /^node:(sqlite|crypto|events|path|fs)$/, replacement: shim('$1.ts') },
      { find: /^electron$/, replacement: shim('electron.ts') },
      { find: /^\.\/(logger|accounts|library\/mediaProtocol)$/, replacement: shim('main-kecil.ts') }
    ]
  },
  build: { outDir: resolve('out-web'), emptyOutDir: true, target: 'es2023', chunkSizeWarningLimit: 900 }
})
