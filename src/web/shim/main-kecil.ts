// Modul proses utama yang tidak ada gunanya di browser: log berkas, akun browser internal, dan protokol media.
export const logger = () => (): void => undefined
export const accountStatuses = async (): Promise<[]> => []
export const mediaUrl = (): null => null
export const cacheUrl = (): null => null
