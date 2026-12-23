import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { t } from '../../shared/i18n'
import { whenIdle } from './lib/idle'
import type { PlanInput } from '../../shared/plan'
import { PROFILE } from '../../shared/profile'
import type { SessionSnapshot } from '../../shared/types'
import { Celebrations } from './components/Celebrate'
import { ErrorBoundary } from './components/ErrorBoundary'
import { NAV, routeOn, Sidebar, type Route } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { TopBar } from './components/TopBar'
import { Toasts, useToasts } from './components/Toasts'
import { call, useEvent } from './lib/api'
import { useUi } from './lib/prefs'
import { chime } from './lib/sound'
import { BreakOverlay } from './overlays/BreakOverlay'
import { CommitmentOverlay } from './overlays/CommitmentOverlay'
import { ConfirmPlanOverlay } from './overlays/ConfirmPlanOverlay'
import { EmergencyOverlay, useEmergencyCapture } from './overlays/EmergencyOverlay'
import { TimeUpModal } from './overlays/TimeUpModal'
import { Dashboard } from './screens/Dashboard'

// Hanya Dashboard yang ikut dimuat saat app dibuka. Layar lain dimuat saat pertama dibuka (berkas lokal, tak terasa),
// jadi app terbuka lebih cepat dan memakai RAM lebih sedikit. Layar darurat sengaja selalu ikut dimuat.
const Library = lazy(() => import('./screens/Library').then((m) => ({ default: m.Library })))
const Planner = lazy(() => import('./screens/Planner').then((m) => ({ default: m.Planner })))
const Review = lazy(() => import('./screens/Review').then((m) => ({ default: m.Review })))
const Evaluate = lazy(() => import('./screens/Evaluate').then((m) => ({ default: m.Evaluate })))
const TimerScreen = lazy(() => import('./screens/Timer').then((m) => ({ default: m.TimerScreen })))
const Notes = lazy(() => import('./screens/Notes').then((m) => ({ default: m.Notes })))
const History = lazy(() => import('./screens/History').then((m) => ({ default: m.History })))
const SettingsScreen = lazy(() => import('./screens/Settings').then((m) => ({ default: m.SettingsScreen })))
const Customize = lazy(() => import('./screens/Customize').then((m) => ({ default: m.Customize })))
const Kilat = lazy(() => import('./screens/Kilat').then((m) => ({ default: m.Kilat })))
const Tasks = lazy(() => import('./screens/Tasks').then((m) => ({ default: m.Tasks })))
const Progress = lazy(() => import('./screens/Progress').then((m) => ({ default: m.Progress })))
const loadPalette = () => import('./components/Palette')
const Palette = lazy(() => loadPalette().then((m) => ({ default: m.Palette })))
const Onboarding = lazy(() => import('./components/Onboarding').then((m) => ({ default: m.Onboarding })))

const KEYS = new Map(NAV.filter((n) => n.key != null).map((n) => [String(n.key).toLowerCase(), n.id]))

export function App() {
  const [snap, setSnap] = useState<SessionSnapshot | null>(null)
  const [route, setRoute] = useState<Route>('dashboard')
  const [libraryUsed, setLibraryUsed] = useState(false)
  const [palette, setPalette] = useState(false)
  const [lastPlan, setLastPlan] = useState<PlanInput | null>(null)
  // n: penanda agar file yang sama bisa dibuka lagi (mis. dari File Explorer dua kali).
  const [openRel, setOpenRel] = useState<{ rel: string; n: number } | null>(null)
  const { prefs } = useUi()
  const toasts = useToasts()
  const emergency = useEmergencyCapture()

  useEffect(() => {
    void call<SessionSnapshot>('session:get').then(setSnap)
  }, [])
  const siap = snap !== null
  useLayoutEffect(() => {
    if (siap) document.getElementById('muat')?.remove() // layar pembuka (index.html)
  }, [siap])
  // Siapkan penampil PDF saat app sudah diam, supaya PDF pertama langsung terbuka.
  useEffect(() => {
    if (!libraryUsed) return
    const x = setTimeout(() => void import('./viewers/Viewer').then((m) => m.loadPdfViewer()).catch(() => undefined), 3000)
    return () => clearTimeout(x)
  }, [libraryUsed])

  useEvent<SessionSnapshot>('session:state', setSnap)
  useEvent('session:timeup', () => chime(3))
  useEvent<{ to: string }>('session:phase', (e) => {
    if (e.to === 'break') {
      chime(1)
      window.dispatchEvent(new Event('fortress:pause-media'))
    }
  })
  useEvent<string>('lock:blocked-key', (combo) => toasts.push(t('Diblokir selama sesi: {tombol}', { tombol: combo }), 'warn'))
  useEvent<{ text: string; tone: 'info' | 'warn' | 'danger' }>('shell:notice', (n) => toasts.push(n.text, n.tone === 'info' ? 'ok' : n.tone))
  useEvent<{ url: string; reason: string }>('web:blocked', (e) => toasts.push(t('Diblokir: {alasan}', { alasan: e.reason }), 'danger'))

  useEvent('settings:changed', () => {
    window.dispatchEvent(new Event('fortress:settings-changed'))
    toasts.push(t('Pengaturan yang tadi nunggu sekarang sudah berlaku.'))
  })

  const go = useCallback((r: Route) => {
    if (!routeOn(r)) return
    setRoute(r)
    if (r === 'library') setLibraryUsed(true)
  }, [])

  const openMaterial = useCallback(
    (rel: string) => {
      setOpenRel((o) => ({ rel, n: (o?.n ?? 0) + 1 }))
      go('library')
    },
    [go]
  )

  // PDF/HTML/TXT yang dibuka dari File Explorer diteruskan ke sini (bukan ke Chrome/Edge).
  useEvent<string>('main:open-material', (rel) => openMaterial(String(rel)))

  useEvent<string>('main:navigate', (r) => {
    if (NAV.some((n) => n.id === r && r !== 'browser')) go(r as Route)
  })

  // Pencarian cepat dimuat di waktu luang, supaya Ctrl+K pertama pun langsung terbuka di laptop pelan.
  useEffect(() => whenIdle(() => void loadPalette().catch(() => undefined), 5000), [])

  // Ctrl+angka pindah layar (nomornya tampil di menu), Ctrl+K pencarian cepat.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
        return
      }
      const r = KEYS.get(e.key.toLowerCase())
      if (!r) return
      e.preventDefault()
      if (r === 'browser') void call('browser:open')
      else go(r)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [go])

  // Setelah rencana dikonfirmasi/diubah, kembali ke halaman yang tepat.
  useEffect(() => {
    if (snap?.state === 'studying' && route === 'planner') go('dashboard')
  }, [snap?.state, route, go])

  if (!snap)
    return (
      <div className="flex h-full flex-col">
        <TitleBar snap={null} />
        <div className="flex flex-1 items-center justify-center text-muted">{t('Memuat {app}…', { app: PROFILE.app.name })}</div>
      </div>
    )

  const st = snap.state
  const plan = () => go('planner')
  const screen: Partial<Record<Route, React.ReactNode>> = {
    dashboard: <Dashboard snap={snap} onPlan={plan} onOpen={openMaterial} onNavigate={go} />,
    planner: <Planner snap={snap} initial={lastPlan} onPlanned={setLastPlan} onCancel={() => go('dashboard')} />,
    review: <Review />,
    evaluate: <Evaluate />,
    timer: <TimerScreen />,
    notes: <Notes onOpen={openMaterial} />,
    history: <History />,
    kilat: <Kilat onNavigate={go} />,
    tasks: <Tasks onNavigate={go} />,
    progress: <Progress snap={snap} onNavigate={go} />,
    settings: <SettingsScreen locked={snap.locked} onCustomize={() => go('customize')} />,
    customize: <Customize locked={snap.locked || snap.state !== 'idle'} onBack={() => go('settings')} />
  }

  return (
    <div className="flex h-full flex-col">
      <TitleBar snap={snap} />
      <div className="flex min-h-0 flex-1">
        <Sidebar route={route} onNavigate={go} snap={snap} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar snap={snap} route={route} onPlan={plan} onNavigate={go} onSearch={() => setPalette(true)} onExit={emergency.request} />
          <main className="@container relative min-h-0 flex-1 overflow-hidden">
            <Suspense fallback={null}>
              {route !== 'library' && (
                <ErrorBoundary key={route} area={route}>
                  {screen[route]}
                </ErrorBoundary>
              )}
              {/* Materi tetap terpasang supaya posisi baca dan video tidak hilang saat pindah layar. */}
              {(libraryUsed || route === 'library') && (
                <div className={route === 'library' ? 'h-full' : 'hidden'}>
                  <ErrorBoundary area="library">
                    <Library openRel={openRel} active={route === 'library'} />
                  </ErrorBoundary>
                </div>
              )}
            </Suspense>
            {st === 'break' && <BreakOverlay snap={snap} />}
          </main>
        </div>
      </div>

      <Suspense fallback={null}>
        {palette && (
          <ErrorBoundary area="palette">
            <Palette idle={st === 'idle'} onClose={() => setPalette(false)} onNavigate={go} onOpen={openMaterial} />
          </ErrorBoundary>
        )}
        {!prefs.onboarded && st === 'idle' && !snap.locked && (
          <ErrorBoundary area="onboarding">
            <Onboarding />
          </ErrorBoundary>
        )}
      </Suspense>
      {st === 'planned' && <ConfirmPlanOverlay snap={snap} onEdit={plan} />}
      {st === 'confirmed' && <CommitmentOverlay snap={snap} onEdit={plan} />}
      {st === 'ended' && <TimeUpModal snap={snap} />}
      {emergency.open && snap.locked && <EmergencyOverlay onClose={emergency.close} />}
      <Celebrations />
      <Toasts items={toasts.items} />
    </div>
  )
}
