import { Check } from 'lucide-react'
import { ACCENTS } from '../../../shared/accents'
import { t } from '../../../shared/i18n'
import { PROFILE } from '../../../shared/profile'
import { setPrefs, useUi } from '../lib/prefs'
import { cx } from './ui'

/** Warna aksen: langsung berlaku di semua jendela. */
export function AccentPicker() {
  const { prefs } = useUi()
  const cur = prefs.accent ?? PROFILE.theme.accent
  return (
    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t('Warna')}>
      {Object.entries(ACCENTS).map(([id, a]) => (
        <button key={id} role="radio" aria-checked={cur === id} title={t(a.label)} aria-label={t(a.label)} onClick={() => setPrefs({ accent: id as keyof typeof ACCENTS })} className={cx('flex size-9 items-center justify-center rounded-full text-white transition-transform hover:scale-110', cur === id && 'ring-2 ring-fg ring-offset-2 ring-offset-bg')} style={{ background: a.swatch }}>
          {cur === id && <Check className="size-4" />}
        </button>
      ))}
    </div>
  )
}
