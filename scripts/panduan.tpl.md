# Panduan {{name}}

Aplikasi desktop Windows yang mengunci laptop selama sesi belajar {{topic}}. Yang bisa dipakai hanya:
- materi di folder `{{projectFolder}}\..` (atau folder yang dipilih di Kustomisasi);
- situs belajar yang diizinkan, termasuk Google yang dibatasi (Gmail, Docs, Drive, Translate, Gemini, Meet, Search);
- video YouTube dari channel yang diizinkan;
- app yang diizinkan (Office, Notepad, File Explorer, Kalkulator, dan lain-lain; daftar lengkap di Pengaturan).

Semuanya dipakai **di dalam** {{short}}: layar latar dan dock menggantikan desktop dan taskbar, jendela bisa ditata berdampingan, dan Alt+Tab hanya berpindah di antara jendela yang diizinkan. Saat istirahat komputer bebas dipakai; begitu habis, {{short}} mengunci lagi.

Semua data lokal di `%APPDATA%\{{dataFolder}}`. Tidak ada akun online, sinkronisasi cloud, atau telemetri. Folder materi hanya dibaca; hasil konversi video ditulis ke `{{projectFolder}}\cache\`.

> Panduan ini dibuat dari `scripts/panduan.tpl.md` setiap `npm run profil`. Ubah templatnya, bukan berkas ini.

## 1. Cara pakai

| Mode | Perintah | Untuk apa |
|---|---|---|
| Demo web | `npm run web` | Tampilan dan data yang sama di browser, tanpa kunci laptop. Isinya data contoh. |
| Dev (aman untuk mencoba) | `npm run build:dev` lalu `npm run start:dev` | 1 menit rencana = 1 detik, waktu tunggu keluar ikut dipercepat, proses lain **tidak** ditutup (hanya dicatat), ada tombol **DEV: Akhiri**. Data terpisah di `%APPDATA%\{{dataFolder}}\dev`. |
| Production | `npm run dist`, lalu jalankan `dist\win-unpacked\{{name}}.exe`, versi portable, atau installer | Kunci sungguhan. Baca bagian 9 dulu. |

Alur sesi:
1. **Rencanakan sesi**: {{presets}}. Panjang blok dan istirahat diisi sendiri, bebas berapa menit pun; di atas 12 jam muncul peringatan supaya tidak salah ketik. Tentukan target {{subject}} per blok dan target konkret.
2. **Konfirmasi 1**: garis waktu, jam mulai–selesai, total.
3. **Konfirmasi 2**: ketik `{{commitment}}` (huruf besar/kecil bebas, tidak bisa ditempel; di bawah 1 jam disebut dalam menit), hitung mundur 10 detik, lalu kunci aktif.
4. **Istirahat = komputer bebas.** Penanda kecil di atas layar menunjukkan sisa waktu. Penanda itu bisa diciutkan atau disembunyikan; saat sembunyi, klik pegangan kecil di tepi atas layar untuk memunculkannya. Notifikasinya bisa dimatikan lewat ikon lonceng. Layar istirahat di jendela {{short}} juga bisa disembunyikan dan dimunculkan lagi lewat tombol **Istirahat** di bilah atas. Semenit sebelum terkunci lagi, peringatan *simpan pekerjaanmu* tetap muncul sekali. Istirahat bisa ditunda berapa menit pun. Kalau sudah istirahat lalu kembali belajar: baru terpakai kurang dari 3 menit, istirahat nanti tetap utuh; 3 menit atau lebih, istirahat nanti melanjutkan sisanya.
5. **Waktu habis**: *Keluar sekarang* atau *Lanjut belajar* ({{extensions}} menit atau isi sendiri), bisa diulang.

### Pintasan
- `Ctrl+K`: cari layar, materi, atau perintah.
- `Ctrl+1`…`Ctrl+0`: Dashboard, Tugas, Materi, Kilat, Ulasan, Evaluasi, Catatan, Timer, Browser, Progres. `Ctrl+H`: Riwayat. `Ctrl+,`: Pengaturan.
- Saat terkunci: {{short}} bisa dikecilkan seperti jendela biasa (yang tampil layar latar dan dock; klik ikonnya di dock untuk membuka lagi), `Alt+Tab` pengalih jendela, `Win+panah` tata jendela, `Alt+F4` tutup app aktif. Tetap berfungsi: `Win+Shift+S`, `PrintScreen`, `Win+G`, `Win+I`, `Win+A`, `Win+V`, `Win+.`, `Win+H`, `F11`, tombol Fn. Diblokir: `Win` sendiri, `Win+R/S/E/X/D/Tab/N`, `Ctrl+Esc`, `Ctrl+Shift+Esc`, `Alt+Esc`.
- Browser: `Ctrl+T/W/L/R/N`, `Ctrl+Tab`, `Alt+←/→`, zoom `Ctrl +/−/0`.
- Media: `Spasi`, `←/→` ±5 dtk, `J/L` ±10 dtk, `A`/`B` loop, `N` catatan bertanda waktu. Kartu: `Spasi` balik, `1/2/3` Lupa/Ragu/Ingat.

## 2. Keluar sebelum waktu habis

Begitu waktu sesi habis, keluar selalu bebas. Yang diatur di sini hanya berhenti **sebelum** waktunya. Pilih modenya di **Pengaturan → Mode keluar saat belajar**; bawaannya *Sangat ketat*.

| | Tidak ketat | Ketat | Sangat ketat |
|---|---|---|---|
| Cocok untuk | Baru membangun kebiasaan, atau hari sulit ditebak | Belajar rutin | Menjelang ujian, atau sering menyerah di tengah jalan |
| Cara membuka | Tombol **Keluar** di kanan atas, atau pintasan darurat | Hanya pintasan darurat | Hanya pintasan darurat |
| Yang harus dilakukan | Tunggu {{easyWait}} menit | Alasan {{strictWords}} kata, tunggu {{strictWait}} menit | Alasan {{reasonWords}} kata, ketik ulang satu paragraf, {{essayTitle}} {{essayWords}} kata ({{essayParagraphs}} paragraf, {{essayMinutes}} menit), tunggu {{waitMinutes}} menit |
| Streak | Tetap aman | Kembali ke 0 | Kembali ke 0 |
| Minimum sesi berikutnya | Tidak berubah | Tidak berubah | Naik (`max(×1,25; +30 menit)`) sampai satu sesi penuh selesai |
| Catatan di Riwayat | Keluar lebih awal | Pelanggaran | Pelanggaran |
| Laptop dimatikan saat sesi | Dicatat saja | Pelanggaran | Pelanggaran |

**Pintasan darurat** berlaku di semua mode: tekan **`Ctrl+Alt+Shift+F12`**, lalu dalam 5 detik ketik **`DARURAT`** atau **`EMERGENCY`** (keduanya berlaku di kedua bahasa).

**Mengganti mode**: bebas sampai sesi terkunci pertama. Setelah itu, ke yang lebih ketat langsung berlaku, ke yang lebih longgar menunggu {{cooldownHours}} jam. Selama sesi berjalan mode tidak bisa diganti. Situs dan app yang diblokir sama di semua mode.

Jika sistem perlu dikembalikan (taskbar hilang, dan sebagainya): jalankan **`PEMULIHAN_SISTEM.bat`** di folder app (`{{projectFolder}}`, atau folder tempat app terpasang).

## 3. Belajar dan kemajuan

- **Dashboard** berisi widget yang bisa ditambah, dihapus, diseret, dan diubah ukurannya lewat *Atur widget*, plus lima susunan siap pakai.
- **Kilat**: satu ronde 12 kartu, sekitar dua menit, lalu berhenti sendiri. Tidak ada daftar tanpa ujung.
- **Materi sendiri** (tombol di Kilat dan Ulasan): ambil dari PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, CSV, HTML, Markdown, teks, atau takarir video, tempel catatan, atau tulis kartunya sendiri. Berkas juga bisa diseret ke layarnya. Kartunya dibuat otomatis dan ronde langsung dimulai.
  - Yang jadi kartu: tabel, "istilah: arti", "X adalah Y", tanya jawab, soal pilihan ganda beserta kuncinya, dan kalimat penting (isian ____). Semakin rapi berkasnya, semakin bagus kartunya.
  - Dibaca di laptop ini saja dengan aturan tetap, tanpa internet dan tanpa AI, jadi sebagian kartu bisa kurang pas: ubah atau buang di tab *Tersimpan*, atau langsung dari rondenya.
  - PDF hasil scan (gambar) dan format Office lama (`.doc`, `.xls`, `.ppt`) belum bisa dibaca.
- **Ulasan**: pengulangan berjarak dengan kotak Leitner. Setiap kesalahan yang dicatat di Evaluasi otomatis menjadi kartu.
- **XP, level, misi harian, lencana, dan benteng** hanya naik dari belajar sungguhan: menit fokus, kartu, tugas, dan catatan. Membuka app saja tidak memberi apa-apa.
- **Streak** punya pelindung, jadi satu hari terlewat tidak menghapus semuanya.
- **Kilas balik mingguan** bisa disimpan sebagai gambar.

## 4. Menyesuaikan

**Bahasa**: Indonesia atau Inggris, lewat tombol ID/EN di kanan atas. App dimuat ulang sebentar.

**Paket belajar**: Pengaturan → Buka kustomisasi → Umum. Ada sembilan paket, dari sekolah dan ekonomi sampai Bahasa Jepang, UTBK, dan CPNS.

**Dari dalam app** (Pengaturan → Buka kustomisasi): nama, warna, istilah, {{subject}}, fitur yang dipakai, preset, simulasi ujian, skala {{score}}, kartu, strategi, tautan cepat, akun, dan folder materi. Bisa diekspor dan diimpor sebagai JSON. Disimpan di `%APPDATA%\{{dataFolder}}\kustom.json` dan tidak menyentuh riwayat.

**Aturan kunci** (mode keluar, domain, channel, app, durasi minimum, browser) ada di Pengaturan. Mengetatkan langsung berlaku; melonggarkan menunggu {{cooldownHours}} jam menurut jam server.

**Bawaan app** ada di `profil.json` (pengaturan) dan `konten.json` (kartu, strategi, bank darurat). Setelah mengubahnya: `npm run build:dev` (coba) atau `npm run dist` (pakai).

**Transkrip video**: taruh `.srt`/`.vtt`/`.txt` bernama sama di sebelah videonya. Untuk koleksi besar: `npm run transkrip -- <folder subtitle>`.

## 5. Yang terjadi saat terkunci

| Lapisan | Cara kerja |
|---|---|
| Shell | Layar latar di tiap monitor dan dock menggantikan desktop dan taskbar. |
| Hook keyboard | `{{helper}}` (C#, dibuat dengan `csc.exe` bawaan Windows). |
| Registry | Hanya HKCU: `Policies\System` (bila diizinkan) dan `Run\{{dataFolder}}`. |
| Task Scheduler | Task `{{dataFolder}}` saat logon, tanpa admin. |
| Monitor proses | Tiap 1,5 dtk. App di luar daftar yang punya jendela ditutup (production). Proses sistem tidak pernah disentuh. |
| Filter web | Hanya domain di allowlist. YouTube hanya channel yang diizinkan; Shorts, rekomendasi, dan komentar disembunyikan. Iklan diblokir. |
| Watchdog | Menyalakan ulang app bila mati saat sesi; sesi berlanjut. |

Nilai asli sistem disimpan ke `snapshot.json` sebelum ada perubahan, lalu dikembalikan dan dibandingkan saat sesi selesai.

## 6. Data

`%APPDATA%\{{dataFolder}}\`: `fortress.db` (riwayat berantai SHA-256 yang tidak bisa diubah, catatan, Error Log, {{score}}, kartu), `kustom.json`, `snapshot.json`, `session-state.json`, `chromium\` (login browser), `Unduhan\`, `logs\`.

## 7. Batas yang diketahui

- `Ctrl+Alt+Del`, tombol power, Safe Mode, dan akun Windows lain tidak bisa diblokir. Reboot di tengah sesi dicatat sebagai pelanggaran (di mode *Tidak ketat* hanya dicatat), dan sesi dilanjutkan setelah login.
- `DisableTaskMgr` biasanya butuh hak admin. App tidak memintanya, jadi lapisan itu dilewati dan dicatat di log.
- Riwayat bisa *dihapus* seluruhnya saat app tidak berjalan; yang terdeteksi adalah *perubahan*.
- App yang diizinkan bisa membuka app lain (tautan di Word, File Explorer, terminal di dalam editor kode). App hasil loncatan ditutup ≤1,5 dtk di production, tetapi terminal di dalam app yang diizinkan tidak bisa dibatasi.
- Google bisa menolak login atau meminta captcha. Adblock mengenali domain saja, jadi sebagian iklan bisa lolos.
- Video `.ts` butuh ffmpeg yang terpasang di Windows. docx/pptx tidak punya penampil di dalam app; buka lewat Word/PowerPoint, atau jadikan kartu lewat *Materi sendiri*.
- Exe tidak ditandatangani, jadi SmartScreen bisa memperingatkan saat pertama dibuka.
- Butuh Windows 10 atau 11 versi 64-bit; Windows 32-bit tidak didukung Electron.
- Pasang di SSD internal. Dari harddisk eksternal atau USB, app bisa patah-patah atau berhenti bila sambungannya putus.

## 8. Mengembangkan dan menguji

| Perintah | Isi |
|---|---|
| `npm run uji` | Semua pemeriksaan tanpa mengunci laptop (±2 menit): tipe, unit test, uji semua fitur dan demo web dalam dua bahasa, audit tampilan di beberapa ukuran layar |
| `npm run build:web` | Demo web ke `out-web/`; diuji dengan `node scripts/demo/cek-web.mjs` |
| `npm run cek` | Uji fungsi build dev yang sudah ada |
| `node scripts/demo/potret.mjs [folder]` | Foto semua layar |
| `npm test`, `npm run typecheck` | Unit test, pemeriksaan tipe |
| `npm run icon` | Buat ulang ikon setelah mengganti warna aksen |
| `node scripts/demo/m5-lock.mjs` | **Mengunci laptop ±1 menit** (dev). Simpan pekerjaan dulu. |

## 9. Mengaktifkan production

1. Simpan pekerjaan dan tutup app lain. Selama sesi, app lain yang punya jendela **ditutup**.
2. Pastikan tahu cara menjalankan `{{projectFolder}}\PEMULIHAN_SISTEM.bat`: Ctrl+Alt+Del → Task Manager → *Run new task* → pilih berkas itu.
3. `npm run dist`, lalu jalankan `dist\win-unpacked\{{name}}.exe`.
4. Mulai dengan sesi **Susun sendiri** yang pendek (misalnya 5 menit) sebagai percobaan.

Memasang build baru saat app terpasang sudah ada: `scripts\pasang-build-baru.ps1` (menolak jalan selama sesi aktif).
