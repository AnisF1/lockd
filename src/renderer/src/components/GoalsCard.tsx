import { ListChecks } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { t } from '../../../shared/i18n'
import { subjectLabel } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { call, useEvent } from '../lib/api'
import { Badge, Card, cx } from './ui'

/** Checklist target sesi (diisi di perencana), dicentang selama sesi berjalan. */
export function GoalsCard({ snap }: { snap: SessionSnapshot }) {
  const goals = snap.plan?.goals ?? []
  const [done, setDone] = useState<number[]>([])
  const load = useCallback(() => call<{ done: number[] }>('session:goals').then((r) => setDone(r.done)).catch(() => undefined), [])
  useEffect(() => {
    void load()
  }, [load, snap.sessionId])
  useEvent('session:state', () => void load())
  if (!goals.length) return null
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <ListChecks className="size-4" />{' '}{t('Target sesi')}</span>
      }
      action={
        <Badge tone={done.length === goals.length ? 'ok' : 'neutral'}>
          {done.length}/{goals.length}
        </Badge>
      }
    >
      <ul className="flex flex-col gap-1">
        {goals.map((g, i) => {
          const on = done.includes(i)
          return (
            <li key={i}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface-2">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-500"
                  checked={on}
                  onChange={(e) => call<number[]>('session:goal', i, e.target.checked).then(setDone)}
                  data-testid={`goal-${i}`}
                />
                <span className={cx('flex-1 text-sm', on && 'text-muted line-through')}>{g.text}</span>
                <Badge>{subjectLabel(g.skill)}</Badge>
              </label>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
