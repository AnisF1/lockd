import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dataPdf } from './vite.data-pdf'

// __DEV_BUILD__ adalah flag COMPILE-TIME. Build production (mode default) menghasilkan
// `false`, sehingga semua cabang `if (__DEV_BUILD__)` dihapus oleh minifier (dead-code
// elimination). Tidak ada flag runtime yang bisa mengaktifkan perilaku dev.
export default defineConfig(({ mode }) => {
  const isDev = mode === 'development'
  const define = { __DEV_BUILD__: JSON.stringify(isDev) }
  // npm run uji memakai foldernya sendiri, supaya app dev yang sedang dibuka tidak kehilangan berkasnya.
  const outRoot = isDev ? (process.env.FORTRESS_OUT ?? 'out-dev') : 'out'
  return {
    main: {
      define,
      build: { outDir: `${outRoot}/main`, minify: true, rollupOptions: { input: { index: resolve('src/main/index.ts') } } }
    },
    preload: {
      define,
      build: { outDir: `${outRoot}/preload`, minify: true, rollupOptions: { input: { index: resolve('src/preload/index.ts'), webpage: resolve('src/preload/webpage.ts') }, output: { format: 'cjs', entryFileNames: '[name].cjs' } } }
    },
    renderer: {
      define,
      root: resolve('src/renderer'),
      plugins: [react(), tailwindcss(), dataPdf()],
      build: { outDir: resolve(`${outRoot}/renderer`), minify: true, rollupOptions: { input: { index: resolve('src/renderer/index.html') } } }
    }
  }
})
