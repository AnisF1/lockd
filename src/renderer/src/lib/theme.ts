import { ACCENTS } from '../../../shared/accents'
import type { AccentId } from '../../../shared/profileCore'

/** Pasang warna aksen profil sebagai variabel CSS. Indigo = nilai bawaan styles.css (tidak ada yang ditimpa). */
export function applyAccent(id: AccentId): void {
  const a = ACCENTS[id] ?? ACCENTS.indigo
  document.getElementById('aksen')?.remove()
  if (!Object.keys(a.vars).length) return
  const css = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';')
  const el = document.createElement('style')
  el.id = 'aksen'
  // :root lebih dulu, lalu .light, sama seperti urutan di styles.css
  el.textContent = `:root{${css(a.vars)}}:root.light{${css(a.light)}}`
  document.head.appendChild(el)
}
