// Bagian Electron yang dipakai ipc.ts dan customizer.ts, versi browser.
type Fn = (...a: any[]) => unknown
export const kanal = new Map<string, Fn>()

export const ipcMain = {
  // Argumen pertama di Electron adalah event-nya; tidak ada di sini.
  handle: (ch: string, fn: Fn) => void kanal.set(ch, (...a) => fn(null, ...a)),
  on: () => undefined
}
export const app = {
  getVersion: (): string => __VERSI__,
  relaunch: (): void => undefined,
  quit: (): void => location.reload()
}
export const shell = { openPath: async (): Promise<string> => '', showItemInFolder: (): void => undefined }
export const dialog = { showOpenDialog: async () => ({ canceled: true, filePaths: [] as string[] }) }
