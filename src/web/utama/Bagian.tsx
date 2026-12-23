import { Fragment } from 'react'
import type { Lang } from '../../shared/i18n'
import { isi, PANDUAN, REPO } from './isi'

// Bagian yang dipakai halaman utama dan halaman cara pasang.

export const Tanda = () => (
  <svg viewBox="0 0 256 256" width="30" height="30" aria-hidden="true">
    <rect x="8" y="8" width="240" height="240" rx="60" fill="url(#lambang)" />
    <circle cx="128" cy="128" r="80" fill="none" stroke="#fff" strokeOpacity=".24" strokeWidth="32" />
    <path d="M128 48A80 80 0 1 1 48.6 118" fill="none" stroke="#fff" strokeWidth="32" strokeLinecap="round" />
    <path d="M111 139.1A32 32 0 1 1 145 139.1L156.7 172.2Q158 176 154 176H102Q98 176 99.3 172.2z" fill="#fff" />
  </svg>
)
export const GitHub = () => (
  <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
)

/** Judul dibelah per kata supaya tiap katanya bisa naik sendiri (utama.css). `mulai`: urutan kata pertamanya. */
export const Kata = ({ x, mulai = 0 }: { x: string; mulai?: number }) =>
  x.trim().split(' ').map((k, i) => <Fragment key={i}>{i > 0 && ' '}<span className="kata1"><span style={{ '--i': mulai + i } as React.CSSProperties}>{k}</span></span></Fragment>)

/** Warna lambang Lockd; ditaruh sekali di <defs> tiap halaman. */
export const Lambang = () => (
  <linearGradient id="lambang" x1=".1" y1="0" x2=".9" y2="1">
    <stop offset="0" stopColor="#a564fe" />
    <stop offset=".5" stopColor="#7f22fe" />
    <stop offset="1" stopColor="#5b18b7" />
  </linearGradient>
)

/** `ke`: alamat halaman yang sama dalam bahasa satunya. */
export function Nav({ lang, merek, menu, ke, ajak }: { lang: Lang; merek: string; menu: Array<[string, string]>; ke: string; ajak: [string, string] }) {
  const bahasa = (l: Lang, label: string, nama: string) =>
    l === lang ? <span aria-current="true">{label}</span> : <a href={ke} hrefLang={l} lang={l} aria-label={nama}>{label}</a>
  return (
    <nav className="nav" aria-label={lang === 'en' ? 'Main' : 'Utama'}>
      <a className="merek" href={merek}><Tanda /><b>lockd<i>.</i></b></a>
      <div className="menu">{menu.map(([h, n]) => <a key={h} href={h}>{n}</a>)}</div>
      <div className="bahasa" role="group" aria-label={lang === 'en' ? 'Language' : 'Bahasa'}>
        {bahasa('id', 'ID', 'Bahasa Indonesia')}
        {bahasa('en', 'EN', 'English')}
      </div>
      <a className="ajak" href={ajak[0]}>{ajak[1]}</a>
    </nav>
  )
}

export function Kaki({ lang, tautan }: { lang: Lang; tautan: Array<[string, string]> }) {
  const s = isi(lang).kaki
  return (
    <footer>
      <div className="lebar">
        <p>{s.oleh} <a href="https://anisf1.github.io">Muhammad Anis Arsyad</a></p>
        <p className="taut-kaki">
          {tautan.map(([h, n]) => <a key={h} href={h}>{n}</a>)}
          <a href={PANDUAN[lang]}>{s.panduan}</a>
          <a href={`${REPO}/blob/main/LICENSE`}>{s.lisensi}</a>
          <a href="#atas">{s.atas}</a>
        </p>
      </div>
    </footer>
  )
}
