/** Kerjakan saat app sedang senggang, paling lambat `timeout` ms lagi. Safari (demo web di iPhone) belum punya requestIdleCallback. */
export function whenIdle(run: () => void, timeout: number): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run, { timeout })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(run, 400)
  return () => clearTimeout(id)
}
