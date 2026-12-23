import { ArrowRight, BookOpen, Code, Download, FileSpreadsheet, FileText, FileType, Lock, LockOpen, Presentation, ShieldCheck } from 'lucide-react'
import type { Lang } from '../../shared/i18n'
import { GitHub, Kaki, Kata, Lambang, Nav } from './Bagian'
import { isi, REPO, TERBUKA, TERTUTUP, UNDUH } from './isi'

// Halaman utama web. Disusun menjadi HTML biasa saat build (vite.halaman.ts), jadi pengunjung tidak mengunduh React
// dan isinya tetap terbaca tanpa JavaScript. Gerakannya ada di utama.ts.

/** Diambil dari kode app oleh vite.halaman.ts. */
export interface DataApp {
  widget: number
  kartu: number
  paket: string[]
  xp: { menit: number; sesi: number; misi: number; peti: [number, number]; ronde: number; salah: number; catatan: number; tugas: number; materi: number; kartu: number }
  jam: number[]
  tahap: string[]
  /** Isi SVG tiap tahap benteng (shared dengan app: components/Benteng.tsx). */
  gambar: string[]
  /** XP untuk mencapai tiap level. */
  level: number[]
  jarak: number[]
}

/** Keadaan awal simulasi di bagian atas; utama.ts memutarnya dari hari ke-0. */
export const AWAL = { menit: 50, hari: 120 }

// data-m menandai yang muncul saat digulir; nilainya jenis gerakannya (utama.css). Bagian atas bergerak sendiri saat dibuka.
export function Halaman({ lang, data }: { lang: Lang; data: DataApp }) {
  const s = isi(lang)
  const akar = lang === 'en' ? './' : '../'
  const demo = `${akar}demo/?lang=${lang}`
  const angka = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'id-ID')
  const isian = (x: string): string => x.replace('{widget}', String(data.widget)).replace('{kartu}', String(data.kartu)).replace('{paket}', lang === 'en' && data.paket.length === 9 ? 'nine' : String(data.paket.length))
  const foto = (nama: string, [w, h]: number[], alt: string, segera = false) => <img src={`${akar}utama/gambar/${lang}/${nama}.webp`} width={w} height={h} alt={alt} loading={segera ? 'eager' : 'lazy'} decoding="async" />
  const pita: Array<[string, string]> = [
    [s.pita.menit, `+${data.xp.menit} XP`],
    [s.pita.sesi, `+${data.xp.sesi} XP`],
    [s.pita.misi, `+${data.xp.misi} XP`],
    [s.pita.peti, `+${data.xp.peti.join('–')} XP`],
    [s.pita.buka, '+0 XP'],
    [s.pita.ronde, `+${data.xp.ronde} XP`],
    [s.pita.salah, `+${data.xp.salah} XP`],
    [s.pita.catatan, `+${data.xp.catatan} XP`],
    [s.pita.tugas, `+${data.xp.tugas} XP`],
    [s.pita.materi, `+${data.xp.materi} XP`],
    [s.pita.kartu, `+${data.xp.kartu} XP`]
  ]
  const jam = (AWAL.menit * AWAL.hari) / 60
  const xp = AWAL.hari * (AWAL.menit * data.xp.menit + data.xp.sesi)
  const tahap = data.jam.filter((x) => jam >= x).length - 1
  const gulir = (daftar: string[], kelas: string) => (
    <div className={`gulir ${kelas}`} data-m={kelas === 'tutup' ? 'kiri' : 'kanan'}>
      <div className="jalan">
        {[0, 1].map((k) => (
          <ul key={k} aria-hidden={k === 1 || undefined}>
            {daftar.map((x) => <li key={x}>{x}</li>)}
          </ul>
        ))}
      </div>
    </div>
  )
  const ke = lang === 'en' ? './id/?lang=id' : '../?lang=en'
  const pasang = lang === 'en' ? './install/' : './pasang/'

  return (
    <>
      <a className="lewati" href="#isi">{s.lewati}</a>
      <svg width="0" height="0" className="simbol" aria-hidden="true">
        <defs>
          <Lambang />
          {data.gambar.map((g, i) => <symbol key={i} id={`b${i}`} viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" dangerouslySetInnerHTML={{ __html: g }} />)}
        </defs>
      </svg>

      <Nav lang={lang} merek="#atas" menu={s.menu} ke={ke} ajak={[demo, s.cobaSingkat]} />

      <main id="isi">
        <section className="hero pita-luar" id="atas">
          <div className="cahaya" aria-hidden="true" />
          <div className="petak" aria-hidden="true" />
          <div className="pita">
            <div className="jalan">
              {[0, 1].map((k) => (
                <ul key={k} aria-hidden={k === 1 || undefined}>
                  {pita.map(([a, b]) => <li key={a} className={b === '+0 XP' ? 'nol' : undefined}><b>{a}</b> <em>{b}</em></li>)}
                </ul>
              ))}
            </div>
          </div>
          <div className="lebar">
            <div>
              <p className="cip"><b>{s.hero.cip[0]}</b> {s.hero.cip[1]}</p>
              <h1><Kata x={s.hero.h1[0]} /> <br /><Kata x={s.hero.h1[1]} mulai={s.hero.h1[0].split(' ').length} /></h1>
              <p className="teks">{s.hero.teks}</p>
              <div className="aksi">
                <a className="tombol u" href={demo}>{s.coba}</a>
                <a className="tombol k" href={UNDUH}><Download size={18} aria-hidden /> {s.unduh}</a>
              </div>
              <p className="kecil">{s.hero.catatan}</p>
            </div>

            <div className="panel" id="simulasi">
              <div className="atur">
                <span className="tanya">{s.simulasi.judul}</span>
                <div className="pilih" role="group" aria-label={s.simulasi.pilih}>
                  {[25, 50, 90].map((m) => <button key={m} type="button" data-menit={m} aria-pressed={m === AWAL.menit}>{m} <span>{s.simulasi.menit}</span></button>)}
                </div>
              </div>
              <div className="langit">
                <i className="bulan" aria-hidden="true" />
                <svg id="benteng" role="img" aria-label={s.simulasi.benteng.replace('{n}', String(tahap + 1)).replace('{nama}', data.tahap[tahap])}>
                  <use href={`#b${tahap}`} width="100%" height="100%" />
                </svg>
                <span className="hari" id="s-hari">{s.simulasi.hari.replace('{n}', String(AWAL.hari))}</span>
                <p className="tahap"><span id="s-tahap">{s.simulasi.tahap.replace('{n}', String(tahap + 1))}</span><b id="s-nama">{data.tahap[tahap]}</b></p>
              </div>
              <div className="hasil">
                <p><b id="s-jam">{angka.format(jam)}</b><span>{s.simulasi.jam}</span></p>
                <p><b id="s-level">{data.level.filter((x) => xp >= x).length}</b><span>{s.simulasi.level}</span></p>
                <p><b id="s-xp">{angka.format(xp)}</b><span>{s.simulasi.xp}</span></p>
              </div>
              <div className="geser">
                <input id="s-geser" type="range" min="0" max="365" defaultValue={AWAL.hari} aria-label={s.simulasi.geser} />
                <div className="tanda" id="s-tanda" aria-hidden="true">
                  {data.jam.map((h) => (h * 60) / AWAL.menit).filter((x) => x > 0 && x <= 365).map((x) => <i key={x} style={{ left: `${((x / 365) * 100).toFixed(2)}%` }} />)}
                </div>
              </div>
              <p className="kaki">{s.simulasi.kaki}</p>
            </div>
          </div>
        </section>

        <section className="angka pita-luar">
          <div className="lebar kotak">
            {s.angka.map(([a, b]) => <p key={b} data-m><b data-hitung={/^\d+$/.test(isian(a)) && +isian(a) > 9 ? isian(a) : undefined}>{isian(a)}</b><span>{isian(b)}</span></p>)}
          </div>
        </section>

        <section className="pita-luar" id="sesi">
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.sesi.judul} /></h2>
            <p className="teks" data-m>{s.sesi.teks}</p>
            <ol className="langkah">
              {s.sesi.langkah.map((l, i) => (
                <li key={l.jam} style={{ '--i': i } as React.CSSProperties}>
                  <div data-m="kiri">
                    <time>{l.jam}</time>
                    <h3>{l.nama}</h3>
                    <p>{l.teks}</p>
                  </div>
                  <figure data-m="kanan">{foto(l.gambar, l.ukuran, l.alt)}</figure>
                </li>
              ))}
            </ol>
            <p className="penutup" data-m>{s.sesi.akhir}</p>
          </div>
          <div className="lebar daftar">
            <h3 className="buka" data-m><LockOpen size={18} aria-hidden /> {s.sesi.terbuka}</h3>
            {gulir(TERBUKA, 'buka')}
            <h3 className="tutup" data-m><Lock size={18} aria-hidden /> {s.sesi.tertutup}</h3>
            {gulir(TERTUTUP, 'tutup')}
            <p className="kecil" data-m>{s.sesi.daftar}</p>
          </div>
        </section>

        <section className="pita-luar redup" id="fitur">
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.fitur.judul} /></h2>
            <p className="teks" data-m>{s.fitur.teks}</p>
            <div className="kisi">
              <article className="kartu lebar2 samping" data-m="kartu">
                <div><span className="label">{s.fitur.kilat.k}</span><h3>{s.fitur.kilat.h}</h3><p>{s.fitur.kilat.p}</p></div>
                <figure className="tegak">{foto('kilat', [760, 839], s.fitur.kilat.alt)}</figure>
              </article>
              <article className="kartu" data-m="kartu">
                <span className="label">{s.fitur.berkas.k}</span><h3>{s.fitur.berkas.h}</h3><p>{s.fitur.berkas.p}</p>
                <ul className="berkas">
                  <li><FileType aria-hidden /> PDF</li>
                  <li><FileText aria-hidden /> Word</li>
                  <li><FileSpreadsheet aria-hidden /> Excel</li>
                  <li><Presentation aria-hidden /> PowerPoint</li>
                  <li><BookOpen aria-hidden /> EPUB</li>
                  <li><Code aria-hidden /> Markdown</li>
                </ul>
              </article>
              <article className="kartu" data-m="kartu">
                <span className="label">{s.fitur.ulasan.k}</span><h3>{s.fitur.ulasan.h}</h3><p>{s.fitur.ulasan.p}</p>
                <div className="aturan"><s>{s.fitur.ulasan.salah}</s><b>{s.fitur.ulasan.benar}</b></div>
                <p className="jarak"><span>{s.fitur.ulasan.jarak}</span> {data.jarak.map((x) => <i key={x}>{x}</i>)} {s.fitur.ulasan.hari}</p>
              </article>
              <article className="kartu lebar2 bawah" data-m="kartu">
                <span className="label">{s.fitur.widget.k}</span><h3>{s.fitur.widget.h}</h3><p>{isian(s.fitur.widget.p)}</p>
                <figure>{foto('widget', [1200, 752], s.fitur.widget.alt)}</figure>
              </article>
              <article className="kartu lebar15 bawah" data-m="kartu">
                <span className="label">{s.fitur.materi.k}</span><h3>{s.fitur.materi.h}</h3><p>{s.fitur.materi.p}</p>
                <figure>{foto('materi', [1100, 689], s.fitur.materi.alt)}</figure>
              </article>
              <article className="kartu lebar15 bawah" data-m="kartu">
                <span className="label">{s.fitur.kustom.k}</span><h3>{s.fitur.kustom.h}</h3><p>{s.fitur.kustom.p}</p>
                <figure>{foto('kustom', [1000, 697], s.fitur.kustom.alt)}</figure>
              </article>
            </div>
            {gulir(data.paket, 'paket')}
          </div>
        </section>

        <section className="pita-luar" id="hadiah">
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.hadiah.judul} /></h2>
            <p className="teks" data-m>{s.hadiah.teks}</p>
            <div className="butir">{s.hadiah.butir.map(([a, b]) => <p key={a} data-m><b>{a}</b><span>{b}</span></p>)}</div>
            <h3 className="sub" data-m>{s.hadiah.tahap}</h3>
            <ol className="tahap10">
              {data.tahap.map((n, i) => (
                <li key={n} data-m="pop">
                  <svg aria-hidden="true"><use href={`#b${i}`} width="100%" height="100%" /></svg>
                  <b>{n}</b><span>{s.hadiah.jam.replace('{n}', String(data.jam[i]))}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="pita-luar redup" id="keluar">
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.keluar.judul} /></h2>
            <p className="teks" data-m>{s.keluar.teks}</p>
            <div className="mode">
              {s.keluar.mode.map((m, i) => (
                <article key={m.nama} className="kartu" data-m="kartu">
                  <h3>{m.nama}{i === 2 && <small>{s.keluar.bawaan}</small>}</h3>
                  <p className="lama"><span>{s.keluar.tunggu}</span><b>{m.n}</b><span>{s.keluar.menit}</span></p>
                  <i className="batang" aria-hidden="true"><i style={{ width: `${(m.n / 15) * 100}%` }} /></i>
                  <p className="lakukan">{m.lakukan}</p>
                  <p className="akibat">{m.akibat}</p>
                  <p>{m.untuk}</p>
                </article>
              ))}
            </div>
            <div className="darurat" data-m="kartu">
              <h3><ShieldCheck size={22} aria-hidden /> {s.keluar.darurat}</h3>
              <p className="papan">
                <span className="kombinasi"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>Shift</kbd><kbd>F12</kbd></span>
                <span>{s.keluar.lalu}</span>
                <kbd className="kata">{s.keluar.kata}</kbd>
              </p>
              <ul>{s.keluar.aman.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </section>

        <section className="pita-luar" id="demo">
          <div className="lebar terang" data-m="kartu">
            <div>
              <h2><Kata x={s.demo.judul} /></h2>
              <p className="teks">{s.demo.teks}</p>
              <ul className="saran">{s.demo.saran.map((x) => <li key={x}>{x}</li>)}</ul>
              <a className="tombol g" href={demo}>{s.demo.buka} <ArrowRight size={18} aria-hidden /></a>
              <p className="kecil">{s.demo.catatan}</p>
            </div>
            <a className="jendela" href={demo} aria-label={s.demo.buka}>
              <span className="bilah" aria-hidden="true"><i /><i /><i /><span>anisf1.github.io/lockd/demo</span></span>
              {foto('dashboard', [1440, 900], s.demo.alt)}
            </a>
          </div>
          <div className="lebar windows" data-m="kartu">
            <div>
              <h3>{s.windows.judul}</h3>
              <p>{s.windows.teks}</p>
            </div>
            <ul>{s.windows.butir.map((x) => <li key={x}>{x}</li>)}</ul>
            <div className="aksi">
              <a className="tombol u" href={UNDUH}><Download size={18} aria-hidden /> {s.unduh}</a>
              <a className="tombol k" href={pasang}>{s.windows.pasang} <ArrowRight size={18} aria-hidden /></a>
            </div>
          </div>
        </section>

        <section className="pita-luar" id="bukti">
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.bukti.judul} /></h2>
            <div className="empat">
              {s.bukti.butir.map(([a, b], i) => (
                <article key={a} className="kartu" data-m="kartu"><h3>{a}</h3><p>{b}</p>{i === 3 && <a className="taut" href={REPO}><GitHub /> {s.bukti.kode}</a>}</article>
              ))}
            </div>
          </div>
        </section>

        <section className="pita-luar" id="tanya">
          <div className="lebar dua">
            <h2 data-m="judul"><Kata x={s.tanya.judul} /></h2>
            <div className="tanyajawab">
              {s.tanya.butir.map(([q, a, taut], i) => <details key={q} open={i === 0} data-m><summary>{q}</summary><p>{a}{taut && <> <a href={`${pasang}#${taut[0]}`}>{taut[1]}</a></>}</p></details>)}
            </div>
          </div>
        </section>

        <section className="akhir pita-luar">
          <div className="cahaya" aria-hidden="true" />
          <div className="lebar">
            <h2 data-m="judul"><Kata x={s.akhir.judul} /></h2>
            <p className="teks" data-m>{s.akhir.teks}</p>
            <div className="aksi" data-m>
              <a className="tombol u" href={demo}>{s.cobaSingkat}</a>
              <a className="tombol k" href={UNDUH}><Download size={18} aria-hidden /> {s.unduh}</a>
              <a className="tombol k" href={REPO}><GitHub /> GitHub</a>
            </div>
          </div>
        </section>
      </main>

      <Kaki lang={lang} tautan={[...s.menu, [pasang, s.kaki.pasang]]} />
    </>
  )
}
