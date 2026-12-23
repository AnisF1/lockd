import { ArrowLeft, ArrowRight, Check, FolderOpen, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LANG, LANGS, t } from '../../../shared/i18n'
import type { PackInfo, SettingsData } from '../../../shared/ipc'
import { cap, on, PROFILE } from '../../../shared/profile'
import { EMERGENCY_WORDS } from '../../../shared/config'
import { EXIT_MODES, EXIT_TEXT, type ExitMode } from '../../../shared/exitMode'
import { call, IS_WEB } from '../lib/api'
import { profileIcon } from '../lib/icons'
import { switchLang } from '../lib/lang'
import { setPrefs, setTheme, useUi } from '../lib/prefs'
import { AccentPicker } from './AccentPicker'
import { Logo } from './Logo'
import { Button, cx, Field, inputCls, Kbd, Segmented } from './ui'

const GOALS = [15, 30, 60, 120, 180]

/** Perkenalan pertama: empat langkah, semuanya bisa dilewati dan diubah lagi di Pengaturan. */
export function Onboarding() {
  const { prefs, theme } = useUi()
  const [step, setStep] = useState(0)
  const [packs, setPacks] = useState<PackInfo[]>([])
  const [pack, setPack] = useState('umum')
  const [name, setName] = useState(prefs.name)
  const [goal, setGoal] = useState(prefs.goalMin)
  const [date, setDate] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [root, setRoot] = useState('')
  /** null = sudah pernah ada sesi; ganti lewat Pengaturan. */
  const [exit, setExit] = useState<ExitMode | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    void call<PackInfo[]>('packs:list').then(setPacks).catch(() => undefined)
    void call<SettingsData>('settings:get')
      .then((s) => {
        setRoot(s.materialsRoot)
        if (s.exitFree) setExit(s.settings.exitMode)
      })
      .catch(() => undefined)
  }, [])
  const last = 3
  const finish = async (skip = false) => {
    setBusy(true)
    setErr(null)
    try {
      if (skip) return setPrefs({ onboarded: true })
      if (date) await call('settings:update', 'testDate', date)
      if (exit) await call('settings:update', 'exitMode', exit)
      if (pack !== 'umum') await call('packs:apply', pack)
      await call('ui:set', { onboarded: true, name, goalMin: goal })
      if (pack !== 'umum' || folder) await call('custom:apply')
      else setPrefs({ onboarded: true, name, goalMin: goal })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const pick = async () => {
    try {
      const d = await call<string | null>('custom:folder', 'choose')
      if (d) setFolder(d)
      setErr(null)
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-auto bg-bg p-6">
      <div role="dialog" aria-modal="true" aria-label={t('Selamat datang')} className="muncul flex max-h-full w-full max-w-2xl flex-col" data-testid="onboarding">
        <div className="mb-6 flex items-center gap-4">
          <Logo size={48} />
          <div className="flex-1">
            <p className="text-xl font-semibold">{[t('Selamat datang di {app}', { app: PROFILE.app.name }), t('Kamu sedang belajar apa?'), t('Buat targetmu'), t('Siap mulai')][step]}</p>
            <p className="text-sm text-muted">{[`${PROFILE.app.description} ${t('Dua menit untuk menyesuaikan app ini denganmu.')}`, t('Subjek, kartu, dan simulasi ujian disiapkan sesuai pilihanmu.'), t('Mulai kecil. Kebiasaan lebih penting daripada angka besar.'), t('Yang perlu kamu tahu sebelum mulai.')][step]}</p>
          </div>
          <span className="flex gap-1.5" aria-label={t('Langkah {a} dari {b}', { a: step + 1, b: last + 1 })}>
            {[0, 1, 2, 3].map((n) => (
              <span key={n} className={cx('h-1.5 rounded-full transition-all', n === step ? 'w-6 bg-accent' : 'w-1.5 bg-surface-2')} />
            ))}
          </span>
        </div>

        <div key={step} className="kartu muncul min-h-72 overflow-auto p-6">
          {step === 0 && (
            <div className="flex flex-col gap-6">
              <Pick label={LANG === 'id' ? 'Bahasa / Language' : 'Language / Bahasa'}>
                {LANGS.map((l) => (
                  <Choice key={l.id} active={LANG === l.id} onClick={() => l.id !== LANG && void switchLang(l.id)} testid={`lang-${l.id}`}>
                    {l.label}
                  </Choice>
                ))}
              </Pick>
              <Pick label={t('Tema')}>
                <Choice active={theme === 'dark'} onClick={() => setTheme('dark')}>
                  <Moon className="size-4" /> {t('Gelap')}
                </Choice>
                <Choice active={theme === 'light'} onClick={() => setTheme('light')}>
                  <Sun className="size-4" /> {t('Terang')}
                </Choice>
              </Pick>
              <div>
                <p className="mb-2 text-sm font-medium">{t('Warna')}</p>
                <AccentPicker />
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t('Paket belajar')}>
              {packs.map((p) => {
                const Icon = profileIcon(p.icon)
                return (
                  <button key={p.id} role="radio" aria-checked={pack === p.id} onClick={() => setPack(p.id)} data-testid={`pack-${p.id}`} className={cx('flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-colors', pack === p.id ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent/50')}>
                    <Icon className={cx('mb-1 size-5', pack === p.id ? 'text-accent-text' : 'text-muted')} />
                    <span className="text-sm font-semibold">{p.label}</span>
                    <span className="line-clamp-3 text-xs text-muted">{p.desc}</span>
                  </button>
                )
              })}
            </div>
          )}
          {step === 2 && (
            <div className="flex flex-col gap-6">
              <Pick label={t('Target fokus per hari')}>
                {GOALS.map((g) => (
                  <Choice key={g} active={goal === g} onClick={() => setGoal(g)}>
                    {g < 60 ? t('{n} menit', { n: g }) : t('{n} jam', { n: g / 60 })}
                  </Choice>
                ))}
              </Pick>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Nama panggilan (opsional)')}>
                  <input className={inputCls} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
                </Field>
                {on('countdown') && (
                  <Field label={t('Tanggal ujian (opsional)')}>
                    <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
                  </Field>
                )}
              </div>
              <p className="text-xs text-muted">{t('Semua data disimpan di laptop ini saja. Tidak ada akun dan tidak ada yang dikirim ke mana pun.')}</p>
            </div>
          )}
          {step === 3 && (
            <ol className="flex flex-col gap-5 text-sm">
              <Fact n={1} title={t('Belajar santai atau terkunci')}>
                {t('Timer dan Kilat bisa dipakai kapan saja. “Mulai sesi” mengunci laptop ke app ini sampai waktunya habis, untuk hari saat godaan lebih kuat.')}
              </Fact>
              {!IS_WEB && (
                <Fact n={2} title={t('Selalu ada jalan keluar darurat')}>
                  {t('Saat terkunci, tekan')} <Kbd>Ctrl</Kbd> <Kbd>Alt</Kbd> <Kbd>Shift</Kbd> <Kbd>F12</Kbd> {t('lalu ketik {kata}. Berkas PEMULIHAN_SISTEM.bat di folder app juga selalu bisa melepas kunci.', { kata: EMERGENCY_WORDS[0] })}
                  {exit && (
                    <span className="mt-3 block">
                      <span className="mb-2 block text-fg">{t('Kalau mau berhenti sebelum waktu habis:')}</span>
                      <Segmented<ExitMode> label={t('Mode keluar')} value={exit} onChange={setExit} options={EXIT_MODES.map((m) => ({ value: m, label: EXIT_TEXT[m].label }))} />
                      <span className="mt-2 block text-xs">{EXIT_TEXT[exit].langkah}.</span>
                    </span>
                  )}
                </Fact>
              )}
              <Fact n={IS_WEB ? 2 : 3} title={t('Materimu dibaca dari satu folder')}>
                {IS_WEB ? (
                  t('Di versi web tersedia beberapa materi contoh. App Windows membaca PDF, video, dan catatan dari folder pilihanmu.')
                ) : (
                  <>
                    {t('App hanya membaca, tidak pernah mengubah isinya.')} <span className="break-all text-fg">{folder ?? root}</span>
                    <span className="mt-2 block">
                      <Button size="sm" onClick={() => void pick()}>
                        <FolderOpen className="size-4" /> {t('Pilih folder lain')}
                      </Button>
                    </span>
                  </>
                )}
              </Fact>
            </ol>
          )}
        </div>
        {err && (
          <p className="mt-3 text-sm text-danger" role="alert">
            {err}
          </p>
        )}
        <div className="mt-5 flex items-center gap-3">
          <Button variant="ghost" onClick={() => void finish(true)} disabled={busy} data-testid="onboarding-skip">
            {t('Lewati')}
          </Button>
          <span className="flex-1" />
          {step > 0 && (
            <Button onClick={() => setStep(step - 1)} disabled={busy}>
              <ArrowLeft className="size-4" /> {t('Kembali')}
            </Button>
          )}
          <Button variant="primary" onClick={() => (step === last ? void finish() : setStep(step + 1))} disabled={busy} data-testid="onboarding-next">
            {step === last ? <Check className="size-4" /> : null} {step === last ? t('Mulai belajar') : t('Lanjut')} {step < last && <ArrowRight className="size-4" />}
          </Button>
        </div>
      </div>
    </div>
  )
}

function Pick({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-2 text-sm font-medium">{cap(label)}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
function Choice({ active, onClick, children, testid }: { active: boolean; onClick: () => void; children: React.ReactNode; testid?: string }) {
  return (
    <button role="radio" aria-checked={active} onClick={onClick} data-testid={testid} className={cx('flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors', active ? 'border-accent bg-accent-soft text-accent-text' : 'border-line text-muted hover:text-fg')}>
      {children}
    </button>
  )
}
function Fact({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-text">{n}</span>
      <div>
        <p className="font-semibold">{title}</p>
        <div className="mt-0.5 leading-6 text-muted">{children}</div>
      </div>
    </li>
  )
}
