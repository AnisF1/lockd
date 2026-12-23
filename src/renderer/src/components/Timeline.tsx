import { t as T } from '../../../shared/i18n'
import { Coffee } from 'lucide-react'
import { inkOn, subjectBar, subjectLabel } from '../../../shared/profile'
import type { Plan } from '../../../shared/types'
import { blockMinutes, minutesLabel, timeOnly } from '../lib/format'
import { cx } from './ui'

export function Timeline({ plan, start, minuteMs = 60_000, activeIndex, compact }: { plan: Plan; start?: number; minuteMs?: number; activeIndex?: number; compact?: boolean }) {
  const total = plan.blocks.reduce((s, b) => s + b.minutes, 0)
  let t = start ?? Date.now()
  return (
    <div className="w-full">
      <div className={cx('flex w-full overflow-hidden rounded-xl', plan.blocks.length > 60 ? '' : plan.blocks.length > 24 ? 'gap-px' : 'gap-1', compact ? 'h-3' : 'h-12')}>
        {plan.blocks.map((b, i) => (
          <div
            key={i}
            title={`${b.kind === 'break' ? T('Istirahat') : subjectLabel(b.skill)} · ${minutesLabel(b.minutes)}`}
            className={cx(
              'flex items-center justify-center overflow-hidden text-xs font-medium',
              b.kind === 'break' && 'bg-surface-2 text-muted',
              activeIndex !== undefined && i < activeIndex && 'opacity-40',
              activeIndex === i && 'ring-2 ring-white/70 ring-inset'
            )}
            style={{ width: `${(b.minutes / total) * 100}%`, ...(b.kind === 'break' ? {} : { background: subjectBar(b.skill), color: inkOn(subjectBar(b.skill)) }) }}
          >
            {!compact && (b.minutes / total > 0.08 ? (b.kind === 'break' ? <Coffee className="size-4" aria-label={T('Istirahat')} /> : subjectLabel(b.skill)) : '')}
          </div>
        ))}
      </div>
      {!compact && (
        <ol className={cx('mt-4 grid gap-2 text-sm sm:grid-cols-2', plan.blocks.length > 10 && 'max-h-60 overflow-y-auto pr-2')}>
          {plan.blocks.map((b, i) => {
            const from = t
            t += b.minutes * minuteMs
            return (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
                <span className={cx('size-2.5 rounded-full', b.kind === 'break' && 'bg-slate-500')} style={b.kind === 'break' ? undefined : { background: subjectBar(b.skill) }} />
                <span className="flex-1">{b.kind === 'break' ? T('Istirahat') : subjectLabel(b.skill)}{b.extension ? T(' (tambahan)') : ''}</span>
                <span className="text-xs text-muted tabular">
                  {timeOnly(from)}–{timeOnly(t)} · {T('{n} mnt', { n: blockMinutes(b.minutes) })}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
