<p align="center"><img src="build/icon.png" width="88" alt=""></p>
<h1 align="center">Lockd</h1>
<p align="center">
  <b>Kunci fokus. Naik level.</b><br>
  Aplikasi belajar buat Windows yang ngunci semua gangguan dan bikin belajar apa aja kerasa kayak main game.<br>
  <a href="https://anisf1.github.io/lockd/id/?lang=id"><b>Halaman web</b></a> ·
  <a href="https://anisf1.github.io/lockd/demo/?lang=id"><b>Coba di browser</b></a> ·
  <a href="https://github.com/AnisF1/lockd/releases/latest"><b>Download untuk Windows</b></a> ·
  <a href="https://anisf1.github.io/lockd/id/pasang/?lang=id"><b>Cara pasang</b></a> ·
  <a href="README.md">English</a> ·
  <a href="docs/PANDUAN.md">Panduan lengkap</a>
</p>

![Dashboard berisi target hari ini, misi harian, streak, level, dan grafik mingguan](docs/gambar/dashboard.webp)

## Kenapa dibuat

Medsos jago di satu hal yang jarang ada di alat belajar: selalu nunjukin apa yang baru kamu dapat dan apa berikutnya. Lockd pakai pola itu buat belajar. Saingannya disingkirkan dulu, caranya laptop dikunci ke materi belajar selama waktu yang kamu tentukan sendiri.

Hadiahnya cuma bisa didapat dari belajar beneran. XP, level, misi, dan benteng naik dari menit fokus, kartu, tugas, dan catatan. Kalau cuma buka app-nya, kamu nggak dapat apa-apa. Satu ronde kartu selesai dalam dua menit, dan streak punya pelindung, jadi bolong sehari nggak bikin usaha sebulan hilang.

Namanya dari *locked in*, artinya lagi fokus banget. Di app ini, laptopnya memang ikut terkunci.

## Isinya

| | |
|---|---|
| **Sesi terkunci** | Atur blok belajarnya, bebas berapa lama, terus ketik kalimat janjinya. Desktop diganti layar belajar yang punya dock dan Alt+Tab sendiri. Yang bisa dibuka cuma app, situs, dan channel YouTube yang kamu izinkan. Pas istirahat semuanya bebas. |
| **Blitz** | Satu ronde isinya sekitar 12 kartu geser: mengingat, pilihan ganda, benar atau salah. Kartunya dari dek dan kesalahanmu sendiri. |
| **Kartu dari filemu** | Masukkan PDF, Word, Excel, PowerPoint, atau catatan ke Blitz atau Review. Kartunya dibuat di laptopmu sendiri, tanpa internet, terus rondenya langsung mulai. |
| **Review** | Pakai kotak Leitner: makin ingat, makin jarang muncul. Jadwalnya dimajukan kalau ujian sudah dekat, dan tiap kesalahan yang kamu catat jadi kartu. |
| **Dashboard sesukamu** | 22 widget yang bisa ditambah, diseret, dan diubah ukurannya, plus lima susunan siap pakai. |
| **Buat pelajaran apa aja** | Sembilan paket belajar dengan 299 kartu: sekolah, kuliah, ekonomi, Inggris, Jepang, pemrograman, UTBK, dan CPNS. Pelajaran, skala nilai, timer, warna, dan istilahnya bisa diganti di dalam app dan diekspor jadi JSON. |
| **Materi** | PDF, video, audio, dan teks dari satu folder. Transkripnya bisa dicari, tiap file punya catatan sendiri, dan posisi terakhirmu diingat. |
| **Dua bahasa** | Indonesia dan Inggris, termasuk isi pelajarannya. |

## Jalan keluar selalu ada

Seberapa susah berhenti di tengah sesi bisa kamu pilih di Pengaturan:

| Mode keluar | Yang harus dilakukan | Akibatnya |
|---|---|---|
| **Santai** | Tekan *Keluar*, tunggu 1 menit | Nggak ada, streak aman |
| **Ketat** | Tulis alasan 50 kata, tunggu 5 menit | Streak balik ke 0 |
| **Sangat ketat** (bawaan) | Alasan 100 kata, ketik ulang satu paragraf, esai 250 kata, tunggu 15 menit | Streak balik ke 0, dan sesi berikutnya wajib lebih lama |

- **Shortcut darurat, di semua mode:** tekan `Ctrl+Alt+Shift+F12`, terus ketik `DARURAT` atau `EMERGENCY` dalam lima detik.
- **`PEMULIHAN_SISTEM.bat`** mengembalikan semua pengaturan Windows walaupun app-nya nggak mau kebuka.
- Kalau aturannya dibuat makin ketat, langsung berlaku. Kalau dilonggarkan, harus nunggu enam jam (pakai jam server).
- Nggak minta akses admin, nggak pakai akun, nggak ada telemetri, dan folder materi cuma dibaca. App ini buat ngunci diri sendiri, bukan orang lain.

## Cara menjalankan

**Kalau mau pakai app-nya,** download versi setup atau portable dari [rilis terbaru](https://github.com/AnisF1/lockd/releases/latest). Langkah lengkapnya ada di [halaman cara pasang](https://anisf1.github.io/lockd/id/pasang/?lang=id), lengkap sama gambarnya. Baca catatannya dulu sebelum sesi terkunci pertama, soalnya app lain yang masih terbuka bakal ditutup.

**Kalau mau jalanin dari kodenya,** kamu perlu Windows 10 atau 11 (64-bit) dan Node.js 22.18 atau lebih baru.

```powershell
npm install
npm run build:dev
npm run start:dev
```

Ini versi coba yang aman: satu menit rencana cuma satu detik, app lain nggak ditutup, dan ada tombol keluarnya. `npm run web` membuka web dan demonya di browser. Kalau mau bikin versi aslinya sendiri, baca [panduan bagian 9](docs/PANDUAN.md#9-mengaktifkan-production) dulu.

Cara kerja, pengujian, batasan, dan lisensinya ada di [README bahasa Inggris](README.md).

Dibuat oleh [Muhammad Anis Arsyad](https://anisf1.github.io).
