import type { Lang } from '../shared/i18n'
import type { CustomFile } from '../main/profileBoot'
import base from '../../profil.json'

// Bahasa dibaca sebelum kode app dimuat, dengan urutan yang sama seperti profileBoot.ts: pilihan yang tersimpan, lalu
// bahasa peramban. Tautan ?lang=en / ?lang=id menggantikan keduanya (mis. dari portofolio).
const KUNCI = 'sf-berkas'
const BERKAS = `C:\\Demo\\${base.app.dataFolder}\\kustom.json`

function baca(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Record<string, string>
  } catch {
    localStorage.removeItem(KUNCI)
    return {}
  }
}

export function pilihBahasa(): Lang {
  const berkas = baca()
  let kustom: CustomFile = {}
  try {
    kustom = JSON.parse(berkas[BERKAS] ?? '{}') as CustomFile
  } catch {
    /* berkas rusak: dilewati, profileBoot.ts melaporkannya */
  }
  const url = new URL(location.href)
  const minta = url.searchParams.get('lang')
  if (minta != null) {
    url.searchParams.delete('lang')
    history.replaceState(null, '', url)
  }
  const lang = [minta, kustom.lang].find((x) => x === 'id' || x === 'en') ?? (/^(id|ms|jv|su)\b/i.test(navigator.language) ? 'id' : 'en')
  // Disimpan sebagai pilihan bahasa, supaya profileBoot.ts membaca hasil yang sama.
  if (lang !== kustom.lang) {
    try {
      localStorage.setItem(KUNCI, JSON.stringify({ ...berkas, [BERKAS]: JSON.stringify({ ...kustom, lang }) }))
    } catch {
      /* penyimpanan penuh */
    }
  }
  return lang as Lang
}

export const BAHASA: Lang = pilihBahasa()
