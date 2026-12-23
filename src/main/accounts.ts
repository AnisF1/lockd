// Status login akun dibaca dari cookie di partisi browser Lockd (persist:fortress-web).
// Ini sekadar petunjuk ("sepertinya sudah login"), bukan verifikasi ke server: Lockd tidak
// pernah mengirim kredensial ke mana pun. Tidak ada cookie yang disalin dari browser lain.
import { session } from 'electron'
import { ACCOUNTS, type AccountDef } from '../shared/accounts'
import { WEB_PARTITION } from './web/webFilter'

/** Cookie yang hanya ada saat sudah login (profil: accounts[].probe). `prefix` untuk nama yang berakhiran hash (mis. WordPress). */
async function loggedIn(a: AccountDef): Promise<boolean> {
  const ses = session.fromPartition(WEB_PARTITION)
  for (const p of a.probe ?? []) {
    const cookies = await ses.cookies.get({ domain: p.domain }).catch(() => [])
    if (cookies.some((c) => p.names.some((n) => (p.prefix ? c.name.startsWith(n) : c.name === n)))) return true
  }
  return false
}

export interface AccountStatus {
  id: string
  name: string
  desc: string
  url: string
  color: string
  loggedIn: boolean
}

export async function accountStatuses(): Promise<AccountStatus[]> {
  return Promise.all(
    ACCOUNTS.map(async ({ probe, ...a }) => ({ ...a, loggedIn: await loggedIn({ ...a, probe }) }))
  )
}
