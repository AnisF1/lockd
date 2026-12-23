import { lazy, StrictMode, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { createRoot } from 'react-dom/client'
import { PROFILE } from '../../shared/profile'
import { ErrorBoundary } from './components/ErrorBoundary'
import { loadPrefs } from './lib/prefs'
import './styles.css'

// Satu bundel renderer untuk semua jendela; ?view= memilih layar. Tiap layar dimuat terpisah
// (code splitting) supaya dock/backdrop yang kecil tidak ikut memuat PDF.js, dsb.
const VIEWS: Record<string, LazyExoticComponent<ComponentType>> = {
  main: lazy(() => import('./App').then((m) => ({ default: m.App }))),
  browser: lazy(() => import('./browser/BrowserApp').then((m) => ({ default: m.BrowserApp }))),
  dock: lazy(() => import('./shell/Dock').then((m) => ({ default: m.Dock }))),
  backdrop: lazy(() => import('./shell/Backdrop').then((m) => ({ default: m.Backdrop }))),
  'backdrop-blank': lazy(() => import('./shell/Backdrop').then((m) => ({ default: m.BackdropBlank }))),
  switcher: lazy(() => import('./shell/Switcher').then((m) => ({ default: m.Switcher }))),
  breakpill: lazy(() => import('./shell/BreakPill').then((m) => ({ default: m.BreakPill })))
}

const view = new URLSearchParams(location.search).get('view') ?? 'main'
document.documentElement.dataset.view = view
document.title = PROFILE.app.name

// Menu konteks bawaan (paste, inspect) dimatikan di seluruh app.
window.addEventListener('contextmenu', (e) => {
  const t = e.target as HTMLElement
  if (!t.closest('input, textarea, [contenteditable]')) e.preventDefault()
})
// Teks yang terpotong "…" bisa dibaca utuh: saat disorot, tampilkan isi lengkapnya sebagai tooltip.
window.addEventListener(
  'mouseover',
  (e) => {
    const el = (e.target as HTMLElement | null)?.closest?.('.truncate, .line-clamp-1, .line-clamp-2, .line-clamp-3') as HTMLElement | null
    if (!el || el.title || (el.closest('[title]') !== el && el.closest('[title]'))) return
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) el.title = el.innerText.trim()
  },
  { passive: true }
)
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => e.preventDefault())

// Warna, tema, dan tingkat animasi dipasang sebelum layar pertama digambar, supaya tidak berkedip.
await loadPrefs(view)

const View = VIEWS[view] ?? VIEWS.main
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary area={view} full>
      <Suspense fallback={null}>
        <View />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>
)
