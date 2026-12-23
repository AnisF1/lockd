import { ChevronLeft, ChevronRight, Ellipsis, FileArchive, Folder, Package, TriangleAlert, X } from 'lucide-react'
import { Tanda } from './Bagian'
import { JENIS, RILIS } from './isiPasang'

// Gambar jendela Windows untuk halaman cara pasang, digambar dengan HTML supaya tajam di semua ukuran dan ringan.
// Tulisannya mengikuti Windows, Edge, dan installer NSIS berbahasa Inggris (installernya memang belum ada bahasa Indonesianya).
// Lingkaran kuning bernomor menunjuk yang harus diklik, nomornya sama dengan nomor di langkahnya.

const N = ({ n }: { n: number }) => <i className="titik">{n}</i>
/** Nama file sesuai versi yang dipilih pengunjung. */
const NamaFile = () => <>{JENIS.map((j) => <span key={j} className={`hanya-${j}`}>{RILIS[j].file}</span>)}</>

export const Rilis = () => (
  <div className="jdl github">
    <p className="gh-judul"><b>Lockd {RILIS.versi}</b><span>Latest</span></p>
    <p className="gh-assets">Assets <span>4</span> <N n={1} /></p>
    <ul>
      {(['portable', 'setup'] as const).map((j) => (
        <li key={j} className={`pilih-${j}`}><Package size={15} /><b>{RILIS[j].file}</b><span>{RILIS[j].mb} MB</span><i className={`titik hanya-${j}`}>2</i></li>
      ))}
      <li><FileArchive size={15} /><b>Source code</b><span>zip</span></li>
      <li><FileArchive size={15} /><b>Source code</b><span>tar.gz</span></li>
    </ul>
  </div>
)

export const Browser = () => (
  <div className="tumpuk">
    <div className="jdl edge">
      <p className="edge-atas"><b>Downloads</b><Ellipsis size={16} /></p>
      <div className="edge-file">
        <TriangleAlert size={18} />
        <p><NamaFile /> isn’t commonly downloaded. Make sure you trust it before you open it.</p>
        <span className="bulat"><Ellipsis size={16} /></span>
      </div>
      <ul className="edge-menu"><li>Delete</li><li className="klik">Keep<N n={1} /></li></ul>
    </div>
    <div className="jdl edge tanya-edge">
      <p><b>Make sure you trust <NamaFile /> before you open it</b></p>
      <p className="edge-tautan"><span>Show less</span><span className="klik">Keep anyway<N n={2} /></span></p>
      <p className="edge-tombol"><span>Delete</span><span>Cancel</span></p>
    </div>
  </div>
)

export const Folderku = () => (
  <div className="jdl explorer">
    <p className="ex-bilah"><Folder size={15} /> Lockd <X size={14} /></p>
    <p className="ex-alamat"><ChevronLeft size={15} /><ChevronRight size={15} /><span>This PC <ChevronRight size={12} /> Local Disk (C:) <ChevronRight size={12} /> <b>Lockd</b><N n={1} /></span></p>
    <div className="ex-isi">
      <ul><li>Desktop</li><li>Downloads</li><li>Documents</li><li className="aktif">Local Disk (C:)</li></ul>
      <p><span className="ex-ikon"><Tanda /></span>{RILIS.portable.file}<N n={2} /></p>
    </div>
  </div>
)

export const Peringatan = () => (
  <div className="jajar dua-jendela">
    <div className="jdl biru">
      <X size={16} className="tutup-x" />
      <p className="biru-judul">Windows protected your PC</p>
      <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
      <p><span className="klik garis-bawah">More info<N n={1} /></span></p>
      <p className="biru-tombol"><span>Don’t run</span></p>
    </div>
    <div className="jdl biru">
      <X size={16} className="tutup-x" />
      <p className="biru-judul">Windows protected your PC</p>
      <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
      <p className="biru-rinci"><span>App:</span><b><NamaFile /></b><span>Publisher:</span><b>Unknown publisher</b></p>
      <p className="biru-tombol"><span className="klik">Run anyway<N n={2} /></span><span>Don’t run</span></p>
    </div>
  </div>
)

const Nsis = ({ judul, sub, children, tombol }: { judul: string; sub: string; children: React.ReactNode; tombol: React.ReactNode }) => (
  <div className="jdl nsis">
    <p className="nsis-bilah"><Tanda /> Lockd Setup <X size={14} /></p>
    <p className="nsis-kepala"><b>{judul}</b><span>{sub}</span></p>
    <div className="nsis-isi">{children}</div>
    <p className="nsis-merek">Lockd {RILIS.versi}</p>
    <p className="nsis-tombol">{tombol}</p>
  </div>
)
export const Installer = () => (
  <div className="jajar tiga-jendela">
    <Nsis judul="Choose Installation Options" sub="Who should this application be installed for?" tombol={<><span className="mati">&lt; Back</span><span className="klik">Next &gt;<N n={1} /></span><span>Cancel</span></>}>
      <p>Please select whether you wish to make this software available to all users or just yourself</p>
      <p className="opsi mati"><i />Anyone who uses this computer (all users)</p>
      <p className="opsi"><i className="isi" />Only for me (Raka)</p>
    </Nsis>
    <Nsis judul="Choose Install Location" sub="Choose the folder in which to install Lockd." tombol={<><span>&lt; Back</span><span className="klik">Install<N n={2} /></span><span>Cancel</span></>}>
      <p>Destination Folder</p>
      <p className="nsis-folder"><span>C:\Users\Raka\AppData\Local\Programs\Lockd</span><b>Browse...</b></p>
    </Nsis>
    <div className="jdl nsis selesai">
      <p className="nsis-bilah"><Tanda /> Lockd Setup <X size={14} /></p>
      <div className="nsis-akhir">
        <span className="nsis-samping"><Tanda /></span>
        <div>
          <b>Completing Lockd Setup</b>
          <p>Lockd has been installed on your computer.</p>
          <p>Click Finish to close Setup.</p>
          <p className="centang"><i>✓</i>Run Lockd</p>
        </div>
      </div>
      <p className="nsis-tombol"><span className="mati">&lt; Back</span><span className="klik">Finish<N n={3} /></span><span className="mati">Cancel</span></p>
    </div>
  </div>
)

export const Darurat = ({ kata }: { kata: string }) => (
  <div className="tuts">
    <p><N n={1} />{['Ctrl', 'Alt', 'Shift', 'F12'].map((k) => <kbd key={k}>{k}</kbd>)}</p>
    <p><N n={2} />{[...kata].map((k, i) => <kbd key={i} className="huruf" style={{ '--i': i } as React.CSSProperties}>{k}</kbd>)}</p>
  </div>
)
