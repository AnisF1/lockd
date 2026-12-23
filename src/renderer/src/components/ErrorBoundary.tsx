import { t } from '../../../shared/i18n'
import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * Penangkap error render: satu layar yang error tidak lagi membuat seluruh jendela kosong.
 * Sidebar & tombol lain tetap bisa dipakai; error dicatat ke log Lockd.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; area: string; full?: boolean }, { error: Error | null; key: number }> {
  state = { error: null as Error | null, key: 0 }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    document.getElementById('muat')?.remove()
    const where = (info.componentStack ?? '').trim().split('\n').slice(0, 4).join(' | ')
    void window.fortress?.invoke('app:report-error', this.props.area, `${error.name}: ${error.message}`, where).catch(() => undefined)
  }

  render(): ReactNode {
    if (!this.state.error) return <div key={this.state.key} className="contents">{this.props.children}</div>
    return (
      <div role="alert" className={this.props.full ? 'flex h-screen flex-col items-center justify-center gap-3 p-8 text-center' : 'flex h-full flex-col items-center justify-center gap-3 p-8 text-center'}>
        <p className="text-lg font-semibold">{t('Bagian ini lagi bermasalah')}</p>
        <p className="max-w-lg text-sm text-muted">{t('Data dan sesi belajarmu aman. Coba muat ulang bagian ini.')}</p>
        <p className="max-w-lg truncate font-mono text-xs text-muted">{this.state.error.message}</p>
        <div className="mt-2 flex gap-2">
          <button className="rounded-xl bg-accent-strong px-4 py-2 text-sm font-medium text-white" onClick={() => this.setState((s) => ({ error: null, key: s.key + 1 }))}>{t('Muat ulang bagian ini')}</button>
          <button className="rounded-xl border border-line px-4 py-2 text-sm" onClick={() => location.reload()}>{t('Muat ulang jendela')}</button>
        </div>
      </div>
    )
  }
}
