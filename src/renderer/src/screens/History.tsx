import { t as T } from '../../../shared/i18n'
import { EXIT_TEXT, isExitMode } from '../../../shared/exitMode'
import { SETTING_LABELS } from '../../../shared/settings'
import { AlertTriangle, ChevronDown, Link2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { HistoryData } from '../../../shared/ipc'
import { Badge, Card, cx, EmptyState, ErrorState, LoadingState, More, Segmented, useRows } from '../components/ui'
import { call } from '../lib/api'
import { dateTime, minutesLabel, VIOLATION_LABEL } from '../lib/format'

const TYPE_LABEL: Record<string, { label: string; tone: 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' }> = {
  session_started: { label: T('Sesi dimulai'), tone: 'accent' },
  session_completed: { label: T('Sesi selesai'), tone: 'ok' },
  session_extended: { label: T('Tambah waktu'), tone: 'accent' },
  session_exited: { label: T('Keluar biasa'), tone: 'neutral' },
  violation: { label: T('Pelanggaran'), tone: 'danger' },
  incident: { label: T('Insiden'), tone: 'warn' },
  settings_changed: { label: T('Pengaturan'), tone: 'neutral' },
  tamper_detected: { label: T('Manipulasi'), tone: 'danger' },
  dev_exit: { label: T('Keluar (dev)'), tone: 'warn' }
}

export function History() {
  const [data, setData] = useState<HistoryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'violation' | 'session'>('all')
  const [rows, more] = useRows(filter)
  const load = useCallback(() => {
    call<HistoryData>('history:list')
      .then(setData)
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    load()
  }, [load])
  if (error) return <ErrorState error={error} onRetry={load} />
  if (!data) return <LoadingState label={T('Mengecek rantai hash…')} />
  const entries = data.entries.filter((e) => filter === 'all' || (filter === 'violation' ? e.type === 'violation' : e.type.startsWith('session')))
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-title font-semibold">{T('Riwayat')}</h1>
            <p className="mt-1 text-sm text-muted">{T('Cuma bisa ditambah, nggak bisa diubah. Tiap catatan menyimpan hash SHA-256 catatan sebelumnya.')}</p>
          </div>
          <Segmented
            label={T('Filter riwayat')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: T('Semua') },
              { value: 'session', label: T('Sesi') },
              { value: 'violation', label: T('Pelanggaran aja') }
            ]}
          />
        </div>
        {data.tampered ? (
          <div className="flex items-center gap-3 rounded-2xl border border-red-500/40 bg-danger-soft px-6 py-4 text-danger" role="alert">
            <ShieldAlert className="size-5" />
            <div>
              <p className="font-semibold">{T('Riwayat pernah diutak-atik')}</p>
              <p className="text-sm">{data.valid ? T('Rantai pernah rusak sebelumnya (peringatan permanen).') : T('Rantai rusak di entri #{brokenAt}: {reason}', { brokenAt: data.brokenAt, reason: data.reason })}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-ok-soft px-6 py-4 text-ok">
            <ShieldCheck className="size-5" />
            <p className="text-sm">{T('Rantai hash utuh · {length} entri sudah dicek', { length: data.entries.length })}</p>
          </div>
        )}
        <Card>
          {entries.length === 0 ? (
            <EmptyState title={T('Belum ada riwayat')} body={T('Sesi, tambahan waktu, dan pelanggaran nanti dicatat di sini.')} />
          ) : (
            <>
              <ol className="flex flex-col">
                {entries.slice(0, rows).map((e) => (
                  <Entry key={e.id} e={e} broken={data.brokenAt === e.id} />
                ))}
              </ol>
              <More total={entries.length} rows={rows} onMore={more} />
            </>
          )}
        </Card>
      </div>
    </div>
  )
}

function settingSummary(p: Record<string, unknown>): string {
  const name = SETTING_LABELS[String(p.key)] ?? String(p.key ?? '')
  if (p.status === 'pending') return typeof p.effectiveAt === 'number' ? T('{name} · dilonggarkan, nunggu sampai {waktu}', { name, waktu: dateTime(p.effectiveAt) }) : T('{name} · dilonggarkan, lagi nunggu', { name })
  if (p.kind === 'tighten') return T('{name} · diperketat (langsung berlaku)', { name })
  if (p.kind === 'loosen') return T('{name} · dilonggarkan (sudah berlaku)', { name })
  return T('{name} · diubah', { name })
}

function Entry({ e, broken }: { e: HistoryData['entries'][number]; broken: boolean }) {
  const [open, setOpen] = useState(false)
  const p = e.payload as Record<string, unknown>
  const t = e.type === 'session_exited' && p.early ? { label: T('Keluar lebih awal'), tone: 'neutral' as const } : (TYPE_LABEL[e.type] ?? { label: e.type, tone: 'neutral' as const })
  const mode = isExitMode(p.mode) ? ` · ${EXIT_TEXT[p.mode].label}` : ''
  const summary =
    e.type === 'violation'
      ? (VIOLATION_LABEL[String(p.kind)] ?? String(p.kind)) + mode
      : e.type === 'session_exited' && p.early
        ? T('Sesi #{sessionId} · {a} dari {b}', { sessionId: Number(p.sessionId), a: minutesLabel(Number(p.elapsedMinutes)), b: minutesLabel(Number(p.plannedMinutes)) })
      : e.type === 'incident' && VIOLATION_LABEL[String(p.kind)]
        ? VIOLATION_LABEL[String(p.kind)] + mode
      : e.type === 'session_started'
        ? T('Sesi #{sessionId} · {plannedMinutes}', { sessionId: Number(p.sessionId), plannedMinutes: minutesLabel(Number(p.plannedMinutes)) })
        : e.type === 'session_extended'
          ? `+${minutesLabel(Number(p.minutes))}`
          : e.type === 'settings_changed'
            ? settingSummary(p)
            : p.sessionId
              ? T('Sesi #{sessionId}', { sessionId: Number(p.sessionId) })
              : String(p.key ?? p.kind ?? '')
  const hasDetail = typeof p.reason === 'string' || typeof p.essay === 'string'
  return (
    <li className={cx('border-b border-line py-3 last:border-0', broken && 'rounded-xl bg-danger-soft px-3')}>
      <button className="flex w-full items-center gap-3 text-left max-sm:flex-wrap max-sm:gap-y-1" onClick={() => hasDetail && setOpen((o) => !o)} aria-expanded={hasDetail ? open : undefined}>
        <Badge tone={t.tone}>
          {e.type === 'violation' && <AlertTriangle className="size-3" />}
          {t.label}
        </Badge>
        <span className="flex-1 text-sm max-sm:whitespace-nowrap">{summary}</span>
        <span className="hidden items-center gap-1 font-mono text-xs text-muted md:flex" title={`hash ${e.hash}\nprev ${e.prevHash}`}>
          <Link2 className="size-3" />
          {e.hash.slice(0, 10)}
        </span>
        <span className="text-xs text-muted">{dateTime(e.ts)}</span>
        {hasDetail && <ChevronDown className={cx('size-4 text-muted transition-transform', open && 'rotate-180')} />}
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3 text-sm">
          {typeof p.reason === 'string' && (
            <div>
              <p className="text-xs font-semibold text-muted">{T('Alasan')}</p>
              <p className="selectable mt-1 whitespace-pre-wrap">{p.reason}</p>
            </div>
          )}
          {typeof p.prompt === 'string' && (
            <div>
              <p className="text-xs font-semibold text-muted">{T('Soal esai')}</p>
              <p className="mt-1 italic">{p.prompt}</p>
            </div>
          )}
          {typeof p.essay === 'string' && (
            <div>
              <p className="text-xs font-semibold text-muted">{T('Esai')}</p>
              <p className="selectable mt-1 whitespace-pre-wrap">{p.essay}</p>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
