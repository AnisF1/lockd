import type { Lang } from '../../shared/i18n'

// Teks halaman cara pasang dalam dua bahasa. **tebal** = tulisan di layar yang harus diklik, `kode` = perintah atau alamat file.
// Yang berbeda antara versi setup dan portable ditulis { setup, portable }. tests/halamanWeb.test.ts mencocokkannya dengan app.

/** Rilis yang sedang ada di GitHub. Ganti setelah rilis baru terbit (kode SHA-256-nya ada di halaman rilisnya). */
export const RILIS = {
  versi: '1.0.0',
  setup: { file: 'Lockd-1.0.0-setup.exe', mb: '94.7', sha: '3a395140d7b8ad60811b6dfe196865d93e8ee00d0caecd6406e6b00bc547decd' },
  portable: { file: 'Lockd-1.0.0-portable.exe', mb: '94.5', sha: '6a5706ba32c08e15a8ef416a01ad856538065bd6037b83a39e51df615a2f223f' }
}
export const JENIS = ['setup', 'portable'] as const
export type Jenis = (typeof JENIS)[number]
export type Teks = string | Record<Jenis, string>
export const PEMULIHAN = '%APPDATA%\\LockdStudy\\PEMULIHAN_SISTEM.bat'

export interface Langkah {
  id: string
  /** Hanya untuk satu versi. */
  untuk?: Jenis
  nama: string
  teks: string
  butir?: Teks[]
  catatan?: Teks
  /** Peringatan yang harus dibaca dulu. */
  awas?: string
  /** Isi gambarnya untuk pembaca layar. */
  alt: string
  /** Gambarnya melebar di bawah teks, bukan di sebelahnya. */
  lebar?: boolean
}

export const isiPasang = (lang: Lang) => {
  const d = (id: string, en: string): string => (lang === 'en' ? en : id)
  return {
    judul: d('Cara pasang Lockd di Windows, langkah demi langkah', 'How to install Lockd on Windows, step by step'),
    deskripsi: d(
      'Panduan bergambar buat download, pasang, dan atur Lockd di Windows, sampai sesi belajar pertamamu. Ada juga cara keluar darurat, cara update, dan cara hapusnya.',
      'An illustrated guide to downloading, installing and setting up Lockd on Windows, up to your first study session. It also covers the emergency exit, updating and uninstalling.'
    ),
    h1: d('Cara pasang Lockd', 'How to install Lockd'),
    teks: d('Ikuti dari atas ke bawah: pasang, atur, terus coba satu sesi pendek. Salah pilih juga nggak apa-apa, semuanya bisa diganti lagi nanti.', 'Work from top to bottom: install it, set it up, then try one short session. If you pick the wrong thing, you can change it later.'),
    butuh: [d('Windows 10 atau 11, 64-bit', 'Windows 10 or 11, 64-bit'), d('Ruang kosong sekitar 300 MB', 'About 300 MB of free space'), d('Nggak perlu akses administrator', 'No administrator rights')],
    menu: [
      ['#pasang', d('Pasang', 'Install')],
      ['#atur', d('Atur', 'Set up')],
      ['#coba', d('Coba sesi', 'First session')],
      ['#masalah', d('Kalau ada masalah', 'Problems')]
    ] as Array<[string, string]>,
    unduh: 'Download',
    pilih: {
      judul: d('Mau pakai versi yang mana?', 'Which version do you want?'),
      setup: [d('Setup', 'Setup'), d('Dipasang kayak app biasa, ada ikonnya di desktop dan Start Menu. Pilih ini kalau bingung.', 'Installs like any other app, with icons on the desktop and in the Start menu. Pick this if you are not sure.')],
      portable: [d('Portable', 'Portable'), d('Cuma satu file, langsung dibuka tanpa dipasang. Tiap dibuka butuh waktu sedikit lebih lama.', 'A single file you open directly, with nothing to install. It takes a little longer to start each time.')],
      ikut: d('Langkah di bawah ikut berubah sesuai pilihanmu.', 'The steps below follow your choice.')
    } as { judul: string; setup: [string, string]; portable: [string, string]; ikut: string },
    daftar: d('Daftar langkah', 'Steps'),
    gambar: d('Gambar jendela Windows di sini cuma ilustrasi. Tulisan di laptopmu bisa beda sedikit, apalagi kalau Windows-nya bukan bahasa Inggris, tapi urutannya sama.', 'The Windows pictures here are illustrations. The wording on your laptop may differ slightly, but the order is the same.'),
    bagian: [
      {
        id: 'pasang',
        nama: d('Pasang', 'Install'),
        langkah: [
          {
            id: 'download',
            nama: d('Download filenya', 'Download the file'),
            teks: d('Semua versi Lockd ada di halaman rilisnya di GitHub.', 'Every version of Lockd is on its release page on GitHub.'),
            butir: [
              d('Buka halaman rilis, terus cari bagian **Assets**.', 'Open the release page and find **Assets**.'),
              { setup: d(`Klik file yang namanya berakhiran **setup.exe**.`, 'Click the file whose name ends in **setup.exe**.'), portable: d('Klik file yang namanya berakhiran **portable.exe**.', 'Click the file whose name ends in **portable.exe**.') }
            ],
            catatan: d('Ukurannya sekitar 95 MB. Dua file **Source code** di bawahnya nggak perlu didownload.', 'It is about 95 MB. You can ignore the two **Source code** files.'),
            alt: d('Bagian Assets di halaman rilis GitHub, dengan file Lockd yang harus diklik', 'The Assets section of the GitHub release page, with the Lockd file to click')
          },
          {
            id: 'simpan',
            nama: d('Kalau browser nahan filenya, simpan aja', 'If your browser holds the file, keep it'),
            teks: d('Lockd masih baru dan belum banyak yang download, jadi Edge atau Chrome kadang ragu. Kalau nggak muncul apa-apa, lanjut ke langkah berikutnya.', 'Lockd is new and few people have downloaded it, so Edge or Chrome may hesitate. If nothing shows up, go to the next step.'),
            butir: [d('Arahkan mouse ke filenya, klik titik tiga, terus pilih **Keep**.', 'Point at the file, click the three dots, then choose **Keep**.'), d('Klik **Show more**, terus **Keep anyway**.', 'Click **Show more**, then **Keep anyway**.')],
            alt: d('Daftar download di Edge dengan pilihan Keep, lalu Keep anyway', 'The Edge downloads list with the Keep option, then Keep anyway')
          },
          {
            id: 'pindah',
            untuk: 'portable',
            nama: d('Pindahkan ke folder yang tetap', 'Move it to a permanent folder'),
            teks: d('Versi portable jalan langsung dari filenya. Jadi jangan ditinggal di Downloads, nanti ikut kehapus.', 'The portable version runs straight from its file, so don’t leave it in Downloads where it may get cleaned up.'),
            butir: [d('Bikin folder baru, misalnya `C:\\Lockd`.', 'Make a new folder, for example `C:\\Lockd`.'), d('Pindahkan filenya ke situ.', 'Move the file there.')],
            catatan: d('Taruh di SSD laptopmu, jangan di flashdisk atau harddisk eksternal. Kalau kabelnya kecabut, app-nya ikut berhenti.', 'Use the SSD in your laptop, not a USB stick or an external drive. If the cable comes loose, the app stops.'),
            alt: d('File Lockd portable di dalam folder C:\\Lockd', 'The portable Lockd file inside the C:\\Lockd folder')
          },
          {
            id: 'buka',
            nama: d('Buka filenya', 'Open the file'),
            teks: d('Klik dua kali filenya. Windows biasanya nampilin layar biru dulu, soalnya Lockd belum punya tanda tangan digital berbayar.', 'Double-click the file. Windows usually shows a blue screen first, because Lockd does not have a paid code signature yet.'),
            butir: [d('Klik **More info**.', 'Click **More info**.'), d('Klik **Run anyway**.', 'Click **Run anyway**.')],
            catatan: d('Lanjutkan cuma kalau filenya kamu download dari halaman rilis tadi.', 'Only continue if you downloaded the file from the release page above.'),
            alt: d('Layar biru Windows protected your PC: klik More info, lalu Run anyway', 'The blue Windows protected your PC screen: click More info, then Run anyway'),
            lebar: true
          },
          {
            id: 'installer',
            untuk: 'setup',
            nama: d('Ikuti installernya', 'Go through the installer'),
            teks: d('Bahasanya Inggris, tapi cuma tiga kali klik.', 'It only takes three clicks.'),
            butir: [
              d('Biarkan pilihannya di **Only for me**, terus klik **Next**.', 'Leave it on **Only for me** and click **Next**.'),
              d('Foldernya nggak usah diubah. Klik **Install**.', 'Leave the folder as it is and click **Install**.'),
              d('Biarkan **Run Lockd** tercentang, terus klik **Finish**.', 'Leave **Run Lockd** ticked and click **Finish**.')
            ],
            catatan: d('Kalau mau ganti foldernya, pilih yang ada di SSD laptopmu, jangan di harddisk eksternal.', 'If you do change the folder, pick one on the SSD in your laptop, not on an external drive.'),
            alt: d('Tiga layar installer Lockd: pilih untuk siapa, pilih folder, selesai', 'The three Lockd installer screens: who it is for, the folder, and done'),
            lebar: true
          }
        ]
      },
      {
        id: 'atur',
        nama: d('Atur', 'Set up'),
        langkah: [
          {
            id: 'bahasa',
            nama: d('Pilih bahasa dan warnanya', 'Choose a language and colour'),
            teks: d('Pas pertama dibuka, Lockd nanya empat hal. Yang pertama soal tampilan: bahasa, tema gelap atau terang, dan warna.', 'The first time it opens, Lockd asks four things. The first is about looks: language, dark or light theme, and colour.'),
            alt: d('Layar Selamat datang di Lockd dengan pilihan bahasa, tema, dan warna', 'The Welcome to Lockd screen with language, theme and colour choices')
          },
          {
            id: 'pelajaran',
            nama: d('Pilih yang lagi kamu pelajari', 'Choose what you are studying'),
            teks: d('Pelajaran, kartu, dan simulasi ujiannya langsung disiapkan sesuai pilihanmu. Kalau nggak ada yang pas, pilih **Apa saja**.', 'Subjects, cards and mock exams are set up to match. If nothing fits, pick **Anything**.'),
            alt: d('Sembilan pilihan paket belajar, dari sekolah sampai CPNS', 'Nine study packs to choose from, from school to programming')
          },
          {
            id: 'target',
            nama: d('Tentukan target harianmu', 'Set a daily goal'),
            teks: d('Kalau belum terbiasa, mulai dari 15 atau 30 menit dulu. Nama dan tanggal ujian boleh dikosongkan.', 'If you are just starting out, go for 15 or 30 minutes. Your name and exam date are optional.'),
            alt: d('Pilihan target fokus per hari, nama panggilan, dan tanggal ujian', 'Daily focus goal, name and exam date')
          },
          {
            id: 'siap',
            nama: d('Pilih cara keluar dan folder materimu', 'Choose your way out and your materials folder'),
            teks: d('Ini layar terakhir sebelum app-nya bisa dipakai.', 'This is the last screen before you can use the app.'),
            butir: [
              d('Buat percobaan pertama, pilih **Santai**. Kalau mau berhenti di tengah sesi, kamu cuma perlu nunggu satu menit.', 'For your first try, pick **Not strict**. If you want to stop mid-session, you only wait one minute.'),
              d('Punya folder berisi PDF atau catatan? Klik **Pilih folder lain**. Isinya cuma dibaca, nggak pernah diubah.', 'Have a folder of PDFs or notes? Click **Choose another folder**. Lockd only reads it.'),
              d('Klik **Mulai belajar**.', 'Click **Start studying**.')
            ],
            catatan: d('Mode keluarnya bebas diganti sampai sesi terkunci pertamamu. Setelah itu, ganti ke yang lebih longgar harus nunggu enam jam.', 'You can change this mode freely until your first locked session. After that, switching to an easier one takes six hours.'),
            alt: d('Layar Siap mulai: mode keluar Santai dan folder materi', 'The Ready to start screen: the Not strict mode and the materials folder')
          }
        ]
      },
      {
        id: 'coba',
        nama: d('Coba sesi pertama', 'Try a first session'),
        langkah: [
          {
            id: 'sesi',
            nama: d('Mulai dari lima menit', 'Start with five minutes'),
            teks: d('Sesi pendek sudah cukup buat tahu rasanya laptop dikunci.', 'A short session is enough to see what being locked in feels like.'),
            awas: d('Simpan dulu semua kerjaanmu. Begitu sesi mulai, app yang nggak ada di daftar izin bakal ditutup.', 'Save all your work first. When the session starts, apps outside the allowed list are closed.'),
            butir: [
              d('Klik **Mulai sesi** di kanan atas, terus pilih **Atur sendiri**.', 'Click **Start session** at the top right, then choose **Custom**.'),
              d('Isi **5** menit belajar dan **1** ronde, terus klik **Lanjut ke konfirmasi** di paling bawah.', 'Enter **5** minutes of study and **1** round, then click **Continue to confirmation** at the bottom.'),
              d('Klik **Sudah benar**, terus ketik kalimat janjinya. Setelah hitung mundur sepuluh detik, laptopmu dikunci.', 'Click **Looks right**, then type the commitment sentence. After a ten-second countdown, your laptop locks.')
            ],
            alt: d('Layar Rencanakan sesi dengan pola Atur sendiri, lima menit, satu ronde', 'The Plan a session screen with the Custom pattern, five minutes, one round')
          },
          {
            id: 'darurat',
            nama: d('Hafalkan jalan keluarnya', 'Remember the way out'),
            teks: d('Kalau ada urusan mendadak, ini selalu bisa dipakai, di mode apa pun.', 'If something urgent comes up, this always works, in every mode.'),
            butir: [
              d('Tekan empat tombol ini barengan: **Ctrl**, **Alt**, **Shift**, dan **F12**.', 'Press these four keys together: **Ctrl**, **Alt**, **Shift** and **F12**.'),
              d('Dalam lima detik, ketik **DARURAT**. Habis itu ikuti petunjuk di layar.', 'Within five seconds, type **EMERGENCY**. Then follow the steps on the screen.')
            ],
            catatan: d('Di mode Santai ada juga tombol **Keluar** di kanan atas. Kalau waktunya habis, kamu bebas keluar tanpa syarat apa-apa.', 'In Not strict mode there is also a **Leave** button at the top right. Once the time is up, you are free to go.'),
            alt: d('Tombol Ctrl, Alt, Shift, dan F12, lalu kata DARURAT', 'The keys Ctrl, Alt, Shift and F12, then the word EMERGENCY')
          }
        ]
      }
    ] as Array<{ id: string; nama: string; langkah: Langkah[] }>,
    rilis: d('Buka halaman rilis', 'Open the release page'),
    sha: {
      judul: d('Mau lebih yakin? Cocokkan kode filenya', 'Want to be sure? Check the file'),
      teks: d('Buka PowerShell dari Start Menu, terus tempel perintah ini:', 'Open PowerShell from the Start menu and paste this command:'),
      hasil: d('Kodenya harus sama dengan ini (huruf besar kecilnya nggak masalah):', 'The code should match this one (upper or lower case does not matter):')
    },
    salin: d('Salin', 'Copy'),
    tersalin: d('Tersalin', 'Copied'),
    masalah: {
      judul: d('Kalau ada masalah', 'If something goes wrong'),
      butir: [
        [d('Tombol Run anyway nggak muncul', 'There is no Run anyway button'), d('Berarti Smart App Control di Windows 11 lagi nyala. Fitur itu memblokir semua app yang belum punya tanda tangan digital, dan nggak bisa dikecualikan satu-satu. Itu pengaman laptopmu, jadi mending biarkan nyala dan pakai dulu demonya di browser.', 'Smart App Control is probably on in Windows 11. It blocks every app without a code signature and has no exception for a single app. It protects your laptop, so it is better to leave it on and use the demo in your browser for now.')],
        [d('Antivirus menghapus filenya', 'My antivirus deleted the file'), d('Download lagi dari halaman rilis, terus cocokkan kode SHA-256-nya kayak di langkah pertama. Kalau masih dihapus juga, kabari lewat GitHub dan sebutkan nama antivirusnya.', 'Download it again from the release page and check its SHA-256 as shown in the first step. If it still gets deleted, open an issue on GitHub and name the antivirus.')],
        [d('Layar Windows jadi aneh, misalnya taskbar hilang', 'Windows looks wrong, for example the taskbar is gone'), d(`Tekan Ctrl+Alt+Del, buka Task Manager, pilih **Run new task**, terus tempel \`${PEMULIHAN}\`. File itu mengembalikan pengaturan Windows walaupun Lockd nggak mau kebuka. Kalau pakai versi setup, bisa juga lewat **Lockd - Pemulihan Sistem** di Start Menu.`, `Press Ctrl+Alt+Del, open Task Manager, choose **Run new task** and paste \`${PEMULIHAN}\`. It restores your Windows settings even if Lockd will not open. With the setup version you can also use **Lockd - Pemulihan Sistem** in the Start menu.`)],
        [d('Gimana cara update ke versi baru?', 'How do I update to a new version?'), d('Tunggu sesimu selesai dan tutup Lockd, terus download versi terbarunya. Versi setup tinggal dipasang lagi, versi portable tinggal ganti filenya. Riwayat, kartu, dan catatanmu tetap ada.', 'Finish your session and close Lockd, then download the latest version. Run the new setup, or replace the portable file. Your history, cards and notes stay.')],
        [d('Gimana cara hapusnya?', 'How do I uninstall it?'), d('Versi setup: buka Settings, masuk ke Apps, cari Lockd, terus klik Uninstall. Versi portable: hapus filenya. Data belajarmu masih ada di `%APPDATA%\\LockdStudy`, jadi hapus juga folder itu kalau memang mau bersih total.', 'Setup version: open Settings, go to Apps, find Lockd and click Uninstall. Portable version: delete the file. Your study data stays in `%APPDATA%\\LockdStudy`, so delete that folder too if you want everything gone.')]
      ] as Array<[string, string]>
    },
    akhir: {
      judul: d('Selamat belajar.', 'Happy studying.'),
      teks: d('Masih ragu buat masang? Coba demonya dulu di browser, nggak ada yang dikunci.', 'Not ready to install it? Try the demo in your browser first. Nothing gets locked.'),
      utama: d('Balik ke halaman utama', 'Back to the main page')
    }
  }
}
export type IsiPasang = ReturnType<typeof isiPasang>
