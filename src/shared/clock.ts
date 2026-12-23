// Stopwatch monotonic. Hanya memakai sumber waktu monotonic (performance.now /
// process.hrtime) sehingga mengubah jam sistem (maju/mundur) tidak berpengaruh.
// Nilai dipersist secara berkala sebagai "elapsed", bukan sebagai jam mulai.

export type MonoNow = () => number

export const defaultMonoNow: MonoNow = () => performance.now()

export class MonotonicStopwatch {
  private base: number
  private startedAt: number | null = null

  constructor(
    baseElapsedMs = 0,
    private readonly now: MonoNow = defaultMonoNow
  ) {
    this.base = baseElapsedMs
  }

  start(): void {
    if (this.startedAt === null) this.startedAt = this.now()
  }

  pause(): void {
    if (this.startedAt !== null) {
      this.base += Math.max(0, this.now() - this.startedAt)
      this.startedAt = null
    }
  }

  reset(baseElapsedMs: number): void {
    const running = this.startedAt !== null
    this.base = baseElapsedMs
    this.startedAt = running ? this.now() : null
  }

  get running(): boolean {
    return this.startedAt !== null
  }

  elapsed(): number {
    return this.base + (this.startedAt === null ? 0 : Math.max(0, this.now() - this.startedAt))
  }
}

/** Hitung mundur monotonic yang tidak bisa dipercepat; hilang saat proses mati (sengaja). */
export class MonotonicCountdown {
  private readonly startedAt: number
  constructor(
    private readonly durationMs: number,
    private readonly now: MonoNow = defaultMonoNow
  ) {
    this.startedAt = now()
  }
  remaining(): number {
    return Math.max(0, this.durationMs - (this.now() - this.startedAt))
  }
  done(): boolean {
    return this.remaining() === 0
  }
}
