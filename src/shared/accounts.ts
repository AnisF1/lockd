// Akun yang bisa di-login sekali di browser Lockd. Browser memakai partisi persisten
// (persist:fortress-web), jadi sekali login, sesi tetap tersimpan untuk sesi-sesi berikutnya.
// Login impor dari Chrome/Edge tidak mungkin: browser itu mengenkripsi cookie dengan
// App-Bound Encryption agar tidak bisa disalin keluar, dan cookie Google yang dipindah ke
// browser lain biasanya ditolak. Jadi akun diisi dengan login sekali di dalam Lockd.
import { PROFILE } from './profile'
import type { AccountProfile } from './profileCore'

export type AccountDef = AccountProfile

/** Daftar akun dari profil (profil.json → accounts). */
export const ACCOUNTS: AccountDef[] = PROFILE.features.accounts ? PROFILE.accounts : []

export function accountById(id: string): AccountDef | undefined {
  return ACCOUNTS.find((a) => a.id === id)
}
