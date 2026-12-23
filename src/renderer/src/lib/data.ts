import { useCallback, useEffect, useRef, useState } from 'react'
import type { DashboardData, StudySummary, Task } from '../../../shared/ipc'
import type { GameState } from '../../../shared/game'
import { call, useEvent } from './api'

// Data Dashboard dimuat sekali dan dipakai bersama semua widget, supaya layar dengan 20 widget tetap satu kali muat.
export interface RecentItem {
  path: string
  name: string
  type: string | null
  completed: boolean
  position: number
  duration: number
}
export interface DashData {
  stats: DashboardData
  study: StudySummary
  game: GameState
  recent: RecentItem[]
  tasks: Task[]
}

/** Dengarkan perubahan belajar di mana pun terjadinya (kartu, timer, tugas, misi). */
export function useStudyChanged(fn: () => void): void {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const h = () => ref.current()
    const names = ['fortress:study-changed', 'fortress:game', 'fortress:focus']
    for (const n of names) window.addEventListener(n, h)
    return () => names.forEach((n) => window.removeEventListener(n, h))
  }, [])
}

export function useDash(sessionKey: string): { data: DashData | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<DashData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const load = useCallback(async () => {
    try {
      const [stats, study, game, recent, tasks] = await Promise.all([call<DashboardData>('stats:dashboard'), call<StudySummary>('study:summary'), call<GameState>('game:get'), call<RecentItem[]>('lib:recent').catch(() => []), call<Task[]>('task:list')])
      if (!alive.current) return
      setData({ stats, study, game, recent, tasks })
      setError(null)
    } catch (e) {
      if (alive.current) setError((e as Error).message)
    }
  }, [])
  useEffect(() => {
    alive.current = true
    void load()
    // Menit belajar bertambah selama sesi berjalan.
    const x = setInterval(() => !document.hidden && void load(), 60_000)
    return () => {
      alive.current = false
      clearInterval(x)
    }
  }, [load, sessionKey])
  useStudyChanged(() => void load())
  return { data, error, reload: () => void load() }
}

export function useGame(): GameState | null {
  const [g, setG] = useState<GameState | null>(null)
  const load = useCallback(() => void call<GameState>('game:get').then(setG).catch(() => undefined), [])
  useEffect(load, [load])
  useStudyChanged(load)
  useEvent('session:timeup', load)
  return g
}
export const studyChanged = (): boolean => window.dispatchEvent(new Event('fortress:study-changed'))
