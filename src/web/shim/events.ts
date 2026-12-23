type Fn = (...a: any[]) => void
export class EventEmitter {
  private readonly m = new Map<string, Fn[]>()
  on(ev: string, fn: Fn): this {
    this.m.set(ev, [...(this.m.get(ev) ?? []), fn])
    return this
  }
  emit(ev: string, ...a: unknown[]): boolean {
    for (const fn of this.m.get(ev) ?? []) fn(...a)
    return this.m.has(ev)
  }
}
