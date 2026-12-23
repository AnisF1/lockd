<p align="center"><img src="build/icon.png" width="88" alt=""></p>
<h1 align="center">Lockd</h1>
<p align="center">
  <b>Kunci fokus. Naik level.</b><br>
  Aplikasi belajar Windows yang mengunci gangguan dan membuat belajar apa pun terasa seperti bermain gim.<br>
  <a href="https://anisf1.github.io/lockd/?lang=id"><b>Coba di browser</b></a> ·
  <a href="https://github.com/AnisF1/lockd/releases/latest"><b>Unduh untuk Windows</b></a> ·
  <a href="README.md">English</a> ·
  <a href="docs/PANDUAN.md">Panduan lengkap</a>
</p>

![Dashboard berisi target hari ini, misi harian, streak, level, dan grafik mingguan](docs/gambar/dashboard.webp)

## Kenapa dibuat

Media sosial pandai melakukan satu hal yang jarang dilakukan alat belajar: selalu menunjukkan apa yang baru kamu dapat dan apa berikutnya. Lockd meminjam pola itu untuk belajar, lalu menyingkirkan saingannya dengan mengunci laptop ke materi belajar selama waktu yang kamu rencanakan sendiri.

Hadiahnya hanya datang dari belajar sungguhan. XP, level, misi, dan benteng naik dari menit fokus, kartu, tugas, dan catatan. Membuka app saja tidak memberi apa-apa, satu ronde kartu selesai dalam dua menit, dan streak punya pelindung supaya satu hari buruk tidak menghapus sebulan.

Namanya dari *locked in*, artinya sedang fokus sepenuhnya. Di app ini, laptopnya memang ikut terkunci.

## Isinya

| | |
|---|---|
| **Sesi terkunci** | Susun blok belajar sepanjang apa pun, ketik kalimat komitmen, lalu desktop diganti layar belajar dengan dock dan Alt+Tab sendiri. Hanya app, situs, dan channel YouTube yang kamu izinkan yang bisa dibuka. Saat istirahat semuanya bebas. |
| **Kilat** | Ronde sekitar 12 kartu geser: mengingat, pilihan ganda, benar atau salah. Diambil dari dek dan kesalahanmu sendiri. |
| **Kartu dari berkasmu** | Masukkan PDF, Word, Excel, PowerPoint, atau catatan ke Kilat atau Ulasan: kartunya dibuat di laptopmu sendiri, tanpa internet, dan rondenya langsung dimulai. |
| **Pengulangan berjarak** | Kotak Leitner. Jadwalnya dimajukan saat ujian sudah dekat, dan setiap kesalahan yang dicatat menjadi kartu. |
| **Dashboard sendiri** | 22 widget yang bisa ditambah, diubah ukurannya, dan diseret, plus lima susunan siap pakai. |
| **Pelajaran apa pun** | Sembilan paket belajar dengan 299 kartu: sekolah, kuliah, ekonomi, Inggris, Jepang, pemrograman, UTBK, dan CPNS. Subjek, skala nilai, timer, warna, dan istilah bisa diubah dari dalam app dan diekspor sebagai JSON. |
| **Materi** | PDF, video, audio, dan teks dari satu folder, dengan transkrip yang bisa dicari, catatan per berkas, dan posisi terakhir yang diingat. |
| **Dua bahasa** | Indonesia dan Inggris, termasuk isi pelajarannya. |

## Jalan keluar selalu ada

Seberapa sulit berhenti di tengah sesi bisa dipilih di Pengaturan:

| Mode keluar | Yang harus dilakukan | Akibatnya |
|---|---|---|
| **Tidak ketat** | Tekan *Keluar*, tunggu 1 menit | Tidak ada. Streak aman |
| **Ketat** | Tulis alasan 50 kata, tunggu 5 menit | Streak kembali ke 0 |
| **Sangat ketat** (bawaan) | Alasan 100 kata, ketik ulang satu paragraf, esai 250 kata, tunggu 15 menit | Streak kembali ke 0, dan sesi berikutnya wajib lebih lama |

- **Pintasan darurat, di semua mode:** tekan `Ctrl+Alt+Shift+F12`, lalu ketik `DARURAT` atau `EMERGENCY` dalam lima detik.
- **`PEMULIHAN_SISTEM.bat`** mengembalikan semua pengaturan Windows walaupun app tidak mau terbuka.
- Mengetatkan aturan langsung berlaku. Melonggarkan menunggu enam jam menurut jam server.
- Tidak meminta hak admin, tanpa akun, tanpa telemetri, dan folder materi hanya dibaca. App ini untuk mengunci diri sendiri, bukan orang lain.

## Menjalankan

**Untuk memakai app-nya,** unduh versi setup atau portable dari [rilis terbaru](https://github.com/AnisF1/lockd/releases/latest). Baca catatannya dulu sebelum sesi terkunci pertama: app lain yang punya jendela akan ditutup.

**Untuk menjalankan dari kode,** kamu perlu Windows 10 atau 11 (64-bit) dan Node.js 22.18 atau lebih baru.

```powershell
npm install
npm run build:dev
npm run start:dev
```

Ini versi coba yang aman: satu menit rencana berjalan satu detik, app lain tidak ditutup, dan ada tombol keluar. `npm run web` membuka demo di browser. Untuk membuat versi sungguhannya sendiri, baca [panduan bagian 9](docs/PANDUAN.md#9-mengaktifkan-production) dulu.

Cara kerja, pengujian, batas, dan lisensi ada di [README bahasa Inggris](README.md).

Dibuat oleh [Muhammad Anis Arsyad](https://anisf1.github.io).
