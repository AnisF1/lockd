import type { Lang } from '../../shared/i18n'

// Teks halaman utama web dalam dua bahasa: d('Indonesia', 'English'). Angka XP, tahap benteng, widget, dan kartu tidak
// ditulis di sini: vite.halaman.ts mengambilnya dari kode app, jadi halaman ini selalu sama dengan aplikasinya.

export const REPO = 'https://github.com/AnisF1/lockd'
export const UNDUH = `${REPO}/releases/latest`
export const PANDUAN: Record<Lang, string> = { id: `${REPO}/blob/main/docs/PANDUAN.md`, en: `${REPO}/blob/main/docs/GUIDE.md` }
export const WEB = 'https://anisf1.github.io/lockd/'

/** App dan situs dari daftar izin bawaan (profil.json) yang paling dikenal. tests/halamanWeb.test.ts memeriksanya. */
export const TERBUKA = ['Word', 'Excel', 'PowerPoint', 'OneNote', 'Notepad', 'File Explorer', 'Google Docs', 'Google Drive', 'Google Translate', 'Wikipedia', 'Khan Academy', 'Quizlet', 'Coursera', 'GitHub', 'Desmos', 'GeoGebra', 'KBBI', 'CrashCourse', 'Kok Bisa?', '3Blue1Brown']
export const TERTUTUP = ['TikTok', 'Instagram', 'YouTube Shorts', 'X', 'Threads', 'Facebook', 'Netflix', 'Discord', 'Twitch', 'Reddit', 'Steam', 'Roblox', 'Shopee', 'Pinterest']

export const isi = (lang: Lang) => {
  const d = (id: string, en: string): string => (lang === 'en' ? en : id)
  return {
    judul: d('Lockd: aplikasi belajar yang ngunci semua gangguan', 'Lockd: the study app that locks out distraction'),
    deskripsi: d(
      'Aplikasi belajar gratis buat Windows. Selama waktu yang kamu tentukan, laptopmu cuma bisa dipakai belajar, dan tiap menit fokus jadi XP, streak, dan benteng yang makin besar. Bisa langsung dicoba di browser.',
      'A free study app for Windows. Your laptop stays on your study materials for as long as you plan, and every focused minute becomes XP, a streak and a growing fortress. Try it in your browser.'
    ),
    lewati: d('Langsung ke isi', 'Skip to content'),
    menu: [
      ['#sesi', d('Cara kerja', 'How it works')],
      ['#fitur', d('Fitur', 'Features')],
      ['#hadiah', d('Hadiah', 'Rewards')],
      ['#keluar', d('Cara keluar', 'Way out')],
      ['#tanya', d('Tanya jawab', 'Questions')]
    ] as Array<[string, string]>,
    cobaSingkat: d('Coba demo', 'Try the demo'),
    coba: d('Coba demo di browser', 'Try the demo in your browser'),
    unduh: d('Download untuk Windows', 'Download for Windows'),
    pita: {
      menit: d('Fokus satu menit', 'One focused minute'),
      sesi: d('Sesi terkunci selesai', 'Locked session finished'),
      misi: d('Misi harian', 'Daily quest'),
      peti: d('Peti harian', 'Daily chest'),
      ronde: d('Satu ronde Blitz', 'One Blitz round'),
      salah: d('Catat kesalahan', 'Mistake logged'),
      catatan: d('Nulis catatan', 'Note written'),
      tugas: d('Tugas selesai', 'Task finished'),
      materi: d('Buka materi', 'Material opened'),
      kartu: d('Review satu kartu', 'Card reviewed'),
      buka: d('Cuma buka aplikasinya', 'Just opening the app')
    },
    hero: {
      cip: [d('Gratis', 'Free'), d('Open source, buat Windows 10/11', 'Open source, for Windows 10 and 11')],
      h1: [d('Kunci fokus.', 'Lock in.'), d('Naik level.', 'Level up.')],
      teks: d(
        'Tentukan mau belajar berapa lama, terus Lockd yang ngunci sisanya. Medsos dan game nggak bisa dibuka dulu, dan tiap menit fokus bikin bentengmu makin besar.',
        'Lockd turns your laptop into a study room for as long as you plan. Distractions stay locked out, and every focused minute builds your fortress.'
      ),
      catatan: d('Demonya nggak perlu diinstal dan nggak ngunci laptopmu.', "The demo needs no install and won't lock your laptop.")
    },
    simulasi: {
      judul: d('Kalau kamu belajar tiap hari', 'If you studied every day'),
      menit: d('menit', 'min'),
      pilih: d('Menit per hari', 'Minutes a day'),
      hari: d('Hari ke-{n}', 'Day {n}'),
      geser: d('Geser harinya', 'Drag the day'),
      tahap: d('Tahap {n} dari 10', 'Stage {n} of 10'),
      jam: d('jam fokus', 'focus hours'),
      level: d('level', 'level'),
      xp: d('XP', 'XP'),
      kaki: d('Dihitung pakai aturan asli di aplikasinya, satu sesi sehari. Belum termasuk misi dan kartu.', "Uses the app's own rules, one session a day. Quests and cards come on top."),
      benteng: d('Benteng tahap {n}: {nama}', 'Fortress at stage {n}: {nama}')
    },
    angka: [
      ['{widget}', d('widget buat ngatur dashboard sesukamu', 'widgets for building your own dashboard')],
      ['{kartu}', d('kartu siap pakai dari {paket} paket pelajaran', 'ready-made cards in {paket} study packs')],
      [d('2 menit', '2 min'), d('buat satu ronde Blitz, habis itu berhenti sendiri', 'for one Blitz round, and then it stops by itself')],
      ['0', d('akun, iklan, dan pelacak. Semua datamu tetap di laptopmu', 'accounts, ads or trackers. All of your data stays on your laptop')]
    ] as Array<[string, string]>,
    sesi: {
      judul: d('Satu sesi, dari awal sampai selesai', 'One session, start to finish'),
      teks: d('Kamu yang nentuin mau berapa lama. Begitu mulai, Lockd yang jagain biar kamu nggak ke mana-mana.', 'You decide how long. Once it starts, Lockd makes sure you stay with it.'),
      // Jamnya cocok dengan foto layar terkunci: pukul 17.53 (Inggris: 15:34), sepuluh menit setelah mulai.
      langkah: [
        {
          jam: d('17.41', '15:22'), nama: d('Bikin rencananya', 'Plan it'), gambar: 'rencana', ukuran: [1200, 750],
          teks: d('Pilih Pomodoro 50/10, Deep 90/15, simulasi hari ujian, atau isi sendiri berapa menit aja. Tiap blok punya pelajaran dan targetnya.', 'Pick Pomodoro 50/10, Deep 90/15 or an exam-day simulation, or type any length you like. Each block gets a subject and a goal.'),
          alt: d('Layar Rencanakan sesi dengan empat pola belajar dan pengaturan blok', 'The Plan a session screen with four study patterns and block settings')
        },
        {
          jam: d('17.42', '15:23'), nama: d('Ketik janjimu', 'Type your commitment'), gambar: 'komitmen', ukuran: [1100, 688],
          teks: d('Satu kalimat, diketik sendiri, nggak bisa copas. Habis itu ada hitung mundur sepuluh detik.', 'One sentence, typed by hand, with pasting turned off. Then a ten-second countdown.'),
          alt: d('Kotak buat mengetik kalimat janji belajar', 'A box for typing the commitment sentence')
        },
        {
          jam: d('17.43', '15:24'), nama: d('Laptopmu jadi tempat belajar', 'Your laptop becomes a study room'), gambar: 'terkunci', ukuran: [1200, 750],
          teks: d('Desktop-mu diganti layar belajar yang punya dock dan Alt+Tab sendiri. Yang bisa dibuka cuma app, situs, dan channel YouTube yang kamu izinkan.', 'A study desktop takes over, with its own dock and Alt+Tab. Only the apps, sites and YouTube channels you allowed will open.'),
          alt: d('Layar belajar yang menggantikan desktop, ada sisa waktu dan app yang diizinkan', 'The study desktop with the time left and the allowed apps')
        },
        {
          jam: d('18.33', '16:14'), nama: d('Istirahat, semuanya kebuka', 'Break time, everything opens'), gambar: 'istirahat', ukuran: [1100, 688],
          teks: d('Pas istirahat, laptopmu bebas dipakai. Semenit sebelum dikunci lagi, kamu diingatkan buat nyimpan kerjaanmu.', 'During a break the laptop is all yours. A minute before it locks again, you are reminded to save your work.'),
          alt: d('Layar istirahat dengan hitung mundur delapan menit', 'The break screen counting down from eight minutes')
        }
      ],
      akhir: d('Begitu waktunya habis, kamu bebas keluar, atau tambah waktu berapa menit aja.', 'When the time is up you are free to leave, or to add as many minutes as you like.'),
      terbuka: d('Tetap bisa dibuka', 'Stays open'),
      tertutup: d('Nggak bisa dibuka dulu', 'Locked out'),
      daftar: d('Daftarnya bisa kamu ubah. Kalau makin ketat, langsung berlaku. Kalau makin longgar, harus nunggu enam jam.', 'You can change the lists. Making them stricter works at once; loosening them takes six hours.')
    },
    fitur: {
      judul: d('Semua buat belajar, di satu jendela', 'Everything you study with, in one window'),
      teks: d('Materi, kartu, catatan, sampai skor latihan, semuanya nyambung. Jadi yang kamu salah hari ini, besok muncul lagi sebagai kartu.', "Materials, cards, notes and practice scores all feed each other, so today's mistake comes back as tomorrow's card."),
      kilat: {
        k: d('Blitz', 'Blitz'), h: d('Dua menit, dua\u00a0belas kartu', 'Two minutes, twelve cards'),
        p: d('Digeser kayak video pendek, tapi isinya ingat-ingat jawaban, pilihan ganda, dan benar atau salah. Kartunya dari dekmu dan dari kesalahanmu sendiri. Satu ronde selesai, ya berhenti.', 'It swipes like short videos, but the cards are recall, multiple choice and true or false, taken from your own decks and your own mistakes. One round, and it stops.'),
        alt: d('Kartu pilihan ganda di Blitz yang dijawab benar', 'A multiple-choice Blitz card answered correctly')
      },
      berkas: {
        k: d('Materi sendiri', 'Your own material'), h: d('Dari file langsung jadi kartu', 'From a file straight to cards'),
        p: d('Seret filenya atau tempel catatanmu. Kartunya dibuat di laptopmu tanpa internet, terus rondenya langsung mulai.', 'Drop in a file or paste your notes. The cards are made on your laptop, offline, and the round starts right away.')
      },
      ulasan: {
        k: d('Review', 'Review'), h: d('Salah sekali, ingat terus', 'Get it wrong once, remember it for good'),
        p: d('Tiap kesalahan yang kamu catat jadi kartu. Makin kamu ingat, makin jarang muncul. Kalau ujian sudah dekat, jaraknya dirapatkan.', 'Every mistake you log becomes a card. The better you know it, the less often it shows up, and the gaps shrink as your exam gets close.'),
        salah: d('p-value adalah peluang H₀ benar', 'The p-value is the chance that H₀ is true'),
        benar: d('p-value dihitung dengan menganggap H₀ benar', 'The p-value assumes H₀ is true'),
        jarak: d('Muncul lagi setelah', 'Comes back after'),
        hari: d('hari', 'days')
      },
      widget: {
        k: 'Dashboard', h: d('Atur dashboard sesukamu', 'Arrange your own dashboard'),
        p: d('Seret, besarkan, tambah, atau buang. Ada {widget} widget dan lima susunan siap pakai, dari yang lengkap sampai yang hampir kosong.', 'Drag, resize, add or remove. There are {widget} widgets and five ready-made layouts, from full to nearly empty.'),
        alt: d('Dashboard pas widgetnya lagi diatur', 'The dashboard while its widgets are being arranged')
      },
      materi: {
        k: d('Materi', 'Library'), h: d('Satu folder buat semua materi', 'One folder for all your materials'),
        p: d('PDF, video, audio, dan teks bisa dibuka langsung di Lockd. Transkripnya bisa dicari, catatannya nempel di filenya, dan posisi terakhirmu diingat.', 'PDFs, video, audio and text open inside Lockd, with searchable transcripts, notes attached to each file, and your last position remembered.'),
        alt: d('Layar Materi dengan daftar file dan satu catatan yang terbuka', 'The Library screen with a list of files and one text open')
      },
      kustom: {
        k: d('Kustomisasi', 'Customisation'), h: d('Buat pelajaran apa aja', 'For any subject'),
        p: d('Mulai dari salah satu paket, terus ganti pelajaran, skala nilai, timer, warna, dan istilahnya langsung di aplikasi.', 'Start from a pack, then change the subjects, scoring, timers, colours and wording right inside the app.'),
        alt: d('Layar Kustomisasi buat ngatur nama, warna, dan penilaian pelajaran', 'The Customisation screen for editing subject names, colours and scoring')
      }
    },
    hadiah: {
      judul: d('Hadiahnya cuma bisa didapat dari belajar', 'Rewards you can only get by studying'),
      teks: d('Medsos jago bikin kamu balik lagi: selalu ada yang baru, selalu ada yang berikutnya. Lockd pakai cara yang sama, tapi buat belajar. Kalau cuma buka aplikasinya, kamu nggak dapat apa-apa.', 'Social apps are good at bringing you back: there is always something you just got, and always something next. Lockd uses the same pull for studying. Opening the app earns you nothing.'),
      butir: [
        [d('Misi harian', 'Daily quests'), d('Tiga misi tiap hari. Ambil ketiganya, petinya kebuka.', 'Three quests a day. Claim all three and the chest opens.')],
        [d('Streak yang ada pelindungnya', 'A streak with shields'), d('Tujuh hari berturut-turut dapat satu pelindung. Bolong sehari nggak bikin usaha sebulan hilang.', "Seven days in a row earns a shield. One bad day won't erase a month.")],
        [d('Level dan gelar', 'Levels and titles'), d('Dari Pengembara sampai Legenda hidup, naik pakai XP yang kamu kumpulkan.', 'From Wanderer to Living legend, all from the XP you collect.')],
        [d('Rekap mingguan', 'Weekly recap'), d('Rangkuman minggumu, bisa disimpan jadi gambar.', 'Your week in a few slides, ready to save as an image.')]
      ] as Array<[string, string]>,
      tahap: d('Sepuluh tahap benteng, dari lahan kosong sampai kerajaan', 'Ten fortress stages, from an empty field to a kingdom'),
      jam: d('{n} jam', '{n} h')
    },
    keluar: {
      judul: d('Selalu ada jalan keluar', 'There is always a way out'),
      teks: d('Aplikasi yang ngunci laptop harus aman dulu, baru ketat. Kamu sendiri yang pilih seberapa susah berhenti sebelum waktunya habis.', 'An app that locks a laptop has to be safe before it is strict. You choose how hard it is to stop early.'),
      tunggu: d('tunggu', 'wait'),
      menit: d('menit', 'min'),
      bawaan: d('Bawaan', 'Default'),
      mode: [
        { nama: d('Santai', 'Not strict'), n: 1, lakukan: d('Tekan tombol Keluar.', 'Press the Leave button.'), akibat: d('Streak tetap aman', 'Your streak is safe'), untuk: d('Cocok kalau baru mulai bangun kebiasaan.', 'For when you are just building the habit.') },
        { nama: d('Ketat', 'Strict'), n: 5, lakukan: d('Tulis alasan 50 kata.', 'Write a 50-word reason.'), akibat: d('Streak balik ke 0', 'Your streak goes back to 0'), untuk: d('Cocok buat belajar rutin.', 'For your regular routine.') },
        { nama: d('Sangat ketat', 'Very strict'), n: 15, lakukan: d('Alasan 100 kata, ketik ulang satu paragraf, terus esai 250 kata.', 'A 100-word reason, one paragraph retyped, then a 250-word essay.'), akibat: d('Streak balik ke 0, sesi berikutnya wajib lebih lama', 'Streak back to 0, and the next session must be longer'), untuk: d('Cocok buat yang bentar lagi ujian.', 'For the weeks before an exam.') }
      ],
      darurat: d('Kalau darurat, di semua mode', 'Emergency, in every mode'),
      lalu: d('terus ketik', 'then type'),
      kata: d('DARURAT', 'EMERGENCY'),
      aman: [
        d('Pengaturan Windows disimpan dulu sebelum diubah. Kalau Lockd nggak mau kebuka, PEMULIHAN_SISTEM.bat tetap bisa mengembalikannya.', "Your Windows settings are saved before anything changes. PEMULIHAN_SISTEM.bat puts them back even if Lockd won't open."),
        d('Ctrl+Alt+Del dan tombol power tetap jalan. Lockd nggak pernah minta akses administrator.', 'Ctrl+Alt+Del and the power button keep working. Lockd never asks for administrator rights.')
      ]
    },
    demo: {
      judul: d('Coba dulu, nggak ada yang dikunci', 'Try it first, with nothing locked'),
      teks: d('Demonya aplikasi yang sama, jalan di browser pakai data contoh. Satu menit sesi lewat dalam satu detik, dan laptopmu tetap bebas dipakai.', 'The demo is the same app, running in your browser with sample data. A session minute passes in one second, and your laptop stays free.'),
      saran: [d('Main satu ronde Blitz', 'Play one Blitz round'), d('Geser widget di Dashboard', 'Drag a widget on the Dashboard'), d('Mulai sesi, terus cari jalan keluarnya', 'Start a session, then find the way out')],
      buka: d('Buka demo', 'Open the demo'),
      catatan: d('Paling enak di laptop, tapi di HP juga bisa.', 'Best on a laptop, but it works on a phone too.'),
      alt: d('Dashboard Lockd yang berisi target harian, misi, streak, dan level', 'The Lockd dashboard with a daily goal, quests, streak and level')
    },
    windows: {
      judul: d('Lockd untuk Windows', 'Lockd for Windows'),
      teks: d('Ini versi aslinya, yang benar-benar ngunci laptop. Selama sesi, app lain yang masih terbuka bakal ditutup. Jadi simpan dulu kerjaanmu, dan coba dari sesi lima menit.', 'The real thing, with the real lock. Other open apps are closed during a session, so save your work and start with a five-minute one.'),
      butir: [d('Windows 10 atau 11, 64-bit', 'Windows 10 or 11, 64-bit'), d('Sekitar 95 MB, installer atau portable', 'About 95 MB, installer or portable'), d('Nggak perlu akses administrator', 'No administrator rights')],
      pasang: d('Lihat cara pasangnya', 'See how to install it')
    },
    bukti: {
      judul: d('Kenapa bisa dipercaya', 'Built to be trusted'),
      butir: [
        [d('Riwayatnya nggak bisa diubah diam-diam', 'History that cannot be quietly edited'), d('Tiap sesi dan pelanggaran masuk rantai hash SHA-256 yang dicek tiap kali aplikasi dibuka.', 'Every session and violation goes into a SHA-256 hash chain that is checked each time the app opens.')],
        [d('Dites otomatis tiap ada perubahan', 'Checked on every change'), d('Lebih dari 270 unit test, tes fitur dalam dua bahasa, dan cek tampilan di beberapa ukuran jendela.', 'More than 270 unit tests, feature checks in both languages, and a layout audit at several window sizes.')],
        [d('Ringan di laptop kentang', 'Light on weak laptops'), d('Walaupun tenaga prosesornya dibatasi sampai 4%, aplikasinya tetap kebuka dalam sekitar 3 detik.', 'With the processor held to 4% of its power, the app still opens in about 3 seconds.')],
        [d('Open source', 'Open source'), d('Semua kodenya bisa dibaca di GitHub, lisensinya MIT.', 'All of it is on GitHub under the MIT licence.')]
      ] as Array<[string, string]>,
      kode: d('Lihat kodenya', 'See the code')
    },
    tanya: {
      judul: d('Yang sering ditanya', 'Questions people ask'),
      butir: [
        [d('Laptopku bisa terkunci selamanya nggak?', 'Can my laptop get locked for good?'), d('Nggak. Tiap sesi pasti ada akhirnya, dan sebelum itu kamu selalu bisa keluar lewat jalan darurat. Kalau ada yang error, PEMULIHAN_SISTEM.bat mengembalikan Windows kayak semula.', 'No. Every session has an end, and the emergency exit works at any point before it. If something goes wrong, PEMULIHAN_SISTEM.bat puts Windows back the way it was.')],
        [d('App yang masih terbuka bakal diapain?', 'What happens to the apps I have open?'), d('App yang nggak ada di daftar izin bakal ditutup pas sesi mulai. Jadi simpan dulu kerjaanmu, apalagi sebelum sesi pertama.', 'Apps outside the allowed list are closed when a session starts. Save your work first, especially before your first session.')],
        [d('Harus ada internet?', 'Does it need the internet?'), d('Nggak, kalau cuma belajar pakai materi, kartu, dan catatanmu. Internet cuma dipakai buat buka situs belajar dan ngecek jam server waktu kamu melonggarkan aturan.', 'Not for your own materials, cards and notes. It is only used to open study sites, and to check the server clock when you loosen a rule.')],
        [d('Kenapa Windows kasih peringatan pas dibuka?', 'Why does Windows warn me when I open it?'), d('Filenya belum punya tanda tangan digital berbayar, jadi SmartScreen belum kenal. Kode SHA-256 tiap file ada di halaman rilis kalau mau kamu cocokkan.', "The files don't have a paid code signature yet, so SmartScreen doesn't recognise them. The release page lists each file's SHA-256 if you want to compare."), ['buka', d('Lihat langkahnya.', 'See the steps.')]],
        [d('Data belajarku disimpan di mana?', 'Where is my study data kept?'), d('Di laptopmu sendiri. Nggak perlu bikin akun, dan nggak ada yang dikirim ke mana-mana. Folder materimu juga cuma dibaca, isinya nggak pernah diubah.', 'On your own laptop. There is no account to create and nothing is sent anywhere. Your materials folder is only read, never changed.')],
        [d('Ada versi Mac atau HP?', 'Is there a Mac or phone version?'), d('Belum ada. Demonya bisa dibuka di browser apa aja, tapi kuncinya cuma ada di Windows.', 'Not yet. The demo opens in any browser, but the lock only exists on Windows.')],
        [d('Bisa buat ngunci laptop orang lain?', "Can I use it to lock someone else's laptop?"), d('Bukan buat itu. Lockd dibuat untuk ngunci diri sendiri, pakai aturan yang kamu pilih sendiri.', 'It is not made for that. Lockd is for locking yourself in, with rules you picked.')]
      ] as Array<[string, string, [string, string]?]>
    },
    akhir: {
      judul: d('Kunci fokus.', 'Lock in.'),
      teks: d('Coba lima menit aja, kamu langsung tahu rasanya.', 'Five minutes is enough to know how it feels.')
    },
    kaki: { oleh: d('Dibuat oleh', 'Made by'), panduan: d('Panduan lengkap', 'Full guide'), pasang: d('Cara pasang', 'How to install'), lisensi: d('Lisensi MIT', 'MIT licence'), atas: d('Balik ke atas', 'Back to top') }
  }
}
export type Isi = ReturnType<typeof isi>
