// Antarmuka ke sistem operasi. Implementasi nyata ada di winPorts.ts; unit test memakai
// implementasi palsu agar snapshot/restore bisa diuji tanpa menyentuh registry asli.

export type RegType = 'REG_DWORD' | 'REG_SZ' | 'REG_EXPAND_SZ'

export interface RegValue {
  type: RegType
  data: string
}

export interface RegistryPort {
  keyExists(key: string): Promise<boolean>
  read(key: string, name: string): Promise<RegValue | null>
  write(key: string, name: string, value: RegValue): Promise<void>
  remove(key: string, name: string): Promise<void>
  /** Hapus key hanya kalau kosong (tanpa value dan subkey). */
  removeKeyIfEmpty(key: string): Promise<void>
}

export interface ShellPort {
  explorerRunning(): Promise<boolean>
  startExplorer(): Promise<void>
  setTaskbarVisible(visible: boolean): Promise<void>
  taskbarVisible(): Promise<boolean>
}

export interface TaskPort {
  exists(name: string): Promise<boolean>
  create(name: string, command: string): Promise<{ ok: boolean; error?: string }>
  remove(name: string): Promise<void>
}

export interface SystemPorts {
  registry: RegistryPort
  shell: ShellPort
  tasks: TaskPort
}
