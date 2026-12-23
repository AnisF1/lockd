import { jamak, LANG, LANGS, t, type Lang } from '../../../shared/i18n'
import type { BreakPillView, Prefs } from '../../../shared/prefs'
import { AccentPicker } from '../components/AccentPicker'
import { switchLang } from '../lib/lang'
import { isHemat, setPrefs, setTheme, useUi } from '../lib/prefs'
import { AppIcon } from '../components/AppIcon'
import type { CatalogAppInfo } from '../../../shared/ipc'
import { Clock, LifeBuoy, Lock, Moon, Plus, SlidersHorizontal, Sun, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, SettingsData, SettingsUpdateResult } from '../../../shared/ipc'
import { isEnableRequest, SETTING_LABELS, type Settings } from '../../../shared/settings'
import { EXIT_TEXT, isExitMode } from '../../../shared/exitMode'
import { APP_CATALOG } from '../../../shared/appCatalog'
import { EMERGENCY_WORDS, LOOSEN_COOLDOWN_LABEL } from '../../../shared/config'
import { on, OVERALL_MAX, PROFILE, SCORE_DIGITS, scoreOptions, SUBJECTS } from '../../../shared/profile'
import { Badge, Button, Card, ErrorState, Field, inputCls, Kbd, LoadingState, Segmented, Stepper } from '../components/ui'
import { AccountsCard } from '../components/AccountsCard'
import { ExitModeCard } from '../components/ExitMode'
import { call, IS_WEB } from '../lib/api'
import { dateTime } from '../lib/format'

export function SettingsScreen({ locked, onCustomize }: { locked: boolean; onCustomize: () => void }) {
  const [data, setData] = useState<SettingsData | null>(null)
  const [info, setInfo] = useState<AppInfo & { logFile?: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'warn' | 'danger' } | null>(null)
  const load = useCallback(() => {
    call<SettingsData>('settings:get').then(setData).catch((e) => setError(e.message))
    call<AppInfo>('app:info').then(setInfo)
  }, [])
  useEffect(() => {
    load()
    window.addEventListener('fortress:settings-changed', load)
    return () => window.removeEventListener('fortress:settings-changed', load)
  }, [load, locked])
  // Kabar baik cukup sebentar; peringatan dan galat tetap tampil sampai dibaca.
  useEffect(() => {
    if (msg?.tone !== 'ok') return
    const id = setTimeout(() => setMsg(null), 4000)
    return () => clearTimeout(id)
  }, [msg])

  const update = async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setMsg(null)
    try {
      const r = await call<SettingsUpdateResult>('settings:update', key, value)
      if (r.applied) setMsg({ text: r.kind === 'tighten' ? t('Aturan diperketat dan langsung berlaku.') : t('Tersimpan.'), tone: 'ok' })
      else setMsg({ text: t('Perubahan ini melonggarkan aturan, jadi baru berlaku setelah cooldown {loosenCooldownLabel} ({effectiveAt}).', { loosenCooldownLabel: LOOSEN_COOLDOWN_LABEL, effectiveAt: dateTime(r.effectiveAt!) }), tone: 'warn' })
      load()
    } catch (e) {
      setMsg({ text: (e as Error).message, tone: 'danger' })
    }
  }

  if (error) return <ErrorState error={error} onRetry={load} />
  if (!data) return <LoadingState />
  const s = data.settings
  const disabled = data.locked

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 sm:p-8">
        <div>
          <h1 className="text-title font-semibold">{t('Pengaturan')}</h1>
          <p className="mt-1 text-sm text-muted">{t('Perubahan yang mengetatkan aturan berlaku langsung. Yang melonggarkan menunggu {loosenCooldownLabel} (diverifikasi dengan waktu server, bukan jam laptop).', { loosenCooldownLabel: LOOSEN_COOLDOWN_LABEL })}</p>
        </div>
        {disabled && (
          <div className="flex items-center gap-3 rounded-2xl bg-accent-soft px-6 py-4 text-sm text-accent-text">
            <Lock className="size-4" />{' '}{t('Pengaturan terkunci selama sesi berjalan.')}</div>
        )}
        {msg && (
          <div className="sticky top-3 z-10 rounded-xl bg-bg shadow-lg">
            <p className={`rounded-xl px-4 py-3 text-sm ${msg.tone === 'ok' ? 'bg-ok-soft text-ok' : msg.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-danger-soft text-danger'}`} role="status">
              {msg.text}
            </p>
          </div>
        )}

        <AppearanceCard locked={disabled} />

        <ExitModeCard data={data} disabled={disabled} onPick={(m) => update('exitMode', m)} reload={load} />

        <Card title={t('Durasi minimum sesi')}>
          <MinDuration value={s.baseMinMinutes} disabled={disabled} onSave={(v) => update('baseMinMinutes', v)} />
        </Card>

        <Card title={t('Menunggu cooldown')}>
          {data.pending.length === 0 ? (
            <p className="text-sm text-muted">{t('Tidak ada perubahan yang menunggu.')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.pending.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm">
                  <Clock className="size-4 text-warn" />
                  <span className="flex-1">
                    <strong>{pendingLabel(p.key, p.value)}</strong>{' '}{t('berlaku {effectiveAt}', { effectiveAt: dateTime(p.effectiveAt) })}</span>
                  <Button size="sm" variant="ghost" disabled={disabled} onClick={() => call('settings:cancel', p.id).then(load)}>{t('Batalkan')}</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={PROFILE.text.targetTitle}>
          <div className="grid gap-4 @xl:grid-cols-2">
            <Field label={t('Tanggal {exam}', { exam: PROFILE.terms.exam })} hint={t('Dipakai untuk hitung mundur dan untuk memadatkan jadwal Ulasan menjelang {exam}.', { exam: PROFILE.terms.exam })}>
              <input
                type="date"
                className={inputCls}
                value={s.testDate ?? ''}
                onChange={(e) => {
                  void update('testDate', e.target.value || null).then(() => window.dispatchEvent(new Event('fortress:study-changed')))
                }}
                data-testid="settings-test-date"
              />
            </Field>
            <Field label={t('Target {score}', { score: PROFILE.terms.score })} hint={t('Garis target di grafik skor.')}>
              <TargetInput value={s.targetBand} onSave={(v) => update('targetBand', v)} />
            </Field>
          </div>
        </Card>

        {on('accounts') && PROFILE.accounts.length > 0 && <AccountsCard />}

        <ListEditor
          title={t('Domain yang diizinkan (browser internal)')}
          items={s.allowDomains}
          disabled={disabled}
          placeholder={t('contoh: {domain}', { domain: PROFILE.text.placeholders.domain })}
          onChange={(v) => update('allowDomains', v)}
        />

        <Card title={t('Channel YouTube yang diizinkan')}>
          <ul className="flex flex-col gap-2">
            {s.youtubeChannels.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  {c.name} <span className="text-xs text-muted">@{c.handle}</span>
                </span>
                <code className="text-xs text-muted max-sm:hidden">{c.id}</code>
                <Button size="sm" variant="ghost" aria-label={t('Hapus {name}', { name: c.name })} disabled={disabled} onClick={() => update('youtubeChannels', s.youtubeChannels.filter((x) => x.id !== c.id))}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <AddChannel disabled={disabled} onAdd={(c) => update('youtubeChannels', [...s.youtubeChannels, c])} />
        </Card>

        <AppsCard disabledIds={s.disabledApps} queued={queuedApps(data.pending)} disabled={disabled} onChange={(v) => update('disabledApps', v)} />

        <ListEditor title={t('Exe tambahan yang diizinkan')} items={s.allowApps} disabled={disabled} placeholder={t('contoh: kamus.exe')} onChange={(v) => update('allowApps', v)} />

        <Card title={t('Kustomisasi')} action={<Badge tone="accent">{SUBJECTS.length} {jamak(SUBJECTS.length, PROFILE.terms.subject)}</Badge>}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-md text-sm text-muted">{t('Ganti {subject}, fitur, preset sesi, simulasi ujian, skala {score}, kartu, istilah, warna, dan folder materi sesuai yang kamu pelajari.', { subject: PROFILE.terms.subject, score: PROFILE.terms.score })}</p>
            <Button variant="primary" onClick={onCustomize} disabled={disabled} data-testid="open-customize">
              <SlidersHorizontal className="size-4" />{' '}{t('Buka kustomisasi')}</Button>
          </div>
        </Card>

        <Card title={t('Keluar darurat')} action={<LifeBuoy className="size-4 text-muted" />}>
          <div className="space-y-3 text-sm">
            <p className="leading-7">
              {t('Saat sesi terkunci dan ada keadaan mendesak, tekan')} <Kbd>Ctrl</Kbd> <Kbd>Alt</Kbd> <Kbd>Shift</Kbd> <Kbd>F12</Kbd> {t('lalu ketik {kata} dalam 5 detik.', { kata: EMERGENCY_WORDS[0] })} {t('Berlaku di semua mode; langkah sesudahnya mengikuti mode keluar.')}
            </p>
            {!IS_WEB && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
                <p className="min-w-0 flex-1 basis-64 text-xs text-muted">
                  {t('Kalau app ini sendiri bermasalah, jalankan berkas ini untuk mengembalikan pengaturan Windows:')} <span className="selectable font-medium break-all text-fg">{info?.recovery}</span>
                </p>
                <Button size="sm" onClick={() => void call('app:recovery')} disabled={disabled} data-testid="open-recovery">
                  {t('Buka folder')}
                </Button>
              </div>
            )}
          </div>
        </Card>

        <Card title={t('Tentang')}>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
            <dt className="text-muted">{t('Versi')}</dt>
            <dd>
              {info?.version} {info?.isDev && <Badge tone="warn">{t('build dev')}</Badge>}
            </dd>
            {IS_WEB ? (
              <>
                <dt className="text-muted">{t('Data')}</dt>
                <dd>{t('Tersimpan di browser ini saja')}</dd>
              </>
            ) : (
              <>
                <dt className="text-muted">{t('Folder materi')}</dt>
                <dd className="selectable break-all">{data.materialsRoot}</dd>
                <dt className="text-muted">{t('Data')}</dt>
                <dd className="selectable break-all">{info?.dataDir}</dd>
                <dt className="text-muted">{t('Log')}</dt>
                <dd className="selectable break-all">{info?.logFile}</dd>
                <dt className="text-muted">{t('Keyboard hook')}</dt>
                <dd>{info?.helperOk ? <Badge tone="ok">{t('helper siap')}</Badge> : <Badge tone="danger">{t('helper tidak berjalan')}</Badge>}</dd>
              </>
            )}
          </dl>
        </Card>
      </div>
    </div>
  )
}

/** Selera tampilan: langsung berlaku, tidak menyentuh aturan kunci, jadi tetap bisa diubah saat sesi berjalan. */
function AppearanceCard({ locked }: { locked: boolean }) {
  const { prefs, theme } = useUi()
  const [name, setName] = useState(prefs.name)
  const row = 'flex flex-wrap items-center justify-between gap-x-6 gap-y-2'
  return (
    <Card title={t('Tampilan & kebiasaan')}>
      <div className="flex flex-col gap-5 text-sm">
        <div className={row}>
          <span>
            {t('Bahasa')}
            <span className="block text-xs text-muted">{locked ? t('Bisa diganti setelah sesi selesai.') : t('App dimuat ulang sebentar.')}</span>
          </span>
          <div className={locked ? 'pointer-events-none opacity-50' : ''} inert={locked}>
            <Segmented<Lang> label={t('Bahasa')} value={LANG} onChange={(l) => l !== LANG && void switchLang(l)} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} />
          </div>
        </div>
        <div className={row}>
          <span>{t('Tema')}</span>
          <Segmented
            label={t('Tema')}
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'dark', label: <span className="flex items-center gap-1"><Moon className="size-3.5" /> {t('Gelap')}</span> },
              { value: 'light', label: <span className="flex items-center gap-1"><Sun className="size-3.5" /> {t('Terang')}</span> }
            ]}
          />
        </div>
        <div>
          <p className="mb-2">{t('Warna')}</p>
          <AccentPicker />
        </div>
        <div className={row}>
          <span>
            {t('Animasi & efek')}
            <span className="block text-xs text-muted">{prefs.effects === 'auto' ? (isHemat(prefs) ? t('Otomatis: laptop ini memakai mode ringan.') : t('Otomatis: laptop ini kuat menampilkan semuanya.')) : prefs.effects === 'hemat' ? t('Tanpa animasi. Paling ringan untuk laptop lama.') : t('Semua animasi menyala.')}</span>
          </span>
          <Segmented<Prefs['effects']> label={t('Animasi & efek')} value={prefs.effects} onChange={(effects) => setPrefs({ effects })} options={[{ value: 'auto', label: t('Otomatis') }, { value: 'penuh', label: t('Penuh') }, { value: 'hemat', label: t('Ringan') }]} />
        </div>
        <div className={row}>
          <span>
            {t('Efek suara')}
            <span className="block text-xs text-muted">{t('Bunyi jawaban dan hadiah. Lonceng waktu habis tetap berbunyi.')}</span>
          </span>
          <Segmented<'on' | 'off'> label={t('Efek suara')} value={prefs.sound ? 'on' : 'off'} onChange={(v) => setPrefs({ sound: v === 'on' })} options={[{ value: 'on', label: t('Nyala') }, { value: 'off', label: t('Mati') }]} />
        </div>
        {!IS_WEB && (
          <>
            <div className={row}>
              <span>
                {t('Penanda istirahat')}
                <span className="block text-xs text-muted">{t('Kalau disembunyikan, klik pegangan kecil di tepi atas layar.')}</span>
              </span>
              <Segmented<BreakPillView> label={t('Penanda istirahat')} value={prefs.breakPill} onChange={(breakPill) => setPrefs({ breakPill })} options={[{ value: 'penuh', label: t('Penuh') }, { value: 'ringkas', label: t('Ringkas') }, { value: 'sembunyi', label: t('Sembunyi') }]} />
            </div>
            <div className={row}>
              <span>
                {t('Notifikasi istirahat')}
                <span className="block text-xs text-muted">{t('Saat istirahat mulai dan selesai. Peringatan akhir tetap muncul sekali.')}</span>
              </span>
              <Segmented<'on' | 'off'> label={t('Notifikasi istirahat')} value={prefs.breakNotif ? 'on' : 'off'} onChange={(v) => setPrefs({ breakNotif: v === 'on' })} options={[{ value: 'on', label: t('Nyala') }, { value: 'off', label: t('Mati') }]} />
            </div>
          </>
        )}
        <div className={row}>
          <span>
            {t('Target fokus per hari')}
            <span className="block text-xs text-muted">{t('Dipakai di lingkaran Dashboard, grafik, dan misi harian.')}</span>
          </span>
          <Stepper label={t('target harian')} value={prefs.goalMin} onChange={(goalMin) => setPrefs({ goalMin })} min={10} max={720} step={5} suffix={t('menit')} />
        </div>
        <label className={row}>
          {t('Nama panggilan')}
          <input className={inputCls + ' w-56!'} value={name} maxLength={24} placeholder={t('Opsional')} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() !== prefs.name && setPrefs({ name })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
      </div>
    </Card>
  )
}

/** Daftar pilihan bila skalanya pendek, kolom angka bila panjang (mis. 0–1000). */
function TargetInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const { targetFrom, targetMin, step } = PROFILE.score
  const [v, setV] = useState(String(value))
  useEffect(() => setV(String(value)), [value])
  const options = scoreOptions(targetFrom, OVERALL_MAX)
  if (options)
    return (
      <select className={inputCls} value={String(value)} onChange={(e) => onSave(Number(e.target.value))}>
        {!options.includes(value) && <option value={String(value)}>{value.toFixed(SCORE_DIGITS)}</option>}
        {options.map((b) => (
          <option key={b} value={String(b)}>
            {b.toFixed(SCORE_DIGITS)}
          </option>
        ))}
      </select>
    )
  return <input type="number" className={inputCls} value={v} min={targetMin} max={OVERALL_MAX} step={step} onChange={(e) => setV(e.target.value)} onBlur={() => v !== '' && Number(v) !== value && onSave(Number(v))} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
}

function MinDuration({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Stepper label={t('durasi minimum')} value={v} onChange={setV} min={1} max={720} step={5} suffix={t('menit')} disabled={disabled} />
      <Button variant="primary" size="sm" disabled={disabled || v === value} onClick={() => onSave(v)}>{t('Simpan')}</Button>
      <span className="text-xs text-muted">{t('Penalti aktif bisa membuat minimum sesi lebih tinggi dari angka ini.')}</span>
    </div>
  )
}

function ListEditor({ title, items, disabled, placeholder, onChange }: { title: string; items: string[]; disabled: boolean; placeholder: string; onChange: (v: string[]) => void }) {
  const [add, setAdd] = useState('')
  return (
    <Card title={title}>
      <div className="flex flex-wrap gap-2">
        {items.map((d) => (
          <span key={d} className="inline-flex items-center gap-1 rounded-lg bg-surface-2 py-1 pr-1 pl-3 text-xs">
            {d}
            <button className="rounded p-1 text-muted hover:text-danger disabled:opacity-40" aria-label={t('Hapus {d}', { d })} disabled={disabled} onClick={() => onChange(items.filter((x) => x !== d))}>
              <Trash2 className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (add.trim()) onChange([...items, add.trim().toLowerCase()])
          setAdd('')
        }}
      >
        <input className={inputCls} value={add} onChange={(e) => setAdd(e.target.value)} placeholder={placeholder} disabled={disabled} aria-label={t('Tambah ke {title}', { title })} />
        <Button type="submit" disabled={disabled || !add.trim()}>
          <Plus className="size-4" />{' '}{t('Tambah')}</Button>
      </form>
    </Card>
  )
}

function AddChannel({ disabled, onAdd }: { disabled: boolean; onAdd: (c: { id: string; handle: string; name: string }) => void }) {
  const [id, setId] = useState('')
  const [handle, setHandle] = useState('')
  const [name, setName] = useState('')
  return (
    <form
      className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
      onSubmit={(e) => {
        e.preventDefault()
        onAdd({ id: id.trim(), handle: handle.trim().replace(/^@/, ''), name: name.trim() })
        setId('')
        setHandle('')
        setName('')
      }}
    >
      <input className={inputCls} placeholder="Channel ID (UC…)" value={id} onChange={(e) => setId(e.target.value)} disabled={disabled} aria-label="Channel ID" />
      <input className={inputCls} placeholder="@handle" value={handle} onChange={(e) => setHandle(e.target.value)} disabled={disabled} aria-label="Handle" />
      <input className={inputCls} placeholder={t('Nama')} value={name} onChange={(e) => setName(e.target.value)} disabled={disabled} aria-label={t('Nama channel')} />
      <Button type="submit" disabled={disabled || !/^UC[\w-]{22}$/.test(id.trim())}>
        <Plus className="size-4" />
      </Button>
    </form>
  )
}

const APP_NAMES: Record<string, string> = Object.fromEntries(APP_CATALOG.map((a) => [a.id, a.name]))

/** App yang sedang mengantre untuk dinyalakan lagi → waktu berlakunya. */
function queuedApps(pending: SettingsData['pending']): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of pending) if (p.key === 'disabledApps' && isEnableRequest(p.value)) for (const id of p.value.enable) out[id] = p.effectiveAt
  return out
}

function pendingLabel(key: string, value: unknown): string {
  if (key === 'disabledApps' && isEnableRequest(value)) return t('Nyalakan lagi: {join}', { join: value.enable.map((id) => APP_NAMES[id] ?? id).join(', ') })
  if (key === 'exitMode' && isExitMode(value)) return `${SETTING_LABELS[key]}: ${EXIT_TEXT[value].label}`
  return SETTING_LABELS[key] ?? key
}

function AppsCard({ disabledIds, queued, disabled, onChange }: { disabledIds: string[]; queued: Record<string, number>; disabled: boolean; onChange: (v: string[]) => void }) {
  const [apps, setApps] = useState<CatalogAppInfo[]>([])
  useEffect(() => {
    call<CatalogAppInfo[]>('apps:catalog').then(setApps).catch(() => setApps([]))
  }, [disabledIds])
  // Keadaan yang diinginkan = yang mati sekarang, kecuali yang sedang mengantre untuk dinyalakan.
  const target = disabledIds.filter((x) => queued[x] === undefined)
  return (
    <Card title={t('App yang boleh dipakai selama sesi')}>
      <p className="mb-4 text-xs text-muted">{t('Mematikan app berlaku langsung. Menyalakan kembali menunggu {loosenCooldownLabel} per app (diklik berkali-kali tidak mengulang hitungan). Klik app yang sedang menunggu untuk membatalkan.', { loosenCooldownLabel: LOOSEN_COOLDOWN_LABEL })}</p>
      <ul className="grid grid-cols-1 gap-2 @3xl:grid-cols-2">
        {apps.map((a) => {
          const waitUntil = queued[a.id]
          const isQueued = waitUntil !== undefined && disabledIds.includes(a.id)
          const on = !disabledIds.includes(a.id)
          const wanted = on || isQueued
          return (
            <li key={a.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
              <AppIcon id={a.id} src={a.icon} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{a.name}</p>
                {isQueued ? (
                  <p className="flex items-center gap-1 truncate text-xs text-warn" role="status">
                    <Clock className="size-3 shrink-0" />{' '}{t('Menyala {waitUntil}', { waitUntil: dateTime(waitUntil) })}</p>
                ) : (
                  <p className="truncate text-xs text-muted">{a.installed ? a.desc : t('Tidak terpasang di laptop ini')}</p>
                )}
              </div>
              <label className="relative inline-flex cursor-pointer items-center" title={isQueued ? t('Menunggu cooldown {loosenCooldownLabel}. Klik untuk membatalkan.', { loosenCooldownLabel: LOOSEN_COOLDOWN_LABEL }) : undefined}>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={wanted}
                  disabled={disabled}
                  aria-label={isQueued ? t('{name}: menunggu, klik untuk batalkan', { name: a.name }) : t('Izinkan {name}', { name: a.name })}
                  onChange={() => onChange(wanted ? [...target, a.id] : target.filter((x) => x !== a.id))}
                />
                <span className={`h-6 w-11 rounded-full bg-line transition-colors peer-disabled:opacity-50 ${isQueued ? 'peer-checked:bg-warn/70' : 'peer-checked:bg-accent-strong'}`} />
                <span className="absolute left-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </label>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
