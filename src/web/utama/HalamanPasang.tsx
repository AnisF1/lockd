import { ArrowRight, Copy, Download, TriangleAlert } from 'lucide-react'
import { Fragment } from 'react'
import type { Lang } from '../../shared/i18n'
import { Kaki, Kata, Lambang, Nav } from './Bagian'
import { Browser, Darurat, Folderku, Installer, Peringatan, Rilis } from './Ilustrasi'
import { isi, UNDUH } from './isi'
import { isiPasang, JENIS, RILIS, type Langkah, type Teks } from './isiPasang'
import titik from './titik.json'

// Halaman cara pasang: /install/ (Inggris) dan /id/pasang/ (Indonesia). Seperti halaman utama, disusun menjadi HTML saat build.
// Pilihan setup atau portable memakai :has() di pasang.css, jadi tetap jalan tanpa JavaScript.

/** Foto asli dari app (scripts/demo/foto-pasang.mjs) dan ukurannya. */
type NamaFoto = keyof (typeof titik)['id']
const FOTO: Record<string, NamaFoto> = { bahasa: 'atur-1', pelajaran: 'atur-2', target: 'atur-3', siap: 'atur-4', sesi: 'rencana5' }

/** **tebal** dan `kode` di dalam teks. */
const Kaya = ({ x }: { x: string }) =>
  x.split(/(\*\*.+?\*\*|`.+?`)/).map((k, i) => <Fragment key={i}>{k.startsWith('**') ? <b>{k.slice(2, -2)}</b> : k.startsWith('`') ? <code>{k.slice(1, -1)}</code> : k}</Fragment>)
const Isi = ({ x }: { x: Teks }) => (typeof x === 'string' ? <Kaya x={x} /> : JENIS.map((j) => <span key={j} className={`hanya-${j}`}><Kaya x={x[j]} /></span>))

export function HalamanPasang({ lang }: { lang: Lang }) {
  const s = isiPasang(lang)
  const u = isi(lang)
  const akar = lang === 'en' ? '../' : '../../'
  const utama = lang === 'en' ? '../' : '../'
  const demo = `${akar}demo/?lang=${lang}`
  const gambar = (l: Langkah) => {
    const f = FOTO[l.id]
    if (f) {
      const { ukuran: [w, h], titik: daftar } = titik[lang][f] as { ukuran: number[]; titik: number[][] }
      return (
        <div className="foto">
          <img src={`${akar}utama/gambar/${lang}/${f}.webp`} width={w} height={h} alt={l.alt} loading="lazy" decoding="async" />
          {daftar.map(([n, x, y], i) => <i key={i} className="titik" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }}>{n}</i>)}
        </div>
      )
    }
    const g = { download: <Rilis />, simpan: <Browser />, pindah: <Folderku />, buka: <Peringatan />, installer: <Installer />, darurat: <Darurat kata={u.keluar.kata} /> }[l.id]
    return <div className="gambar" role="img" aria-label={l.alt}>{g}</div>
  }
  const semua = s.bagian.map((b) => (
    <Fragment key={b.id}>
      <a className="induk" href={`#${b.id}`}>{b.nama}</a>
      <ol>{b.langkah.map((l) => <li key={l.id} className={l.untuk && `hanya-${l.untuk}`}><a href={`#${l.id}`}>{l.nama}</a></li>)}</ol>
    </Fragment>
  ))

  return (
    <>
      <a className="lewati" href="#isi">{u.lewati}</a>
      <svg width="0" height="0" className="simbol" aria-hidden="true"><defs><Lambang /></defs></svg>
      <Nav lang={lang} merek={utama} menu={s.menu} ke={lang === 'en' ? '../id/pasang/?lang=id' : '../../install/?lang=en'} ajak={[UNDUH, s.unduh]} />

      <main id="isi" className="pasang">
        <section className="hero pendek pita-luar" id="atas">
          <div className="cahaya" aria-hidden="true" />
          <div className="petak" aria-hidden="true" />
          <div className="lebar">
            <div>
              <h1><Kata x={s.h1} /></h1>
              <p className="teks">{s.teks}</p>
              <ul className="butuh kecil">{s.butuh.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <fieldset className="panel versi">
              <legend>{s.pilih.judul}</legend>
              {JENIS.map((j) => (
                <label key={j}>
                  <input type="radio" name="versi" id={`v-${j}`} value={j} defaultChecked={j === 'setup'} />
                  <span><b>{s.pilih[j][0]}</b><span>{s.pilih[j][1]}</span></span>
                </label>
              ))}
              <p className="kaki">{s.pilih.ikut}</p>
            </fieldset>
          </div>
        </section>

        <div className="tutor pita-luar">
          <div className="lebar">
            <nav className="rel" aria-label={s.daftar}>{semua}</nav>
            <div>
              <p className="sangkalan" data-m>{s.gambar}</p>
              {s.bagian.map((b) => (
                <section key={b.id} id={b.id}>
                  <h2 data-m="judul"><Kata x={b.nama} /></h2>
                  <ol className="tahapan">
                    {b.langkah.map((l) => (
                      <li key={l.id} id={l.id} className={[l.lebar && 'melebar', l.untuk && `hanya-${l.untuk}`].filter(Boolean).join(' ') || undefined}>
                        <div className="kata-kata" data-m>
                          <h3>{l.nama}</h3>
                          <p>{<Kaya x={l.teks} />}</p>
                          {l.awas && <p className="awas"><TriangleAlert size={20} aria-hidden /> <span>{l.awas}</span></p>}
                          {l.butir && <ol className="klikan">{l.butir.map((x, i) => <li key={i}><span><Isi x={x} /></span></li>)}</ol>}
                          {l.id === 'download' && <a className="tombol u" href={UNDUH}><Download size={18} aria-hidden /> {s.rilis}</a>}
                          {l.catatan && <p className="kecil"><Isi x={l.catatan} /></p>}
                          {l.id === 'download' && (
                            <details className="sha">
                              <summary>{s.sha.judul}</summary>
                              <div>
                                <p>{s.sha.teks}</p>
                                {JENIS.map((j) => <Salin key={j} kelas={`hanya-${j}`} x={`Get-FileHash "$HOME\\Downloads\\${RILIS[j].file}"`} s={s} />)}
                                <p>{s.sha.hasil}</p>
                                {JENIS.map((j) => <p key={j} className={`kode hanya-${j}`}><code>{RILIS[j].sha}</code></p>)}
                              </div>
                            </details>
                          )}
                        </div>
                        <figure data-m="kartu">{gambar(l)}</figure>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
              <section id="masalah">
                <h2 data-m="judul"><Kata x={s.masalah.judul} /></h2>
                <div className="tanyajawab">{s.masalah.butir.map(([q, a]) => <details key={q} data-m><summary>{q}</summary><p><Kaya x={a} /></p></details>)}</div>
              </section>
            </div>
          </div>
        </div>

        <section className="akhir pita-luar">
          <div className="cahaya" aria-hidden="true" />
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.akhir.judul} /></h2>
            <p className="teks" data-m>{s.akhir.teks}</p>
            <div className="aksi" data-m>
              <a className="tombol u" href={demo}>{u.cobaSingkat}</a>
              <a className="tombol k" href={utama}>{s.akhir.utama} <ArrowRight size={18} aria-hidden /></a>
            </div>
          </div>
        </section>
      </main>
      <Kaki lang={lang} tautan={s.menu} />
    </>
  )
}

const Salin = ({ x, kelas, s }: { x: string; kelas: string; s: { salin: string; tersalin: string } }) => (
  <p className={`kode ${kelas}`}>
    <code>{x}</code>
    <button type="button" data-salin={x} data-sudah={s.tersalin}><Copy size={15} aria-hidden /> <span aria-live="polite">{s.salin}</span></button>
  </p>
)
